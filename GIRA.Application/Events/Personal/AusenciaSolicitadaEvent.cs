using GIRA.Domain.Enums.Personal;
using MediatR;

namespace GIRA.Application.Events.Personal;

/// <summary>
/// Se publica cuando alguien solicita una ausencia (el empleado desde Mi horario o el Administrador al registrarla),
/// después de guardarla. Configuración lo convierte en un aviso para el Administrador.
/// El nombre viaja solo para que el aviso se entienda; el publicador registra solo el Id de la ausencia en el log.
/// </summary>
/// <param name="AusenciaId">Ausencia que se acaba de solicitar.</param>
/// <param name="NombreEmpleado">Nombre y apellido del empleado que pide la ausencia.</param>
/// <param name="Tipo">Vacaciones, permiso o licencia.</param>
/// <param name="FechaDesde">Primer día pedido.</param>
/// <param name="FechaHasta">Último día pedido.</param>
public sealed record AusenciaSolicitadaEvent(
    Guid AusenciaId,
    string NombreEmpleado,
    TipoAusencia Tipo,
    DateOnly FechaDesde,
    DateOnly FechaHasta) : INotification;
