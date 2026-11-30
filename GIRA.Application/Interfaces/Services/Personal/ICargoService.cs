using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;

namespace GIRA.Application.Interfaces.Services.Personal;

/// <summary>Consulta de los cargos fijos del personal (v1.7).</summary>
public interface ICargoService
{
    /// <summary>Lista los cargos que se pueden contratar (los que tienen tipo de cuenta), ordenados por nombre.</summary>
    Task<OperationResult<IReadOnlyList<CargoDto>>> ListarAsync(CancellationToken cancellationToken);
}
