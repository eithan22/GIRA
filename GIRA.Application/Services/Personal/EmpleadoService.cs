using FluentValidation;
using GIRA.Application.Common;
using GIRA.Application.Common.Personal;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.DTOs.Seguridad.Usuarios;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Application.Interfaces.Services.Seguridad.Usuarios;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;
using GIRA.Domain.Exceptions.Personal;

namespace GIRA.Application.Services.Personal;

/// <summary>
/// Implementación de <see cref="IEmpleadoService"/> (SRS 5.4, v1.7): contratar crea el empleado con su horario fijo
/// y su cuenta de GIRA con el rol del cargo; la cuenta sigue al empleado al editarlo o desactivarlo.
/// </summary>
public class EmpleadoService : IEmpleadoService
{
    private const string CedulaDuplicada = "Ya existe un empleado con esa cédula.";
    private const string CargoInexistente = "El cargo indicado no existe.";
    private const string NoEncontrado = "El empleado no existe.";

    private readonly IEmpleadoRepository _empleados;
    private readonly ICargoRepository _cargos;
    private readonly IValidator<EmpleadoRequest> _validador;
    private readonly IMesaRepository _mesas;
    private readonly IZonaRepository _zonas;
    private readonly IUsuarioService _usuarios;

    /// <summary>Crea el servicio con los repositorios, la gestión de cuentas y el validador.</summary>
    public EmpleadoService(
        IEmpleadoRepository empleados,
        ICargoRepository cargos,
        IMesaRepository mesas,
        IZonaRepository zonas,
        IUsuarioService usuarios,
        IValidator<EmpleadoRequest> validador)
    {
        _empleados = empleados;
        _cargos = cargos;
        _mesas = mesas;
        _zonas = zonas;
        _usuarios = usuarios;
        _validador = validador;
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<EmpleadoDto>>> ListarAsync(bool soloActivos, CancellationToken cancellationToken)
    {
        var empleados = await _empleados.ListarAsync(soloActivos, cancellationToken);
        var conCuenta = await _usuarios.EmpleadosConCuentaAsync(cancellationToken);
        return OperationResult.Success<IReadOnlyList<EmpleadoDto>>(empleados.Select(e => ToDto(e) with { TieneCuenta = conCuenta.Contains(e.Id) }).ToList());
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<PuestoFaltanteDto>>> FaltantesAsync(CancellationToken cancellationToken)
    {
        var cargos = await _cargos.ListarAsync(cancellationToken);
        var zonas = await ZonasAsync(cancellationToken);
        var puestos = PlantillaPersonal.Puestos(cargos, await _empleados.ListarAsync(true, cancellationToken), zonas);
        var dtos = puestos.Select(p => new PuestoFaltanteDto(
            p.CargoId,
            cargos.First(c => c.Id == p.CargoId).Nombre,
            p.ZonaId,
            zonas.FirstOrDefault(z => z.Id == p.ZonaId)?.Nombre,
            p.Turno,
            p.Hay,
            p.Necesarios,
            p.Faltan)).ToList();
        return OperationResult.Success<IReadOnlyList<PuestoFaltanteDto>>(dtos);
    }

    /// <inheritdoc />
    public async Task<OperationResult<EmpleadoContratadoDto>> CrearAsync(EmpleadoRequest request, CancellationToken cancellationToken)
    {
        var validacion = await ValidarAsync(request, cancellationToken);
        if (validacion is not null)
        {
            return Fallo<EmpleadoContratadoDto>(validacion);
        }

        var cargo = await _cargos.BuscarAsync(request.CargoId, cancellationToken);
        if (cargo is null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Validation, CargoInexistente);
        }

        if (request.ConCuenta && cargo.RolCuenta is null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(
                ErrorType.Conflict,
                $"El cargo {cargo.Nombre} no tiene tipo de cuenta: contrátalo fuera de plataforma.");
        }

        if (!request.ConCuenta && cargo.RolCuenta is not null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(
                ErrorType.Validation,
                $"El cargo {cargo.Nombre} requiere cuenta de acceso: no se puede contratar fuera de plataforma.");
        }

        if (await _empleados.ExisteCedulaAsync(request.Cedula.Trim(), null, cancellationToken))
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Conflict, CedulaDuplicada);
        }

        // Horario elegido por el Gerente o el Administrador; si no eligió ninguno, el sistema lo pone donde más falta gente.
        var activos = await _empleados.ListarAsync(true, cancellationToken);
        var zonas = await ZonasAsync(cancellationToken);
        AsignacionHorario asignacion;
        if (request.Turno is null && request.DiaLibre is null && request.Grupo is null)
        {
            var automatica = PlantillaPersonal.Asignar(cargo, activos, zonas);
            if (automatica is null)
            {
                return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Conflict, CargoCompleto(cargo));
            }

            asignacion = automatica;
        }
        else
        {
            var elegido = HorarioElegido(cargo, request, activos, zonas);
            if (elegido.IsFailure)
            {
                return OperationResult.Failure<EmpleadoContratadoDto>(elegido.Type!.Value, elegido.Error!);
            }

            asignacion = elegido.Value!;
        }

        var empleado = new Empleado { Activo = true, HorasMaximasSemana = PlantillaPersonal.HorasMaximasSemana };
        Copiar(request, empleado);
        AplicarHorario(empleado, asignacion);
        _empleados.Agregar(empleado);
        var guardado = await GuardarAsync(empleado, cancellationToken);
        if (guardado.IsFailure)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(guardado.Type!.Value, guardado.Error!);
        }

        if (!request.ConCuenta)
        {
            // Contrato fuera de plataforma: no hay usuario ni contraseña temporal; el empleado queda sin acceso a GIRA.
            return OperationResult.Success(new EmpleadoContratadoDto(ToDto(empleado), null));
        }

        var cuenta = await CrearCuentaAsync(empleado, cargo.RolCuenta, cancellationToken);
        if (cuenta.IsFailure)
        {
            await DeshacerAsync(empleado, cancellationToken);
            return OperationResult.Failure<EmpleadoContratadoDto>(cuenta.Type!.Value, cuenta.Error!);
        }

        return OperationResult.Success(new EmpleadoContratadoDto(ToDto(empleado), cuenta.Value));
    }

    /// <inheritdoc />
    public async Task<OperationResult<EmpleadoContratadoDto>> DarAccesoAsync(Guid id, CancellationToken cancellationToken)
    {
        var empleado = await _empleados.BuscarAsync(id, cancellationToken);
        if (empleado is null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.NotFound, NoEncontrado);
        }

        if (!empleado.Activo)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Conflict, "El empleado está inactivo: actívalo primero en Personal.");
        }

        if (string.IsNullOrWhiteSpace(empleado.Email))
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Validation, "El empleado no tiene correo: agrégalo en su ficha antes de dar acceso.");
        }

        var cargo = await _cargos.BuscarAsync(empleado.CargoId, cancellationToken);
        if (cargo is null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Validation, CargoInexistente);
        }

        if (cargo.RolCuenta is null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(
                ErrorType.Conflict,
                $"El cargo {cargo.Nombre} no tiene tipo de cuenta: este empleado no entra a GIRA.");
        }

        if (await _usuarios.BuscarPorEmpleadoAsync(id, cancellationToken) is not null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Conflict, "Este empleado ya tiene cuenta de GIRA.");
        }

        // A diferencia de contratar, el empleado ya existe: si la cuenta falla no se borra nada, solo no se crea.
        var cuenta = await CrearCuentaAsync(empleado, cargo.RolCuenta, cancellationToken);
        if (cuenta.IsFailure)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(cuenta.Type!.Value, cuenta.Error!);
        }

        return OperationResult.Success(new EmpleadoContratadoDto(ToDto(empleado) with { TieneCuenta = true }, cuenta.Value));
    }

    /// <inheritdoc />
    public async Task<OperationResult<EmpleadoDto>> ActualizarAsync(Guid id, EmpleadoRequest request, CancellationToken cancellationToken)
    {
        // Editar nunca crea cuenta: el correo solo es obligatorio si el empleado ya tiene una.
        var tieneCuenta = await _usuarios.BuscarPorEmpleadoAsync(id, cancellationToken) is not null;
        var validacion = await ValidarAsync(request with { ConCuenta = tieneCuenta }, cancellationToken);
        if (validacion is not null)
        {
            return Fallo<EmpleadoDto>(validacion);
        }

        var empleado = await _empleados.BuscarAsync(id, cancellationToken);
        if (empleado is null)
        {
            return OperationResult.Failure<EmpleadoDto>(ErrorType.NotFound, NoEncontrado);
        }

        var cargo = await _cargos.BuscarAsync(request.CargoId, cancellationToken);
        if (cargo is null)
        {
            return OperationResult.Failure<EmpleadoDto>(ErrorType.Validation, CargoInexistente);
        }

        if (await _empleados.ExisteCedulaAsync(request.Cedula.Trim(), id, cancellationToken))
        {
            return OperationResult.Failure<EmpleadoDto>(ErrorType.Conflict, CedulaDuplicada);
        }

        var cambioCargo = request.CargoId != empleado.CargoId;
        AsignacionHorario? horario;
        if (cambioCargo)
        {
            // Nuevo cargo: se le busca un puesto libre en ese cargo, igual que al contratar.
            // Con cuenta solo puede pasar a cargos con tipo de cuenta; sin cuenta, solo a cargos sin tipo de cuenta.
            if (tieneCuenta && cargo.RolCuenta is null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Conflict, $"El cargo {cargo.Nombre} no tiene tipo de cuenta: un empleado con cuenta no puede pasar a él.");
            }

            if (!tieneCuenta && cargo.RolCuenta is not null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Validation, $"El cargo {cargo.Nombre} requiere cuenta de acceso: este empleado no tiene cuenta.");
            }

            var otros = (await _empleados.ListarAsync(true, cancellationToken)).Where(e => e.Id != id).ToList();
            horario = PlantillaPersonal.Asignar(cargo, otros, await ZonasAsync(cancellationToken));
            if (horario is null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Conflict, CargoCompleto(cargo));
            }
        }
        else if (request is { Turno: not null, Grupo: not null })
        {
            if (cargo.Modo == ModoPersonal.PorMesas && request.ZonaId is null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Validation, "Elige la zona: este cargo se reparte por mesas.");
            }

            var zonasEdicion = await ZonasAsync(cancellationToken);
            var errorZona = ErrorZona(request.ZonaId, zonasEdicion);
            if (errorZona is not null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Validation, errorZona);
            }

            // La zona del empleado se guarda en cualquier cargo; en los cargos por turno solo es una etiqueta.
            var zonaEdicion = request.ZonaId;
            // Al editar, el día libre se queda como estaba salvo que se mande uno nuevo.
            var diaLibre = PlantillaPersonal.DiaLibreFijo;
            horario = new AsignacionHorario(zonaEdicion, request.Turno.Value, diaLibre, request.Grupo.Value);
        }
        else
        {
            horario = null;
        }

        Copiar(request, empleado);
        if (horario is not null)
        {
            AplicarHorario(empleado, horario);
        }

        // La cuenta va primero: si el correo ya lo usa otra cuenta, falla antes de guardar nada.
        // Ojo: UsuarioService guarda con el mismo contexto, así que al tener éxito también guarda los cambios del empleado.
        var cuenta = empleado.Activo ? await _usuarios.BuscarPorEmpleadoAsync(id, cancellationToken) : null;
        if (cuenta is not null)
        {
            var datos = await _usuarios.ActualizarAsync(
                cuenta.Id,
                new ActualizarUsuarioRequest(empleado.Email!, $"{empleado.Nombre} {empleado.Apellido}", id),
                cancellationToken);
            if (datos.IsFailure)
            {
                return OperationResult.Failure<EmpleadoDto>(datos.Type!.Value, $"No se pudo actualizar la cuenta de GIRA: {datos.Error}");
            }

            if (cambioCargo)
            {
                var roles = await _usuarios.AsignarRolesAsync(cuenta.Id, new AsignarRolesRequest([cargo.RolCuenta!]), cancellationToken);
                if (roles.IsFailure)
                {
                    return OperationResult.Failure<EmpleadoDto>(roles.Type!.Value, $"No se pudo cambiar el rol de la cuenta: {roles.Error}");
                }
            }
        }

        return await GuardarAsync(empleado, cancellationToken);
    }

    /// <inheritdoc />
    public async Task<OperationResult<EmpleadoDto>> CambiarEstadoAsync(Guid id, bool activo, CancellationToken cancellationToken)
    {
        var empleado = await _empleados.BuscarAsync(id, cancellationToken);
        if (empleado is null)
        {
            return OperationResult.Failure<EmpleadoDto>(ErrorType.NotFound, NoEncontrado);
        }

        // Reactivar cuenta como una persona más en su puesto: si ya está completo, no se puede.
        if (activo && !empleado.Activo)
        {
            var errorPuesto = await ErrorSiNoCabeAlActivarAsync(empleado, cancellationToken);
            if (errorPuesto is not null)
            {
                return errorPuesto;
            }
        }

        empleado.Activo = activo;
        var resultado = await GuardarAsync(empleado, cancellationToken);
        return resultado.IsSuccess ? await SincronizarCuentaAsync(id, activo, cancellationToken) ?? resultado : resultado;
    }

    /// <summary>
    /// Si al activar al empleado su puesto (cargo, zona y turno) queda con más personas de las necesarias, devuelve el error
    /// con el consejo de qué hacer. Si cabe, devuelve null. No modifica al empleado: usa una copia activa para contar.
    /// </summary>
    private async Task<OperationResult<EmpleadoDto>?> ErrorSiNoCabeAlActivarAsync(Empleado empleado, CancellationToken cancellationToken)
    {
        var cargo = await _cargos.BuscarAsync(empleado.CargoId, cancellationToken);
        if (cargo is null)
        {
            return null;
        }

        var otros = (await _empleados.ListarAsync(true, cancellationToken)).Where(e => e.Id != empleado.Id);
        var copia = new Empleado { Id = empleado.Id, CargoId = empleado.CargoId, ZonaId = empleado.ZonaId, Turno = empleado.Turno, Activo = true };
        var zonas = await ZonasAsync(cancellationToken);
        var porMesas = cargo.Modo == ModoPersonal.PorMesas;
        var zonaPuesto = porMesas ? empleado.ZonaId : null;
        var puesto = PlantillaPersonal.Puestos([cargo], otros.Append(copia).ToList(), zonas)
            .FirstOrDefault(p => p.ZonaId == zonaPuesto && p.Turno == empleado.Turno);
        if (puesto is null || puesto.Hay <= puesto.Necesarios)
        {
            return null;
        }

        var turno = empleado.Turno == TurnoFijo.Manana ? "mañana" : "tarde";
        var lugar = porMesas
            ? $"{zonas.FirstOrDefault(z => z.Id == zonaPuesto)?.Nombre ?? "la zona"}, {turno}"
            : $"el turno de {turno}";
        var consejo = porMesas
            ? $"Desactiva a otra persona o baja las mesas por persona de {cargo.Nombre} en Cargos."
            : $"Desactiva a otra persona o sube la cantidad de {cargo.Nombre} en Cargos.";
        return OperationResult.Failure<EmpleadoDto>(
            ErrorType.Conflict,
            $"Ya hay {puesto.Hay - 1} de {puesto.Necesarios} en {lugar}. {consejo}");
    }

    /// <inheritdoc />
    public async Task<OperationResult<MiHorarioDto>> MiHorarioAsync(Guid empleadoId, CancellationToken cancellationToken)
    {
        var empleado = await _empleados.BuscarAsync(empleadoId, cancellationToken);
        if (empleado is null)
        {
            return OperationResult.Failure<MiHorarioDto>(ErrorType.NotFound, NoEncontrado);
        }

        var zona = empleado.ZonaId is { } zonaId
            ? (await _zonas.ObtenerNombresAsync([zonaId], cancellationToken)).GetValueOrDefault(zonaId)
            : null;
        return OperationResult.Success(new MiHorarioDto(zona, empleado.Turno, empleado.DiaLibre, empleado.Grupo));
    }

    /// <inheritdoc />
    public async Task<Guid?> ZonaAsignadaAsync(Guid empleadoId, CancellationToken cancellationToken) =>
        (await _empleados.BuscarAsync(empleadoId, cancellationToken))?.ZonaId;

    /// <summary>Activa o bloquea la cuenta del empleado; devuelve el error si no se pudo, o null si salió bien o no tiene cuenta.</summary>
    private async Task<OperationResult<EmpleadoDto>?> SincronizarCuentaAsync(Guid empleadoId, bool activo, CancellationToken cancellationToken)
    {
        var cuenta = await _usuarios.BuscarPorEmpleadoAsync(empleadoId, cancellationToken);
        if (cuenta is null)
        {
            return null;
        }

        var resultado = await _usuarios.CambiarEstadoAsync(cuenta.Id, activo, cancellationToken);
        return resultado.IsSuccess
            ? null
            : OperationResult.Failure<EmpleadoDto>(resultado.Type!.Value, $"El empleado cambió de estado, pero su cuenta no: {resultado.Error}");
    }

    private async Task<IReadOnlyList<ZonaMesas>> ZonasAsync(CancellationToken cancellationToken)
    {
        // Solo cuentan las mesas activas de zonas activas.
        var porZona = (await _mesas.ListarActivasAsync(cancellationToken)).GroupBy(m => m.ZonaId).ToList();
        var nombres = await _zonas.ObtenerNombresAsync(porZona.Select(g => g.Key).ToList(), cancellationToken);
        return porZona
            .Select(g => new ZonaMesas(g.Key, nombres.GetValueOrDefault(g.Key, "Zona"), g.Count()))
            .OrderBy(z => z.Nombre)
            .ToList();
    }

    private async Task DeshacerAsync(Empleado empleado, CancellationToken cancellationToken)
    {
        empleado.IsDeleted = true;
        await _empleados.GuardarCambiosAsync(cancellationToken);
    }

    /// <summary>
    /// Crea la cuenta de GIRA del empleado con el rol del cargo y devuelve la contraseña temporal. Si el rol no se puede dar,
    /// la cuenta ya creada se desactiva para que no pueda entrar. No toca al empleado: quien llama decide si lo deshace.
    /// </summary>
    private async Task<OperationResult<string>> CrearCuentaAsync(Empleado empleado, string? rolCuenta, CancellationToken cancellationToken)
    {
        // shortcut: sin transacción entre módulos; si algún día hay una unidad de trabajo compartida, usarla aquí.
        var cuenta = await _usuarios.CrearAsync(
            new CrearUsuarioRequest(empleado.Email!, $"{empleado.Nombre} {empleado.Apellido}", empleado.Id),
            cancellationToken);
        if (cuenta.IsFailure)
        {
            return OperationResult.Failure<string>(cuenta.Type!.Value, $"No se pudo crear la cuenta de GIRA: {cuenta.Error}");
        }

        var roles = await _usuarios.AsignarRolesAsync(cuenta.Value!.Usuario.Id, new AsignarRolesRequest([rolCuenta!]), cancellationToken);
        if (roles.IsFailure)
        {
            await _usuarios.CambiarEstadoAsync(cuenta.Value.Usuario.Id, false, cancellationToken);
            return OperationResult.Failure<string>(roles.Type!.Value, $"No se pudo dar el rol a la cuenta: {roles.Error}");
        }

        return OperationResult.Success(cuenta.Value.PasswordTemporal);
    }

    /// <summary>
    /// Valida el horario que eligió el Gerente o el Administrador al contratar: turno, día libre de domingo a viernes y grupo
    /// (y zona, si el cargo se reparte por mesas). El puesto elegido debe existir y todavía tener hueco (RN-PER-13).
    /// </summary>
    private static OperationResult<AsignacionHorario> HorarioElegido(
        Cargo cargo,
        EmpleadoRequest request,
        IReadOnlyCollection<Empleado> activos,
        IReadOnlyCollection<ZonaMesas> zonas)
    {
        if (request.Turno is null || request.Grupo is null)
        {
            return OperationResult.Failure<AsignacionHorario>(ErrorType.Validation, "Elige turno y grupo del sábado, o deja que el sistema lo asigne.");
        }

        var porMesas = cargo.Modo == ModoPersonal.PorMesas;
        if (porMesas && request.ZonaId is null)
        {
            return OperationResult.Failure<AsignacionHorario>(ErrorType.Validation, "Elige la zona: este cargo se reparte por mesas.");
        }

        var errorZona = ErrorZona(request.ZonaId, zonas);
        if (errorZona is not null)
        {
            return OperationResult.Failure<AsignacionHorario>(ErrorType.Validation, errorZona);
        }

        // Cargos por mesas: el puesto es de la zona elegida. Cargos por turno: el puesto no tiene zona, pero el empleado
        // puede llevar una zona como etiqueta (p. ej. Terraza) sin que cambie el conteo.
        var zonaPuesto = porMesas ? request.ZonaId : null;
        var puesto = PlantillaPersonal.Puestos([cargo], activos, zonas).FirstOrDefault(p => p.ZonaId == zonaPuesto && p.Turno == request.Turno);
        if (puesto is null)
        {
            return OperationResult.Failure<AsignacionHorario>(ErrorType.Validation, "Ese turno no existe para este cargo en la zona elegida.");
        }

        if (puesto.Faltan == 0)
        {
            return OperationResult.Failure<AsignacionHorario>(ErrorType.Conflict, $"Ese puesto ya está completo: no hace falta otro {cargo.Nombre.ToLowerInvariant()} en ese turno.");
        }

        // El día libre es domingo para todo el personal.
        var diaLibre = PlantillaPersonal.DiaLibreFijo;
        return OperationResult.Success(new AsignacionHorario(request.ZonaId, request.Turno.Value, diaLibre, request.Grupo.Value));
    }

    /// <summary>Si se eligió zona, debe ser una zona con mesas activas (las que lista Reservas). Devuelve el error o null si está bien.</summary>
    private static string? ErrorZona(Guid? zonaId, IReadOnlyCollection<ZonaMesas> zonas) =>
        zonaId is { } id && zonas.All(z => z.Id != id)
            ? "La zona elegida no existe o no tiene mesas activas."
            : null;

    private static string CargoCompleto(Cargo cargo) =>
        $"No hace falta ningún {cargo.Nombre.ToLowerInvariant()} más: ya están todos los que se necesitan para cubrir los turnos.";

    private static void AplicarHorario(Empleado empleado, AsignacionHorario horario)
    {
        empleado.ZonaId = horario.ZonaId;
        empleado.Turno = horario.Turno;
        empleado.DiaLibre = horario.DiaLibre;
        empleado.Grupo = horario.Grupo;
    }

    private async Task<string?> ValidarAsync(EmpleadoRequest request, CancellationToken cancellationToken)
    {
        var resultado = await _validador.ValidateAsync(request, cancellationToken);
        return resultado.IsValid ? null : string.Join(" ", resultado.Errors.Select(e => e.ErrorMessage));
    }

    private static OperationResult<T> Fallo<T>(string mensaje) => OperationResult.Failure<T>(ErrorType.Validation, mensaje);

    private async Task<OperationResult<EmpleadoDto>> GuardarAsync(Empleado empleado, CancellationToken cancellationToken)
    {
        try
        {
            await _empleados.GuardarCambiosAsync(cancellationToken);
        }
        catch (EmpleadoCedulaDuplicadaException)
        {
            return OperationResult.Failure<EmpleadoDto>(ErrorType.Conflict, CedulaDuplicada);
        }

        return OperationResult.Success(ToDto(empleado));
    }

    private static void Copiar(EmpleadoRequest request, Empleado empleado)
    {
        empleado.Nombre = request.Nombre.Trim();
        empleado.Apellido = request.Apellido.Trim();
        empleado.Cedula = request.Cedula.Trim();
        empleado.Telefono = request.Telefono?.Trim();
        empleado.Email = request.Email?.Trim();
        empleado.CargoId = request.CargoId;
        empleado.FechaIngreso = request.FechaIngreso;
        empleado.Sueldo = request.Sueldo;
        empleado.Contactos = request.Contactos
            .Select(c => new ContactoEmergencia { Nombre = c.Nombre.Trim(), Parentesco = c.Parentesco.Trim(), Telefono = c.Telefono.Trim() })
            .ToList();
    }

    /// <summary>Mapeo manual de la entidad al DTO.</summary>
    private static EmpleadoDto ToDto(Empleado e) =>
        new(e.Id, e.Nombre, e.Apellido, e.Cedula, e.Telefono, e.Email, e.CargoId, e.FechaIngreso, e.HorasMaximasSemana, e.Activo,
            e.Sueldo, e.Contactos.Select(c => new ContactoEmergenciaDto(c.Nombre, c.Parentesco, c.Telefono)).ToList(),
            e.ZonaId, e.Turno, e.DiaLibre, e.Grupo);
}
