using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.DTOs.Personal;

/// <summary>Estado de un día del calendario de horario del empleado (v1.7).</summary>
/// <param name="Fecha">Día del calendario.</param>
/// <param name="Estado">Si trabaja, libra o el restaurante está cerrado.</param>
public sealed record DiaCalendarioDto(DateOnly Fecha, EstadoDiaHorario Estado);
