using FluentValidation;
using GIRA.Application.Common;
using GIRA.Application.Common.Personal;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Domain.Constants;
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
    private readonly IEmpleadoRepository _empleados;
    private readonly IMesaRepository _mesas;
    private readonly IZonaRepository _zonas;

    /// <summary>Crea el servicio con los cargos, el validador y lo necesario para contar cuánta gente hay en cada puesto.</summary>
    public CargoService(
        ICargoRepository repositorio,
        IValidator<CargoRequest> validador,
        IEmpleadoRepository empleados,
        IMesaRepository mesas,
        IZonaRepository zonas)
    {
        _repositorio = repositorio;
        _validador = validador;
        _empleados = empleados;
        _mesas = mesas;
        _zonas = zonas;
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
        if (await _repositorio.ExisteNombreAsync(nombre, null, cancellationToken))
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
    public async Task<OperationResult<CargoDto>> CambiarCantidadAsync(Guid id, CambiarCantidadCargoRequest request, CancellationToken cancellationToken)
    {
        if (request.Cantidad is < 1 or > 50)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Validation, "Indica entre 1 y 50 personas.");
        }

        var cargo = await _repositorio.BuscarAsync(id, cancellationToken);
        if (cargo is null)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.NotFound, "El cargo no existe.");
        }

        var porTurno = cargo.Modo == ModoPersonal.PorTurno;

        // Antes de guardar, se cuenta con las mismas reglas de Personal: ningún puesto puede quedar con más gente que espacio.
        // Para bajar la cantidad, primero hay que desactivar a las personas que sobran en ese puesto.
        var simulado = new Cargo
        {
            Id = cargo.Id,
            Modo = cargo.Modo,
            CantidadPorTurno = porTurno ? request.Cantidad : cargo.CantidadPorTurno,
            MesasPorEmpleado = porTurno ? cargo.MesasPorEmpleado : request.Cantidad,
        };
        var activos = await _empleados.ListarAsync(true, cancellationToken);
        var zonas = await ZonasConMesasAsync(cancellationToken);
        var sobrante = PlantillaPersonal.Puestos([simulado], activos, zonas).FirstOrDefault(p => p.Hay > p.Necesarios);
        if (sobrante is not null)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Conflict, await MensajeSobranteAsync(sobrante, cancellationToken));
        }

        // Solo cambia la cantidad que usa su modo de conteo.
        if (porTurno)
        {
            cargo.CantidadPorTurno = request.Cantidad;
        }
        else
        {
            cargo.MesasPorEmpleado = request.Cantidad;
        }

        await _repositorio.GuardarCambiosAsync(cancellationToken);
        return OperationResult.Success(ToDto(cargo));
    }

    /// <inheritdoc />
    public async Task<OperationResult<CargoDto>> CambiarNombreAsync(Guid id, CambiarNombreCargoRequest request, CancellationToken cancellationToken)
    {
        // Mismas reglas que el alta (CargoRequestValidator): obligatorio y hasta 100 caracteres.
        var nombre = request.Nombre?.Trim() ?? string.Empty;
        if (nombre.Length == 0)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Validation, "El nombre del cargo es obligatorio.");
        }

        if (nombre.Length > 100)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Validation, "El nombre no puede superar 100 caracteres.");
        }

        var cargo = await _repositorio.BuscarAsync(id, cancellationToken);
        if (cargo is null)
        {
            return OperationResult.Failure<CargoDto>(ErrorType.NotFound, "El cargo no existe.");
        }

        // Se excluye el propio cargo: guardar su mismo nombre no es un duplicado.
        if (await _repositorio.ExisteNombreAsync(nombre, cargo.Id, cancellationToken))
        {
            return OperationResult.Failure<CargoDto>(ErrorType.Conflict, NombreDuplicado);
        }

        cargo.Nombre = nombre;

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

    /// <summary>Mesas activas agrupadas por zona, con la forma que usa el conteo de Personal.</summary>
    private async Task<IReadOnlyList<ZonaMesas>> ZonasConMesasAsync(CancellationToken cancellationToken) =>
        (await _mesas.ListarActivasAsync(cancellationToken))
            .GroupBy(m => m.ZonaId)
            .Select(g => new ZonaMesas(g.Key, string.Empty, g.Count()))
            .ToList();

    /// <summary>Explica qué puesto no cabe con la nueva cantidad y cuántas personas hay que desactivar primero.</summary>
    private async Task<string> MensajeSobranteAsync(PuestoFaltante puesto, CancellationToken cancellationToken)
    {
        var turno = puesto.Turno == TurnoFijo.Manana ? "la mañana" : "la tarde";
        var lugar = puesto.ZonaId is { } zonaId
            ? $"{(await _zonas.ObtenerNombresAsync([zonaId], cancellationToken)).GetValueOrDefault(zonaId, "la zona")}, turno de {turno}"
            : $"el turno de {turno}";
        var sobran = puesto.Hay - puesto.Necesarios;
        return $"No se puede bajar: en {lugar} ya trabajan {puesto.Hay} y con esta cantidad solo caben {puesto.Necesarios}. " +
               $"Desactiva primero {sobran} {(sobran == 1 ? "persona" : "personas")} de ese puesto.";
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<CargoDto>>> ListarAsync(CancellationToken cancellationToken)
    {
        var cargos = await _repositorio.ListarAsync(cancellationToken);
        return OperationResult.Success<IReadOnlyList<CargoDto>>(cargos.Select(ToDto).ToList());
    }

    // Un cargo sin rol propio da al empleado el rol Empleado (ver EmpleadoService.RolDeCuenta).
    private static CargoDto ToDto(Cargo c) =>
        new(c.Id, c.Nombre, c.Descripcion, c.RolCuenta ?? Roles.Empleado, c.Modo, c.CantidadPorTurno, c.MesasPorEmpleado);
}
