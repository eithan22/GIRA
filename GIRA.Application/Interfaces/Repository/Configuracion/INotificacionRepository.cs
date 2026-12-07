using GIRA.Domain.Entities.Configuracion;

namespace GIRA.Application.Interfaces.Repository.Configuracion;

/// <summary>Acceso a las notificaciones in-app (tabla <c>configuracion.Notificacion</c>).</summary>
public interface INotificacionRepository
{
    /// <summary>Agrega notificaciones nuevas (se guardan con <see cref="GuardarCambiosAsync"/>).</summary>
    void Agregar(IEnumerable<Notificacion> notificaciones);

    /// <summary>
    /// Las <paramref name="cantidad"/> más recientes del usuario, sin seguimiento de cambios. Con <paramref name="leidas"/>
    /// filtra por leídas (true) o no leídas (false); null trae todas.
    /// </summary>
    Task<IReadOnlyList<Notificacion>> ListarDelUsuarioAsync(Guid usuarioId, bool? leidas, int cantidad, CancellationToken cancellationToken);

    /// <summary>Cuántas no leídas tiene el usuario.</summary>
    Task<int> ContarNoLeidasAsync(Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>Notificación del usuario por id, con seguimiento de cambios; null si no existe o es de otro usuario.</summary>
    Task<Notificacion?> BuscarDelUsuarioAsync(Guid id, Guid usuarioId, CancellationToken cancellationToken);

    /// <summary>
    /// Aviso sin leer del usuario con el mismo tipo, título y mensaje, con seguimiento de cambios; null si no hay.
    /// Sirve para juntar avisos iguales (<see cref="Domain.Entities.Configuracion.Notificacion.Cantidad"/>).
    /// </summary>
    Task<Notificacion?> BuscarSinLeerIgualAsync(Guid usuarioId, string tipo, string titulo, string mensaje, CancellationToken cancellationToken);

    /// <summary>Notificaciones de cualquier usuario que nacen de <paramref name="referenciaId"/>, con seguimiento de cambios.</summary>
    Task<IReadOnlyList<Notificacion>> ListarPorReferenciaAsync(Guid referenciaId, CancellationToken cancellationToken);

    /// <summary>Guarda los cambios pendientes.</summary>
    Task GuardarCambiosAsync(CancellationToken cancellationToken);
}
