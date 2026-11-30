using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Services.Personal;

namespace GIRA.Application.Services.Personal;

/// <summary>Implementación de <see cref="ICargoService"/>: los cargos son fijos y vienen sembrados.</summary>
public class CargoService : ICargoService
{
    private readonly ICargoRepository _repositorio;

    /// <summary>Crea el servicio con el repositorio de cargos.</summary>
    public CargoService(ICargoRepository repositorio)
    {
        _repositorio = repositorio;
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<CargoDto>>> ListarAsync(CancellationToken cancellationToken)
    {
        // Los cargos viejos sin tipo de cuenta no se pueden contratar: no se ofrecen.
        var cargos = (await _repositorio.ListarAsync(cancellationToken)).Where(c => c.RolCuenta is not null);
        return OperationResult.Success<IReadOnlyList<CargoDto>>(cargos
            .Select(c => new CargoDto(c.Id, c.Nombre, c.Descripcion, c.RolCuenta, c.Modo, c.CantidadPorTurno, c.MesasPorEmpleado))
            .ToList());
    }
}
