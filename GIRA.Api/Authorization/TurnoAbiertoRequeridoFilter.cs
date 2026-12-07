using GIRA.Api.Common;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Domain.Constants;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace GIRA.Api.Authorization;

/// <summary>
/// Regla de ponche: todo el personal que no es Administrador solo usa el sistema con un turno abierto. Sin entrada
/// registrada, responde 403 con el tipo <see cref="TipoProblema"/>. Los endpoints con <see cref="PermitidoSinTurnoAttribute"/>
/// quedan libres. Va después de la autorización por políticas, así que un usuario sin permiso sigue recibiendo su 403 normal.
/// </summary>
public sealed class TurnoAbiertoRequeridoFilter(IMarcacionTurnoService turnos) : IAsyncActionFilter
{
    /// <summary>Tipo de problema que el frontend usa para mostrar el aviso de «marca tu entrada».</summary>
    public const string TipoProblema = "turno-requerido";

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var usuario = context.HttpContext.User;
        if (usuario.Identity?.IsAuthenticated != true
            || usuario.IsInRole(Roles.Administrador)
            || TienePermisoSinTurno(context))
        {
            await next();
            return;
        }

        var usuarioId = usuario.ObtenerUsuarioId();
        if (usuarioId is not null
            && await turnos.ObtenerAbiertaAsync(usuarioId.Value, context.HttpContext.RequestAborted) is not null)
        {
            await next();
            return;
        }

        // Si no se puede identificar al usuario, se niega: mejor cerrar de más que dejar pasar sin ponche.
        context.Result = new ObjectResult(new ProblemDetails
        {
            Status = StatusCodes.Status403Forbidden,
            Type = TipoProblema,
            Title = "Marca tu entrada para usar esta sección.",
            Detail = "El sistema se habilita cuando registras tu entrada en Mi turno.",
        })
        {
            StatusCode = StatusCodes.Status403Forbidden,
        };
    }

    private static bool TienePermisoSinTurno(ActionExecutingContext context) =>
        context.ActionDescriptor.EndpointMetadata.OfType<PermitidoSinTurnoAttribute>().Any();
}
