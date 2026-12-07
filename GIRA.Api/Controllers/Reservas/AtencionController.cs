using GIRA.Api.Common;
using GIRA.Application.DTOs.Reservas;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Reservas;

/// <summary>
/// Mi atención: el mesero registra los platos que lleva a cada mesa (por separado o todos a la vez), los confirma
/// como servidos y consulta su historial. Al confirmar se descuenta el inventario según la receta.
/// Política AtenderMesas (Mesero, Gerente, Administrador). El mesero solo ve y confirma lo suyo.
/// </summary>
[ApiController]
[Route("api/atencion")]
[Authorize(Policy = Politicas.AtenderMesas)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public class AtencionController : ControllerBase
{
    private readonly IAtencionService _atencion;
    private readonly IConsultaCatalogoPlatos _catalogo;

    /// <summary>Crea el controlador con el servicio de atención y el menú.</summary>
    public AtencionController(IAtencionService atencion, IConsultaCatalogoPlatos catalogo)
    {
        _atencion = atencion;
        _catalogo = catalogo;
    }

    /// <summary>Mesas activas a las que se pueden llevar platos.</summary>
    [HttpGet("mesas")]
    [ProducesResponseType<IReadOnlyList<MesaAtencionDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListarMesas(CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.ListarMesasAsync(usuarioId.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>Platos del menú que se pueden registrar.</summary>
    [HttpGet("platos")]
    [ProducesResponseType<IReadOnlyList<PlatoCatalogoDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListarPlatos(CancellationToken cancellationToken) =>
        Ok(await _catalogo.ListarActivosAsync(cancellationToken));

    /// <summary>
    /// Registra platos pendientes para una mesa de hoy. Un solo plato = «por separado»; varios en la misma
    /// petición = «todos a la vez». Quedan pendientes hasta confirmar la entrega.
    /// </summary>
    [HttpPost("pedidos")]
    [ProducesResponseType<IReadOnlyList<PedidoPlatoDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Registrar(RegistrarPedidosRequest request, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.RegistrarAsync(request, usuarioId.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>Mis platos pendientes de hoy, opcionalmente de una mesa.</summary>
    [HttpGet("pedidos/pendientes")]
    [ProducesResponseType<IReadOnlyList<PedidoPlatoDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Pendientes([FromQuery] Guid? mesaId, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.PendientesAsync(usuarioId.Value, mesaId, cancellationToken)).ToActionResult();
    }

    /// <summary>Confirma un plato como servido (descuenta su receta del inventario).</summary>
    [HttpPost("pedidos/{id:guid}/servir")]
    [ProducesResponseType<PedidoPlatoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Servir(Guid id, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.ServirAsync(id, usuarioId.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>Confirma como servidos todos mis platos pendientes de una mesa, de una vez (descuenta el inventario).</summary>
    [HttpPost("mesas/{mesaId:guid}/servir-todos")]
    [ProducesResponseType<IReadOnlyList<PedidoPlatoDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ServirTodos(Guid mesaId, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.ServirMesaAsync(mesaId, usuarioId.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>Quita un plato pendiente antes de servirlo.</summary>
    [HttpPost("pedidos/{id:guid}/anular")]
    [ProducesResponseType<PedidoPlatoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Anular(Guid id, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        return (await _atencion.AnularAsync(id, usuarioId.Value, cancellationToken)).ToActionResult();
    }

    /// <summary>
    /// Historial de atención. El mesero ve solo lo suyo; Administrador y Gerente ven todo y pueden filtrar por mesero.
    /// Sin fechas, hoy.
    /// </summary>
    [HttpGet("historial")]
    [ProducesResponseType<IReadOnlyList<PedidoPlatoDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Historial([FromQuery] ListarAtencionRequest request, CancellationToken cancellationToken)
    {
        var usuarioId = User.ObtenerUsuarioId();
        if (usuarioId is null) return Unauthorized();

        var verTodos = User.IsInRole(Roles.Administrador) || User.IsInRole(Roles.Gerente);
        return (await _atencion.HistorialAsync(request, usuarioId.Value, verTodos, cancellationToken)).ToActionResult();
    }
}
