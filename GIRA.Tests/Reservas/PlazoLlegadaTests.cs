using GIRA.Application.Common.Reservas;

namespace GIRA.Tests.Reservas;

/// <summary>
/// Pruebas de <see cref="PlazoLlegada"/> (GI-226/GI-404): la misma regla que usa el proceso automático de
/// no-show, aquí ejercitada directamente (sin reserva ni franja, solo los valores que necesita).
/// </summary>
public class PlazoLlegadaTests
{
    private static readonly DateOnly Fecha = new(2026, 12, 1);
    private static readonly TimeOnly Inicio = new(12, 0);

    private static DateTime Utc(int hora, int minuto) => Fecha.ToDateTime(new TimeOnly(hora, minuto)).AddHours(4);

    [Fact]
    public void InicioDelPlazo_SinModificar_EsElInicioDeLaFranja()
    {
        var creado = Utc(10, 0); // antes del inicio: el plazo sigue siendo el inicio de la franja

        var resultado = PlazoLlegada.InicioDelPlazo(Fecha, Inicio, creado, null);

        Assert.Equal(Fecha.ToDateTime(Inicio), resultado);
    }

    [Fact]
    public void InicioDelPlazo_RegistradaDespuesDelInicio_EsElMomentoDelRegistro()
    {
        var creado = Utc(12, 50); // la franja ya empezó: el plazo corre desde la creación (12:50 local)

        var resultado = PlazoLlegada.InicioDelPlazo(Fecha, Inicio, creado, null);

        Assert.Equal(Fecha.ToDateTime(new TimeOnly(12, 50)), resultado);
    }

    [Fact]
    public void InicioDelPlazo_Modificada_UsaLaModificacionSiEsPosteriorALaCreacion()
    {
        var creado = Utc(10, 0);
        var modificado = Utc(12, 30); // movida con la franja ya empezada (12:30 local)

        var resultado = PlazoLlegada.InicioDelPlazo(Fecha, Inicio, creado, modificado);

        Assert.Equal(Fecha.ToDateTime(new TimeOnly(12, 30)), resultado);
    }

    [Fact]
    public void InicioDelPlazo_FilaSinAuditoria_EsElInicioDeLaFranja()
    {
        var resultado = PlazoLlegada.InicioDelPlazo(Fecha, Inicio, default, null);

        Assert.Equal(Fecha.ToDateTime(Inicio), resultado);
    }

    [Theory]
    [InlineData(0, "12:00")]
    [InlineData(15, "12:15")]
    [InlineData(120, "14:00")]
    public void HoraLimiteLlegada_SumaLaToleranciaAlInicioDeLaFranja(int minutosTolerancia, string esperado)
    {
        var resultado = PlazoLlegada.HoraLimiteLlegada(Fecha, Inicio, Utc(10, 0), null, TimeSpan.FromMinutes(minutosTolerancia));

        Assert.Equal(TimeOnly.Parse(esperado), resultado);
    }

    [Fact]
    public void HoraLimiteLlegada_CruzaMedianoche_SeLimitaA2359()
    {
        var franjaNocturna = new TimeOnly(23, 0);

        var resultado = PlazoLlegada.HoraLimiteLlegada(
            Fecha, franjaNocturna, Fecha.ToDateTime(new TimeOnly(19, 0)), null, TimeSpan.FromMinutes(120));

        Assert.Equal(new TimeOnly(23, 59), resultado);
    }
}
