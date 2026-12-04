using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;

namespace GIRA.Application.Interfaces.Services.Personal;

/// <summary>Cargos del personal (v1.7): los sembrados y los que agrega el Administrador.</summary>
public interface ICargoService
{
    /// <summary>Lista los cargos que se pueden contratar (los que tienen tipo de cuenta), ordenados por nombre.</summary>
    Task<OperationResult<IReadOnlyList<CargoDto>>> ListarAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Agrega un cargo nuevo. Falla si el nombre ya existe, si el tipo de cuenta no es válido o si la cantidad está fuera de rango.
    /// </summary>
    Task<OperationResult<CargoDto>> CrearAsync(CargoRequest request, CancellationToken cancellationToken);
}
