using GIRA.Application.Interfaces.Services.Personal;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace GIRA.Infrastructure.Services.Personal;

/// <summary>
/// Cierra en segundo plano los turnos que llevan más de 8 horas abiertos, aunque nadie consulte el ponche.
/// Las lecturas y los ponches ya los cierran al pasar por el servicio; este ciclo cubre el resto para que los
/// reportes no vean turnos abiertos de días anteriores. Cada ciclo crea su propio scope y nunca lanza.
/// </summary>
public sealed class MarcacionesCierreAutomaticoService(
    IServiceScopeFactory scopeFactory,
    TimeProvider reloj,
    ILogger<MarcacionesCierreAutomaticoService> logger) : BackgroundService
{
    /// <summary>Cada cuánto revisa si hay turnos vencidos.</summary>
    public static readonly TimeSpan Intervalo = TimeSpan.FromMinutes(5);

    /// <inheritdoc />
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            using var temporizador = new PeriodicTimer(Intervalo, reloj);
            do
            {
                await EjecutarCicloAsync(stoppingToken);
            }
            while (await temporizador.WaitForNextTickAsync(stoppingToken));
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Apagado normal de la aplicación.
        }
    }

    /// <summary>Un ciclo: cierra los turnos vencidos y registra cuántos cerró (sin datos personales).</summary>
    public async Task EjecutarCicloAsync(CancellationToken cancellationToken)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            var servicio = scope.ServiceProvider.GetRequiredService<IMarcacionTurnoService>();
            var cerrados = await servicio.CerrarTurnosVencidosAsync(cancellationToken);
            if (cerrados > 0)
                logger.LogInformation("Turnos de personal cerrados automáticamente tras 8 horas: {Cerrados}.", cerrados);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Falló el cierre automático de turnos; se reintentará en el siguiente ciclo.");
        }
    }
}
