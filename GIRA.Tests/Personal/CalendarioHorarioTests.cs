using GIRA.Application.Common.Personal;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Tests.Personal;

/// <summary>
/// Pruebas de la regla del calendario de horario (SRS 5.4, v1.7) con grupos A y B: día libre de domingo a viernes,
/// sábado alternando por grupo y días cerrados del restaurante.
/// </summary>
public class CalendarioHorarioTests
{
    private static readonly DateOnly Sabado = new(2027, 1, 2);

    [Fact]
    public void DiaLibre_SeRespetaDeDomingoAViernes()
    {
        var empleado = Empleado(DayOfWeek.Wednesday);

        Assert.Equal(EstadoDiaHorario.Libra, CalendarioHorario.Estado(empleado, new DateOnly(2027, 1, 6), true));
        Assert.Equal(EstadoDiaHorario.Trabaja, CalendarioHorario.Estado(empleado, new DateOnly(2027, 1, 5), true));
    }

    [Fact]
    public void ConGrupos_ElSabadoLibraUnGrupoYAlSiguienteLeToca()
    {
        // Semana 0 (SabadoReferencia): libra el grupo A. La semana siguiente libra el grupo B.
        var grupoA = Empleado(DayOfWeek.Monday);
        grupoA.Grupo = GrupoSabado.A;
        var grupoB = Empleado(DayOfWeek.Monday);
        grupoB.Grupo = GrupoSabado.B;
        var siguiente = CalendarioHorario.SabadoReferencia.AddDays(7);

        Assert.Equal(EstadoDiaHorario.Libra, CalendarioHorario.Estado(grupoA, CalendarioHorario.SabadoReferencia, true));
        Assert.Equal(EstadoDiaHorario.Trabaja, CalendarioHorario.Estado(grupoB, CalendarioHorario.SabadoReferencia, true));
        Assert.Equal(EstadoDiaHorario.Trabaja, CalendarioHorario.Estado(grupoA, siguiente, true));
        Assert.Equal(EstadoDiaHorario.Libra, CalendarioHorario.Estado(grupoB, siguiente, true));
    }

    [Fact]
    public void RestauranteCerrado_Gana_AunqueLeToqueLibre()
    {
        var empleado = Empleado(DayOfWeek.Wednesday);

        Assert.Equal(EstadoDiaHorario.Cerrado, CalendarioHorario.Estado(empleado, new DateOnly(2027, 1, 6), false));
        Assert.Equal(EstadoDiaHorario.Cerrado, CalendarioHorario.Estado(empleado, Sabado, false));
    }

    private static Empleado Empleado(DayOfWeek diaLibre) => new()
    {
        Turno = TurnoFijo.Manana,
        DiaLibre = diaLibre,
    };
}
