using MediatR;

namespace GIRA.Application.Events.Reservas;

/// <summary>
/// Se publica después de guardar cuando un mesero registra platos para una mesa. Notificaciones avisa a cocina
/// de que hay pedido nuevo.
/// </summary>
/// <param name="MesaNumero">Número de la mesa.</param>
/// <param name="Lineas">Cantidad de platos (líneas) registrados.</param>
public sealed record PlatosRegistradosEvent(int MesaNumero, int Lineas) : INotification;
