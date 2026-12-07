using GIRA.Api.Common;
using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Application.Interfaces.Services.Seguridad.Usuarios;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Personal;

/// <summary>
/// Horario fijo y ausencias del empleado que inició sesión (v1.7). El empleado se obtiene del
/// usuario autenticado, nunca de un parámetro, así que nadie puede consultar o cambiar los datos de otro (RN-PER-09).
/// Cualquier rol del personal puede usar estas rutas (<c>ConsultarMisTurnos</c>), pero el usuario debe estar vinculado a un empleado.
/// </summary>
[ApiController]
[Route("api/mi")]
[Authorize(Policy = Politicas.ConsultarMisTurnos)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public class MiPersonalController : ControllerBase
{
    private readonly IEmpleadoService _empleados;
    private readonly IUsuarioService _usuarios;
    private readonly IAusenciaService _ausencias;
    private readonly ICalendarioHorarioService _calendario;

    /// <summary>Crea el controlador con los servicios de empleados, ausencias, calendario y usuarios.</summary>
    public MiPersonalController(IEmpleadoService empleados, IUsuarioService usuarios, IAusenciaService ausencias, ICalendarioHorarioService calendario)
    {
        _empleados = empleados;
        _usuarios = usuarios;
        _ausencias = ausencias;
        _calendario = calendario;
    }

    /// <summary>Lista mis ausencias (solicitadas, aprobadas y rechazadas) (GI-367).</summary>
    [HttpGet("ausencias")]
    [Authorize(Policy = Politicas.GestionarMisAusencias)]
    [ProducesResponseType<IReadOnlyList<AusenciaDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ListarAusencias(CancellationToken cancellationToken)
    {
        var (empleadoId, error) = await ObtenerEmpleadoAsync(cancellationToken);
        if (error is not null) return error;
        return (await _ausencias.ListarAsync(empleadoId!.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>Solicita una ausencia para mí. Queda en estado Solicitada hasta que la aprueba el gerente (GI-367, RF-PER-11).</summary>
    [HttpPost("ausencias")]
    [Authorize(Policy = Politicas.GestionarMisAusencias)]
    [ProducesResponseType<AusenciaDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SolicitarAusencia([FromBody] SolicitarAusenciaPropiaRequest request, CancellationToken cancellationToken)
    {
        var (empleadoId, error) = await ObtenerEmpleadoAsync(cancellationToken);
        if (error is not null) return error;

        var resultado = await _ausencias.CrearAsync(
            new AusenciaRequest(empleadoId!.Value, request.FechaDesde, request.FechaHasta, request.Tipo, request.Motivo),
            cancellationToken);
        return resultado.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, resultado.Value)
            : resultado.ToActionResult();
    }

    /// <summary>Mi horario fijo: zona, turno, día libre y grupo del sábado (v1.7).</summary>
    [HttpGet("horario")]
    [ProducesResponseType<MiHorarioDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> MiHorario(CancellationToken cancellationToken)
    {
        var (empleadoId, error) = await ObtenerEmpleadoAsync(cancellationToken);
        if (error is not null) return error;
        return (await _empleados.MiHorarioAsync(empleadoId!.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>Mi calendario entre dos fechas (máximo 62 días): en qué días trabajo, libro o el local está cerrado (v1.7).</summary>
    [HttpGet("calendario")]
    [ProducesResponseType<IReadOnlyList<DiaCalendarioDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Calendario([FromQuery] DateOnly desde, [FromQuery] DateOnly hasta, CancellationToken cancellationToken)
    {
        var (empleadoId, error) = await ObtenerEmpleadoAsync(cancellationToken);
        if (error is not null) return error;
        return (await _calendario.ObtenerAsync(empleadoId!.Value, desde, hasta, cancellationToken)).ToActionResult();
    }

    /// <summary>
    /// Obtiene el empleado vinculado al usuario autenticado. Si el usuario no tiene empleado, responde 404 con un mensaje claro.
    /// </summary>
    private async Task<(Guid? EmpleadoId, IActionResult? Error)> ObtenerEmpleadoAsync(CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null)
            return (null, Unauthorized());

        var actual = await _usuarios.ObtenerActualAsync(usuarioId.Value, cancellationToken);
        if (actual.IsFailure)
            return (null, actual.ToActionResult());

        if (actual.Value!.EmpleadoId is null)
            return (null, OperationResult.Failure<bool>(ErrorType.NotFound, "Tu usuario no está vinculado a un empleado.").ToActionResult());

        return (actual.Value.EmpleadoId, null);
    }
}
