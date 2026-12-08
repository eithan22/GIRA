using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.DTOs.Personal;

/// <summary>Persona a quien llamar si al empleado le pasa algo.</summary>
public sealed record ContactoEmergenciaDto(string Nombre, string Parentesco, string Telefono);

/// <summary>Empleado tal como se entrega al cliente. <see cref="Sueldo"/> llega nulo si quien consulta es solo Supervisor.</summary>
public sealed record EmpleadoDto(
    Guid Id,
    string Nombre,
    string Apellido,
    string Cedula,
    string? Telefono,
    string? Email,
    Guid CargoId,
    DateOnly FechaIngreso,
    int HorasMaximasSemana,
    bool Activo,
    decimal? Sueldo,
    IReadOnlyList<ContactoEmergenciaDto> Contactos,
    Guid? ZonaId,
    TurnoFijo? Turno,
    DayOfWeek? DiaLibre,
    GrupoSabado? Grupo,
    bool TieneCuenta = false);

/// <summary>
/// Datos para contratar o editar un empleado (SRS 5.4, v1.7). El Gerente y el Administrador pueden elegir el horario
/// (zona, turno, día libre y grupo): al contratar, si no se envía ninguno, el sistema lo asigna donde más falta gente.
/// Al editar se respetan, salvo que cambie el cargo: entonces el sistema vuelve a asignarlos.
/// </summary>
public sealed record EmpleadoRequest(
    string Nombre,
    string Apellido,
    string Cedula,
    string? Telefono,
    string? Email,
    Guid CargoId,
    DateOnly FechaIngreso,
    decimal Sueldo,
    IReadOnlyList<ContactoEmergenciaDto> Contactos,
    Guid? ZonaId = null,
    TurnoFijo? Turno = null,
    DayOfWeek? DiaLibre = null,
    GrupoSabado? Grupo = null);

/// <summary>
/// Resultado de contratar: el empleado y la contraseña temporal de su cuenta de GIRA, que se muestra una sola vez.
/// Todo empleado contratado tiene cuenta; la contraseña es null solo al dar acceso a quien ya la tenía.
/// </summary>
public sealed record EmpleadoContratadoDto(EmpleadoDto Empleado, string? PasswordTemporal);

/// <summary>Lo que falta por contratar en un puesto; alimenta el aviso «Te faltan…» de Empleados.</summary>
public sealed record PuestoFaltanteDto(Guid CargoId, string Cargo, Guid? ZonaId, string? Zona, TurnoFijo Turno, int Hay, int Necesarios, int Faltan);

/// <summary>Activa o desactiva un empleado (no se elimina).</summary>
/// <param name="Activo">true para activarlo, false para desactivarlo.</param>
public sealed record CambiarEstadoEmpleadoRequest(bool Activo);

/// <summary>Horario fijo del empleado que inició sesión (v1.7).</summary>
/// <param name="Zona">Nombre de su zona; null si su cargo no se reparte por zonas.</param>
/// <param name="Turno">Mañana o Tarde; null si aún no tiene horario.</param>
/// <param name="DiaLibre">Día libre fijo, de domingo a viernes.</param>
/// <param name="Grupo">Grupo del sábado: A libra la semana 1 y B la semana 2.</param>
public sealed record MiHorarioDto(string? Zona, TurnoFijo? Turno, DayOfWeek? DiaLibre, GrupoSabado? Grupo);
