namespace GIRA.Domain.Enums.Personal;

/// <summary>Qué le toca a una persona en un día del calendario de horario (SRS 5.4, v1.7).</summary>
public enum EstadoDiaHorario
{
    /// <summary>Le toca trabajar ese día.</summary>
    Trabaja = 0,

    /// <summary>Es su día libre: su día fijo de domingo a viernes, o su sábado libre según el grupo.</summary>
    Libra = 1,

    /// <summary>El restaurante está cerrado ese día.</summary>
    Cerrado = 2,
}
