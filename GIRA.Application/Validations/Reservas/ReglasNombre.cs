using System.Text.RegularExpressions;
using FluentValidation;
using GIRA.Application.Services.Reservas;

namespace GIRA.Application.Validations.Reservas;

/// <summary>
/// Reglas de nombre reutilizables del módulo Reservas: el nombre del cliente de una reserva y los nombres de
/// catálogo (zona y franja). Viven en un solo lugar para que ningún validador repita la expresión regular ni
/// los límites de longitud.
/// </summary>
public static class ReglasNombre
{
    /// <summary>Largo mínimo de cualquiera de estos nombres.</summary>
    public const int MinimoCaracteres = 2;

    /// <summary>Largo máximo del nombre de una zona.</summary>
    public const int MaximoNombreZona = 40;

    /// <summary>Largo máximo del nombre de una franja.</summary>
    public const int MaximoNombreFranja = 30;

    // Letras Unicode (incluye tildes, ñ y ü), apóstrofe recto (') o curvo (’) y guion. Los bloques separados por
    // un solo espacio son lo que impide espacios al inicio, al final y dos o más seguidos.
    private static readonly Regex FormatoCliente =
        new(@"^[\p{L}'’\-]+( [\p{L}'’\-]+)*$", RegexOptions.Compiled);

    // Letras Unicode, dígitos, espacios y guion: "Salón 2", "Pre-cena". Se compara el nombre ya recortado,
    // porque ZonaService y FranjaService guardan el valor con Trim().
    private static readonly Regex FormatoCatalogo = new(@"^[\p{L}\p{N} \-]+$", RegexOptions.Compiled);

    // Al menos una letra: un nombre de solo números, espacios o guiones no identifica nada.
    private static readonly Regex AlMenosUnaLetra = new(@"\p{L}", RegexOptions.Compiled);

    /// <summary>Mensaje único del nombre del cliente: cubre la longitud y los caracteres permitidos.</summary>
    public static readonly string MensajeNombreCliente =
        $"El nombre debe tener entre {MinimoCaracteres} y {MensajesReservas.MaximoNombreCliente} caracteres y solo " +
        "puede llevar letras, espacios, apóstrofes y guiones, sin espacios al inicio, al final ni dos seguidos.";

    /// <summary>
    /// Nombre del cliente de una reserva: obligatorio y con el formato descrito en
    /// <see cref="MensajeNombreCliente"/>. No se recorta: un nombre con espacios en los extremos se rechaza,
    /// porque es el valor que queda guardado en el cliente.
    /// </summary>
    public static IRuleBuilderOptions<T, string> NombreDeCliente<T>(this IRuleBuilderInitial<T, string> regla) =>
        regla.Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("El nombre es obligatorio.")
            .Must(nombre => EsNombreDeClienteValido(nombre)).WithMessage(MensajeNombreCliente);

    /// <summary>Nombre de una zona: hasta <see cref="MaximoNombreZona"/> caracteres.</summary>
    public static IRuleBuilderOptions<T, string> NombreDeZona<T>(this IRuleBuilderInitial<T, string> regla) =>
        regla.NombreDeCatalogo("de la zona", MaximoNombreZona);

    /// <summary>Nombre de una franja: hasta <see cref="MaximoNombreFranja"/> caracteres.</summary>
    public static IRuleBuilderOptions<T, string> NombreDeFranja<T>(this IRuleBuilderInitial<T, string> regla) =>
        regla.NombreDeCatalogo("de la franja", MaximoNombreFranja);

    /// <summary>Indica si el nombre del cliente cumple la regla completa (longitud y caracteres).</summary>
    public static bool EsNombreDeClienteValido(string? nombre) =>
        nombre is not null
        && nombre.Length >= MinimoCaracteres
        && nombre.Length <= MensajesReservas.MaximoNombreCliente
        && FormatoCliente.IsMatch(nombre);

    /// <summary>
    /// Indica si un nombre de catálogo (zona o franja) cumple la regla: se evalúa recortado, con
    /// <paramref name="maximo"/> caracteres como tope y al menos una letra.
    /// </summary>
    public static bool EsNombreDeCatalogoValido(string? nombre, int maximo)
    {
        if (nombre is null)
        {
            return false;
        }

        var recortado = nombre.Trim();

        return recortado.Length >= MinimoCaracteres
            && recortado.Length <= maximo
            && FormatoCatalogo.IsMatch(recortado)
            && AlMenosUnaLetra.IsMatch(recortado);
    }

    // Misma regla para zona y franja, parametrizada por el tope de caracteres y por cómo se nombra en el mensaje.
    private static IRuleBuilderOptions<T, string> NombreDeCatalogo<T>(
        this IRuleBuilderInitial<T, string> regla, string etiqueta, int maximo) =>
        regla.Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage($"El nombre {etiqueta} es obligatorio.")
            .Must(nombre => EsNombreDeCatalogoValido(nombre, maximo))
            .WithMessage(
                $"El nombre {etiqueta} debe tener entre {MinimoCaracteres} y {maximo} caracteres, solo puede llevar " +
                "letras, números, espacios y guiones, y debe incluir al menos una letra.");
}
