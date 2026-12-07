using GIRA.Application.DTOs.Personal;
using GIRA.Application.DTOs.Reservas;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Application.Services.Personal;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;
using GIRA.Tests.Common;

namespace GIRA.Tests.Personal;

public sealed class MarcacionTurnoServiceTests
{
    private static readonly Guid UsuarioId = Guid.NewGuid();
    // Miércoles 18/11/2026, 14:00 hora local (de Santo Domingo, UTC-4).
    private static readonly DateTimeOffset Ahora = new(2026, 11, 18, 18, 0, 0, TimeSpan.Zero);
    // Miércoles 18/11/2026, 17:00 local: ya terminó el turno de la mañana (8:00 a 16:00) y sigue el de la tarde.
    private static readonly DateTimeOffset AhoraDespuesDeLaManana = new(2026, 11, 18, 21, 0, 0, TimeSpan.Zero);
    // Sábado 21/11/2026, 14:00 local: en esa semana libra el grupo A (ver CalendarioHorario).
    private static readonly DateTimeOffset AhoraSabado = new(2026, 11, 21, 18, 0, 0, TimeSpan.Zero);
    private static readonly IParametrosReservaService Abierto = new ParametrosFalsos(abierto: true);

    [Fact]
    public async Task MarcarEntrada_CreaElTurnoDelUsuarioAutenticado()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso();
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var resultado = await servicio.MarcarEntradaAsync(UsuarioId, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(UsuarioId, repositorio.Abierta!.UsuarioId);
        Assert.Equal(Ahora, resultado.Value!.InicioEn);
        Assert.Equal(1, repositorio.Guardados);
    }

    [Fact]
    public async Task NoPermiteDosTurnosAbiertosParaElMismoUsuario()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Abierta = new MarcacionTurno { Id = Guid.NewGuid(), UsuarioId = UsuarioId, InicioEn = Ahora.AddHours(-1) }
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var resultado = await servicio.MarcarEntradaAsync(UsuarioId, default);

        Assert.True(resultado.IsFailure);
        Assert.Equal(0, repositorio.Guardados);
    }

    [Fact]
    public async Task MarcarSalida_DescuentaPausaDelTotalDeHoras()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Abierta = new MarcacionTurno
            {
                Id = Guid.NewGuid(), UsuarioId = UsuarioId, InicioEn = Ahora.AddHours(-8)
            }
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var resultado = await servicio.MarcarSalidaAsync(UsuarioId, 30, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(7.5m, resultado.Value!.HorasTrabajadas);
        Assert.Equal(Ahora, repositorio.Abierta.FinEn);
        Assert.Equal(30, repositorio.Abierta.MinutosPausa);
    }

    [Fact]
    public async Task RechazaPausaMayorQueDuracionDelTurnoSinCerrarElTurno()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Abierta = new MarcacionTurno
            {
                Id = Guid.NewGuid(), UsuarioId = UsuarioId, InicioEn = Ahora.AddMinutes(-60)
            }
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var resultado = await servicio.MarcarSalidaAsync(UsuarioId, 61, default);

        Assert.True(resultado.IsFailure);
        Assert.Null(repositorio.Abierta.FinEn);
        Assert.Equal(0, repositorio.Guardados);
    }

    [Fact]
    public async Task Equipo_Marca_Solo_Los_Turnos_Abiertos_Desde_Hace_Mas_Del_Umbral()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Equipo =
            [
                new(Guid.NewGuid(), "Ana", "Pérez", "Mesero", TurnoFijo.Manana, Ahora.AddHours(-13), DiaLibre: DayOfWeek.Sunday),
                new(Guid.NewGuid(), "Luis", "Mora", "Cocina", TurnoFijo.Manana, Ahora.AddHours(-2), DiaLibre: DayOfWeek.Sunday),
                new(Guid.NewGuid(), "Rosa", "Díaz", "Cajero", TurnoFijo.Manana, null, DiaLibre: DayOfWeek.Sunday)
            ]
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var equipo = await servicio.ListarEquipoEnVivoAsync(default);

        Assert.True(equipo[0].TurnoProlongado);
        Assert.False(equipo[1].TurnoProlongado);
        Assert.False(equipo[2].TurnoProlongado);
    }

    [Fact]
    public async Task Equipo_Marca_LeTocaHoy_Solo_A_Quien_Trabaja_Hoy()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Equipo =
            [
                new(Guid.NewGuid(), "Ana", "Pérez", "Mesero", TurnoFijo.Manana, null, DiaLibre: DayOfWeek.Wednesday), // libra miércoles
                new(Guid.NewGuid(), "Luis", "Mora", "Cocina", TurnoFijo.Manana, null, DiaLibre: DayOfWeek.Sunday),  // le toca hoy
                new(Guid.NewGuid(), "Rosa", "Díaz", "Cajero", null, null, DiaLibre: DayOfWeek.Sunday)              // sin turno asignado
            ]
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var equipo = await servicio.ListarEquipoEnVivoAsync(default);

        Assert.Equal(3, equipo.Count);
        Assert.Equal(["Luis"], equipo.Where(e => e.LeTocaHoy).Select(e => e.Nombre));
    }

    [Fact]
    public async Task Equipo_Marca_TurnoTerminado_Cuando_Pasa_La_Hora_De_Salida()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Equipo =
            [
                new(Guid.NewGuid(), "Ana", "Pérez", "Mesero", TurnoFijo.Manana, Ahora.AddHours(-2), DiaLibre: DayOfWeek.Sunday),
                new(Guid.NewGuid(), "Luis", "Mora", "Cocina", TurnoFijo.Tarde, Ahora.AddHours(-2), DiaLibre: DayOfWeek.Sunday)
            ]
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(AhoraDespuesDeLaManana), Abierto);

        var equipo = await servicio.ListarEquipoEnVivoAsync(default);

        // A las 17:00 ya terminó la mañana (16:00); la tarde sigue hasta medianoche.
        Assert.True(equipo.Single(e => e.Nombre == "Ana").TurnoTerminado);
        Assert.False(equipo.Single(e => e.Nombre == "Luis").TurnoTerminado);
    }

    [Fact]
    public async Task Equipo_RespetaElGrupoDelSabado()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Equipo =
            [
                new(Guid.NewGuid(), "Ana", "Pérez", "Mesero", TurnoFijo.Manana, null, DiaLibre: DayOfWeek.Sunday, Grupo: GrupoSabado.A),
                new(Guid.NewGuid(), "Luis", "Mora", "Cocina", TurnoFijo.Manana, null, DiaLibre: DayOfWeek.Sunday, Grupo: GrupoSabado.B)
            ]
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(AhoraSabado), Abierto);

        var equipo = await servicio.ListarEquipoEnVivoAsync(default);

        // El sábado de esa semana libra el grupo A: trabaja el B.
        Assert.Equal(["Luis"], equipo.Where(e => e.LeTocaHoy).Select(e => e.Nombre));
    }

    [Fact]
    public async Task Equipo_NadieLeTocaHoySiElRestauranteEstaCerrado()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Equipo = [new(Guid.NewGuid(), "Ana", "Pérez", "Mesero", TurnoFijo.Manana, null, DiaLibre: DayOfWeek.Sunday)]
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), new ParametrosFalsos(abierto: false));

        var equipo = await servicio.ListarEquipoEnVivoAsync(default);

        Assert.Single(equipo);
        Assert.DoesNotContain(equipo, e => e.LeTocaHoy);
    }

    [Fact]
    public async Task TurnoDeMasDe8Horas_SeCierraSolaALas8()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Abierta = new MarcacionTurno { Id = Guid.NewGuid(), UsuarioId = UsuarioId, InicioEn = Ahora.AddHours(-9) }
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var abierta = await servicio.ObtenerAbiertaAsync(UsuarioId, default);

        Assert.Null(abierta);
        Assert.Equal(Ahora.AddHours(-9).AddHours(8), repositorio.Abierta!.FinEn);
        Assert.Equal(0, repositorio.Abierta.MinutosPausa);
    }

    [Fact]
    public async Task SalidaTardia_NoPuedeAlargarElTurnoPasadas8Horas()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Abierta = new MarcacionTurno { Id = Guid.NewGuid(), UsuarioId = UsuarioId, InicioEn = Ahora.AddHours(-9) }
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var resultado = await servicio.MarcarSalidaAsync(UsuarioId, 0, default);

        Assert.True(resultado.IsFailure);
        Assert.Equal(Ahora.AddHours(-9).AddHours(8), repositorio.Abierta!.FinEn);
    }

    [Fact]
    public async Task TrasElCierreAutomatico_SePuedePoncharUnaNuevaEntrada()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Abierta = new MarcacionTurno { Id = Guid.NewGuid(), UsuarioId = UsuarioId, InicioEn = Ahora.AddHours(-9) }
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var resultado = await servicio.MarcarEntradaAsync(UsuarioId, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(Ahora, resultado.Value!.InicioEn);
    }

    [Fact]
    public async Task TurnoDe8HorasExactas_TodaviaPuedePonchaLaSalida()
    {
        var repositorio = new MarcacionTurnoRepositoryFalso
        {
            Abierta = new MarcacionTurno { Id = Guid.NewGuid(), UsuarioId = UsuarioId, InicioEn = Ahora.AddHours(-8) }
        };
        var servicio = new MarcacionTurnoService(repositorio, new TimeProviderFalso(Ahora), Abierto);

        var cerrados = await servicio.CerrarTurnosVencidosAsync(default);
        var resultado = await servicio.MarcarSalidaAsync(UsuarioId, 0, default);

        Assert.Equal(0, cerrados);
        Assert.True(resultado.IsSuccess);
    }

    private sealed class MarcacionTurnoRepositoryFalso :GIRA.Application.Interfaces.Repository.Personal.IMarcacionTurnoRepository
    {
        public MarcacionTurno? Abierta { get; set; }
        public int Guardados { get; private set; }

        public Task<MarcacionTurno?> ObtenerAbiertaAsync(Guid usuarioId, CancellationToken cancellationToken) =>
            Task.FromResult(Abierta?.UsuarioId == usuarioId && Abierta.FinEn is null ? Abierta : null);

        public Task<IReadOnlyList<MarcacionTurno>> ListarAbiertasAntesDeAsync(DateTimeOffset corte, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<MarcacionTurno>>(
                Abierta is { FinEn: null } t && t.InicioEn < corte ? [t] : []);

        public Task AgregarAsync(MarcacionTurno marcacion, CancellationToken cancellationToken)
        {
            Abierta = marcacion;
            return Task.CompletedTask;
        }

        public Task GuardarAsync(CancellationToken cancellationToken)
        {
            Guardados++;
            return Task.CompletedTask;
        }

        public IReadOnlyList<EquipoEnVivoDto> Equipo { get; set; } = [];

        public Task<IReadOnlyList<EquipoEnVivoDto>> ListarEquipoEnVivoAsync(CancellationToken cancellationToken) =>
            Task.FromResult(Equipo);
    }

    /// <summary>Parámetros del restaurante con todos los días abiertos (o todos cerrados) para probar el equipo en vivo.</summary>
    private sealed class ParametrosFalsos(bool abierto) : IParametrosReservaService
    {
        public Task<ParametrosReserva> ObtenerAsync(CancellationToken cancellationToken = default)
        {
            var horarios = Enum.GetValues<DayOfWeek>().ToDictionary(d => d, _ => new HorarioDia(abierto, new TimeOnly(10, 0), new TimeOnly(22, 0)));
            return Task.FromResult(new ParametrosReserva(
                TimeSpan.Zero, TimeSpan.Zero, TimeSpan.Zero, TimeSpan.Zero, TimeSpan.Zero,
                1, 1, null, horarios, new HashSet<DateOnly>()));
        }

        public void Invalidar() { }
    }
}
