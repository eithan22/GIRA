using GIRA.Domain.Entities.Analitica;
using GIRA.Domain.Entities.Inventario;
using GIRA.Domain.Entities.Personal;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace SemillaDemo;

/// <summary>
/// Borra exactamente lo que <see cref="Siembra"/> creó, identificado por los mismos GUIDs deterministas
/// (recalculando los mismos rangos a partir del mismo catálogo activo y la misma configuración de
/// horario/días cerrados que se leyó al sembrar). No toca ninguna fila que no lleve uno de esos Ids.
/// Si no hay nada sembrado, no hace nada. Restaura el stock de los insumos antes de borrar sus
/// movimientos de Salida/Merma, para no dejar el kardex inconsistente.
/// </summary>
public static class Limpieza
{
    private static readonly DateOnly Desde = new(2026, 11, 16);
    private static readonly DateOnly Hasta = new(2026, 11, 29);

    public static async Task EjecutarAsync(GiraDbContext contexto)
    {
        var marcador = Ids.De(Ids.TipoCliente, 1);
        if (!await contexto.Clientes.AnyAsync(c => c.Id == marcador))
        {
            Console.WriteLine("No hay datos de demostración sembrados; no hay nada que limpiar.");
            return;
        }

        await using var tx = await contexto.Database.BeginTransactionAsync();

        // --- Recalcular los mismos rangos que usó Siembra ---
        var franjas = await contexto.FranjasHorarias.Where(f => f.Activa).ToListAsync();
        var horarios = await contexto.HorariosOperacion.ToDictionaryAsync(h => h.DiaSemana, h => h.Abierto);
        var diasCerrados = (await contexto.DiasCerrados.Select(d => d.Fecha).ToListAsync()).ToHashSet();

        bool EstaAbierto(DateOnly fecha) =>
            horarios.TryGetValue(fecha.DayOfWeek, out var abierto) && abierto && !diasCerrados.Contains(fecha);

        var todosLosDias = new List<DateOnly>();
        for (var f = Desde; f <= Hasta; f = f.AddDays(1)) todosLosDias.Add(f);
        var diasAbiertosCount = todosLosDias.Count(EstaAbierto);

        const int completadasCount = 70;
        const int noShowCount = 8;
        const int canceladasNuevas = 18;
        const int visitasCount = 28;
        const int totalClientes = 40;
        var reservasCount = completadasCount + noShowCount + canceladasNuevas;
        var registrosAfluenciaCount = completadasCount + visitasCount;
        var prediccionesCount = diasAbiertosCount * franjas.Count;
        // CapacidadOperativaDiaria solo se insertó para los días del período que no tenían fila todavía;
        // como no sabemos cuántos fueron sin repetir la consulta exacta de aquel momento, se borran
        // generosamente todos los posibles (0..todosLosDias.Count) y el DELETE simplemente no encuentra
        // nada donde no se insertó.
        var capacidadMax = todosLosDias.Count;
        var turnosCount = diasAbiertosCount * 2;

        IEnumerable<Guid> Rango(int tipo, int cantidad) => Enumerable.Range(1, cantidad).Select(i => Ids.De(tipo, i));

        // 1) Turnos (dependen de Usuario)
        var idsTurno = Rango(Ids.TipoMarcacionTurno, turnosCount).ToList();
        var turnos = await contexto.Set<MarcacionTurno>().Where(t => idsTurno.Contains(t.Id)).ToListAsync();
        contexto.Set<MarcacionTurno>().RemoveRange(turnos);
        Console.WriteLine($"Marcaciones de turno borradas: {turnos.Count}");

        // 2) Registros de afluencia (dependen de Reserva/VisitaSinReserva solo lógicamente, no por FK)
        var idsRegistro = Rango(Ids.TipoRegistroAfluencia, registrosAfluenciaCount).ToList();
        var registros = await contexto.Set<RegistroAfluencia>().Where(r => idsRegistro.Contains(r.Id)).ToListAsync();
        contexto.Set<RegistroAfluencia>().RemoveRange(registros);
        Console.WriteLine($"Registros de afluencia borrados: {registros.Count}");

        // 3) Movimientos de inventario: restaurar el stock antes de borrar, para no dejar el kardex inconsistente.
        var idsMovimiento = Rango(Ids.TipoMovimientoInventario, 200).ToList(); // tope generoso, el DELETE solo afecta lo que exista
        var movimientos = await contexto.MovimientosInventario.Where(m => idsMovimiento.Contains(m.Id)).ToListAsync();
        foreach (var grupo in movimientos.GroupBy(m => m.InsumoId))
        {
            var insumo = await contexto.Insumos.SingleAsync(x => x.Id == grupo.Key);
            var totalQuitado = grupo.Sum(m => m.Cantidad); // ya viene negativo
            insumo.AplicarMovimiento(-totalQuitado); // devuelve el stock a como estaba antes de sembrar
        }
        contexto.MovimientosInventario.RemoveRange(movimientos);
        Console.WriteLine($"Movimientos de inventario borrados: {movimientos.Count} (stock restaurado en {movimientos.Select(m => m.InsumoId).Distinct().Count()} insumos)");

        // 4) Predicciones y su generación
        var idsPrediccion = Rango(Ids.TipoPrediccion, prediccionesCount).ToList();
        var predicciones = await contexto.Set<PrediccionAfluencia>().Where(p => idsPrediccion.Contains(p.Id)).ToListAsync();
        contexto.Set<PrediccionAfluencia>().RemoveRange(predicciones);
        var idGeneracion = Ids.De(Ids.TipoGeneracionPrediccion, 1);
        var generacion = await contexto.Set<GeneracionPrediccion>().Where(g => g.Id == idGeneracion).ToListAsync();
        contexto.Set<GeneracionPrediccion>().RemoveRange(generacion);
        Console.WriteLine($"Predicciones borradas: {predicciones.Count}, generación: {generacion.Count}");

        // 5) Capacidad operativa diaria insertada por la siembra
        var idsCapacidad = Rango(Ids.TipoCapacidad, capacidadMax).ToList();
        var capacidades = await contexto.Set<CapacidadOperativaDiaria>().Where(c => idsCapacidad.Contains(c.Id)).ToListAsync();
        contexto.Set<CapacidadOperativaDiaria>().RemoveRange(capacidades);
        Console.WriteLine($"Filas de capacidad operativa borradas: {capacidades.Count}");

        // 6) Visitas sin reserva
        var idsVisita = Rango(Ids.TipoVisita, visitasCount).ToList();
        var visitas = await contexto.VisitasSinReserva.Where(v => idsVisita.Contains(v.Id)).ToListAsync();
        contexto.VisitasSinReserva.RemoveRange(visitas);
        Console.WriteLine($"Visitas sin reserva borradas: {visitas.Count}");

        // 7) Reservas
        var idsReserva = Rango(Ids.TipoReserva, reservasCount).ToList();
        var reservas = await contexto.Reservas.Where(r => idsReserva.Contains(r.Id)).ToListAsync();
        contexto.Reservas.RemoveRange(reservas);
        Console.WriteLine($"Reservas borradas: {reservas.Count}");

        // 8) Clientes
        var idsCliente = Rango(Ids.TipoCliente, totalClientes).ToList();
        var clientes = await contexto.Clientes.Where(c => idsCliente.Contains(c.Id)).ToListAsync();
        contexto.Clientes.RemoveRange(clientes);
        Console.WriteLine($"Clientes borrados: {clientes.Count}");

        // 9) Usuarios y empleados DEMO (los turnos que los referenciaban ya se borraron en el paso 1)
        var idsUsuario = Rango(Ids.TipoUsuario, 2).ToList();
        var usuarios = await contexto.Users.Where(u => idsUsuario.Contains(u.Id)).ToListAsync();
        contexto.Users.RemoveRange(usuarios);
        var idsEmpleado = Rango(Ids.TipoEmpleado, 2).ToList();
        var empleados = await contexto.Empleados.Where(e => idsEmpleado.Contains(e.Id)).ToListAsync();
        contexto.Empleados.RemoveRange(empleados);
        Console.WriteLine($"Usuarios DEMO borrados: {usuarios.Count}, empleados DEMO borrados: {empleados.Count}");

        await contexto.SaveChangesAsync();
        await tx.CommitAsync();

        Console.WriteLine("Limpieza completada y confirmada en una sola transacción.");
    }
}
