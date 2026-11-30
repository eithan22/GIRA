using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.DTOs.Personal;

/// <summary>Cargo tal como se entrega al cliente.</summary>
/// <param name="Id">Identificador del cargo.</param>
/// <param name="Nombre">Nombre del cargo.</param>
/// <param name="Descripcion">Descripción opcional.</param>
/// <param name="RolCuenta">Rol de la cuenta de GIRA de sus empleados; sin rol no se puede contratar.</param>
/// <param name="Modo">Cómo se calcula cuánta gente hace falta por turno.</param>
/// <param name="CantidadPorTurno">Personas a la vez por turno, si el modo es por turno.</param>
/// <param name="MesasPorEmpleado">Mesas por persona, si el modo es por mesas.</param>
public sealed record CargoDto(Guid Id, string Nombre, string? Descripcion, string? RolCuenta, ModoPersonal Modo, int CantidadPorTurno, int MesasPorEmpleado);
