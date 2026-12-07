using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.Common.Personal;

/// <summary>Zona del salón con sus mesas activas, leída de Reservas para calcular cuántos meseros hacen falta.</summary>
public sealed record ZonaMesas(Guid Id, string Nombre, int Mesas);

/// <summary>Lo que falta por contratar en un puesto (cargo, zona y turno).</summary>
public sealed record PuestoFaltante(Guid CargoId, Guid? ZonaId, TurnoFijo Turno, int Hay, int Necesarios)
{
    /// <summary>Personas que faltan para cubrir todos los días, sábados incluidos.</summary>
    public int Faltan => Math.Max(0, Necesarios - Hay);
}

/// <summary>Zona, turno y descanso que el sistema le asigna a una persona nueva.</summary>
public sealed record AsignacionHorario(Guid? ZonaId, TurnoFijo Turno, DayOfWeek DiaLibre, GrupoSabado Grupo);

/// <summary>
/// Reglas fijas de turnos y personal (SRS 5.4, v1.7):
/// <list type="bullet">
/// <item>Dos turnos de 8 horas: Mañana (08:00–16:00) y Tarde (16:00–24:00). Se llega 15 minutos antes a ponchar.</item>
/// <item>Cada empleado libra un día fijo de domingo a viernes y un sábado sí y otro no (grupos A y B): 48 h y 40 h, 44 h de promedio.</item>
/// <item>Como cada sábado trabaja solo la mitad, por cada persona que debe estar trabajando se contratan dos.</item>
/// </list>
/// Es lógica pura, sin base de datos, para poder probarla sola.
/// </summary>
public static class PlantillaPersonal
{
    /// <summary>Horas de la semana más larga (6 días de 8 horas); va en <see cref="Empleado.HorasMaximasSemana"/>.</summary>
    public const int HorasMaximasSemana = 48;

    private static readonly TurnoFijo[] Turnos = [TurnoFijo.Manana, TurnoFijo.Tarde];

    /// <summary>Día libre fijo de todo el personal: domingo. El sábado se turna por grupos (A y B).</summary>
    public const DayOfWeek DiaLibreFijo = DayOfWeek.Sunday;

    /// <summary>Hora de entrada y de salida de un turno.</summary>
    /// <remarks>shortcut: TimeOnly no admite 24:00, así que la Tarde termina a las 23:59; cambiar si un turno llega a cruzar la medianoche.</remarks>
    public static (TimeOnly Inicio, TimeOnly Fin) Horario(TurnoFijo turno) => turno == TurnoFijo.Manana
        ? (new TimeOnly(8, 0), new TimeOnly(16, 0))
        : (new TimeOnly(16, 0), new TimeOnly(23, 59));

    /// <summary>Días de la semana en que trabaja: todos menos su día libre. El sábado se incluye porque lo trabaja una semana sí y otra no.</summary>
    public static IEnumerable<DayOfWeek> DiasDeTrabajo(DayOfWeek diaLibre) =>
        Enum.GetValues<DayOfWeek>().Where(d => d != diaLibre);

    /// <summary>Cuántos hay y cuántos hacen falta en cada puesto de todos los cargos, con o sin tipo de cuenta.</summary>
    public static IReadOnlyList<PuestoFaltante> Puestos(IEnumerable<Cargo> cargos, IReadOnlyCollection<Empleado> empleados, IReadOnlyCollection<ZonaMesas> zonas)
    {
        var puestos = new List<PuestoFaltante>();
        foreach (var cargo in cargos)
        {
            // Por mesas: un puesto por zona. Por turno: un solo puesto sin zona.
            var porZona = cargo.Modo == ModoPersonal.PorMesas
                ? zonas.Select(z => ((Guid?)z.Id, (int)Math.Ceiling(z.Mesas / (double)Math.Max(1, cargo.MesasPorEmpleado))))
                : new[] { ((Guid?)null, cargo.CantidadPorTurno) };
            foreach (var (zonaId, porTurno) in porZona)
            {
                foreach (var turno in Turnos)
                {
                    puestos.Add(new PuestoFaltante(cargo.Id, zonaId, turno, DelPuesto(empleados, cargo.Id, zonaId, turno).Count(), porTurno * 2));
                }
            }
        }

        return puestos;
    }

    /// <summary>
    /// Asigna zona, turno y descanso donde más falta gente de ese cargo. Devuelve null si el cargo ya está completo:
    /// en ese caso no hay turno donde ponerlo a trabajar y no se debe contratar.
    /// </summary>
    public static AsignacionHorario? Asignar(Cargo cargo, IReadOnlyCollection<Empleado> empleados, IReadOnlyCollection<ZonaMesas> zonas)
    {
        var mejor = Puestos([cargo], empleados, zonas).Where(p => p.Faltan > 0).MaxBy(p => p.Faltan);
        if (mejor is null)
        {
            return null;
        }

        // Grupo de sábado más chico en ese puesto, para que el sábado quede parejo.
        var pares = DelPuesto(empleados, cargo.Id, mejor.ZonaId, mejor.Turno).ToList();
        var diaLibre = DiaLibreFijo;
        var enA = pares.Count(e => e.Grupo == GrupoSabado.A);
        var grupo = enA <= pares.Count - enA ? GrupoSabado.A : GrupoSabado.B;
        return new AsignacionHorario(mejor.ZonaId, mejor.Turno, diaLibre, grupo);
    }

    /// <summary>
    /// Personas activas de un cargo en un turno. Si el puesto no tiene zona (cargos por turno), cuentan todas sin importar
    /// la zona que tengan como etiqueta; en los cargos por mesas, solo las de esa zona.
    /// </summary>
    private static IEnumerable<Empleado> DelPuesto(IEnumerable<Empleado> empleados, Guid cargoId, Guid? zonaId, TurnoFijo turno) =>
        empleados.Where(e => e.Activo && e.CargoId == cargoId && (zonaId is null || e.ZonaId == zonaId) && e.Turno == turno);
}
