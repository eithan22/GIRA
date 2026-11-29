using FluentValidation;
using GIRA.Application.DTOs.Reservas;
using System;
using System.Collections.Generic;
using System.Text;

namespace GIRA.Application.Validations.Reservas;

/// <summary>Valida el nombre de la zona con la regla común de nombres de catálogo (<see cref="ReglasNombre"/>).</summary>
public class GuardarZonaRequestValidator : AbstractValidator<GuardarZonaRequest>
{
    /// <summary>Define la regla del nombre de la zona.</summary>
    public GuardarZonaRequestValidator()
    {
        RuleFor(r => r.Nombre).NombreDeZona();
    }
}