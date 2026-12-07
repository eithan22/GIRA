using System.Globalization;
using GIRA.Application.DTOs.Configuracion;
using GIRA.Application.Events.Analitica;
using GIRA.Application.Events.Inventario;
using GIRA.Application.Events.Personal;
using GIRA.Application.Events.Reservas;
using GIRA.Application.Interfaces.Services.Configuracion;
using GIRA.Domain.Constants;
using GIRA.Domain.Enums.Inventario;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace GIRA.Application.EventHandlers.Configuracion;

/// <summary>
/// Convierte los eventos de los demás módulos en avisos in-app (SRS 5.6, «Notificaciones que genera»). No tiene lógica
/// de negocio de esos módulos: solo arma el texto y elige a quién avisar. El Administrador recibe lo mismo que el Gerente.
/// </summary>
public class NotificacionesPorEventosHandler :
    INotificationHandler<AlertaInventarioGeneradaEvent>,
    INotificationHandler<AlertaInventarioResueltaEvent>,
    INotificationHandler<RecomendacionGeneradaEvent>,
    INotificationHandler<EntrenamientoModeloFallidoEvent>,
    INotificationHandler<AusenciaSolicitadaEvent>,
    INotificationHandler<PlatoListoEvent>,
    INotificationHandler<PlatosRegistradosEvent>
{
    private static readonly string[] Gerencia = [Roles.Administrador, Roles.Gerente];
    private static readonly string[] GerenciaYSupervision = [Roles.Administrador, Roles.Gerente, Roles.Supervisor];
    private static readonly string[] SoloAdministrador = [Roles.Administrador];

    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<NotificacionesPorEventosHandler> _logger;

    /// <summary>Crea el handler.</summary>
    public NotificacionesPorEventosHandler(IServiceScopeFactory scopes, ILogger<NotificacionesPorEventosHandler> logger)
    {
        _scopes = scopes;
        _logger = logger;
    }

    /// <summary>Alerta de inventario: avisa a Gerente, Supervisor y Administrador.</summary>
    public Task Handle(AlertaInventarioGeneradaEvent e, CancellationToken ct) => AvisarRolesAsync(GerenciaYSupervision, async consulta =>
    {
        var insumo = await consulta.InsumoAsync(e.InsumoId, ct);
        var nombre = insumo?.Nombre ?? "un insumo";
        var stock = $"{Numero(e.StockActual)} {insumo?.Unidad}".TrimEnd();
        return e.Tipo switch
        {
            TipoAlertaInventario.StockBajo => new AvisoNuevo("AlertaInventario", $"Stock bajo: {nombre}",
                $"Quedan {stock}. Está en el punto de reorden o por debajo.", e.AlertaId),
            TipoAlertaInventario.QuiebreProyectado => new AvisoNuevo("AlertaInventario", $"Se acabará pronto: {nombre}",
                $"Quedan {stock}. Con el consumo proyectado bajará del punto de reorden"
                + (e.FechaQuiebreEstimada is { } fecha ? $" el {Fecha(fecha)}." : "."), e.AlertaId),
            TipoAlertaInventario.Vencimiento => new AvisoNuevo("AlertaInventario", $"Lote por vencer: {nombre}",
                $"Un lote vence pronto. Stock actual: {stock}.", e.AlertaId),
            _ => new AvisoNuevo("AlertaInventario", $"Diferencia de stock: {nombre}",
                $"Una salida por receta pedía más de lo que había. Stock actual: {stock}.", e.AlertaId)
        };
    }, ct);

    /// <summary>Alerta resuelta (atendida o descartada): quita de la bandeja de todos los usuarios los avisos que nacieron de ella.</summary>
    public async Task Handle(AlertaInventarioResueltaEvent e, CancellationToken ct)
    {
        // Scope propio, como en AvisarRolesAsync: un fallo aquí no toca el contexto del módulo que publicó.
        using var scope = _scopes.CreateScope();
        await scope.ServiceProvider.GetRequiredService<INotificacionService>().QuitarPorReferenciaAsync(e.AlertaId, ct);
    }

    /// <summary>Recomendación de Analítica: avisa a Gerente y Administrador.</summary>
    public Task Handle(RecomendacionGeneradaEvent e, CancellationToken ct) => AvisarRolesAsync(Gerencia,
        _ => Task.FromResult(new AvisoNuevo("Recomendacion", $"Recomendación ({e.Prioridad})", e.Mensaje)), ct);

    /// <summary>Fallo de entrenamiento del modelo: avisa a Gerente y Administrador. El error técnico queda solo en el log.</summary>
    public Task Handle(EntrenamientoModeloFallidoEvent e, CancellationToken ct) => AvisarRolesAsync(Gerencia,
        _ => Task.FromResult(new AvisoNuevo("EntrenamientoFallido", "Falló el entrenamiento del modelo",
            "El modelo anterior sigue activo. Revisa la pantalla Modelos.")), ct);

    /// <summary>Solicitud de ausencia (la pida el empleado o la registre el Administrador): avisa solo al Administrador.</summary>
    public Task Handle(AusenciaSolicitadaEvent e, CancellationToken ct) => AvisarRolesAsync(SoloAdministrador,
        _ => Task.FromResult(new AvisoNuevo("SolicitudAusencia", "Nueva solicitud de ausencia",
            $"{e.NombreEmpleado} pidió {e.Tipo.ToString().ToLowerInvariant()} del {Fecha(e.FechaDesde)} al {Fecha(e.FechaHasta)}. Revísala en Personal y Turnos.")), ct);

    /// <summary>
    /// Plato listo en cocina: avisa al mesero que lo registró, para que lo lleve a la mesa, y al Administrador
    /// para que lo vea en Mi atención.
    /// </summary>
    public async Task Handle(PlatoListoEvent e, CancellationToken ct)
    {
        var pidio = string.IsNullOrWhiteSpace(e.SolicitadoPor) ? string.Empty : $" · Pidió: {e.SolicitadoPor}";
        // Agrupable: si el mesero tiene el mismo plato sin leer, se suma uno a la cantidad en vez de duplicar el aviso.
        var aviso = new AvisoNuevo("PlatoListo", $"Plato listo: {e.PlatoNombre}", $"Mesa {e.MesaNumero}{pidio}. Ya puedes llevarlo.",
            AgruparSinLeer: true);

        // Scope propio, como en AvisarRolesAsync: un fallo aquí no toca el contexto del módulo que publicó.
        using var scope = _scopes.CreateScope();
        var consulta = scope.ServiceProvider.GetRequiredService<IConsultaNotificaciones>();
        var destinatarios = new List<DestinatarioNotificacion> { new(e.UsuarioId, Roles.Mesero) };
        destinatarios.AddRange(await consulta.UsuariosConRolesAsync(SoloAdministrador, ct));
        await scope.ServiceProvider.GetRequiredService<INotificacionService>().NotificarAsync(destinatarios, aviso, ct);
    }

    /// <summary>Pedido nuevo de una mesa: avisa a los usuarios de cocina.</summary>
    public Task Handle(PlatosRegistradosEvent e, CancellationToken ct) => AvisarRolesAsync([Roles.Cocina],
        _ => Task.FromResult(new AvisoNuevo("PedidoCocina", "Nuevo pedido en cocina",
            $"Mesa {e.MesaNumero} · {e.Lineas} {(e.Lineas == 1 ? "plato" : "platos")}.")), ct);

    private async Task AvisarRolesAsync(string[] roles, Func<IConsultaNotificaciones, Task<AvisoNuevo>> armar, CancellationToken ct)
    {
        // Scope propio: un fallo aquí no deja cambios a medias en el contexto del módulo que publicó.
        using var scope = _scopes.CreateScope();
        var consulta = scope.ServiceProvider.GetRequiredService<IConsultaNotificaciones>();
        var destinatarios = await consulta.UsuariosConRolesAsync(roles, ct);
        var aviso = await armar(consulta);
        await scope.ServiceProvider.GetRequiredService<INotificacionService>().NotificarAsync(destinatarios, aviso, ct);
    }

    private static string Numero(decimal valor) => valor.ToString("0.###", CultureInfo.InvariantCulture);

    private static string Fecha(DateOnly fecha) => fecha.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
}
