using GIRA.Application.Common;
using GIRA.Application.DTOs.Inventario;
using GIRA.Application.EventHandlers.Inventario;
using GIRA.Application.Events.Reservas;
using GIRA.Application.Interfaces.Services.Inventario;
using GIRA.Domain.Exceptions.Inventario;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace GIRA.Tests.Inventario;

/// <summary>Si el descuento de una visita choca con otro movimiento del mismo insumo, se reintenta y no se pierde.</summary>
public class SalidaTeoricaReintentoTests
{
    [Fact]
    public async Task Un_Choque_De_Concurrencia_Se_Reintenta_Y_La_Visita_Se_Descuenta()
    {
        var servicio = new ServicioQueChoca(choques: 2);

        await Handler(servicio).Handle(Visita(), default);

        Assert.Equal(3, servicio.Llamadas);
    }

    [Fact]
    public async Task Si_Sigue_Chocando_Despues_De_3_Intentos_El_Error_Sube()
    {
        var servicio = new ServicioQueChoca(choques: 5);

        await Assert.ThrowsAsync<InventarioConflictoConcurrenciaException>(() => Handler(servicio).Handle(Visita(), default));
        Assert.Equal(3, servicio.Llamadas);
    }

    private static VisitaCompletadaEvent Visita() => new(new DateOnly(2026, 12, 4), Guid.NewGuid(), 4, ConReserva: true, VisitaId: Guid.NewGuid());

    private static SalidaTeoricaPorVisitaHandler Handler(ServicioQueChoca servicio)
    {
        var proveedor = new ServiceCollection().AddSingleton<IMovimientoInventarioService>(servicio).BuildServiceProvider();
        return new SalidaTeoricaPorVisitaHandler(proveedor.GetRequiredService<IServiceScopeFactory>(), NullLogger<SalidaTeoricaPorVisitaHandler>.Instance);
    }

    private sealed class ServicioQueChoca(int choques) : IMovimientoInventarioService
    {
        public int Llamadas { get; private set; }

        public Task<bool> RegistrarSalidasTeoricasAsync(DateOnly fecha, int personas, bool conReserva, Guid visitaId, CancellationToken cancellationToken)
        {
            Llamadas++;
            return Llamadas <= choques
                ? throw new InventarioConflictoConcurrenciaException("choque", new Exception())
                : Task.FromResult(true);
        }

        public Task<OperationResult<MovimientoDto>> RegistrarAsync(RegistrarMovimientoRequest request, Guid? usuarioId, CancellationToken cancellationToken) => throw new NotSupportedException();
        public Task<OperationResult<KardexDto>> KardexAsync(KardexRequest request, CancellationToken cancellationToken) => throw new NotSupportedException();
        public Task<OperationResult<ConteoFisicoResultadoDto>> ConteoFisicoAsync(ConteoFisicoRequest request, Guid? usuarioId, CancellationToken cancellationToken) => throw new NotSupportedException();
    }
}
