using FluentValidation;
using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Exceptions.Personal;

namespace GIRA.Application.Services.Personal;

/// <summary>Implementación de <see cref="ICargoService"/>: valida, revisa la unicidad del nombre y guarda.</summary>
public class CargoService : ICargoService
{
    private const string NombreDuplicado = "Ya existe un cargo con ese nombre.";

    private readonly ICargoRepository _repositorio;
    private readonly IEmpleadoRepository _empleados;
    private readonly IValidator<CargoRequest> _validador;

    /// <summary>Crea el servicio con los repositorios de cargos y empleados y el validador de datos.</summary>
    public CargoService(ICargoRepository repositorio, IEmpleadoRepository empleados, IValidator<CargoRequest> validador)
    {
        _repositorio = repositorio;
        _empleados = empleados;
        _validador = validador;
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<CargoDto>>> ListarAsync(CancellationToken cancellationToken)
    {
        var cargos = await _repositorio.ListarAsync(cancellationToken);
        return OperationResult.Success<IReadOnlyList<CargoDto>>(cargos.Select(ToDto).ToList());
    }

    /// <inheritdoc />
    public async Task<OperationResult<CargoDto>> ObtenerAsync(Guid id, CancellationToken cancellationToken)
    {
        var cargo = await _repositorio.BuscarAsync(id, cancellationToken);
        return cargo is null
            ? OperationResult.Failure<CargoDto>(ErrorType.NotFound, "El cargo no existe.")
            : OperationResult.Success(ToDto(cargo));
    }

    /// <inheritdoc />
    public async Task<OperationResult<CargoDto>> CrearAsync(CargoRequest request, CancellationToken cancellationToken)
    {
        var validacion = await ValidarAsync(request, cancellationToken);
        if (validacion is not null)
        {
            return validacion;
        }

        var nombre = request.Nombre.Trim();
        if (await _repositorio.ExisteNombreAsync(nombre, null, cancellationToken))
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Conflict, NombreDuplicado);
        }

        var cargo = new Cargo();
        Copiar(request, cargo);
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
    public async Task<OperationResult<CargoDto>> ActualizarAsync(Guid id, CargoRequest request, CancellationToken cancellationToken)
    {
        var validacion = await ValidarAsync(request, cancellationToken);
        if (validacion is not null)
        {
            return validacion;
        }

        var cargo = await _repositorio.BuscarAsync(id, cancellationToken);
        if (cargo is null)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.NotFound, "El cargo no existe.");
        }

        var nombre = request.Nombre.Trim();
        if (await _repositorio.ExisteNombreAsync(nombre, id, cancellationToken))
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Conflict, NombreDuplicado);
        }

        var rolNuevo = Normalizar(request.RolCuenta);
        if ((rolNuevo != cargo.RolCuenta || request.Modo != cargo.Modo)
            && (await _empleados.ListarAsync(true, cancellationToken)).Any(e => e.CargoId == id))
        {
            // Las cuentas y los puestos de quienes ya tienen el cargo quedarían descuadrados.
            return OperationResult.Failure<CargoDto>(
                ErrorType.Conflict,
                "No se puede cambiar el tipo de cuenta ni la forma de calcular el personal de un cargo que tiene empleados activos.");
        }

        Copiar(request, cargo);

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

    private async Task<OperationResult<CargoDto>?> ValidarAsync(CargoRequest request, CancellationToken cancellationToken)
    {
        var resultado = await _validador.ValidateAsync(request, cancellationToken);
        if (resultado.IsValid)
        {
            return null;
        }

        var mensaje = string.Join(" ", resultado.Errors.Select(e => e.ErrorMessage));
        return OperationResult.Failure<CargoDto>(ErrorType.Validation, mensaje);
    }

    private static void Copiar(CargoRequest request, Cargo cargo)
    {
        cargo.Nombre = request.Nombre.Trim();
        cargo.Descripcion = Normalizar(request.Descripcion);
        cargo.RolCuenta = Normalizar(request.RolCuenta);
        cargo.Modo = request.Modo;
        cargo.CantidadPorTurno = request.CantidadPorTurno;
        cargo.MesasPorEmpleado = request.MesasPorEmpleado;
    }

    private static string? Normalizar(string? texto) =>
        string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

    /// <summary>Mapeo manual de la entidad al DTO.</summary>
    private static CargoDto ToDto(Cargo c) =>
        new(c.Id, c.Nombre, c.Descripcion, c.RolCuenta, c.Modo, c.CantidadPorTurno, c.MesasPorEmpleado);
}
