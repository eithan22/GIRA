using GIRA.Api.Common;
using GIRA.Application.Common;
using GIRA.Application.DTOs.Seguridad.Usuarios;
using GIRA.Application.Interfaces.Services.Seguridad.Usuarios;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Seguridad;

/// <summary>Gestión de las cuentas de usuario del personal (GI-98). Solo Administrador.</summary>
[ApiController]
[Route("api/usuarios")]
[Authorize(Policy = Politicas.GestionarUsuarios)]
public class UsuariosController : ControllerBase
{
    private readonly IUsuarioService _usuarios;

    public UsuariosController(IUsuarioService usuarios)
    {
        _usuarios = usuarios;
    }

    /// <summary>Lista paginada, filtrable por rol y estado.</summary>
    [HttpGet]
    public async Task<IActionResult> Listar([FromQuery] UsuarioFiltroRequest filtro, CancellationToken ct)
        => (await _usuarios.ListarAsync(filtro, ct)).ToActionResult();

    /// <summary>Obtiene un usuario por su identificador.</summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Obtener(Guid id, CancellationToken ct)
        => (await _usuarios.ObtenerAsync(id, ct)).ToActionResult();

    /// <summary>Crea una cuenta con contraseña temporal generada.</summary>
    [HttpPost]
    public async Task<IActionResult> Crear([FromBody] CrearUsuarioRequest request, CancellationToken ct)
        // Las cuentas de empleados nacen al contratarlos en Personal; aquí solo se crean cuentas de Administrador.
        => request.EmpleadoId.HasValue
            ? OperationResult.Failure(ErrorType.Validation, "La cuenta de un empleado se crea al contratarlo en Personal.").ToActionResult()
            : (await _usuarios.CrearAsync(request, ct)).ToActionResult();

    /// <summary>Actualiza nombre, correo y empleado vinculado.</summary>
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Actualizar(Guid id, [FromBody] ActualizarUsuarioRequest request, CancellationToken ct)
        => await DeEmpleadoAsync(id, ct) ?? (await _usuarios.ActualizarAsync(id, request, ct)).ToActionResult();

    /// <summary>Activa o desactiva un usuario.</summary>
    [HttpPatch("{id:guid}/estado")]
    public async Task<IActionResult> CambiarEstado(Guid id, [FromBody] CambiarEstadoRequest request, CancellationToken ct)
        => (await _usuarios.CambiarEstadoAsync(id, request.Activo, ct)).ToActionResult();

    /// <summary>Reemplaza los roles del usuario (GI-99); el cambio se refleja en su siguiente token.</summary>
    [HttpPut("{id:guid}/roles")]
    public async Task<IActionResult> AsignarRoles(Guid id, [FromBody] AsignarRolesRequest request, CancellationToken ct)
        => await DeEmpleadoAsync(id, ct) ?? (await _usuarios.AsignarRolesAsync(id, request, ct)).ToActionResult();

    /// <summary>
    /// El correo, el nombre y el rol de la cuenta de un empleado salen de su ficha y su cargo en Personal (SRS 5.4, v1.7):
    /// devuelve 409 si la cuenta es de un empleado, o null si se puede editar aquí.
    /// </summary>
    private async Task<IActionResult?> DeEmpleadoAsync(Guid id, CancellationToken ct)
    {
        var usuario = await _usuarios.ObtenerAsync(id, ct);
        return usuario.Value?.EmpleadoId is null
            ? null
            : OperationResult.Failure(ErrorType.Conflict, "Esta cuenta es de un empleado: su correo, nombre y rol se cambian en Personal.").ToActionResult();
    }

    /// <summary>
    /// Resetea la contraseña del usuario (GI-218): devuelve una temporal que deberá cambiar,
    /// cierra sus sesiones abiertas y atiende su solicitud de recuperación si tenía una.
    /// La contraseña se muestra solo en esta respuesta.
    /// </summary>
    [HttpPost("{id:guid}/resetear-password")]
    public async Task<IActionResult> ResetearPassword(Guid id, CancellationToken ct)
        => (await _usuarios.ResetearPasswordAsync(id, ct)).ToActionResult();

    /// <summary>Solicitudes de recuperación de contraseña pendientes (GI-219), de la más antigua a la más reciente.</summary>
    [HttpGet("solicitudes-recuperacion")]
    public async Task<IActionResult> ListarSolicitudesRecuperacion(CancellationToken ct)
        => (await _usuarios.ListarSolicitudesRecuperacionAsync(ct)).ToActionResult();

    /// <summary>Descarta una solicitud de recuperación sin cambiar la contraseña (GI-219).</summary>
    [HttpDelete("solicitudes-recuperacion/{usuarioId:guid}")]
    public async Task<IActionResult> DescartarSolicitudRecuperacion(Guid usuarioId, CancellationToken ct)
        => (await _usuarios.DescartarSolicitudRecuperacionAsync(usuarioId, ct)).ToActionResult();
}
