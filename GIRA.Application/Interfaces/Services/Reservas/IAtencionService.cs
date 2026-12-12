using GIRA.Application.Common;
using GIRA.Application.DTOs.Reservas;

namespace GIRA.Application.Interfaces.Services.Reservas;

/// <summary>
/// Mi atención: el mesero registra los platos que lleva a cada mesa, por separado o todos a la vez, y los
/// confirma como servidos cuando se entregan. Al confirmar se descuenta el inventario según la receta.
/// </summary>
public interface IAtencionService
{
    /// <summary>Mesas activas a las que puede llevar platos el usuario: si tiene zona asignada, solo las de esa zona.</summary>
    Task<OperationResult<IReadOnlyList<MesaAtencionDto>>> ListarMesasAsync(Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>Registra uno o varios platos como pendientes para una mesa (hoy).</summary>
    Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> RegistrarAsync(RegistrarPedidosRequest request, Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>Platos pendientes del usuario hoy, opcionalmente de una mesa.</summary>
    Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> PendientesAsync(Guid usuarioId, Guid? mesaId, CancellationToken cancellationToken);

    /// <summary>Confirma un plato como servido (404 si no es del usuario; 409 si ya no está pendiente).</summary>
    Task<OperationResult<PedidoPlatoDto>> ServirAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>Confirma como servidos todos los platos pendientes del usuario en una mesa, de una vez.</summary>
    Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> ServirMesaAsync(Guid mesaId, Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>Quita un plato pendiente antes de servirlo (404 si no es del usuario; 409 si ya no está pendiente).</summary>
    Task<OperationResult<PedidoPlatoDto>> AnularAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>
    /// Cocina cancela un plato pendiente (todavía no marcado listo), de cualquier mesero. Queda registrado quién lo canceló.
    /// </summary>
    Task<OperationResult<PedidoPlatoDto>> CancelarComoCocinaAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>Historial de atención. Con <paramref name="verTodos"/> false, solo lo del usuario.</summary>
    Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> HistorialAsync(ListarAtencionRequest request, Guid usuarioId, bool verTodos, CancellationToken cancellationToken);

    /// <summary>Platos de hoy que cocina aún no marcó como listos, de todos los meseros.</summary>
    Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> ListarCocinaAsync(CancellationToken cancellationToken);

    /// <summary>Cocina marca un plato como listo: sale de su pantalla y avisa al mesero (404 si no existe; 409 si ya estaba listo o no está pendiente).</summary>
    Task<OperationResult<PedidoPlatoDto>> MarcarListoAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken);
}
