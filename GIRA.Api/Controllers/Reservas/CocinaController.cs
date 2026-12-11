using GIRA.Api.Common;
using GIRA.Application.DTOs.Reservas;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Reservas;

/// <summary>
/// Cocina: ve los platos de hoy que aún no están listos y los marca como listos. Al marcarse listo, el mesero que
/// lo registró recibe el aviso. Política AtenderCocina (Cocina, Gerente y Administrador).
/// </summary>
[ApiController]
[Route("api/cocina")]
[Authorize(Policy = Politicas.AtenderCocina)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public class CocinaController : ControllerBase
{
    private readonly IAtencionService _atencion;

    /// <summary>Crea el controlador con el servicio de atención.</summary>
    public CocinaController(IAtencionService atencion)
    {
        _atencion = atencion;
    }

    /// <summary>Platos de hoy pendientes de cocina, de todos los meseros.</summary>
    [HttpGet("platos")]
    [ProducesResponseType<IReadOnlyList<PedidoPlatoDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListarPlatos(CancellationToken cancellationToken) =>
        (await _atencion.ListarCocinaAsync(cancellationToken)).ToActionResult();

    /// <summary>Marca un plato como listo. Sale de la pantalla de cocina y avisa al mesero que lo registró.</summary>
    [HttpPost("pedidos/{id:guid}/listo")]
    [ProducesResponseType<PedidoPlatoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> MarcarListo(Guid id, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.MarcarListoAsync(id, usuarioId.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>
    /// Cancela un plato que aún no está listo. Queda en el historial como cancelado y con el nombre de quien lo canceló.
    /// Una vez que cocina lo marca listo ya no se puede cancelar.
    /// </summary>
    [HttpPost("pedidos/{id:guid}/cancelar")]
    [ProducesResponseType<PedidoPlatoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Cancelar(Guid id, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.CancelarComoCocinaAsync(id, usuarioId.Value, cancellationToken)).ToActionResult();
    }
}
