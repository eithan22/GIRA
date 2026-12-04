using GIRA.Application.DTOs.Analitica;
using GIRA.Application.Interfaces.Repository.Analitica;
using GIRA.Application.Interfaces.Services.Analitica;

namespace GIRA.Application.Services.Analitica;

public sealed record OpcionesHistorialModelo(IReadOnlyCollection<Guid> RegistrosExcluidos);

public sealed class HistorialAfluenciaService(
    IRegistroAfluenciaRepository registros, OpcionesHistorialModelo opciones) : IHistorialAfluenciaService
{
    public Task<IReadOnlyList<HistorialAfluenciaDto>> ConsultarAsync(
        DateOnly desde, DateOnly hasta, CancellationToken cancellationToken) =>
        registros.ConsultarAsync(desde, hasta, cancellationToken);

    public Task<IReadOnlyList<HistorialAfluenciaDto>> ConsultarParaModeloAsync(
        DateOnly desde, DateOnly hasta, CancellationToken cancellationToken) =>
        registros.ConsultarParaModeloAsync(desde, hasta, opciones.RegistrosExcluidos, cancellationToken);
}
