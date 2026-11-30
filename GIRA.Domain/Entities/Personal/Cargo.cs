using GIRA.Domain.Base;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Domain.Entities.Personal;

/// <summary>
/// Cargo que puede ocupar un empleado del restaurante, por ejemplo mesero, cocinero,
/// bartender o anfitrión. Clasifica al personal y sirve de base para calcular el
/// personal requerido por cargo.
/// </summary>
public class Cargo : BaseEntity
{
    /// <summary>Nombre del cargo. Debe ser único en el restaurante.</summary>
    public string Nombre { get; set; } = string.Empty;

    /// <summary>Descripción opcional de las funciones del cargo.</summary>
    public string? Descripcion { get; set; }

    /// <summary>Rol de la cuenta de GIRA que reciben los empleados de este cargo. Sin rol no se puede contratar.</summary>
    public string? RolCuenta { get; set; }

    /// <summary>Cómo se calcula cuánta gente de este cargo hace falta por turno.</summary>
    public ModoPersonal Modo { get; set; } = ModoPersonal.PorTurno;

    /// <summary>Personas que deben trabajar a la vez en cada turno, si el modo es por turno.</summary>
    public int CantidadPorTurno { get; set; }

    /// <summary>Mesas que atiende cada persona, si el modo es por mesas.</summary>
    public int MesasPorEmpleado { get; set; } = 1;
}
