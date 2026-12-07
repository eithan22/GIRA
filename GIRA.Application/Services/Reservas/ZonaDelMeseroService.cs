using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Application.Interfaces.Services.Seguridad.Usuarios;

namespace GIRA.Application.Services.Reservas;

/// <summary>Implementación de <see cref="IZonaDelMesero"/>: usuario → empleado (Seguridad) → zona asignada (Personal).</summary>
public class ZonaDelMeseroService : IZonaDelMesero
{
    private readonly IUsuarioService _usuarios;
    private readonly IEmpleadoService _empleados;

    /// <summary>Crea el servicio con los de usuarios y empleados.</summary>
    public ZonaDelMeseroService(IUsuarioService usuarios, IEmpleadoService empleados)
    {
        _usuarios = usuarios;
        _empleados = empleados;
    }

    /// <inheritdoc />
    public async Task<Guid?> ObtenerAsync(Guid usuarioId, CancellationToken cancellationToken)
    {
        var actual = await _usuarios.ObtenerActualAsync(usuarioId, cancellationToken);
        if (actual.IsFailure || actual.Value!.EmpleadoId is not { } empleadoId)
        {
            return null;
        }

        return await _empleados.ZonaAsignadaAsync(empleadoId, cancellationToken);
    }
}
