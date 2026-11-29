using GIRA.Application.DTOs.Reservas;
using GIRA.Application.Services.Reservas;
using GIRA.Application.Validations.Reservas;
using GIRA.Tests.Common;

namespace GIRA.Tests.Reservas;

/// <summary>
/// Pruebas de la regla común de nombres (<see cref="ReglasNombre"/>) tal como la usan los validadores:
/// el nombre del cliente al crear una reserva (letras, espacios, apóstrofes y guion; de 2 a 60) y los
/// nombres de zona (hasta 40) y franja (hasta 30), que además admiten números y exigen al menos una letra.
/// </summary>
public class NombresDeReservasValidacionTests
{
    private static readonly DateOnly Fecha = new(2026, 12, 25);

    private const string MensajeCliente =
        "El nombre debe tener entre 2 y 60 caracteres y solo puede llevar letras, espacios, apóstrofes y " +
        "guiones, sin espacios al inicio, al final ni dos seguidos.";

    private const string MensajeZona =
        "El nombre de la zona debe tener entre 2 y 40 caracteres, solo puede llevar letras, números, espacios " +
        "y guiones, y debe incluir al menos una letra.";

    private const string MensajeFranja =
        "El nombre de la franja debe tener entre 2 y 30 caracteres, solo puede llevar letras, números, espacios " +
        "y guiones, y debe incluir al menos una letra.";

    private static CrearReservaRequestValidator CrearValidadorDeReserva()
    {
        var parametros = new ParametrosReservaFalso();
        var reloj = new TimeProviderFalso(new DateTimeOffset(2026, 12, 1, 12, 0, 0, TimeSpan.Zero));
        return new CrearReservaRequestValidator(parametros, reloj);
    }

    private static async Task<string?> ErrorDeNombreClienteAsync(string nombre)
    {
        var resultado = await CrearValidadorDeReserva()
            .ValidateAsync(new CrearReservaRequest(nombre, "8095551234", Fecha, Guid.NewGuid(), 2));

        return resultado.Errors
            .FirstOrDefault(e => e.PropertyName == nameof(CrearReservaRequest.Nombre))?.ErrorMessage;
    }

    private static string? ErrorDeNombreZona(string nombre) =>
        new GuardarZonaRequestValidator()
            .Validate(new GuardarZonaRequest(nombre))
            .Errors.FirstOrDefault(e => e.PropertyName == nameof(GuardarZonaRequest.Nombre))?.ErrorMessage;

    private static string? ErrorDeNombreFranja(string nombre) =>
        new GuardarFranjaRequestValidator()
            .Validate(new GuardarFranjaRequest(nombre, new TimeOnly(12, 0), new TimeOnly(15, 0)))
            .Errors.FirstOrDefault(e => e.PropertyName == nameof(GuardarFranjaRequest.Nombre))?.ErrorMessage;

    // ---- Nombre del cliente (crear reserva)

    [Theory]
    [InlineData("Ana")]
    [InlineData("María-José")]
    [InlineData("D'Angelo")]
    [InlineData("D’Angelo")]           // apóstrofe curvo
    [InlineData("Ñandú Muñoz")]
    [InlineData("Günther Müller")]
    [InlineData("Ana María De León")]
    [InlineData("Jo")]                      // el mínimo: 2 caracteres
    public async Task Nombre_Cliente_Valido_No_Da_Error(string nombre)
    {
        Assert.Null(await ErrorDeNombreClienteAsync(nombre));
    }

    [Theory]
    [InlineData("A")]                       // muy corto
    [InlineData("Juan123")]                 // números
    [InlineData("@ana")]                    // símbolos
    [InlineData("Pedro_")]                  // guion bajo
    [InlineData("Ana.María")]               // punto
    [InlineData(" Ana")]                    // espacio al inicio
    [InlineData("Ana ")]                    // espacio al final
    [InlineData("Ana  María")]              // dos espacios seguidos
    [InlineData("Ana \U0001F600")]          // emoji
    [InlineData("\U0001F600\U0001F600")]    // solo emojis
    public async Task Nombre_Cliente_Invalido_Da_El_Mensaje_De_La_Regla(string nombre)
    {
        Assert.Equal(MensajeCliente, await ErrorDeNombreClienteAsync(nombre));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Nombre_Cliente_Vacio_O_Solo_Espacios_Da_Un_Unico_Error_De_Obligatorio(string nombre)
    {
        var resultado = await CrearValidadorDeReserva()
            .ValidateAsync(new CrearReservaRequest(nombre, "8095551234", Fecha, Guid.NewGuid(), 2));

        var error = Assert.Single(resultado.Errors, e => e.PropertyName == nameof(CrearReservaRequest.Nombre));
        Assert.Equal("El nombre es obligatorio.", error.ErrorMessage);
    }

    [Fact]
    public void El_Mensaje_Del_Nombre_Del_Cliente_Explica_La_Regla_Completa()
    {
        Assert.Equal(MensajeCliente, ReglasNombre.MensajeNombreCliente);
    }

    [Fact]
    public async Task Nombre_Cliente_De_60_Caracteres_Es_Valido_Y_De_61_No()
    {
        Assert.Null(await ErrorDeNombreClienteAsync(new string('N', 60)));
        Assert.Equal(MensajeCliente, await ErrorDeNombreClienteAsync(new string('N', 61)));
    }

    // ---- Nombre de zona (hasta 40)

    [Theory]
    [InlineData("Salón")]
    [InlineData("Salón principal")]
    [InlineData("Terraza")]
    [InlineData("Zona 2")]
    [InlineData("Salón-Norte")]
    [InlineData("  Terraza  ")]             // se recorta igual que al guardar
    public void Nombre_Zona_Valido_No_Da_Error(string nombre)
    {
        Assert.Null(ErrorDeNombreZona(nombre));
    }

    [Theory]
    [InlineData("A")]                       // muy corto
    [InlineData("12")]                      // solo números
    [InlineData("3 - 4")]                   // números, espacios y guion, sin letras
    [InlineData("Salón@")]                  // símbolos
    [InlineData("Salón_2")]                 // guion bajo
    [InlineData("Zona \U0001F600")]         // emoji
    public void Nombre_Zona_Invalido_Da_El_Mensaje_De_La_Regla(string nombre)
    {
        Assert.Equal(MensajeZona, ErrorDeNombreZona(nombre));
    }

    [Fact]
    public void Nombre_Zona_De_40_Caracteres_Es_Valido_Y_De_41_No()
    {
        Assert.Equal(40, ReglasNombre.MaximoNombreZona);
        Assert.Null(ErrorDeNombreZona(new string('Z', 40)));
        Assert.Equal(MensajeZona, ErrorDeNombreZona(new string('Z', 41)));
    }

    [Fact]
    public void Nombre_Zona_Vacio_Da_El_Mensaje_De_Obligatorio()
    {
        Assert.Equal("El nombre de la zona es obligatorio.", ErrorDeNombreZona("   "));
    }

    // ---- Nombre de franja (hasta 30)

    [Theory]
    [InlineData("Almuerzo")]
    [InlineData("Tarde")]
    [InlineData("Cena")]
    [InlineData("Noche")]
    [InlineData("Cena tardía")]
    [InlineData("Franja 2")]
    [InlineData("Pre-cena")]
    public void Nombre_Franja_Valido_No_Da_Error(string nombre)
    {
        Assert.Null(ErrorDeNombreFranja(nombre));
    }

    [Theory]
    [InlineData("A")]
    [InlineData("123")]
    [InlineData("Cena!")]
    [InlineData("Cena/Noche")]
    public void Nombre_Franja_Invalido_Da_El_Mensaje_De_La_Regla(string nombre)
    {
        Assert.Equal(MensajeFranja, ErrorDeNombreFranja(nombre));
    }

    [Fact]
    public void Nombre_Franja_De_30_Caracteres_Es_Valido_Y_De_31_No()
    {
        Assert.Equal(30, ReglasNombre.MaximoNombreFranja);
        Assert.Null(ErrorDeNombreFranja(new string('F', 30)));
        Assert.Equal(MensajeFranja, ErrorDeNombreFranja(new string('F', 31)));
    }

    [Fact]
    public void Las_Franjas_Por_Defecto_Siguen_Siendo_Validas_Con_La_Regla_Nueva()
    {
        Assert.All(FranjasPorDefecto.Todas, franja => Assert.Null(ErrorDeNombreFranja(franja.Nombre)));
    }
}
