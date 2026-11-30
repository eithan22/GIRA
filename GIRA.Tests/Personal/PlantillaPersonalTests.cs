using GIRA.Application.Common.Personal;
using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Tests.Personal;

/// <summary>Pruebas de las reglas fijas de turnos y personal (SRS 5.4, v1.7), sin base de datos.</summary>
public class PlantillaPersonalTests
{
    private static readonly ZonaMesas Salon = new(Guid.NewGuid(), "Salón", 10);

    [Fact]
    public void ContratandoUnoAUno_SeLlenaElSalonYCadaDiaHayUnMeseroPorMesa()
    {
        var mesero = new Cargo { Id = Guid.NewGuid(), Nombre = "Mesero", RolCuenta = Roles.Mesero, Modo = ModoPersonal.PorMesas, MesasPorEmpleado = 1 };
        var empleados = new List<Empleado>();

        while (PlantillaPersonal.Asignar(mesero, empleados, [Salon]) is { } a)
        {
            empleados.Add(new Empleado { CargoId = mesero.Id, Activo = true, ZonaId = a.ZonaId, Turno = a.Turno, DiaLibre = a.DiaLibre, Grupo = a.Grupo });
        }

        // 10 mesas → 10 por turno → 20 por turno por los sábados alternos → 40 en total.
        Assert.Equal(40, empleados.Count);
        foreach (var turno in new[] { TurnoFijo.Manana, TurnoFijo.Tarde })
        {
            var delTurno = empleados.Where(e => e.Turno == turno).ToList();
            foreach (var dia in Enum.GetValues<DayOfWeek>().Where(d => d != DayOfWeek.Saturday))
            {
                Assert.True(delTurno.Count(e => e.DiaLibre != dia) >= 10, $"{turno} {dia}");
            }

            Assert.Equal(10, delTurno.Count(e => e.Grupo == GrupoSabado.A));
            Assert.Equal(10, delTurno.Count(e => e.Grupo == GrupoSabado.B));
        }

        Assert.All(PlantillaPersonal.Puestos([mesero], empleados, [Salon]), p => Assert.Equal(0, p.Faltan));
    }

    [Fact]
    public void CargoSinTipoDeCuenta_NoTienePuestos()
    {
        var bartender = new Cargo { Id = Guid.NewGuid(), Nombre = "Bartender", CantidadPorTurno = 2 };

        Assert.Empty(PlantillaPersonal.Puestos([bartender], [], [Salon]));
        Assert.Null(PlantillaPersonal.Asignar(bartender, [], [Salon]));
    }

    [Fact]
    public void DiasDeTrabajo_SonTodosMenosElDiaLibre()
    {
        var dias = PlantillaPersonal.DiasDeTrabajo(DayOfWeek.Tuesday).ToList();

        Assert.Equal(6, dias.Count);
        Assert.DoesNotContain(DayOfWeek.Tuesday, dias);
        Assert.Contains(DayOfWeek.Saturday, dias);
    }
}
