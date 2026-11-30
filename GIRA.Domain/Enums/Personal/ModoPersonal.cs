namespace GIRA.Domain.Enums.Personal;

/// <summary>Cómo se calcula cuánta gente de un cargo debe trabajar en cada turno.</summary>
public enum ModoPersonal
{
    /// <summary>Una cantidad fija por turno (ej. 2 cocineros).</summary>
    PorTurno,

    /// <summary>Según las mesas activas de cada zona (ej. 1 mesero por mesa).</summary>
    PorMesas
}
