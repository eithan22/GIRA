using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;

namespace GIRA.Application.Interfaces.Services.Personal;

/// <summary>Casos de uso de empleados del personal (GI-295, GI-315, GI-316).</summary>
public interface IEmpleadoService
{
    /// <summary>Lista los empleados; con <paramref name="soloActivos"/> excluye los inactivos.</summary>
    Task<OperationResult<IReadOnlyList<EmpleadoDto>>> ListarAsync(bool soloActivos, CancellationToken cancellationToken);

    /// <summary>Cuántos hay y cuántos faltan en cada puesto (cargo, zona y turno) de los cargos que se pueden contratar.</summary>
    Task<OperationResult<IReadOnlyList<PuestoFaltanteDto>>> FaltantesAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Contrata un empleado: le asigna zona, turno y descanso donde más falta gente, crea su horario y su cuenta de GIRA
    /// con el rol del cargo. Falla si la cédula o el correo ya existen, si el cargo no tiene rol de cuenta o si ya está completo.
    /// </summary>
    Task<OperationResult<EmpleadoContratadoDto>> CrearAsync(EmpleadoRequest request, CancellationToken cancellationToken);

    /// <summary>Edita un empleado. Falla si no existe, si la cédula la usa otro o si el cargo no existe.</summary>
    Task<OperationResult<EmpleadoDto>> ActualizarAsync(Guid id, EmpleadoRequest request, CancellationToken cancellationToken);

    /// <summary>Activa o desactiva un empleado. No lo elimina.</summary>
    Task<OperationResult<EmpleadoDto>> CambiarEstadoAsync(Guid id, bool activo, CancellationToken cancellationToken);

    /// <summary>
    /// Da acceso a GIRA a un empleado activo que todavía no tiene cuenta: crea el usuario con el correo del empleado,
    /// le da el rol del cargo y devuelve la contraseña temporal (solo en esta respuesta). Falla si el empleado no existe o
    /// está inactivo, si no tiene correo, si su cargo no tiene tipo de cuenta o si ya tiene cuenta.
    /// </summary>
    Task<OperationResult<EmpleadoContratadoDto>> DarAccesoAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>Horario fijo del empleado, con el nombre de su zona. Falla si no existe.</summary>
    Task<OperationResult<MiHorarioDto>> MiHorarioAsync(Guid empleadoId, CancellationToken cancellationToken);

    /// <summary>Zona del salón a la que está asignado el empleado (Mi atención la usa para limitar sus mesas). Null si no tiene zona o no existe.</summary>
    Task<Guid?> ZonaAsignadaAsync(Guid empleadoId, CancellationToken cancellationToken);
}
