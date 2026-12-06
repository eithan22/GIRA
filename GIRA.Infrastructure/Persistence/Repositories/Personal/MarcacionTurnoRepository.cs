using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Domain.Entities.Personal;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Infrastructure.Persistence.Repositories.Personal;

public sealed class MarcacionTurnoRepository(GiraDbContext contexto) : IMarcacionTurnoRepository
{
    public Task<MarcacionTurno?> ObtenerAbiertaAsync(Guid usuarioId, CancellationToken cancellationToken) =>
        contexto.Set<MarcacionTurno>().SingleOrDefaultAsync(
            m => m.UsuarioId == usuarioId && m.FinEn == null, cancellationToken);

    public async Task<IReadOnlyList<MarcacionTurno>> ListarAbiertasAntesDeAsync(DateTimeOffset corte, CancellationToken cancellationToken) =>
        await contexto.Set<MarcacionTurno>()
            .Where(m => m.FinEn == null && m.InicioEn < corte)
            .ToListAsync(cancellationToken);

    /// <summary>
    /// Une empleados activos, su cuenta (Usuario.EmpleadoId) y sus turnos abiertos. Son pocos registros
    /// (un restaurante), así que el cruce final se hace en memoria.
    /// </summary>
    public async Task<IReadOnlyList<EquipoEnVivoDto>> ListarEquipoEnVivoAsync(CancellationToken cancellationToken)
    {
        var empleados = await (from e in contexto.Set<Empleado>()
                               join c in contexto.Set<Cargo>() on e.CargoId equals c.Id
                               where e.Activo
                               select new { e.Id, e.Nombre, e.Apellido, Cargo = c.Nombre, e.Turno, e.DiaLibre, e.Grupo })
            .ToListAsync(cancellationToken);

        var cuentas = await contexto.Users
            .Where(u => u.EmpleadoId != null)
            .Select(u => new { UsuarioId = u.Id, EmpleadoId = u.EmpleadoId!.Value })
            .ToListAsync(cancellationToken);

        var abiertas = await contexto.Set<MarcacionTurno>()
            .Where(m => m.FinEn == null)
            .Select(m => new { m.UsuarioId, m.InicioEn })
            .ToListAsync(cancellationToken);

        var inicioPorEmpleado = (from cuenta in cuentas
                                 join a in abiertas on cuenta.UsuarioId equals a.UsuarioId
                                 select new { cuenta.EmpleadoId, a.InicioEn })
            .GroupBy(x => x.EmpleadoId)
            .ToDictionary(g => g.Key, g => (DateTimeOffset?)g.Min(x => x.InicioEn));

        return empleados
            .Select(e => new EquipoEnVivoDto(e.Id, e.Nombre, e.Apellido, e.Cargo, e.Turno,
                inicioPorEmpleado.GetValueOrDefault(e.Id), DiaLibre: e.DiaLibre, Grupo: e.Grupo))
            .OrderByDescending(d => d.InicioEn is not null)
            .ThenBy(d => d.Nombre)
            .ThenBy(d => d.Apellido)
            .ToList();
    }

    public async Task AgregarAsync(MarcacionTurno marcacion, CancellationToken cancellationToken) =>
        await contexto.Set<MarcacionTurno>().AddAsync(marcacion, cancellationToken);

    public Task GuardarAsync(CancellationToken cancellationToken) =>
        contexto.SaveChangesAsync(cancellationToken);
}
