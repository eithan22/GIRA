using MediatR;

namespace GIRA.Application.Events.Reservas;

/// <summary>
/// Se publica después de guardar cuando cocina marca un plato como listo. Notificaciones avisa al mesero que lo
/// registró (<paramref name="UsuarioId"/>) para que lo lleve a la mesa.
/// </summary>
/// <param name="UsuarioId">Mesero que registró el plato.</param>
/// <param name="PedidoId">Línea que quedó lista.</param>
/// <param name="PlatoNombre">Nombre del plato.</param>
/// <param name="MesaNumero">Número de la mesa a la que va.</param>
/// <param name="SolicitadoPor">Persona de la mesa que lo pidió.</param>
public sealed record PlatoListoEvent(Guid UsuarioId, Guid PedidoId, string PlatoNombre, int MesaNumero, string SolicitadoPor) : INotification;
