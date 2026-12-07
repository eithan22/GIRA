using MediatR;

namespace GIRA.Application.Events.Inventario;

/// <summary>
/// Se publica, después de guardar, cuando una alerta de inventario deja de estar abierta: se atendió, se descartó o
/// el sistema la cerró porque el stock volvió a estar sobre el punto de reorden. Notificaciones quita los avisos
/// que nacieron de ella. Solo lleva el id de la alerta.
/// </summary>
public sealed record AlertaInventarioResueltaEvent(Guid AlertaId) : INotification;
