using MediatR;

namespace GIRA.Application.Events.Reservas;

/// <summary>Un plato entregado a una mesa, con su cantidad y quien lo pidió.</summary>
/// <param name="PlatoId">Plato de Inventario (define la receta a descontar).</param>
/// <param name="Cantidad">Porciones entregadas.</param>
/// <param name="SolicitadoPor">Persona de la mesa que pidió el plato.</param>
public sealed record PlatoServidoItem(Guid PlatoId, int Cantidad, string SolicitadoPor);

/// <summary>
/// Se publica después de guardar cuando el mesero confirma la entrega de platos a una mesa (Mi atención).
/// Lo usa Inventario para descontar los insumos de cada plato según su receta. Solo lleva las líneas que
/// acaban de pasar a Servido, así que un mismo plato no se descuenta dos veces. <c>UsuarioId</c> es el
/// mesero que atendió y <c>MesaNumero</c> la mesa, para dejarlos en el movimiento de inventario.
/// </summary>
public sealed record PlatosServidosEvent(
    DateOnly Fecha,
    Guid MesaId,
    int MesaNumero,
    Guid UsuarioId,
    IReadOnlyList<PlatoServidoItem> Platos) : INotification;
