using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;

namespace GIRA.Application.Interfaces.Services.Personal;

public interface IMarcacionTurnoService
{
    Task<MarcacionTurnoDto?> ObtenerAbiertaAsync(Guid usuarioId, CancellationToken cancellationToken);
    /// <summary>Estado en vivo de los empleados activos: quién trabaja y desde cuándo (solo Administrador).</summary>
    Task<IReadOnlyList<EquipoEnVivoDto>> ListarEquipoEnVivoAsync(CancellationToken cancellationToken);
    Task<OperationResult<MarcacionTurnoDto>> MarcarEntradaAsync(Guid usuarioId, CancellationToken cancellationToken);
    Task<OperationResult<MarcacionTurnoDto>> MarcarSalidaAsync(
        Guid usuarioId, int minutosPausa, CancellationToken cancellationToken);
    /// <summary>
    /// Cierra solo los turnos que llevan más de 8 horas abiertos: la salida queda a las 8 horas y sin pausa.
    /// Devuelve cuántos cerró.
    /// </summary>
    Task<int> CerrarTurnosVencidosAsync(CancellationToken cancellationToken);
}
