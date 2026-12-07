using FluentValidation;
using GIRA.Application.Common.Personal;
using GIRA.Application.DTOs.Personal;

namespace GIRA.Application.Validations.Personal;

/// <summary>
/// Reglas de formato para contratar o editar un empleado (SRS 5.4, v1.7). Los campos de texto solo aceptan letras
/// y los numéricos solo dígitos; el correo es la única excepción. La unicidad de la cédula y del correo, y el cargo,
/// los revisa el servicio.
/// </summary>
public class EmpleadoRequestValidator : AbstractValidator<EmpleadoRequest>
{
    // Letras (con tildes y ñ), espacios, guion y apóstrofo, para nombres como «María-José» u «O'Neil».
    private const string SoloLetras = @"^[\p{L}\s'-]+$";
    private const string TelefonoDominicano = @"^(809|829|849)\d{7}$";
    private const string MensajeTelefono = "Usa un teléfono dominicano: 809, 829 u 849 y 7 dígitos, sin guiones.";

    /// <summary>Define las reglas de datos personales, contactos de emergencia, contrato y horario.</summary>
    public EmpleadoRequestValidator()
    {
        RuleFor(x => x.Nombre)
            .NotEmpty().WithMessage("El nombre es obligatorio.")
            .MaximumLength(100).WithMessage("El nombre no puede superar 100 caracteres.")
            .Matches(SoloLetras).WithMessage("Escribe el nombre solo con letras.");

        RuleFor(x => x.Apellido)
            .NotEmpty().WithMessage("El apellido es obligatorio.")
            .MaximumLength(100).WithMessage("El apellido no puede superar 100 caracteres.")
            .Matches(SoloLetras).WithMessage("Escribe el apellido solo con letras.");

        RuleFor(x => x.Cedula)
            .Matches(@"^\d{11}$").WithMessage("La cédula debe tener 11 dígitos, sin guiones.");

        RuleFor(x => x.Telefono)
            .NotEmpty().WithMessage("El teléfono es obligatorio.")
            .Matches(TelefonoDominicano).WithMessage(MensajeTelefono);

        // Con cuenta, el correo es obligatorio: con él entra a GIRA. Fuera de plataforma es opcional.
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("El correo es obligatorio: con él entra a GIRA.")
            .When(x => x.ConCuenta);

        RuleFor(x => x.Email)
            .EmailAddress().WithMessage("El correo no tiene un formato válido.")
            .MaximumLength(256).WithMessage("El correo no puede superar 256 caracteres.");

        RuleFor(x => x.Contactos)
            .NotEmpty().WithMessage("Agrega al menos un contacto de emergencia.");

        RuleForEach(x => x.Contactos).ChildRules(contacto =>
        {
            contacto.RuleFor(c => c.Nombre)
                .NotEmpty().WithMessage("Escribe a quién llamar en una emergencia.")
                .MaximumLength(100).WithMessage("El nombre del contacto no puede superar 100 caracteres.")
                .Matches(SoloLetras).WithMessage("Escribe el nombre del contacto solo con letras.");
            contacto.RuleFor(c => c.Parentesco)
                .NotEmpty().WithMessage("Escribe el parentesco del contacto.")
                .MaximumLength(50).WithMessage("El parentesco no puede superar 50 caracteres.")
                .Matches(SoloLetras).WithMessage("Escribe el parentesco solo con letras.");
            contacto.RuleFor(c => c.Telefono)
                .Matches(TelefonoDominicano).WithMessage(MensajeTelefono);
        });

        RuleFor(x => x.CargoId)
            .NotEqual(Guid.Empty).WithMessage("Debes indicar el cargo del empleado.");

        RuleFor(x => x.FechaIngreso)
            .NotEqual(default(DateOnly)).WithMessage("Indica la fecha de ingreso.");

        RuleFor(x => x.Sueldo)
            .GreaterThan(0).WithMessage("El sueldo debe ser mayor que cero.")
            .LessThan(10_000_000).WithMessage("El sueldo es demasiado alto.");

        RuleFor(x => x.Turno).IsInEnum().WithMessage("El turno no es válido.");
        RuleFor(x => x.DiaLibre)
            .Must(d => d is null || d == PlantillaPersonal.DiaLibreFijo)
            .WithMessage("El día libre es domingo para todo el personal.");
    }
}
