using System.ComponentModel.DataAnnotations;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.DTOs.Personal;

/// <summary>Marcación del turno propio del usuario autenticado.</summary>
public sealed record MarcacionTurnoDto(
    Guid Id,
    DateTimeOffset InicioEn,
    DateTimeOffset? FinEn,
    int MinutosPausa,
    decimal? HorasTrabajadas);

/// <summary>
/// Un empleado activo y su estado en vivo. <c>InicioEn</c> tiene valor solo si está trabajando (tiene un turno abierto).
/// <c>TurnoProlongado</c> marca un turno abierto desde hace más de lo normal (probable ponche de salida olvidado) para que
/// el Administrador lo revise; no cierra el turno. <c>LeTocaHoy</c> dice si le toca trabajar hoy (y el restaurante abre);
/// <c>TurnoTerminado</c> dice si su jornada de hoy ya pasó. <c>DiaLibre</c> y <c>Grupo</c> son su horario.
/// Lo ve únicamente el Administrador.
/// </summary>
public sealed record EquipoEnVivoDto(
    Guid EmpleadoId,
    string Nombre,
    string Apellido,
    string Cargo,
    TurnoFijo? Turno,
    DateTimeOffset? InicioEn,
    bool TurnoProlongado = false,
    DayOfWeek? DiaLibre = null,
    GrupoSabado? Grupo = null,
    bool LeTocaHoy = false,
    bool TurnoTerminado = false);

/// <summary>Datos para cerrar el turno propio, descontando una pausa no negativa.</summary>
public sealed record FinalizarTurnoRequest
{
    [Range(0, 720)]
    public int MinutosPausa { get; init; }
}
