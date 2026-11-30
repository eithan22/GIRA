namespace GIRA.Domain.Entities.Personal;

/// <summary>Persona a quien llamar si al empleado le pasa algo. Un empleado tiene uno o más.</summary>
public class ContactoEmergencia
{
    /// <summary>Nombre de la persona.</summary>
    public string Nombre { get; set; } = string.Empty;

    /// <summary>Parentesco con el empleado (madre, esposo, hermana…).</summary>
    public string Parentesco { get; set; } = string.Empty;

    /// <summary>Teléfono dominicano de 10 dígitos.</summary>
    public string Telefono { get; set; } = string.Empty;
}
