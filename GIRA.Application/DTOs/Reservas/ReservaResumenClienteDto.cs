namespace GIRA.Application.DTOs.Reservas;

/// <summary>
/// Una reserva vigente en la lista pública por teléfono (GI-184/185). Deliberadamente sin código, nombre,
/// teléfono ni ids internos: ver una reserva en esta lista no debe bastar para cancelarla (eso sigue
/// exigiendo el código, vía <see cref="ConsultarReservaRequest"/> y <see cref="CancelarReservaRequest"/>).
/// </summary>
/// <param name="Fecha">Fecha de la reserva.</param>
/// <param name="FranjaNombre">Nombre de la franja horaria.</param>
/// <param name="FranjaHoraInicio">Hora de inicio de la franja.</param>
/// <param name="FranjaHoraFin">Hora de fin de la franja.</param>
/// <param name="Personas">Cantidad de personas.</param>
/// <param name="Estado">Estado de la reserva, como texto.</param>
/// <param name="ZonaNombre">Nombre de la zona de la mesa asignada.</param>
/// <param name="HoraLimiteLlegada">Hora límite de llegada antes de que se libere la mesa.</param>
/// <param name="PuedeCancelar">True si todavía se puede cancelar (Confirmada y dentro del límite de cancelación).</param>
public record ReservaResumenClienteDto(
    DateOnly Fecha,
    string FranjaNombre,
    TimeOnly FranjaHoraInicio,
    TimeOnly FranjaHoraFin,
    int Personas,
    string Estado,
    string ZonaNombre,
    TimeOnly HoraLimiteLlegada,
    bool PuedeCancelar);
