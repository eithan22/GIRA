using GIRA.Domain.Entities.Reservas;

namespace GIRA.Application.Interfaces.Repository.Reservas;

/// <summary>Platos llevados a las mesas (Mi atención). No guarda hasta llamar a <see cref="GuardarCambiosAsync"/>.</summary>
public interface IPedidoPlatoRepository
{
    /// <summary>Deja los platos en seguimiento para insertarlos.</summary>
    void Agregar(IEnumerable<PedidoPlato> pedidos);

    /// <summary>Busca una línea por su id, o null si no existe.</summary>
    Task<PedidoPlato?> BuscarPorIdAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>Líneas pendientes de un mesero en una fecha, opcionalmente de una sola mesa.</summary>
    Task<IReadOnlyList<PedidoPlato>> ListarPendientesAsync(Guid usuarioId, DateOnly fecha, Guid? mesaId, CancellationToken cancellationToken);

    /// <summary>Platos de una fecha que cocina aún no marcó como listos (Pendiente y sin FechaListo), en orden de registro.</summary>
    Task<IReadOnlyList<PedidoPlato>> ListarParaCocinaAsync(DateOnly fecha, CancellationToken cancellationToken);

    /// <summary>Historial en un rango de fechas (todas las líneas, incluidas las anuladas), con filtros opcionales.</summary>
    Task<IReadOnlyList<PedidoPlato>> ListarHistorialAsync(DateOnly desde, DateOnly hasta, Guid? usuarioId, Guid? mesaId, int limite, CancellationToken cancellationToken);

    /// <summary>Nombre completo de cada usuario pedido (quien atendió o quien canceló). Los ids que no existen no vienen en el resultado.</summary>
    Task<IReadOnlyDictionary<Guid, string>> ObtenerNombresUsuariosAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken);

    /// <summary>Guarda los cambios pendientes.</summary>
    Task GuardarCambiosAsync(CancellationToken cancellationToken);
}
