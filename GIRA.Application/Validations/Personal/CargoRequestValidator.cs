using FluentValidation;
using GIRA.Application.DTOs.Personal;
using GIRA.Domain.Constants;

namespace GIRA.Application.Validations.Personal;

/// <summary>Reglas de formato para crear o editar un cargo. La unicidad del nombre la revisa el servicio.</summary>
public class CargoRequestValidator : AbstractValidator<CargoRequest>
{
    // Las cuentas de Administrador no salen de un cargo: se crean en Seguridad.
    private static readonly string[] RolesDeEmpleado = [Roles.Gerente, Roles.Supervisor, Roles.Mesero, Roles.Cocina];

    /// <summary>Define las reglas de nombre, descripción, rol de cuenta y personal por turno.</summary>
    public CargoRequestValidator()
    {
        RuleFor(x => x.Nombre)
            .NotEmpty().WithMessage("El nombre del cargo es obligatorio.")
            .MaximumLength(100).WithMessage("El nombre del cargo no puede superar 100 caracteres.")
            .Matches(@"^[\p{L}\s'-]+$").WithMessage("Escribe el nombre del cargo solo con letras.");

        RuleFor(x => x.Descripcion)
            .MaximumLength(250).WithMessage("La descripción no puede superar 250 caracteres.");

        RuleFor(x => x.RolCuenta)
            .Must(r => string.IsNullOrWhiteSpace(r) || RolesDeEmpleado.Contains(r.Trim()))
            .WithMessage("El tipo de cuenta debe ser Gerente, Supervisor, Mesero o Cocina.");

        RuleFor(x => x.Modo).IsInEnum().WithMessage("La forma de calcular el personal no es válida.");

        RuleFor(x => x.CantidadPorTurno)
            .InclusiveBetween(0, 50).WithMessage("Las personas por turno van de 0 a 50.");

        RuleFor(x => x.MesasPorEmpleado)
            .InclusiveBetween(1, 50).WithMessage("Las mesas por empleado van de 1 a 50.");
    }
}
