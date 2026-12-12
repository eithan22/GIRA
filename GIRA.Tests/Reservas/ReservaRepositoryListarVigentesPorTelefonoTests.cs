using GIRA.Domain.Entities.Reservas;
using GIRA.Domain.Enums.Reservas;
using GIRA.Infrastructure.Persistence.Context;
using GIRA.Infrastructure.Persistence.Repositories.Reservas;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Tests.Reservas;

/// <summary>
/// Pruebas de <see cref="ReservaRepository.ListarVigentesPorTelefonoAsync"/> (GI-184/185) sobre EF Core
/// InMemory: solo ese teléfono, solo vigentes (Confirmada o EnCurso) y de hoy en adelante, con orden por
/// fecha y hora de inicio de franja.
/// </summary>
public class ReservaRepositoryListarVigentesPorTelefonoTests : IDisposable
{
    private readonly GiraDbContext _contexto;
    private readonly ReservaRepository _repositorio;
    private readonly Zona _zona = new() { Id = Guid.NewGuid(), Nombre = "Salón" };
    private readonly Mesa _mesa;
    private readonly Cliente _clienteA = new() { Id = Guid.NewGuid(), Nombre = "Ana", Telefono = "8095551111" };
    private readonly Cliente _clienteB = new() { Id = Guid.NewGuid(), Nombre = "Beto", Telefono = "8295552222" };
    private readonly FranjaHoraria _almuerzo = new()
    { Id = Guid.NewGuid(), Nombre = "Almuerzo", HoraInicio = new TimeOnly(12, 0), HoraFin = new TimeOnly(14, 0) };
    private readonly FranjaHoraria _cena = new()
    { Id = Guid.NewGuid(), Nombre = "Cena", HoraInicio = new TimeOnly(19, 0), HoraFin = new TimeOnly(21, 0) };

    public ReservaRepositoryListarVigentesPorTelefonoTests()
    {
        var opciones = new DbContextOptionsBuilder<GiraDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        _contexto = new GiraDbContext(opciones);
        _mesa = new Mesa { Id = Guid.NewGuid(), Numero = 1, Capacidad = 4, ZonaId = _zona.Id };
        _contexto.Zonas.Add(_zona);
        _contexto.Mesas.Add(_mesa);
        _contexto.Clientes.AddRange(_clienteA, _clienteB);
        _contexto.FranjasHorarias.AddRange(_almuerzo, _cena);
        _repositorio = new ReservaRepository(_contexto);
    }

    private Reserva Reserva(Cliente cliente, FranjaHoraria franja, DateOnly fecha, EstadoReserva estado = EstadoReserva.Confirmada)
    {
        var r = new Reserva
        {
            Id = Guid.NewGuid(), Codigo = Guid.NewGuid().ToString("N")[..8].ToUpperInvariant(),
            ClienteId = cliente.Id, MesaId = _mesa.Id, FranjaHorariaId = franja.Id, Fecha = fecha,
            Personas = 2, Origen = OrigenReserva.Web
        };
        if (estado == EstadoReserva.EnCurso)
        {
            r.HacerCheckIn(2, DateTime.UtcNow);
        }
        else if (estado == EstadoReserva.Cancelada)
        {
            r.Cancelar(null);
        }
        else if (estado == EstadoReserva.NoAsistio)
        {
            r.MarcarNoAsistio();
        }

        _contexto.Reservas.Add(r);
        return r;
    }

    public void Dispose() => _contexto.Dispose();

    [Fact]
    public async Task SoloDevuelveLasDelTelefonoPedido()
    {
        var hoy = new DateOnly(2026, 12, 10);
        var deA = Reserva(_clienteA, _almuerzo, hoy);
        Reserva(_clienteB, _almuerzo, hoy); // otro teléfono: no debe salir
        await _contexto.SaveChangesAsync();

        var resultado = await _repositorio.ListarVigentesPorTelefonoAsync(_clienteA.Telefono, hoy, default);

        Assert.Equal([deA.Id], resultado.Select(x => x.Reserva.Id));
    }

    [Fact]
    public async Task SoloDevuelveVigentesDeHoyEnAdelante()
    {
        var hoy = new DateOnly(2026, 12, 10);
        Reserva(_clienteA, _almuerzo, hoy.AddDays(-1)); // pasada: no sale aunque esté Confirmada
        var futura = Reserva(_clienteA, _almuerzo, hoy.AddDays(1));
        var enCurso = Reserva(_clienteA, _cena, hoy);
        Reserva(_clienteA, _almuerzo, hoy, EstadoReserva.Cancelada); // no vigente
        Reserva(_clienteA, _cena, hoy.AddDays(2), EstadoReserva.NoAsistio); // no vigente
        await _contexto.SaveChangesAsync();

        var resultado = await _repositorio.ListarVigentesPorTelefonoAsync(_clienteA.Telefono, hoy, default);

        Assert.Equal([enCurso.Id, futura.Id], resultado.Select(x => x.Reserva.Id));
    }

    [Fact]
    public async Task OrdenaPorFechaYLuegoPorHoraDeInicioDeFranja()
    {
        var hoy = new DateOnly(2026, 12, 10);
        var hoyCena = Reserva(_clienteA, _cena, hoy);
        var hoyAlmuerzo = Reserva(_clienteA, _almuerzo, hoy);
        var mananaAlmuerzo = Reserva(_clienteA, _almuerzo, hoy.AddDays(1));
        await _contexto.SaveChangesAsync();

        var resultado = await _repositorio.ListarVigentesPorTelefonoAsync(_clienteA.Telefono, hoy, default);

        Assert.Equal(
            [hoyAlmuerzo.Id, hoyCena.Id, mananaAlmuerzo.Id],
            resultado.Select(x => x.Reserva.Id));
    }

    [Fact]
    public async Task IncluyeElNombreDeLaFranjaYDeLaZona()
    {
        var hoy = new DateOnly(2026, 12, 10);
        Reserva(_clienteA, _almuerzo, hoy);
        await _contexto.SaveChangesAsync();

        var resultado = await _repositorio.ListarVigentesPorTelefonoAsync(_clienteA.Telefono, hoy, default);

        var fila = Assert.Single(resultado);
        Assert.Equal("Almuerzo", fila.FranjaNombre);
        Assert.Equal(new TimeOnly(12, 0), fila.HoraInicio);
        Assert.Equal(new TimeOnly(14, 0), fila.HoraFin);
        Assert.Equal("Salón", fila.ZonaNombre);
    }

    [Fact]
    public async Task TelefonoSinReservas_DevuelveListaVacia()
    {
        var resultado = await _repositorio.ListarVigentesPorTelefonoAsync("8095559999", new DateOnly(2026, 12, 10), default);

        Assert.Empty(resultado);
    }
}
