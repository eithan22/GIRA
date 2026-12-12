using GIRA.Application.Common;

namespace GIRA.Application.Common.Reservas;

/// <summary>
/// Regla única del plazo de llegada de una reserva (GI-404/GI-226), compartida entre el proceso automático
/// de no-show (<see cref="GIRA.Application.Services.Reservas.ProcesoAutomaticoReservasService"/>) y los DTOs
/// que muestran al cliente la hora límite de llegada.
/// </summary>
public static class PlazoLlegada
{
    /// <summary>
    /// Desde cuándo corre la tolerancia del no-show: el mayor entre el inicio de la franja y el último
    /// registro de la reserva (creación o modificación), en hora local. Así una reserva que el personal
    /// crea (o mueve) con la franja ya empezada tiene su plazo completo y no se marca de inmediato. Para
    /// las reservas hechas antes del inicio, el último registro es anterior y el plazo sigue siendo el inicio.
    /// </summary>
    public static DateTime InicioDelPlazo(DateOnly fecha, TimeOnly horaInicio, DateTime creadoUtc, DateTime? actualizadoUtc)
    {
        var inicio = fecha.ToDateTime(horaInicio);
        var ultimoRegistro = actualizadoUtc is { } modificada && modificada > creadoUtc ? modificada : creadoUtc;
        if (ultimoRegistro == default)
        {
            return inicio; // fila sin auditoría: el plazo corre desde el inicio de la franja
        }

        var registroLocal = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.SpecifyKind(ultimoRegistro, DateTimeKind.Utc), HoraLocalGira.ZonaHoraria);
        return registroLocal > inicio ? registroLocal : inicio;
    }

    /// <summary>
    /// Hora límite de llegada que se muestra al cliente: <see cref="InicioDelPlazo"/> más la tolerancia de
    /// no-show. Si el resultado cae en un día distinto al de la reserva, se limita a 23:59 de ese mismo día.
    /// </summary>
    public static TimeOnly HoraLimiteLlegada(
        DateOnly fecha, TimeOnly horaInicio, DateTime creadoUtc, DateTime? actualizadoUtc, TimeSpan tolerancia)
    {
        var plazo = InicioDelPlazo(fecha, horaInicio, creadoUtc, actualizadoUtc) + tolerancia;
        return plazo.Date > fecha.ToDateTime(TimeOnly.MinValue).Date ? new TimeOnly(23, 59) : TimeOnly.FromDateTime(plazo);
    }
}
