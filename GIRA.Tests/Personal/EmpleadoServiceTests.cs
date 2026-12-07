using GIRA.Application.Common;
using GIRA.Application.Common.Personal;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.DTOs.Seguridad.Usuarios;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Application.Interfaces.Services.Seguridad.Usuarios;
using GIRA.Application.Services.Personal;
using GIRA.Application.Validations.Personal;
using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Entities.Reservas;
using GIRA.Domain.Enums.Personal;
using GIRA.Domain.Exceptions.Personal;

namespace GIRA.Tests.Personal;

/// <summary>
/// Pruebas del servicio de empleados (GI-317; SRS 5.4 v1.7): contratar con horario y cuenta, cédula única, cargo
/// existente y con tipo de cuenta, límite por cargo, edición y activar o desactivar. Usan repositorios en memoria.
/// </summary>
public class EmpleadoServiceTests
{
    private static readonly DateOnly Ingreso = new(2026, 1, 15);

    [Fact]
    public async Task Crear_DatosValidos_ContrataConHorarioYCuentaConElRolDelCargo()
    {
        var cargoId = Guid.NewGuid();
        var usuarios = new UsuariosFalso();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId), usuarios: usuarios);

        var resultado = await servicio.CrearAsync(Datos(cargoId), default);

        Assert.True(resultado.IsSuccess);
        var empleado = resultado.Value!.Empleado;
        Assert.True(empleado.Activo);
        Assert.Equal(PlantillaPersonal.HorasMaximasSemana, empleado.HorasMaximasSemana);
        Assert.NotNull(empleado.Turno);
        Assert.NotEqual(DayOfWeek.Saturday, empleado.DiaLibre);
        Assert.Single(empleado.Contactos);
        Assert.Equal("Temporal#1", resultado.Value.PasswordTemporal);
        Assert.Equal([Roles.Mesero], usuarios.RolesAsignados);
        Assert.Equal(empleado.Id, usuarios.Creados.Single().EmpleadoId);
    }

    [Fact]
    public async Task Crear_HorarioElegidoConGrupo_AsignaElGrupoYHorasDe48()
    {
        var cargoId = Guid.NewGuid();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Elegido(cargoId, "00100000011", TurnoFijo.Manana, GrupoSabado.A), default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(48, resultado.Value!.Empleado.HorasMaximasSemana);
        Assert.Equal(GrupoSabado.A, resultado.Value.Empleado.Grupo);
    }

    [Fact]
    public async Task Crear_HorarioElegidoSinGrupo_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Turno = TurnoFijo.Manana, DiaLibre = DayOfWeek.Sunday, Grupo = null }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_TurnoYGrupoSinDiaLibre_ElSistemaLoAsignaDeDomingoAViernes()
    {
        var cargoId = Guid.NewGuid();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Turno = TurnoFijo.Tarde, DiaLibre = null, Grupo = GrupoSabado.B }, default);

        Assert.True(resultado.IsSuccess);
        var empleado = resultado.Value!.Empleado;
        Assert.Equal(TurnoFijo.Tarde, empleado.Turno);
        Assert.Equal(GrupoSabado.B, empleado.Grupo);
        Assert.NotEqual(DayOfWeek.Saturday, empleado.DiaLibre);
    }

    [Fact]
    public async Task Listar_MarcaSoloALosEmpleadosConCuenta()
    {
        var cargoId = Guid.NewGuid();
        var conCuenta = Guid.NewGuid();
        var sinCuenta = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(new Empleado { Id = conCuenta, Nombre = "Ana", Apellido = "Pérez", Cedula = "00100000011", CargoId = cargoId, Activo = true });
        empleados.Empleados.Add(new Empleado { Id = sinCuenta, Nombre = "Luis", Apellido = "Peña", Cedula = "00100000028", CargoId = cargoId, Activo = true });
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: new UsuariosFalso { CuentaDe = conCuenta });

        var lista = await servicio.ListarAsync(soloActivos: false, default);

        Assert.True(lista.Value!.Single(e => e.Id == conCuenta).TieneCuenta);
        Assert.False(lista.Value!.Single(e => e.Id == sinCuenta).TieneCuenta);
    }

    [Fact]
    public async Task Crear_CedulaRepetida_DevuelveConflictoYNoGuarda()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(new Empleado { Id = Guid.NewGuid(), Cedula = "00100000011", CargoId = cargoId, Activo = true });
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Single(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_CargoInexistente_DevuelveValidacion()
    {
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(Guid.NewGuid()));

        var resultado = await servicio.CrearAsync(Datos(Guid.NewGuid()), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
    }

    [Theory]
    [InlineData("Ana2", "00100000011", "8095550101", 25000)]
    [InlineData("Ana", "001-0000001-1", "8095550101", 25000)]
    [InlineData("Ana", "00100000011", "5550101", 25000)]
    [InlineData("Ana", "00100000011", "8095550101", 0)]
    public async Task Crear_DatosConFormatoIncorrecto_DevuelveValidacion(string nombre, string cedula, string telefono, int sueldo)
    {
        var cargoId = Guid.NewGuid();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Nombre = nombre, Cedula = cedula, Telefono = telefono, Sueldo = sueldo }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
    }

    [Fact]
    public async Task Crear_SinContactoDeEmergencia_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Contactos = [] }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
    }

    [Fact]
    public async Task Crear_CargoSinTipoDeCuenta_DevuelveConflicto()
    {
        var cargoId = Guid.NewGuid();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId, rolCuenta: null));

        var resultado = await servicio.CrearAsync(Datos(cargoId), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
    }

    [Fact]
    public async Task Crear_CargoCompleto_NoDejaContratarMas()
    {
        // 1 por turno → 2 por turno con el factor 1,2 (cada uno libra un día) → 4 en total (Mañana y Tarde).
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));
        for (var i = 0; i < 4; i++)
        {
            Assert.True((await servicio.CrearAsync(Datos(cargoId, cedula: $"0010000001{i}"), default)).IsSuccess);
        }

        var quinto = await servicio.CrearAsync(Datos(cargoId, cedula: "00200000022"), default);

        Assert.Equal(ErrorType.Conflict, quinto.Type);
        Assert.Contains("No hace falta", quinto.Error);
        Assert.Equal(4, empleados.Empleados.Count);
        Assert.Equal(2, empleados.Empleados.Count(e => e.Turno == TurnoFijo.Manana));
    }

    [Fact]
    public async Task Crear_FueraDePlataforma_CargoConCuenta_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Email = null, ConCuenta = false }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_FueraDePlataforma_NoCreaCuentaNiContrasena()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var usuarios = new UsuariosFalso();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId, rolCuenta: null), usuarios: usuarios);

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Email = null, ConCuenta = false }, default);

        Assert.True(resultado.IsSuccess);
        Assert.Null(resultado.Value!.PasswordTemporal);
        Assert.Single(empleados.Empleados);
        Assert.Empty(usuarios.Creados);
    }

    [Fact]
    public async Task Crear_ConCuentaSinCorreo_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Email = null }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_HorarioElegido_SeRespetaEnVezDeLaAsignacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Turno = TurnoFijo.Tarde, DiaLibre = DayOfWeek.Sunday, Grupo = GrupoSabado.B }, default);

        Assert.True(resultado.IsSuccess);
        var empleado = empleados.Empleados.Single();
        Assert.Equal(TurnoFijo.Tarde, empleado.Turno);
        Assert.Equal(DayOfWeek.Sunday, empleado.DiaLibre);
    }

    [Fact]
    public async Task Crear_DiaLibreQueNoEsDomingo_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Elegido(cargoId, "00100000011", TurnoFijo.Manana, GrupoSabado.A) with { DiaLibre = DayOfWeek.Wednesday }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_PorTurnoConZona_GuardaLaZonaComoEtiqueta()
    {
        var cargoId = Guid.NewGuid();
        var zonaId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var mesas = new List<Mesa> { new() { ZonaId = zonaId, Activa = true } };
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), mesas: mesas);

        var resultado = await servicio.CrearAsync(Elegido(cargoId, "00100000011", TurnoFijo.Manana, GrupoSabado.A) with { ZonaId = zonaId }, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(zonaId, empleados.Empleados.Single().ZonaId);
    }

    [Fact]
    public async Task Crear_ZonaSinMesasActivas_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Elegido(cargoId, "00100000011", TurnoFijo.Manana, GrupoSabado.A) with { ZonaId = Guid.NewGuid() }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_SoloDiaLibreSinTurnoNiGrupo_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Turno = null, DiaLibre = DayOfWeek.Monday, Grupo = null }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_DiaLibreSabado_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId) with { Turno = TurnoFijo.Manana, DiaLibre = DayOfWeek.Saturday, Grupo = GrupoSabado.A }, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(empleados.Empleados);
    }

    [Fact]
    public async Task Crear_HorarioElegidoEnPuestoCompleto_DevuelveConflicto()
    {
        // 1 por turno → 2 por turno. Con dos ya contratados en la Mañana, el puesto está completo.
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));
        Assert.True((await servicio.CrearAsync(Elegido(cargoId, "00100000011", TurnoFijo.Manana, GrupoSabado.A), default)).IsSuccess);
        Assert.True((await servicio.CrearAsync(Elegido(cargoId, "00100000022", TurnoFijo.Manana, GrupoSabado.B), default)).IsSuccess);

        var tercero = await servicio.CrearAsync(Elegido(cargoId, "00100000033", TurnoFijo.Manana, GrupoSabado.A), default);

        Assert.Equal(ErrorType.Conflict, tercero.Type);
        Assert.Contains("ya está completo", tercero.Error);
        Assert.Equal(2, empleados.Empleados.Count);
    }

    [Fact]
    public async Task Crear_LaCuentaFalla_BorraElEmpleadoRecienCreado()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: new UsuariosFalso { CorreoEnUso = true });

        var resultado = await servicio.CrearAsync(Datos(cargoId), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.True(empleados.Empleados.Single().IsDeleted);
    }

    [Fact]
    public async Task Crear_ChoqueConElIndiceUnico_DevuelveConflicto()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria { FallarAlGuardar = true };
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CrearAsync(Datos(cargoId), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
    }

    [Fact]
    public async Task Actualizar_EmpleadoInexistente_DevuelveNoEncontrado()
    {
        var cargoId = Guid.NewGuid();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.ActualizarAsync(Guid.NewGuid(), Datos(cargoId), default);

        Assert.Equal(ErrorType.NotFound, resultado.Type);
    }

    [Fact]
    public async Task Actualizar_ConservarLaPropiaCedula_NoEsConflictoYActualizaLaCuenta()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(new Empleado { Id = id, Cedula = "00100000011", CargoId = cargoId, Activo = true });
        var usuarios = new UsuariosFalso { CuentaDe = id };
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: usuarios);

        var resultado = await servicio.ActualizarAsync(id, Datos(cargoId) with { Telefono = "8295550101", Email = "nuevo@gira.test" }, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal("8295550101", empleados.Empleados.Single().Telefono);
        Assert.Equal("nuevo@gira.test", usuarios.CorreoActualizado);
    }

    [Fact]
    public async Task Actualizar_CedulaDeOtroEmpleado_DevuelveConflicto()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(new Empleado { Id = id, Cedula = "00100000011", CargoId = cargoId, Activo = true });
        empleados.Empleados.Add(new Empleado { Id = Guid.NewGuid(), Cedula = "00200000022", CargoId = cargoId, Activo = true });
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.ActualizarAsync(id, Datos(cargoId, cedula: "00200000022"), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Equal("00100000011", empleados.Empleados.Single(e => e.Id == id).Cedula);
    }

    [Fact]
    public async Task CambiarEstado_Desactivar_NoEliminaYBloqueaLaCuenta()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(new Empleado { Id = id, Nombre = "Ana", Apellido = "Pérez", Cedula = "001", CargoId = cargoId, Activo = true });
        var usuarios = new UsuariosFalso { CuentaDe = id };
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: usuarios);

        var desactivado = await servicio.CambiarEstadoAsync(id, false, default);
        var activos = await servicio.ListarAsync(soloActivos: true, default);
        var todos = await servicio.ListarAsync(soloActivos: false, default);

        Assert.False(desactivado.Value!.Activo);
        Assert.Empty(activos.Value!);
        Assert.Single(todos.Value!);
        Assert.False(usuarios.CuentaActiva);
    }

    [Fact]
    public async Task Activar_PuestoYaCompleto_DevuelveConflictoYNoActiva()
    {
        // 1 por turno → 2 necesarios en la Mañana. Ya trabajan 2; el que estaba desactivado no puede volver.
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(EmpleadoEnTurno(cargoId, "00100000011", TurnoFijo.Manana, activo: true));
        empleados.Empleados.Add(EmpleadoEnTurno(cargoId, "00100000022", TurnoFijo.Manana, activo: true));
        var inactivo = EmpleadoEnTurno(cargoId, "00100000033", TurnoFijo.Manana, activo: false);
        empleados.Empleados.Add(inactivo);
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CambiarEstadoAsync(inactivo.Id, true, default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Contains("Ya hay 2 de 2 en el turno de mañana", resultado.Error);
        Assert.Contains("Desactiva a otra persona", resultado.Error);
        Assert.False(inactivo.Activo);
    }

    [Fact]
    public async Task Activar_PuestoConHueco_ActivaAlEmpleado()
    {
        var cargoId = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(EmpleadoEnTurno(cargoId, "00100000011", TurnoFijo.Manana, activo: true));
        var inactivo = EmpleadoEnTurno(cargoId, "00100000022", TurnoFijo.Manana, activo: false);
        empleados.Empleados.Add(inactivo);
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.CambiarEstadoAsync(inactivo.Id, true, default);

        Assert.True(resultado.IsSuccess);
        Assert.True(inactivo.Activo);
    }

    private static Empleado EmpleadoEnTurno(Guid cargoId, string cedula, TurnoFijo turno, bool activo)
    {
        var empleado = EmpleadoSinCuenta(Guid.NewGuid(), cargoId);
        empleado.Cedula = cedula;
        empleado.Turno = turno;
        empleado.Activo = activo;
        return empleado;
    }

    [Fact]
    public async Task DarAcceso_EmpleadoSinCuenta_CreaLaCuentaConElRolDelCargoYDevuelveLaContrasena()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(EmpleadoSinCuenta(id, cargoId));
        var usuarios = new UsuariosFalso();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: usuarios);

        var resultado = await servicio.DarAccesoAsync(id, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal("Temporal#1", resultado.Value!.PasswordTemporal);
        Assert.True(resultado.Value.Empleado.TieneCuenta);
        Assert.Equal(id, usuarios.Creados.Single().EmpleadoId);
        Assert.Equal([Roles.Mesero], usuarios.RolesAsignados);
        Assert.False(empleados.Empleados.Single().IsDeleted);
    }

    [Fact]
    public async Task DarAcceso_EmpleadoQueYaTieneCuenta_DevuelveConflicto()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(EmpleadoSinCuenta(id, cargoId));
        var usuarios = new UsuariosFalso { CuentaDe = id };
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: usuarios);

        var resultado = await servicio.DarAccesoAsync(id, default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Empty(usuarios.Creados);
    }

    [Fact]
    public async Task DarAcceso_CargoSinTipoDeCuenta_DevuelveConflicto()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(EmpleadoSinCuenta(id, cargoId));
        var usuarios = new UsuariosFalso();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId, rolCuenta: null), usuarios: usuarios);

        var resultado = await servicio.DarAccesoAsync(id, default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Empty(usuarios.Creados);
    }

    [Fact]
    public async Task DarAcceso_EmpleadoInactivo_DevuelveConflicto()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var inactivo = EmpleadoSinCuenta(id, cargoId);
        inactivo.Activo = false;
        empleados.Empleados.Add(inactivo);
        var usuarios = new UsuariosFalso();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: usuarios);

        var resultado = await servicio.DarAccesoAsync(id, default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Empty(usuarios.Creados);
    }

    [Fact]
    public async Task DarAcceso_SinCorreo_DevuelveValidacion()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        var sinCorreo = EmpleadoSinCuenta(id, cargoId);
        sinCorreo.Email = null;
        empleados.Empleados.Add(sinCorreo);
        var usuarios = new UsuariosFalso();
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: usuarios);

        var resultado = await servicio.DarAccesoAsync(id, default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(usuarios.Creados);
    }

    [Fact]
    public async Task DarAcceso_EmpleadoInexistente_DevuelveNoEncontrado()
    {
        var cargoId = Guid.NewGuid();
        var servicio = CrearServicio(new RepositorioEmpleadosEnMemoria(), new RepositorioCargosEnMemoria(cargoId));

        var resultado = await servicio.DarAccesoAsync(Guid.NewGuid(), default);

        Assert.Equal(ErrorType.NotFound, resultado.Type);
    }

    [Fact]
    public async Task DarAcceso_CorreoYaEnUso_NoBorraAlEmpleado()
    {
        var cargoId = Guid.NewGuid();
        var id = Guid.NewGuid();
        var empleados = new RepositorioEmpleadosEnMemoria();
        empleados.Empleados.Add(EmpleadoSinCuenta(id, cargoId));
        var servicio = CrearServicio(empleados, new RepositorioCargosEnMemoria(cargoId), usuarios: new UsuariosFalso { CorreoEnUso = true });

        var resultado = await servicio.DarAccesoAsync(id, default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.False(empleados.Empleados.Single().IsDeleted);
        Assert.Null(resultado.Value);
    }

    private static Empleado EmpleadoSinCuenta(Guid id, Guid cargoId) =>
        new() { Id = id, Nombre = "Ana", Apellido = "Pérez", Cedula = "00100000011", Email = "ana@gira.test", CargoId = cargoId, Activo = true };

    private static EmpleadoRequest Elegido(Guid cargoId, string cedula, TurnoFijo turno, GrupoSabado grupo) =>
        Datos(cargoId, cedula) with { Turno = turno, DiaLibre = DayOfWeek.Sunday, Grupo = grupo };

    private static EmpleadoRequest Datos(Guid cargoId, string cedula = "00100000011") =>
        new("Ana", "Pérez", cedula, "8095550101", $"{cedula}@gira.test", cargoId, Ingreso, 25000,
            [new ContactoEmergenciaDto("Rosa Pérez", "Madre", "8295550000")]);

    private static EmpleadoService CrearServicio(
        RepositorioEmpleadosEnMemoria empleados,
        RepositorioCargosEnMemoria cargos,
        UsuariosFalso? usuarios = null,
        IReadOnlyList<Mesa>? mesas = null) =>
        new(
            empleados,
            cargos,
            mesas is null ? new MesasFalsas() : new MesasFalsas(mesas),
            new ZonasFalsas(),
            usuarios ?? new UsuariosFalso(),
            new EmpleadoRequestValidator());

    /// <summary>Repositorio de empleados en memoria con la misma forma que el de producción (sin los borrados lógicos).</summary>
    private sealed class RepositorioEmpleadosEnMemoria : IEmpleadoRepository
    {
        public List<Empleado> Empleados { get; } = [];

        public bool FallarAlGuardar { get; set; }

        private IEnumerable<Empleado> Vigentes => Empleados.Where(e => !e.IsDeleted);

        public Task<IReadOnlyList<Empleado>> ListarAsync(bool soloActivos, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<Empleado>>(Vigentes.Where(e => !soloActivos || e.Activo)
                .OrderBy(e => e.Apellido).ThenBy(e => e.Nombre).ToList());

        public Task<Empleado?> BuscarAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(Vigentes.FirstOrDefault(e => e.Id == id));

        public Task<bool> ExisteCedulaAsync(string cedula, Guid? excluirId, CancellationToken cancellationToken) =>
            Task.FromResult(Vigentes.Any(e => e.Cedula == cedula && e.Id != excluirId));

        public void Agregar(Empleado empleado)
        {
            empleado.Id = Guid.NewGuid();
            Empleados.Add(empleado);
        }

        public Task GuardarCambiosAsync(CancellationToken cancellationToken)
        {
            if (FallarAlGuardar)
            {
                throw new EmpleadoCedulaDuplicadaException("Choque simulado con el índice único.", new Exception());
            }

            return Task.CompletedTask;
        }
    }

    /// <summary>Repositorio de cargos en memoria que solo conoce un cargo: 1 por turno, con el tipo de cuenta indicado.</summary>
    private sealed class RepositorioCargosEnMemoria(Guid cargoExistente, string? rolCuenta = Roles.Mesero) : ICargoRepository
    {
        public Task<IReadOnlyList<Cargo>> ListarAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<Cargo>>([]);

        public Task<Cargo?> BuscarAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(id == cargoExistente ? new Cargo { Id = id, Nombre = "Mesero", RolCuenta = rolCuenta, CantidadPorTurno = 1 } : null);

        public Task<bool> ExisteNombreAsync(string nombre, Guid? excluirId, CancellationToken cancellationToken) => Task.FromResult(false);

        public void Agregar(Cargo cargo) => throw new NotImplementedException();

        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class MesasFalsas(IReadOnlyList<Mesa> mesas) : IMesaRepository
    {
        public MesasFalsas() : this([]) { }

        public Task<IReadOnlyList<Mesa>> ListarActivasAsync(CancellationToken cancellationToken) => Task.FromResult(mesas);
    }

    private sealed class ZonasFalsas : IZonaRepository
    {
        public Task<IReadOnlyDictionary<Guid, string>> ObtenerNombresAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyDictionary<Guid, string>>(new Dictionary<Guid, string>());

        public Task<Zona?> BuscarPorIdAsync(Guid id, CancellationToken cancellationToken) => throw new NotImplementedException();

        public Task<bool> ExisteNombreAsync(string nombre, Guid? excluirId, CancellationToken cancellationToken) => throw new NotImplementedException();

        public Task<PagedResult<Zona>> ListarAsync(bool? activa, int page, int pageSize, CancellationToken cancellationToken) => throw new NotImplementedException();

        public void Agregar(Zona zona) => throw new NotImplementedException();

        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => throw new NotImplementedException();
    }

    /// <summary>Cuentas de GIRA falsas: guardan lo que el servicio de empleados pide.</summary>
    private sealed class UsuariosFalso : IUsuarioService
    {
        public bool CorreoEnUso { get; set; }

        public Guid? CuentaDe { get; set; }

        public List<CrearUsuarioRequest> Creados { get; } = [];

        public IReadOnlyList<string> RolesAsignados { get; private set; } = [];

        public string? CorreoActualizado { get; private set; }

        public bool CuentaActiva { get; private set; } = true;

        private UsuarioDto Cuenta(Guid empleadoId) => new(Guid.NewGuid(), "ana@gira.test", "Ana Pérez", CuentaActiva, empleadoId, null, []);

        public Task<OperationResult<UsuarioCreadoDto>> CrearAsync(CrearUsuarioRequest request, CancellationToken ct = default)
        {
            if (CorreoEnUso)
            {
                return Task.FromResult(OperationResult.Failure<UsuarioCreadoDto>(ErrorType.Conflict, "Ya existe un usuario con ese correo."));
            }

            Creados.Add(request);
            return Task.FromResult(OperationResult.Success(new UsuarioCreadoDto(Cuenta(request.EmpleadoId!.Value), "Temporal#1")));
        }

        public Task<OperationResult<UsuarioDto>> AsignarRolesAsync(Guid id, AsignarRolesRequest request, CancellationToken ct = default)
        {
            RolesAsignados = request.Roles;
            return Task.FromResult(OperationResult.Success(Cuenta(Guid.Empty)));
        }

        public Task<UsuarioDto?> BuscarPorEmpleadoAsync(Guid empleadoId, CancellationToken ct = default) =>
            Task.FromResult(CuentaDe == empleadoId ? Cuenta(empleadoId) : null);

        public Task<IReadOnlySet<Guid>> EmpleadosConCuentaAsync(CancellationToken ct = default) =>
            Task.FromResult<IReadOnlySet<Guid>>(CuentaDe is { } id ? new HashSet<Guid> { id } : new HashSet<Guid>());

        public Task<OperationResult<UsuarioDto>> ActualizarAsync(Guid id, ActualizarUsuarioRequest request, CancellationToken ct = default)
        {
            CorreoActualizado = request.Email;
            return Task.FromResult(OperationResult.Success(Cuenta(request.EmpleadoId!.Value)));
        }

        public Task<OperationResult> CambiarEstadoAsync(Guid id, bool activo, CancellationToken ct = default)
        {
            CuentaActiva = activo;
            return Task.FromResult(OperationResult.Success());
        }

        public Task<OperationResult<PagedResult<UsuarioDto>>> ListarAsync(UsuarioFiltroRequest filtro, CancellationToken ct = default) => throw new NotImplementedException();

        public Task<OperationResult<UsuarioDto>> ObtenerAsync(Guid id, CancellationToken ct = default) => throw new NotImplementedException();

        public Task<OperationResult<UsuarioActualDto>> ObtenerActualAsync(Guid usuarioId, CancellationToken ct = default) => throw new NotImplementedException();

        public Task<bool> EsUltimoAdministradorActivoAsync(Guid usuarioId, CancellationToken ct = default) => throw new NotImplementedException();

        public Task<OperationResult<PasswordReseteadaDto>> ResetearPasswordAsync(Guid id, CancellationToken ct = default) => throw new NotImplementedException();

        public Task<OperationResult<IReadOnlyList<SolicitudRecuperacionDto>>> ListarSolicitudesRecuperacionAsync(CancellationToken ct = default) => throw new NotImplementedException();

        public Task<OperationResult> DescartarSolicitudRecuperacionAsync(Guid usuarioId, CancellationToken ct = default) => throw new NotImplementedException();
    }
}
