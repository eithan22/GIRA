using FluentValidation;
using GIRA.Application.DTOs.Personal;
using GIRA.Domain.Constants;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.Validations.Personal;

/// <summary>
/// Reglas de un cargo nuevo: nombre, tipo de cuenta (opcional: sin cuenta) y cantidad según el modo de conteo.
/// El Administrador no se asigna por cargo, así que no es un tipo de cuenta válido.
/// </summary>
public class CargoRequestValidator : AbstractValidator<CargoRequest>
{
    private static readonly string[] RolesPermitidos = [Roles.Gerente, Roles.Supervisor, Roles.Mesero, Roles.Cocina, Roles.Empleado];

    /// <summary>Define las reglas del nombre, la descripción, el tipo de cuenta y las cantidades.</summary>
    public CargoRequestValidator()
    {
        RuleFor(x => x.Nombre)
            .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("El nombre del cargo es obligatorio.")
            .MaximumLength(100).WithMessage("El nombre no puede superar 100 caracteres.");

        RuleFor(x => x.Descripcion)
            .MaximumLength(250).WithMessage("La descripción no puede superar 250 caracteres.");

        // Sin tipo de cuenta (null): el cargo se contrata fuera de plataforma, sin usuario de GIRA.
        RuleFor(x => x.RolCuenta)
            .Must(r => r is null || RolesPermitidos.Contains(r)).WithMessage("El tipo de cuenta no es válido.");

        RuleFor(x => x.Modo).IsInEnum().WithMessage("El modo de conteo no es válido.");

        When(x => x.Modo == ModoPersonal.PorTurno, () =>
            RuleFor(x => x.CantidadPorTurno).InclusiveBetween(1, 50).WithMessage("Indica entre 1 y 50 personas por turno."));

        When(x => x.Modo == ModoPersonal.PorMesas, () =>
            RuleFor(x => x.MesasPorEmpleado).InclusiveBetween(1, 50).WithMessage("Indica entre 1 y 50 mesas por persona."));
    }
}
