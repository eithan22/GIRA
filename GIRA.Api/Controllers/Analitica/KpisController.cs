using GIRA.Application.DTOs.Analitica;
using GIRA.Application.Interfaces.Services.Analitica;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Analitica;

/// <summary>Indicadores del dashboard gerencial.</summary>
[ApiController]
[Route("api/analitica/kpis")]
[Authorize(Policy = Politicas.VerDashboard)]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
public sealed class KpisController(IKpisService kpis) : ControllerBase
{
    /// <summary>Consulta los indicadores para un intervalo inclusivo de fechas locales.</summary>
    [HttpGet]
    [ProducesResponseType<KpisDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Consultar([FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, CancellationToken ct)
    {
        if (!RangoValido(desde, hasta))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Detail = "Indica fechas válidas y asegúrate de que desde no sea posterior a hasta."
            });
        }

        return Ok(await kpis.ConsultarAsync(desde!.Value, hasta!.Value, ct));
    }

    /// <summary>Cuenta las reservas por fecha de servicio, incluyendo todos los estados.</summary>
    [HttpGet("reservas")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ContarReservas([FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, CancellationToken ct)
    {
        if (!RangoValido(desde, hasta))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Detail = "Indica fechas válidas y asegúrate de que desde no sea posterior a hasta."
            });
        }

        var total = await kpis.ContarReservasPorFechaServicioAsync(desde!.Value, hasta!.Value, ct);
        return Ok(new { desde, hasta, total });
    }

    /// <summary>Cuenta las reservas actualmente no asistidas por fecha de servicio.</summary>
    [HttpGet("reservas-no-asistidas")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ContarReservasNoAsistidas([FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, CancellationToken ct)
    {
        if (!RangoValido(desde, hasta))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Detail = "Indica fechas válidas y asegúrate de que desde no sea posterior a hasta."
            });
        }

        var total = await kpis.ContarReservasNoAsistidasAsync(desde!.Value, hasta!.Value, ct);
        return Ok(new { desde, hasta, total });
    }

    /// <summary>Cuenta las reservas actualmente canceladas por fecha de servicio.</summary>
    [HttpGet("reservas-canceladas")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ContarReservasCanceladas([FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, CancellationToken ct)
    {
        if (!RangoValido(desde, hasta))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Detail = "Indica fechas válidas y asegúrate de que desde no sea posterior a hasta."
            });
        }

        var total = await kpis.ContarReservasCanceladasAsync(desde!.Value, hasta!.Value, ct);
        return Ok(new { desde, hasta, total });
    }

    /// <summary>Suma las personas atendidas en visitas sin reserva por fecha de servicio.</summary>
    [HttpGet("personas-sin-reserva")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SumarPersonasSinReserva([FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, CancellationToken ct)
    {
        if (!RangoValido(desde, hasta))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Detail = "Indica fechas válidas y asegúrate de que desde no sea posterior a hasta."
            });
        }

        var total = await kpis.SumarPersonasSinReservaAsync(desde!.Value, hasta!.Value, ct);
        return Ok(new { desde, hasta, total });
    }

    private static bool RangoValido(DateOnly? desde, DateOnly? hasta) =>
        desde is not null && hasta is not null && desde.Value != default && hasta != DateOnly.MaxValue && desde <= hasta;
}
