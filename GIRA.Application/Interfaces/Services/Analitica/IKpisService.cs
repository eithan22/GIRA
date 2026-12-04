using GIRA.Application.DTOs.Analitica;

namespace GIRA.Application.Interfaces.Services.Analitica;

/// <summary>Consulta los indicadores de Analítica.</summary>
public interface IKpisService
{
    /// <summary>Calcula los indicadores para un intervalo inclusivo de fechas locales.</summary>
    Task<KpisDto> ConsultarAsync(DateOnly desde, DateOnly hasta, CancellationToken cancellationToken);

    /// <summary>Cuenta reservas por fecha de servicio, independientemente de su estado.</summary>
    Task<int> ContarReservasPorFechaServicioAsync(DateOnly desde, DateOnly hasta, CancellationToken cancellationToken);

    /// <summary>Cuenta reservas actualmente no asistidas por fecha de servicio.</summary>
    Task<int> ContarReservasNoAsistidasAsync(DateOnly desde, DateOnly hasta, CancellationToken cancellationToken);

    /// <summary>Cuenta reservas actualmente canceladas por fecha de servicio.</summary>
    Task<int> ContarReservasCanceladasAsync(DateOnly desde, DateOnly hasta, CancellationToken cancellationToken);

    /// <summary>Suma las personas atendidas en visitas sin reserva por fecha de servicio.</summary>
    Task<long> SumarPersonasSinReservaAsync(DateOnly desde, DateOnly hasta, CancellationToken cancellationToken);
}
