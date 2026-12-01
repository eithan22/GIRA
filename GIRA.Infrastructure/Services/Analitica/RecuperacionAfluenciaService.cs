using GIRA.Application.DTOs.Analitica;
using GIRA.Application.Interfaces.Repository.Analitica;
using GIRA.Application.Interfaces.Services.Analitica;
using GIRA.Domain.Entities.Analitica;
using GIRA.Domain.Enums.Reservas;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Infrastructure.Services.Analitica;

public sealed class RecuperacionAfluenciaService(
    GiraDbContext contexto, IRegistroAfluenciaRepository registros) : IRecuperacionAfluenciaService
{
    public async Task<RecuperacionAfluenciaDto> RecuperarAsync(
        DateOnly desde, DateOnly hasta, CancellationToken cancellationToken)
    {
        var reservas = await contexto.Reservas.AsNoTracking()
            .Where(r => r.Fecha >= desde && r.Fecha <= hasta &&
                        (r.Estado == EstadoReserva.Completada || r.Estado == EstadoReserva.NoAsistio))
            .Select(r => new { r.Id, r.Fecha, r.FranjaHorariaId, r.Estado, r.Personas, r.PersonasReales })
            .ToListAsync(cancellationToken);
        var visitas = await contexto.VisitasSinReserva.AsNoTracking()
            .Where(v => v.Fecha >= desde && v.Fecha <= hasta)
            .Select(v => new { v.Id, v.Fecha, v.FranjaHorariaId, v.PersonasReales })
            .ToListAsync(cancellationToken);

        var hechos = reservas.Select(r => new RegistroAfluencia
        {
            ReferenciaId = r.Id,
            Origen = OrigenRegistroAfluencia.Reserva,
            Tipo = r.Estado == EstadoReserva.Completada
                ? TipoRegistroAfluencia.VisitaCompletada : TipoRegistroAfluencia.ReservaNoAsistida,
            Fecha = r.Fecha,
            FranjaHorariaId = r.FranjaHorariaId,
            Personas = r.Estado == EstadoReserva.Completada
                ? r.PersonasReales ?? throw new InvalidOperationException(
                    $"La reserva completada {r.Id} no tiene personas reales registradas.")
                : r.Personas
        }).Concat(visitas.Select(v => new RegistroAfluencia
        {
            ReferenciaId = v.Id,
            Origen = OrigenRegistroAfluencia.VisitaSinReserva,
            Tipo = TipoRegistroAfluencia.VisitaCompletada,
            Fecha = v.Fecha,
            FranjaHorariaId = v.FranjaHorariaId,
            Personas = v.PersonasReales
        })).ToList();

        var invalido = hechos.FirstOrDefault(r => r.ReferenciaId == Guid.Empty ||
            r.FranjaHorariaId == Guid.Empty || r.Fecha == default || r.Personas <= 0);
        if (invalido is not null)
            throw new InvalidOperationException(
                $"El registro de origen {invalido.Origen} {invalido.ReferenciaId} contiene datos inválidos para Analítica.");

        foreach (var hecho in hechos)
            await registros.RegistrarAsync(hecho, cancellationToken);

        return new RecuperacionAfluenciaDto(
            reservas.Count(r => r.Estado == EstadoReserva.Completada),
            reservas.Count(r => r.Estado == EstadoReserva.NoAsistio),
            visitas.Count);
    }
}
