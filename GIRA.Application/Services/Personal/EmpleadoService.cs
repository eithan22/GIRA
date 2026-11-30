using FluentValidation;
using GIRA.Application.Common;
using GIRA.Application.Common.Personal;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.DTOs.Seguridad.Usuarios;
using GIRA.Application.Events.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Application.Interfaces.Services.Seguridad.Usuarios;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;
using GIRA.Domain.Exceptions.Personal;

namespace GIRA.Application.Services.Personal;

/// <summary>
/// Implementación de <see cref="IEmpleadoService"/> (SRS 5.4, v1.7): contratar crea el empleado, su horario fijo
/// (como Disponibilidad) y su cuenta de GIRA con el rol del cargo; la cuenta sigue al empleado al editarlo o desactivarlo.
/// </summary>
public class EmpleadoService : IEmpleadoService
{
    private const string CedulaDuplicada = "Ya existe un empleado con esa cédula.";
    private const string CargoInexistente = "El cargo indicado no existe.";
    private const string NoEncontrado = "El empleado no existe.";

    private readonly IEmpleadoRepository _empleados;
    private readonly ICargoRepository _cargos;
    private readonly IValidator<EmpleadoRequest> _validador;
    private readonly ITurnoRepository _turnos;
    private readonly IDisponibilidadRepository _disponibilidad;
    private readonly IMesaRepository _mesas;
    private readonly IZonaRepository _zonas;
    private readonly IUsuarioService _usuarios;
    private readonly IPublicadorEventosSeguro _publicador;
    private readonly TimeProvider _reloj;

    /// <summary>Crea el servicio con los repositorios, la gestión de cuentas, el validador, el publicador de eventos y el reloj.</summary>
    public EmpleadoService(
        IEmpleadoRepository empleados,
        ICargoRepository cargos,
        ITurnoRepository turnos,
        IDisponibilidadRepository disponibilidad,
        IMesaRepository mesas,
        IZonaRepository zonas,
        IUsuarioService usuarios,
        IPublicadorEventosSeguro publicador,
        IValidator<EmpleadoRequest> validador,
        TimeProvider reloj)
    {
        _empleados = empleados;
        _cargos = cargos;
        _turnos = turnos;
        _disponibilidad = disponibilidad;
        _mesas = mesas;
        _zonas = zonas;
        _usuarios = usuarios;
        _publicador = publicador;
        _validador = validador;
        _reloj = reloj;
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<EmpleadoDto>>> ListarAsync(bool soloActivos, CancellationToken cancellationToken)
    {
        var empleados = await _empleados.ListarAsync(soloActivos, cancellationToken);
        return OperationResult.Success<IReadOnlyList<EmpleadoDto>>(empleados.Select(ToDto).ToList());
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

        if (cargo.RolCuenta is null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(
                ErrorType.Conflict,
                $"El cargo {cargo.Nombre} no tiene tipo de cuenta. Un Administrador debe indicarlo en Cargos antes de contratar.");
        }

        if (await _empleados.ExisteCedulaAsync(request.Cedula.Trim(), null, cancellationToken))
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Conflict, CedulaDuplicada);
        }

        // El sistema pone zona, turno y descanso donde más falta gente; si no falta nadie, no se contrata.
        var asignacion = PlantillaPersonal.Asignar(cargo, await _empleados.ListarAsync(true, cancellationToken), await ZonasAsync(cancellationToken));
        if (asignacion is null)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(ErrorType.Conflict, CargoCompleto(cargo));
        }

        var empleado = new Empleado { Activo = true, HorasMaximasSemana = PlantillaPersonal.HorasMaximasSemana };
        Copiar(request, empleado);
        AplicarHorario(empleado, asignacion);
        _empleados.Agregar(empleado);

        // El horario se guarda como Disponibilidad para que el planificador de turnos lo respete (RN-PER-01).
        var bloques = CrearDisponibilidad(empleado);
        var guardado = await GuardarAsync(empleado, cancellationToken);
        if (guardado.IsFailure)
        {
            return OperationResult.Failure<EmpleadoContratadoDto>(guardado.Type!.Value, guardado.Error!);
        }

        // shortcut: sin transacción entre módulos; si la cuenta falla se borra (lógicamente) el empleado recién creado.
        // Si algún día hay una unidad de trabajo compartida, usarla aquí.
        var cuenta = await _usuarios.CrearAsync(
            new CrearUsuarioRequest(empleado.Email!, $"{empleado.Nombre} {empleado.Apellido}", empleado.Id),
            cancellationToken);
        if (cuenta.IsSuccess)
        {
            var roles = await _usuarios.AsignarRolesAsync(cuenta.Value!.Usuario.Id, new AsignarRolesRequest([cargo.RolCuenta]), cancellationToken);
            if (roles.IsSuccess)
            {
                return OperationResult.Success(new EmpleadoContratadoDto(ToDto(empleado), cuenta.Value.PasswordTemporal));
            }

            // La cuenta ya existe sin rol: se desactiva para que no pueda entrar.
            await _usuarios.CambiarEstadoAsync(cuenta.Value.Usuario.Id, false, cancellationToken);
            await DeshacerAsync(empleado, bloques, cancellationToken);
            return OperationResult.Failure<EmpleadoContratadoDto>(roles.Type!.Value, $"No se pudo dar el rol a la cuenta: {roles.Error}");
        }

        await DeshacerAsync(empleado, bloques, cancellationToken);
        return OperationResult.Failure<EmpleadoContratadoDto>(cuenta.Type!.Value, $"No se pudo crear la cuenta de GIRA: {cuenta.Error}");
    }

    /// <inheritdoc />
    public async Task<OperationResult<EmpleadoDto>> ActualizarAsync(Guid id, EmpleadoRequest request, CancellationToken cancellationToken)
    {
        var validacion = await ValidarAsync(request, cancellationToken);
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
        var horarioAntes = (empleado.Turno, empleado.DiaLibre);
        AsignacionHorario? horario;
        if (cambioCargo)
        {
            // Nuevo cargo: se le busca un puesto libre en ese cargo, igual que al contratar.
            if (cargo.RolCuenta is null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Conflict, $"El cargo {cargo.Nombre} no tiene tipo de cuenta.");
            }

            var otros = (await _empleados.ListarAsync(true, cancellationToken)).Where(e => e.Id != id).ToList();
            horario = PlantillaPersonal.Asignar(cargo, otros, await ZonasAsync(cancellationToken));
            if (horario is null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Conflict, CargoCompleto(cargo));
            }
        }
        else if (request is { Turno: not null, DiaLibre: not null, Grupo: not null })
        {
            if (cargo.Modo == ModoPersonal.PorMesas && request.ZonaId is null)
            {
                return OperationResult.Failure<EmpleadoDto>(ErrorType.Validation, "Elige la zona: este cargo se reparte por mesas.");
            }

            horario = new AsignacionHorario(cargo.Modo == ModoPersonal.PorMesas ? request.ZonaId : null, request.Turno.Value, request.DiaLibre.Value, request.Grupo.Value);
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

        if (horarioAntes != (empleado.Turno, empleado.DiaLibre))
        {
            foreach (var bloque in await _disponibilidad.ListarPorEmpleadoAsync(id, cancellationToken))
            {
                _disponibilidad.Eliminar(bloque);
            }

            CrearDisponibilidad(empleado);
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

        if (!activo && empleado.Activo)
        {
            // RN-PER-08 (GI-329): al desactivar se cancelan sus turnos futuros, en la misma operación.
            // "Futuro" = fecha posterior a hoy. Los turnos de hoy quedan para revisión manual.
            var futuros = await _turnos.ListarFuturosActivosAsync(id, _reloj.HoyLocal().AddDays(1), cancellationToken);
            foreach (var turno in futuros)
            {
                turno.Estado = EstadoTurno.Cancelado;
            }

            empleado.Activo = false;
            await _empleados.GuardarCambiosAsync(cancellationToken);
            var bloqueo = await SincronizarCuentaAsync(id, false, cancellationToken);

            foreach (var turno in futuros)
            {
                await _publicador.PublicarAsync(
                    new TurnoModificadoEvent(turno.Id, turno.EmpleadoId, "Cancelado por desactivación del empleado"),
                    $"TurnoId={turno.Id}",
                    cancellationToken);
            }

            return bloqueo ?? OperationResult.Success(ToDto(empleado));
        }

        empleado.Activo = activo;
        var resultado = await GuardarAsync(empleado, cancellationToken);
        return resultado.IsSuccess ? await SincronizarCuentaAsync(id, activo, cancellationToken) ?? resultado : resultado;
    }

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

    private List<Disponibilidad> CrearDisponibilidad(Empleado empleado)
    {
        var (inicio, fin) = PlantillaPersonal.Horario(empleado.Turno!.Value);
        var bloques = PlantillaPersonal.DiasDeTrabajo(empleado.DiaLibre!.Value)
            .Select(dia => new Disponibilidad { EmpleadoId = empleado.Id, DiaSemana = dia, HoraInicio = inicio, HoraFin = fin })
            .ToList();
        bloques.ForEach(_disponibilidad.Agregar);
        return bloques;
    }

    private async Task DeshacerAsync(Empleado empleado, List<Disponibilidad> bloques, CancellationToken cancellationToken)
    {
        empleado.IsDeleted = true;
        bloques.ForEach(b => b.IsDeleted = true);
        await _empleados.GuardarCambiosAsync(cancellationToken);
    }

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
