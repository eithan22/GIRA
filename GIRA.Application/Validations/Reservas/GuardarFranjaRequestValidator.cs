using FluentValidation;
using GIRA.Application.DTOs.Reservas;
using System;
using System.Collections.Generic;
using System.Text;

namespace GIRA.Application.Validations.Reservas;


/// <summary>
/// Valida el nombre de la franja con la regla común de nombres de catálogo (<see cref="ReglasNombre"/>) y
/// que la hora de fin sea posterior a la de inicio.
/// </summary>
public class GuardarFranjaRequestValidator : AbstractValidator<GuardarFranjaRequest>
{
    /// <summary>Define las reglas del nombre y del horario de la franja.</summary>
    public GuardarFranjaRequestValidator()
    {
        RuleFor(r => r.Nombre).NombreDeFranja();

        RuleFor(r => r.HoraFin).GreaterThan(r => r.HoraInicio)
            .WithMessage("La hora de fin debe ser posterior a la hora de inicio.");
    }
}