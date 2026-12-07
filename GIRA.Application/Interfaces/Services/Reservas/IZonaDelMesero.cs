namespace GIRA.Application.Interfaces.Services.Reservas;

/// <summary>
/// Zona de salón asignada al usuario que atiende (su empleado → zona del cargo). Mi atención la usa para que el
/// mesero solo vea y atienda las mesas de su área.
/// </summary>
public interface IZonaDelMesero
{
    /// <summary>Id de la zona del mesero, o null si su usuario no tiene empleado o el empleado no tiene zona (ve todas las mesas).</summary>
    Task<Guid?> ObtenerAsync(Guid usuarioId, CancellationToken cancellationToken);
}
