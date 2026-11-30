using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Infrastructure.Persistence.Seed;

/// <summary>
/// Siembra los cargos fijos de GIRA (SRS 5.4, v1.7): no hay pantalla para crearlos, cada uno da el rol de la cuenta
/// y dice cuánta gente hace falta por turno. Solo agrega los que falten por nombre; nunca modifica uno existente.
/// </summary>
public static class CargosSeeder
{
    /// <summary>Cargos fijos: nombre, rol de la cuenta, modo y cantidad (por turno o mesas por empleado).</summary>
    public static readonly IReadOnlyList<Cargo> Fijos =
    [
        new() { Nombre = "Gerente", RolCuenta = Roles.Gerente, Modo = ModoPersonal.PorTurno, CantidadPorTurno = 1 },
        new() { Nombre = "Supervisor", RolCuenta = Roles.Supervisor, Modo = ModoPersonal.PorTurno, CantidadPorTurno = 1 },
        new() { Nombre = "Mesero", RolCuenta = Roles.Mesero, Modo = ModoPersonal.PorMesas, MesasPorEmpleado = 1 },
        new() { Nombre = "Cocinero", RolCuenta = Roles.Cocina, Modo = ModoPersonal.PorTurno, CantidadPorTurno = 2 },
    ];

    /// <summary>Inserta los cargos fijos que todavía no existan.</summary>
    public static async Task SembrarAsync(GiraDbContext contexto, CancellationToken cancellationToken = default)
    {
        var existentes = await contexto.Cargos.IgnoreQueryFilters().Select(c => c.Nombre).ToListAsync(cancellationToken);
        foreach (var fijo in Fijos.Where(f => !existentes.Contains(f.Nombre)))
        {
            contexto.Cargos.Add(new Cargo
            {
                Nombre = fijo.Nombre,
                RolCuenta = fijo.RolCuenta,
                Modo = fijo.Modo,
                CantidadPorTurno = fijo.CantidadPorTurno,
                MesasPorEmpleado = fijo.MesasPorEmpleado
            });
        }

        await contexto.SaveChangesAsync(cancellationToken);
    }
}
