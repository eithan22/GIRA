using GIRA.Application.DTOs.Configuracion;
using GIRA.Application.Interfaces.Services.Configuracion;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Infrastructure.Services.Configuracion;

/// <summary>
/// Implementación de <see cref="IConsultaNotificaciones"/>: lee cuentas y roles de Identity, y los nombres de insumos,
/// franjas y cargos, solo para armar el texto de los avisos. Todo de solo lectura.
/// </summary>
public class ConsultaNotificaciones : IConsultaNotificaciones
{
    private readonly GiraDbContext _contexto;

    /// <summary>Crea la consulta con el contexto de EF Core.</summary>
    public ConsultaNotificaciones(GiraDbContext contexto)
    {
        _contexto = contexto;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<DestinatarioNotificacion>> UsuariosConRolesAsync(
        IReadOnlyCollection<string> roles, CancellationToken cancellationToken)
    {
        var filas = await (
                from usuario in _contexto.Users.AsNoTracking()
                join usuarioRol in _contexto.UserRoles on usuario.Id equals usuarioRol.UserId
                join rol in _contexto.Roles on usuarioRol.RoleId equals rol.Id
                where usuario.Activo && roles.Contains(rol.Name!)
                select new { usuario.Id, Rol = rol.Name! })
            .ToListAsync(cancellationToken);

        // Un usuario con varios roles recibe un solo aviso, con el rol que aparece primero en la lista pedida.
        return filas
            .GroupBy(f => f.Id)
            .Select(g => new DestinatarioNotificacion(g.Key, roles.First(r => g.Any(f => f.Rol == r))))
            .ToList();
    }

    /// <inheritdoc />
    public Task<InsumoAviso?> InsumoAsync(Guid insumoId, CancellationToken cancellationToken) =>
        _contexto.Insumos.AsNoTracking()
            .Where(i => i.Id == insumoId)
            .Select(i => new InsumoAviso(i.Nombre, i.UnidadMedida != null ? i.UnidadMedida.Abreviatura : string.Empty))
            .FirstOrDefaultAsync(cancellationToken);
}
