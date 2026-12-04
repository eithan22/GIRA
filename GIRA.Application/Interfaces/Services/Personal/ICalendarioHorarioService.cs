using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;

namespace GIRA.Application.Interfaces.Services.Personal;

/// <summary>Calendario de horario de un empleado: en qué días trabaja, libra o el restaurante está cerrado (v1.7).</summary>
public interface ICalendarioHorarioService
{
    /// <summary>Devuelve el estado de cada día entre <paramref name="desde"/> y <paramref name="hasta"/>, ambos incluidos.</summary>
    Task<OperationResult<IReadOnlyList<DiaCalendarioDto>>> ObtenerAsync(Guid empleadoId, DateOnly desde, DateOnly hasta, CancellationToken cancellationToken);
}
