using GIRA.Domain.Entities.Reservas;
using GIRA.Infrastructure.Persistence.Context;
using GIRA.Infrastructure.Persistence.Repositories.Reservas;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Tests.Reservas;

/// <summary>
/// Pruebas del repositorio real (EF Core InMemory) para el orden del listado de franjas: sin filtro las
/// activas van primero (hora de inicio e Id de desempate), con filtro solo por hora de inicio e Id, y el
/// orden se mantiene estable al paginar (ninguna franja se repite ni se salta entre páginas). Mismo patrón
/// que ZonaRepositorioOrdenTests.
/// </summary>
public class FranjaRepositorioOrdenTests : IDisposable
{
    private readonly GiraDbContext _contexto;
    private readonly FranjaGestionRepository _repositorio;

    public FranjaRepositorioOrdenTests()
    {
        var opciones = new DbContextOptionsBuilder<GiraDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        _contexto = new GiraDbContext(opciones);
        _repositorio = new FranjaGestionRepository(_contexto);
    }

    public void Dispose() => _contexto.Dispose();

    private async Task<FranjaHoraria> SembrarAsync(
        string nombre, TimeOnly horaInicio, bool activa = true, Guid? id = null)
    {
        var franja = new FranjaHoraria
        {
            Id = id ?? Guid.NewGuid(),
            Nombre = nombre,
            HoraInicio = horaInicio,
            HoraFin = horaInicio.AddHours(2),
            Activa = activa,
        };
        _contexto.FranjasHorarias.Add(franja);
        await _contexto.SaveChangesAsync();
        return franja;
    }

    private static Guid Id(int ultimoByte) => new($"00000000-0000-0000-0000-0000000000{ultimoByte:x2}");

    [Fact]
    public async Task Sin_Filtro_Las_Activas_Van_Primero_Y_Dentro_De_Cada_Grupo_Por_HoraInicio()
    {
        await SembrarAsync("Noche", new TimeOnly(20, 0));
        await SembrarAsync("Madrugada", new TimeOnly(1, 20), activa: false);
        await SembrarAsync("Almuerzo", new TimeOnly(12, 0));
        await SembrarAsync("Tarde", new TimeOnly(15, 0), activa: false);

        var pagina = await _repositorio.ListarAsync(null, 1, 20, default);

        Assert.Equal(["Almuerzo", "Noche", "Madrugada", "Tarde"], pagina.Items.Select(f => f.Nombre));
        Assert.Equal(4, pagina.Total);
    }

    [Fact]
    public async Task Solo_Activas_Y_Solo_Inactivas_Se_Ordenan_Por_HoraInicio()
    {
        await SembrarAsync("Noche", new TimeOnly(20, 0));
        await SembrarAsync("Almuerzo", new TimeOnly(12, 0));
        await SembrarAsync("Tarde", new TimeOnly(15, 0), activa: false);
        await SembrarAsync("Madrugada", new TimeOnly(1, 20), activa: false);

        var activas = await _repositorio.ListarAsync(true, 1, 20, default);
        var inactivas = await _repositorio.ListarAsync(false, 1, 20, default);

        Assert.Equal(["Almuerzo", "Noche"], activas.Items.Select(f => f.Nombre));
        Assert.Equal(2, activas.Total);
        Assert.Equal(["Madrugada", "Tarde"], inactivas.Items.Select(f => f.Nombre));
        Assert.Equal(2, inactivas.Total);
    }

    [Fact]
    public async Task Con_HoraInicio_Repetida_El_Id_Desempata_Y_El_Orden_No_Cambia_Entre_Consultas()
    {
        // Se siembran en orden de Id descendente para que el orden de inserción no coincida con el esperado.
        await SembrarAsync("Cena", new TimeOnly(18, 0), id: Id(3));
        await SembrarAsync("Cena", new TimeOnly(18, 0), id: Id(1));
        await SembrarAsync("Cena", new TimeOnly(18, 0), id: Id(2));

        var primera = await _repositorio.ListarAsync(null, 1, 20, default);
        var segunda = await _repositorio.ListarAsync(null, 1, 20, default);

        Assert.Equal([Id(1), Id(2), Id(3)], primera.Items.Select(f => f.Id));
        Assert.Equal(primera.Items.Select(f => f.Id), segunda.Items.Select(f => f.Id));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Al_Paginar_No_Se_Repite_Ni_Se_Salta_Ninguna_Franja(bool? activa)
    {
        // Misma hora de inicio para todas: sin el desempate por Id, el orden entre páginas no estaría definido.
        for (var i = 1; i <= 6; i++)
        {
            await SembrarAsync("Cena", new TimeOnly(18, 0), activa: i % 2 == 0, id: Id(i));
        }

        var completa = await _repositorio.ListarAsync(activa, 1, 20, default);
        var paginas = new List<Guid>();
        for (var pagina = 1; pagina <= 3; pagina++)
        {
            var parcial = await _repositorio.ListarAsync(activa, pagina, 2, default);
            paginas.AddRange(parcial.Items.Select(f => f.Id));
        }

        Assert.Equal(completa.Items.Select(f => f.Id), paginas.Take(completa.Items.Count));
        Assert.Equal(completa.Items.Count, paginas.Distinct().Count());
    }

    [Fact]
    public async Task Una_Franja_Borrada_Logicamente_No_Aparece_Ni_Cuenta()
    {
        await SembrarAsync("Almuerzo", new TimeOnly(12, 0));
        var borrada = await SembrarAsync("Noche", new TimeOnly(20, 0));
        borrada.IsDeleted = true;
        await _contexto.SaveChangesAsync();

        var pagina = await _repositorio.ListarAsync(null, 1, 20, default);

        Assert.Equal("Almuerzo", Assert.Single(pagina.Items).Nombre);
        Assert.Equal(1, pagina.Total);
    }

    // ListarTodasAsync NO se tocó: alimenta GET /api/reservas/franjas (GI-399), una lista operativa que a
    // propósito necesita orden cronológico puro (sin agrupar por Activa) — ver
    // FranjasOperativasEndpointsTests.Viene_Ordenada_Por_Hora_De_Inicio. Solo ListarAsync (el usado por
    // Configuración → Franjas) cambió para poner las activas primero.
    [Fact]
    public async Task ListarTodasAsync_Mantiene_El_Orden_Cronologico_Puro_Sin_Agrupar_Por_Activa()
    {
        await SembrarAsync("Noche", new TimeOnly(20, 0));
        await SembrarAsync("Madrugada", new TimeOnly(1, 20), activa: false);
        await SembrarAsync("Almuerzo", new TimeOnly(12, 0));

        var todas = await _repositorio.ListarTodasAsync(default);

        Assert.Equal(["Madrugada", "Almuerzo", "Noche"], todas.Select(f => f.Nombre));
    }
}
