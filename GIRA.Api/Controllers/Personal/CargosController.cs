using GIRA.Api.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Personal;

/// <summary>
/// Cargos del personal (RF-PER-02, v1.7): vienen sembrados (Gerente, Supervisor, Mesero y Cocinero) y el Gerente o el
/// Administrador puede agregar más. Los errores salen como ProblemDetails.
/// </summary>
[ApiController]
[Route("api/cargos")]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public class CargosController : ControllerBase
{
    private readonly ICargoService _servicio;

    /// <summary>Crea el controlador con el servicio de cargos.</summary>
    public CargosController(ICargoService servicio)
    {
        _servicio = servicio;
    }

    /// <summary>Lista los cargos que se pueden contratar, ordenados por nombre.</summary>
    [HttpGet]
    [Authorize(Policy = Politicas.LeerPersonal)]
    [ProducesResponseType<IReadOnlyList<CargoDto>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken) =>
        (await _servicio.ListarAsync(cancellationToken)).ToActionResult();

    /// <summary>Agrega un cargo nuevo. Responde 409 si el nombre ya existe y 400 si los datos no son válidos.</summary>
    [HttpPost]
    [Authorize(Policy = Politicas.GestionarPersonal)]
    [ProducesResponseType<CargoDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Crear([FromBody] CargoRequest request, CancellationToken cancellationToken)
    {
        var resultado = await _servicio.CrearAsync(request, cancellationToken);
        return resultado.IsSuccess
            ? StatusCode(StatusCodes.Status201Created, resultado.Value)
            : resultado.ToActionResult();
    }

    /// <summary>
    /// Cambia cuántas personas por turno (o mesas por persona, en los cargos por mesas) necesita un cargo, para cargos con
    /// y sin cuenta. No cambia su tipo de cuenta ni su modo. Responde 400 si la cantidad no está entre 1 y 50, y 404 si no existe.
    /// </summary>
    [HttpPut("{id:guid}/cantidad")]
    [Authorize(Policy = Politicas.GestionarPersonal)]
    [ProducesResponseType<CargoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CambiarCantidad(Guid id, [FromBody] CambiarCantidadCargoRequest request, CancellationToken cancellationToken) =>
        (await _servicio.CambiarCantidadAsync(id, request, cancellationToken)).ToActionResult();

    /// <summary>
    /// Cambia el nombre de un cargo. No cambia su tipo de cuenta, su modo ni su cantidad, y no afecta a los empleados que ya
    /// tiene (se enlazan por identificador). Responde 400 si el nombre está vacío o pasa de 100 caracteres, 404 si no existe
    /// y 409 si otro cargo ya usa ese nombre.
    /// </summary>
    [HttpPut("{id:guid}/nombre")]
    [Authorize(Policy = Politicas.GestionarPersonal)]
    [ProducesResponseType<CargoDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CambiarNombre(Guid id, [FromBody] CambiarNombreCargoRequest request, CancellationToken cancellationToken) =>
        (await _servicio.CambiarNombreAsync(id, request, cancellationToken)).ToActionResult();
}
