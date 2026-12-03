using GIRA.Application.DTOs.Analitica;

namespace GIRA.Application.Interfaces.Services.Analitica;

public interface IRecuperacionAfluenciaService
{
    Task<RecuperacionAfluenciaDto> RecuperarAsync(DateOnly desde, DateOnly hasta, CancellationToken cancellationToken);
}
