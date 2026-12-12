using GIRA.Domain.Entities.Reservas;

namespace GIRA.Application.Interfaces.Repository.Reservas;

/// <summary>
/// Una reserva vigente de un teléfono, sin seguimiento de cambios, con el nombre de la franja y de la zona
/// (GI-184/185). Insumo de <see cref="IReservaRepository.ListarVigentesPorTelefonoAsync"/>; el servicio decide
/// qué mostrar al cliente (<c>ReservaResumenClienteDto</c>), nunca el repositorio.
/// </summary>
/// <param name="Reserva">La reserva (fecha, personas, estado y auditoría para calcular la hora límite de llegada).</param>
/// <param name="FranjaNombre">Nombre de la franja horaria.</param>
/// <param name="HoraInicio">Hora local de inicio de la franja.</param>
/// <param name="HoraFin">Hora local de fin de la franja.</param>
/// <param name="ZonaNombre">Nombre de la zona de la mesa asignada.</param>
public sealed record ReservaVigenteConDetalle(Reserva Reserva, string FranjaNombre, TimeOnly HoraInicio, TimeOnly HoraFin, string ZonaNombre);
