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

/// <summary>Datos para crear o editar un cargo.</summary>
/// <param name="Nombre">Nombre del cargo; obligatorio y único.</param>
/// <param name="Descripcion">Descripción opcional.</param>
/// <param name="RolCuenta">Gerente, Supervisor, Mesero o Cocina; vacío si el cargo aún no tiene cuenta.</param>
/// <param name="Modo">Por turno o por mesas.</param>
/// <param name="CantidadPorTurno">Personas a la vez por turno (0 a 50).</param>
/// <param name="MesasPorEmpleado">Mesas por persona (1 a 50).</param>
public sealed record CargoRequest(
    string Nombre,
    string? Descripcion,
    string? RolCuenta = null,
    ModoPersonal Modo = ModoPersonal.PorTurno,
    int CantidadPorTurno = 0,
    int MesasPorEmpleado = 1);
