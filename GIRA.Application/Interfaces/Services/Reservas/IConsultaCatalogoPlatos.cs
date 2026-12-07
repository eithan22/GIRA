using GIRA.Application.DTOs.Reservas;

namespace GIRA.Application.Interfaces.Services.Reservas;

/// <summary>
/// Puerto de Reservas hacia el menú de Inventario: los platos activos que el mesero puede llevar a una mesa,
/// sin leer las entidades de Inventario.
/// </summary>
public interface IConsultaCatalogoPlatos
{
    /// <summary>Platos activos, por nombre.</summary>
    Task<IReadOnlyList<PlatoCatalogoDto>> ListarActivosAsync(CancellationToken cancellationToken);
}
