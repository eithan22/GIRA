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

    /// <summary>
    /// Cambia cuántas personas (por turno) o mesas por persona (por mesas) necesita un cargo. Falla si no existe o si la
    /// cantidad no está entre 1 y 50. No toca el tipo de cuenta ni el modo, así que no afecta a los empleados contratados.
    /// </summary>
    Task<OperationResult<CargoDto>> CambiarCantidadAsync(Guid id, CambiarCantidadCargoRequest request, CancellationToken cancellationToken);

    /// <summary>
    /// Cambia el nombre de un cargo. Falla si no existe, si el nombre está vacío o pasa de 100 caracteres, o si otro cargo
    /// ya usa ese nombre. No toca el tipo de cuenta ni la cantidad, así que los empleados contratados no se ven afectados.
    /// </summary>
    Task<OperationResult<CargoDto>> CambiarNombreAsync(Guid id, CambiarNombreCargoRequest request, CancellationToken cancellationToken);
}
