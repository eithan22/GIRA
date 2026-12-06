using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.Common.Personal;

/// <summary>
/// Regla del calendario de horario (SRS 5.4, v1.7). Cada empleado libra un día fijo de domingo a viernes.
/// Con grupos A y B, el grupo libra un sábado sí y otro no (el grupo A libra los sábados de las semanas pares contadas desde
/// <see cref="SabadoReferencia"/>, y el B los de las impares).
/// Es lógica pura, sin base de datos, para poder probarla sola.
/// </summary>
public static class CalendarioHorario
{
    /// <summary>Un sábado cualquiera que marca el inicio de la rotación de grupos (semana 0: libra el grupo A).</summary>
    public static readonly DateOnly SabadoReferencia = new(2027, 1, 2);

    /// <summary>
    /// Estado de un día para un empleado. Si el restaurante está cerrado, el día es Cerrado aunque le toque libre.
    /// Requiere que el empleado tenga día libre (su horario ya asignado).
    /// </summary>
    /// <param name="empleado">Empleado con horario asignado.</param>
    /// <param name="fecha">Día a evaluar.</param>
    /// <param name="restauranteAbierto">Si el restaurante abre ese día.</param>
    public static EstadoDiaHorario Estado(Empleado empleado, DateOnly fecha, bool restauranteAbierto) =>
        Estado(empleado.DiaLibre, empleado.Grupo, fecha, restauranteAbierto);

    /// <summary>
    /// Igual que <see cref="Estado(Empleado, DateOnly, bool)"/>, pero con solo el día libre y el grupo del sábado,
    /// para quien tiene esos datos a la mano sin cargar la entidad (por ejemplo, el equipo en vivo).
    /// </summary>
    public static EstadoDiaHorario Estado(DayOfWeek? diaLibre, GrupoSabado? grupo, DateOnly fecha, bool restauranteAbierto)
    {
        if (!restauranteAbierto)
        {
            return EstadoDiaHorario.Cerrado;
        }

        if (fecha.DayOfWeek == DayOfWeek.Saturday)
        {
            // Grupos A y B: el sábado de semana par libra A y el de semana impar libra B.
            var semanaPar = (fecha.DayNumber - SabadoReferencia.DayNumber) / 7 % 2 == 0;
            var libra = grupo == GrupoSabado.B ? !semanaPar : semanaPar;
            return libra ? EstadoDiaHorario.Libra : EstadoDiaHorario.Trabaja;
        }

        return fecha.DayOfWeek == diaLibre ? EstadoDiaHorario.Libra : EstadoDiaHorario.Trabaja;
    }
}
