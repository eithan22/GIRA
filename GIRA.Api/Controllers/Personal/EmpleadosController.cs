using GIRA.Api.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Personal;

/// <summary>
/// Empleados del personal (GI-295, GI-315, GI-316; SRS 5.4 v1.7): listar, contratar, editar y activar o desactivar.
/// Leen Administrador, Gerente y Supervisor (el Supervisor sin ver el sueldo); contratan Administrador y Gerente;
/// editan, desactivan y dan acceso a GIRA solo el Administrador. Los empleados no se eliminan.
/// </summary>
[ApiController]
[Route("api/empleados")]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public class EmpleadosController : ControllerBase
{
    private readonly IEmpleadoService _servicio;

    /// <summary>Crea el controlador con el servicio de empleados.</summary>
    public EmpleadosController(IEmpleadoService servicio)
    {
        _servicio = servicio;
    }

    /// <summary>Lista los empleados. Con <c>soloActivos=true</c> excluye los inactivos.</summary>
    [HttpGet]
    [Authorize(Policy = Politicas.LeerPersonal)]
    [ProducesResponseType<IReadOnlyList<EmpleadoDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Listar([FromQuery] bool soloActivos, CancellationToken cancellationToken)
    {
        var resultado = await _servicio.ListarAsync(soloActivos, cancellationToken);
        if (resultado.IsFailure || User.IsInRole(Roles.Administrador) || User.IsInRole(Roles.Gerente))
        {
            return resultado.ToActionResult();
        }

        // El Supervisor ve la lista para planificar, pero no el sueldo.
        return Ok(resultado.Value!.Select(e => e with { Sueldo = null }).ToList());
    }

    /// <summary>Cuántos hay y cuántos faltan por contratar en cada puesto (cargo, zona y turno).</summary>
    [HttpGet("faltantes")]
    [Authorize(Policy = Politicas.LeerPersonal)]
    [ProducesResponseType<IReadOnlyList<PuestoFaltanteDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Faltantes(CancellationToken cancellationToken) =>
        (await _servicio.FaltantesAsync(cancellationToken)).ToActionResult();

    /// <summary>
    /// Contrata un empleado y crea su cuenta de GIRA; la contraseña temporal solo viene en esta respuesta.
    /// Responde 409 si la cédula o el correo ya existen, si el cargo no tiene tipo de cuenta o si ya está completo.
    /// </summary>
    [HttpPost]
    [Authorize(Policy = Politicas.GestionarPersonal)]
    [ProducesResponseType<EmpleadoContratadoDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Crear([FromBody] EmpleadoRequest request, CancellationToken cancellationToken)
    {
        var resultado = await _servicio.CrearAsync(request, cancellationToken);
        return resultado.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, resultado.Value)
            : resultado.ToActionResult();
    }

    /// <summary>Edita un empleado por su identificador.</summary>
    [HttpPut("{id:guid}")]
    [Authorize(Policy = Politicas.ModificarEmpleados)]
    [ProducesResponseType<EmpleadoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Actualizar(Guid id, [FromBody] EmpleadoRequest request, CancellationToken cancellationToken) =>
        (await _servicio.ActualizarAsync(id, request, cancellationToken)).ToActionResult();

    /// <summary>Activa o desactiva un empleado. No lo elimina.</summary>
    [HttpPatch("{id:guid}/estado")]
    [Authorize(Policy = Politicas.EditarEmpleados)]
    [ProducesResponseType<EmpleadoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CambiarEstado(Guid id, [FromBody] CambiarEstadoEmpleadoRequest request, CancellationToken cancellationToken) =>
        (await _servicio.CambiarEstadoAsync(id, request.Activo, cancellationToken)).ToActionResult();

    /// <summary>
    /// Da acceso a GIRA a un empleado que todavía no tiene cuenta. La contraseña temporal solo viene en esta respuesta.
    /// Responde 409 si ya tiene cuenta, si está inactivo o si su cargo no tiene tipo de cuenta.
    /// </summary>
    [HttpPost("{id:guid}/acceso")]
    [Authorize(Policy = Politicas.EditarEmpleados)]
    [ProducesResponseType<EmpleadoContratadoDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DarAcceso(Guid id, CancellationToken cancellationToken)
    {
        var resultado = await _servicio.DarAccesoAsync(id, cancellationToken);
        return resultado.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, resultado.Value)
            : resultado.ToActionResult();
    }
}
