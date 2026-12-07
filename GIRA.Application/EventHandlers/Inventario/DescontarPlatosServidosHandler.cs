using GIRA.Application.Events.Reservas;
using GIRA.Application.Interfaces.Services.Inventario;
using GIRA.Domain.Exceptions.Inventario;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace GIRA.Application.EventHandlers.Inventario;

/// <summary>
/// Al confirmar el mesero que se sirvieron platos a una mesa (Mi atención), descuenta del stock los insumos de cada
/// plato según su receta. Reintenta si otro movimiento cambió el mismo insumo a la vez.
/// </summary>
public class DescontarPlatosServidosHandler : INotificationHandler<PlatosServidosEvent>
{
    private const int MaxIntentos = 3;
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<DescontarPlatosServidosHandler> _logger;

    /// <summary>Crea el handler.</summary>
    public DescontarPlatosServidosHandler(IServiceScopeFactory scopes, ILogger<DescontarPlatosServidosHandler> logger)
    {
        _scopes = scopes;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task Handle(PlatosServidosEvent notification, CancellationToken cancellationToken)
    {
        for (var intento = 1; ; intento++)
        {
            // Scope propio por intento: si Inventario falla, no deja cambios a medias.
            using var scope = _scopes.CreateScope();
            var movimientos = scope.ServiceProvider.GetRequiredService<IMovimientoInventarioService>();
            try
            {
                await movimientos.RegistrarSalidasPorPlatosAsync(notification, cancellationToken);
                return;
            }
            catch (InventarioConflictoConcurrenciaException) when (intento < MaxIntentos)
            {
                _logger.LogInformation("Conflicto al descontar platos servidos; intento {Intento} de {Max}.", intento + 1, MaxIntentos);
            }
        }
    }
}
