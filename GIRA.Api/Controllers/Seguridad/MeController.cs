using GIRA.Api.Authorization;
using GIRA.Api.Common;
using GIRA.Application.Common;
using GIRA.Application.Interfaces.Services.Seguridad.Usuarios;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GIRA.Api.Controllers.Seguridad;

/// <summary>Datos del usuario autenticado (GI-147).</summary>
[ApiController]
[Route("api/auth/me")]
[Authorize]
[PermitidoSinTurno] // Perfil y cambio de contraseña (incluido el forzado al primer ingreso) no dependen del ponche.
public class MeController : ControllerBase
{
    private readonly IUsuarioService _usuarios;

    public MeController(IUsuarioService usuarios)
    {
        _usuarios = usuarios;
    }

    [HttpGet]
    public async Task<IActionResult> Obtener(CancellationToken ct)
    {
        var usuarioId = User.ObtenerUsuarioId();

        if (usuarioId is null)
            return OperationResult.Failure<object>(ErrorType.Unauthorized, "Token inválido.")
                .ToActionResult();

        return (await _usuarios.ObtenerActualAsync(usuarioId.Value, ct)).ToActionResult();
    }
}