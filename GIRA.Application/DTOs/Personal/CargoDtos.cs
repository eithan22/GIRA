using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.DTOs.Personal;

/// <summary>Cargo tal como se entrega al cliente.</summary>
/// <param name="Id">Identificador del cargo.</param>
/// <param name="Nombre">Nombre del cargo.</param>
/// <param name="Descripcion">Descripción opcional.</param>
/// <param name="RolCuenta">Rol de la cuenta de GIRA de sus empleados; si el cargo no tiene uno propio, es Empleado.</param>
/// <param name="Modo">Cómo se calcula cuánta gente hace falta por turno.</param>
/// <param name="CantidadPorTurno">Personas a la vez por turno, si el modo es por turno.</param>
/// <param name="MesasPorEmpleado">Mesas por persona, si el modo es por mesas.</param>
public sealed record CargoDto(Guid Id, string Nombre, string? Descripcion, string? RolCuenta, ModoPersonal Modo, int CantidadPorTurno, int MesasPorEmpleado);

/// <summary>Cargo nuevo que agrega el Administrador además de los fijos.</summary>
/// <param name="Nombre">Nombre único del cargo, hasta 100 caracteres.</param>
/// <param name="Descripcion">Descripción opcional, hasta 250 caracteres.</param>
/// <param name="RolCuenta">Rol de cuenta de sus empleados: Gerente, Supervisor, Mesero o Cocina. Null = Empleado.</param>
/// <param name="Modo">Por turno (personas a la vez) o por mesas (mesas que atiende cada persona).</param>
/// <param name="CantidadPorTurno">Personas a la vez por turno; se usa si el modo es por turno.</param>
/// <param name="MesasPorEmpleado">Mesas por persona; se usa si el modo es por mesas.</param>
public sealed record CargoRequest(string Nombre, string? Descripcion, string? RolCuenta, ModoPersonal Modo, int CantidadPorTurno, int MesasPorEmpleado);

/// <summary>
/// Nueva cantidad de un cargo: personas a la vez por turno si el cargo es por turno, o mesas por persona si es por mesas.
/// No cambia el tipo de cuenta ni el modo de conteo.
/// </summary>
/// <param name="Cantidad">Entre 1 y 50.</param>
public sealed record CambiarCantidadCargoRequest(int Cantidad);

/// <summary>Nuevo nombre de un cargo. Solo cambia el nombre: el tipo de cuenta, el modo y la cantidad se quedan igual.</summary>
/// <param name="Nombre">Nombre único del cargo, hasta 100 caracteres.</param>
public sealed record CambiarNombreCargoRequest(string Nombre);
