namespace GIRA.Application.DTOs.Analitica;

/// <summary>Registros de origen revisados durante la recuperación de afluencia.</summary>
public sealed record RecuperacionAfluenciaDto(
    int ReservasCompletadas, int ReservasNoAsistidas, int VisitasSinReserva);
