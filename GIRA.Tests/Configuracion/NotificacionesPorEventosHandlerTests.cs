using GIRA.Application.Common;
using GIRA.Application.DTOs.Configuracion;
using GIRA.Application.EventHandlers.Configuracion;
using GIRA.Application.Events.Inventario;
using GIRA.Application.Events.Personal;
using GIRA.Application.Events.Reservas;
using GIRA.Application.Interfaces.Services.Configuracion;
using GIRA.Domain.Constants;
using GIRA.Domain.Enums.Inventario;
using GIRA.Domain.Enums.Personal;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace GIRA.Tests.Configuracion;

/// <summary>
/// Texto y destinatarios de los avisos que arma <see cref="NotificacionesPorEventosHandler"/> (SRS 5.6, «Notificaciones
/// que genera»). La consulta y el servicio de notificaciones son falsos.
/// </summary>
public class NotificacionesPorEventosHandlerTests
{
    private static readonly Guid Gerente = Guid.NewGuid();

    private sealed class ConsultaFalsa : IConsultaNotificaciones
    {
        public IReadOnlyCollection<string>? RolesPedidos { get; private set; }

        public Task<IReadOnlyList<DestinatarioNotificacion>> UsuariosConRolesAsync(IReadOnlyCollection<string> roles, CancellationToken ct)
        {
            RolesPedidos = roles;
            return Task.FromResult<IReadOnlyList<DestinatarioNotificacion>>([new(Gerente, Roles.Gerente)]);
        }

        public Task<InsumoAviso?> InsumoAsync(Guid insumoId, CancellationToken ct) => Task.FromResult<InsumoAviso?>(new("Arroz", "kg"));
    }

    private sealed class NotificacionesFalsas : INotificacionService
    {
        public List<(IReadOnlyCollection<DestinatarioNotificacion> A, AvisoNuevo Aviso)> Enviadas { get; } = [];
        public List<Guid> ReferenciasQuitadas { get; } = [];

        public Task NotificarAsync(IReadOnlyCollection<DestinatarioNotificacion> destinatarios, AvisoNuevo aviso, CancellationToken ct)
        {
            Enviadas.Add((destinatarios, aviso));
            return Task.CompletedTask;
        }

        public Task QuitarPorReferenciaAsync(Guid referenciaId, CancellationToken ct)
        {
            ReferenciasQuitadas.Add(referenciaId);
            return Task.CompletedTask;
        }

        public Task<BandejaNotificacionesDto> ListarMiasAsync(Guid usuarioId, bool? leidas, CancellationToken ct) => throw new NotSupportedException();
        public Task<OperationResult> MarcarLeidaAsync(Guid id, Guid usuarioId, CancellationToken ct) => throw new NotSupportedException();
        public Task<OperationResult> EliminarAsync(Guid id, Guid usuarioId, CancellationToken ct) => throw new NotSupportedException();
    }

    private readonly ConsultaFalsa _consulta = new();
    private readonly NotificacionesFalsas _notificaciones = new();
    private readonly NotificacionesPorEventosHandler _handler;

    public NotificacionesPorEventosHandlerTests()
    {
        var proveedor = new ServiceCollection()
            .AddSingleton<IConsultaNotificaciones>(_consulta)
            .AddSingleton<INotificacionService>(_notificaciones)
            .BuildServiceProvider();
        _handler = new NotificacionesPorEventosHandler(
            proveedor.GetRequiredService<IServiceScopeFactory>(), NullLogger<NotificacionesPorEventosHandler>.Instance);
    }

    [Fact]
    public async Task QuiebreProyectado_AvisaAGerenciaYSupervision_ConInsumoStockYFecha()
    {
        await _handler.Handle(new AlertaInventarioGeneradaEvent(
            Guid.NewGuid(), Guid.NewGuid(), TipoAlertaInventario.QuiebreProyectado, 4.5m, 1m, new DateOnly(2026, 11, 28)), default);

        Assert.Equal([Roles.Administrador, Roles.Gerente, Roles.Supervisor], _consulta.RolesPedidos);
        var (a, aviso) = Assert.Single(_notificaciones.Enviadas);
        Assert.Equal(Gerente, Assert.Single(a).UsuarioId);
        Assert.Equal("Se acabará pronto: Arroz", aviso.Titulo);
        Assert.Equal("Quedan 4.5 kg. Con el consumo proyectado bajará del punto de reorden el 28/11/2026.", aviso.Mensaje);
    }

    [Fact]
    public async Task AlertaResuelta_QuitaLosAvisosQueNacieronDeEsaAlerta()
    {
        var alerta = Guid.NewGuid();
        await _handler.Handle(new AlertaInventarioResueltaEvent(alerta), default);

        Assert.Equal([alerta], _notificaciones.ReferenciasQuitadas);
    }

    [Fact]
    public async Task AlertaAbierta_GuardaSuIdComoReferenciaDelAviso()
    {
        var alerta = Guid.NewGuid();
        await _handler.Handle(new AlertaInventarioGeneradaEvent(
            alerta, Guid.NewGuid(), TipoAlertaInventario.StockBajo, 2m, null, null), default);

        var (_, aviso) = Assert.Single(_notificaciones.Enviadas);
        Assert.Equal(alerta, aviso.ReferenciaId);
    }

    [Fact]
    public async Task AusenciaSolicitada_AvisaSoloAlAdministrador_ConNombreTipoYFechas()
    {
        await _handler.Handle(new AusenciaSolicitadaEvent(
            Guid.NewGuid(), "Ana Pérez", TipoAusencia.Vacaciones, new DateOnly(2026, 12, 7), new DateOnly(2026, 12, 9)), default);

        Assert.Equal([Roles.Administrador], _consulta.RolesPedidos);
        var (_, aviso) = Assert.Single(_notificaciones.Enviadas);
        Assert.Equal("SolicitudAusencia", aviso.Tipo);
        Assert.Equal("Nueva solicitud de ausencia", aviso.Titulo);
        Assert.Equal("Ana Pérez pidió vacaciones del 07/12/2026 al 09/12/2026. Revísala en Personal y Turnos.", aviso.Mensaje);
    }

    [Fact]
    public async Task PlatoListo_AvisaAlMeseroYAlAdministrador_ConMesaYQuienLoPidio()
    {
        var mesero = Guid.NewGuid();
        await _handler.Handle(new PlatoListoEvent(mesero, Guid.NewGuid(), "Pollo asado", 5, "Juan"), default);

        var (a, aviso) = Assert.Single(_notificaciones.Enviadas);
        Assert.Equal([Roles.Administrador], _consulta.RolesPedidos);
        Assert.Equal([mesero, Gerente], a.Select(d => d.UsuarioId));
        Assert.Equal(Roles.Mesero, a.First().Motivo);
        Assert.Equal("PlatoListo", aviso.Tipo);
        Assert.Equal("Plato listo: Pollo asado", aviso.Titulo);
        Assert.Equal("Mesa 5 · Pidió: Juan. Ya puedes llevarlo.", aviso.Mensaje);
    }

    [Fact]
    public async Task PlatosRegistrados_AvisaAlaCocina_ConMesaYCantidad()
    {
        await _handler.Handle(new PlatosRegistradosEvent(5, 2), default);

        Assert.Equal([Roles.Cocina], _consulta.RolesPedidos);
        var (_, aviso) = Assert.Single(_notificaciones.Enviadas);
        Assert.Equal("Nuevo pedido en cocina", aviso.Titulo);
        Assert.Equal("Mesa 5 · 2 platos.", aviso.Mensaje);
    }
}
