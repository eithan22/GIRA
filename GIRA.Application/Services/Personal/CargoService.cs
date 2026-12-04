using FluentValidation;
using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;
using GIRA.Domain.Exceptions.Personal;

namespace GIRA.Application.Services.Personal;

/// <summary>
/// Implementación de <see cref="ICargoService"/>: vienen cargos sembrados y el Administrador puede agregar más.
/// </summary>
public class CargoService : ICargoService
{
    private const string NombreDuplicado = "Ya existe un cargo con ese nombre.";

    private readonly ICargoRepository _repositorio;
    private readonly IValidator<CargoRequest> _validador;

    /// <summary>Crea el servicio con el repositorio de cargos y el validador de cargos nuevos.</summary>
    public CargoService(ICargoRepository repositorio, IValidator<CargoRequest> validador)
    {
        _repositorio = repositorio;
        _validador = validador;
    }

    /// <inheritdoc />
    public async Task<OperationResult<CargoDto>> CrearAsync(CargoRequest request, CancellationToken cancellationToken)
    {
        var validacion = await _validador.ValidateAsync(request, cancellationToken);
        if (!validacion.IsValid)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Validation, string.Join(" ", validacion.Errors.Select(e => e.ErrorMessage)));
        }

        var nombre = request.Nombre.Trim();
        if (await _repositorio.ExisteNombreAsync(nombre, cancellationToken))
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Conflict, NombreDuplicado);
        }

        var cargo = new Cargo
        {
            Nombre = nombre,
            Descripcion = string.IsNullOrWhiteSpace(request.Descripcion) ? null : request.Descripcion.Trim(),
            RolCuenta = request.RolCuenta,
            Modo = request.Modo,
            CantidadPorTurno = request.Modo == ModoPersonal.PorTurno ? request.CantidadPorTurno : 0,
            MesasPorEmpleado = request.Modo == ModoPersonal.PorMesas ? request.MesasPorEmpleado : 1,
        };
        _repositorio.Agregar(cargo);

        try
        {
            await _repositorio.GuardarCambiosAsync(cancellationToken);
        }
        catch (CargoNombreDuplicadoException)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Conflict, NombreDuplicado);
        }

        return OperationResult.Success(ToDto(cargo));
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<CargoDto>>> ListarAsync(CancellationToken cancellationToken)
    {
        // Los cargos viejos sin tipo de cuenta no se pueden contratar: no se ofrecen.
        var cargos = (await _repositorio.ListarAsync(cancellationToken)).Where(c => c.RolCuenta is not null);
        return OperationResult.Success<IReadOnlyList<CargoDto>>(cargos.Select(ToDto).ToList());
    }

    private static CargoDto ToDto(Cargo c) =>
        new(c.Id, c.Nombre, c.Descripcion, c.RolCuenta, c.Modo, c.CantidadPorTurno, c.MesasPorEmpleado);
}
