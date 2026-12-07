using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Application.Services.Personal;
using GIRA.Application.Validations.Personal;
using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Entities.Reservas;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Tests.Personal;

/// <summary>Cargos (v1.7): se listan los que tienen tipo de cuenta y el Administrador puede agregar otros con reglas claras.</summary>
public class CargoServiceTests
{
    [Fact]
    public async Task Listar_DevuelveTodosLosCargos_IncluidosLosSinTipoDeCuenta()
    {
        var repo = new RepositorioCargos([
            new Cargo { Nombre = "Bartender" },
            new Cargo { Nombre = "Mesero", RolCuenta = Roles.Mesero },
        ]);

        var resultado = await CrearServicio(repo).ListarAsync(default);

        Assert.Equal(2, resultado.Value!.Count);
        Assert.Null(resultado.Value.Single(c => c.Nombre == "Bartender").RolCuenta);
    }

    [Fact]
    public async Task Crear_AgregaUnCargoPorMesas()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await CrearServicio(repo).CrearAsync(
            new CargoRequest("  Bartender  ", "  Prepara bebidas ", Roles.Mesero, ModoPersonal.PorMesas, 0, 2), default);

        Assert.True(resultado.IsSuccess);
        var creado = Assert.Single(repo.Cargos);
        Assert.Equal("Bartender", creado.Nombre);
        Assert.Equal("Prepara bebidas", creado.Descripcion);
        Assert.Equal(2, creado.MesasPorEmpleado);
        Assert.Equal(0, creado.CantidadPorTurno);
    }

    [Fact]
    public async Task Crear_NombreRepetido_DevuelveConflicto()
    {
        var repo = new RepositorioCargos([new Cargo { Nombre = "Cocinero", RolCuenta = Roles.Cocina }]);

        var resultado = await CrearServicio(repo).CrearAsync(
            new CargoRequest("Cocinero", null, Roles.Cocina, ModoPersonal.PorTurno, 2, 1), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Single(repo.Cargos);
    }

    [Fact]
    public async Task Crear_TipoDeCuentaAdministrador_DevuelveValidacion()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await CrearServicio(repo).CrearAsync(
            new CargoRequest("Jefe", null, Roles.Administrador, ModoPersonal.PorTurno, 1, 1), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(repo.Cargos);
    }

    [Fact]
    public async Task Crear_PorTurnoSinPersonas_DevuelveValidacion()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await CrearServicio(repo).CrearAsync(
            new CargoRequest("Anfitrión", null, Roles.Mesero, ModoPersonal.PorTurno, 0, 1), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
    }

    [Fact]
    public async Task CambiarCantidad_CargoFueraDePlataforma_ActualizaLasPersonasPorTurno()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Bartender", CantidadPorTurno = 1 }]);

        var resultado = await CrearServicio(repo).CambiarCantidadAsync(id, new CambiarCantidadCargoRequest(3), default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(3, resultado.Value!.CantidadPorTurno);
        Assert.Null(resultado.Value.RolCuenta);
    }

    [Fact]
    public async Task CambiarCantidad_CargoPorMesas_ActualizaLasMesasPorPersona()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Mesero", RolCuenta = Roles.Mesero, Modo = ModoPersonal.PorMesas, MesasPorEmpleado = 1 }]);

        var resultado = await CrearServicio(repo).CambiarCantidadAsync(id, new CambiarCantidadCargoRequest(2), default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(2, resultado.Value!.MesasPorEmpleado);
        Assert.Equal(0, resultado.Value.CantidadPorTurno);
        Assert.Equal(Roles.Mesero, resultado.Value.RolCuenta);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(51)]
    public async Task CambiarCantidad_FueraDeRango_DevuelveValidacion(int cantidad)
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Bartender", CantidadPorTurno = 1 }]);

        var resultado = await CrearServicio(repo).CambiarCantidadAsync(id, new CambiarCantidadCargoRequest(cantidad), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Equal(1, repo.Cargos.Single().CantidadPorTurno);
    }

    [Fact]
    public async Task CambiarCantidad_CargoInexistente_DevuelveNoEncontrado()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await CrearServicio(repo).CambiarCantidadAsync(Guid.NewGuid(), new CambiarCantidadCargoRequest(2), default);

        Assert.Equal(ErrorType.NotFound, resultado.Type);
    }

    [Fact]
    public async Task CambiarCantidad_BajarPorDebajoDeLosQueTrabajan_DevuelveConflictoSinCambiarNada()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Bartender", CantidadPorTurno = 3 }]);
        var empleados = Enumerable.Range(0, 5).Select(_ => EmpleadoEn(id, TurnoFijo.Manana)).ToList();

        // 2 por turno → 4 espacios en la mañana; ya hay 5 trabajando.
        var resultado = await CrearServicio(repo, empleados).CambiarCantidadAsync(id, new CambiarCantidadCargoRequest(2), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Contains("Desactiva primero 1 persona de ese puesto", resultado.Error);
        Assert.Equal(3, repo.Cargos.Single().CantidadPorTurno);
    }

    [Fact]
    public async Task CambiarCantidad_BajarHastaLosQueTrabajan_SePermite()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Bartender", CantidadPorTurno = 3 }]);
        var empleados = Enumerable.Range(0, 4).Select(_ => EmpleadoEn(id, TurnoFijo.Manana)).ToList();

        var resultado = await CrearServicio(repo, empleados).CambiarCantidadAsync(id, new CambiarCantidadCargoRequest(2), default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(2, resultado.Value!.CantidadPorTurno);
    }

    [Fact]
    public async Task CambiarCantidad_EmpleadosDesactivadosNoCuentanComoTrabajando()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Bartender", CantidadPorTurno = 3 }]);
        var empleados = Enumerable.Range(0, 5).Select(i => EmpleadoEn(id, TurnoFijo.Manana, activo: i >= 2)).ToList();

        // Solo 3 activos en la mañana: caben 4 con 2 por turno.
        var resultado = await CrearServicio(repo, empleados).CambiarCantidadAsync(id, new CambiarCantidadCargoRequest(2), default);

        Assert.True(resultado.IsSuccess);
    }

    [Fact]
    public async Task CambiarCantidad_CargoPorMesas_NoPermiteMasMesasPorPersonaSiYaHayGenteDeSobra()
    {
        var id = Guid.NewGuid();
        var zona = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Mesero", RolCuenta = Roles.Mesero, Modo = ModoPersonal.PorMesas, MesasPorEmpleado = 1 }]);
        var mesas = Enumerable.Range(0, 4).Select(_ => new Mesa { ZonaId = zona }).ToList();
        var empleados = Enumerable.Range(0, 5).Select(_ => EmpleadoEn(id, TurnoFijo.Manana, zona)).ToList();

        // 4 mesas con 2 por persona → 2 por turno y 4 en total: ya hay 5 en la mañana.
        var resultado = await CrearServicio(repo, empleados, mesas).CambiarCantidadAsync(id, new CambiarCantidadCargoRequest(2), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Equal(1, repo.Cargos.Single().MesasPorEmpleado);
    }

    [Fact]
    public async Task CambiarNombre_SoloCambiaElNombre_YNoTocaCuentaModoNiCantidad()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Cocinero", RolCuenta = Roles.Cocina, Modo = ModoPersonal.PorTurno, CantidadPorTurno = 2, MesasPorEmpleado = 1 }]);

        var resultado = await CrearServicio(repo).CambiarNombreAsync(id, new CambiarNombreCargoRequest("  Jefe de cocina  "), default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal("Jefe de cocina", resultado.Value!.Nombre);
        Assert.Equal(Roles.Cocina, resultado.Value.RolCuenta);
        Assert.Equal(ModoPersonal.PorTurno, resultado.Value.Modo);
        Assert.Equal(2, resultado.Value.CantidadPorTurno);
        Assert.Equal("Jefe de cocina", repo.Cargos.Single().Nombre);
    }

    [Fact]
    public async Task CambiarNombre_MismoNombreDelMismoCargo_SePermite()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Mesero", RolCuenta = Roles.Mesero }]);

        var resultado = await CrearServicio(repo).CambiarNombreAsync(id, new CambiarNombreCargoRequest("Mesero"), default);

        Assert.True(resultado.IsSuccess);
    }

    [Fact]
    public async Task CambiarNombre_NombreDeOtroCargo_DevuelveConflictoSinCambiarNada()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([
            new Cargo { Id = id, Nombre = "Cocinero", RolCuenta = Roles.Cocina },
            new Cargo { Nombre = "Mesero", RolCuenta = Roles.Mesero },
        ]);

        var resultado = await CrearServicio(repo).CambiarNombreAsync(id, new CambiarNombreCargoRequest("Mesero"), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Equal("Cocinero", repo.Cargos.First(c => c.Id == id).Nombre);
    }

    [Theory]
    [InlineData("")]
    [InlineData("    ")]
    public async Task CambiarNombre_Vacio_DevuelveValidacion(string nombre)
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Cocinero" }]);

        var resultado = await CrearServicio(repo).CambiarNombreAsync(id, new CambiarNombreCargoRequest(nombre), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Equal("Cocinero", repo.Cargos.Single().Nombre);
    }

    [Fact]
    public async Task CambiarNombre_MasDe100Caracteres_DevuelveValidacion()
    {
        var id = Guid.NewGuid();
        var repo = new RepositorioCargos([new Cargo { Id = id, Nombre = "Cocinero" }]);

        var resultado = await CrearServicio(repo).CambiarNombreAsync(id, new CambiarNombreCargoRequest(new string('a', 101)), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
    }

    [Fact]
    public async Task CambiarNombre_CargoInexistente_DevuelveNoEncontrado()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await CrearServicio(repo).CambiarNombreAsync(Guid.NewGuid(), new CambiarNombreCargoRequest("Almacenista"), default);

        Assert.Equal(ErrorType.NotFound, resultado.Type);
    }

    private static Empleado EmpleadoEn(Guid cargoId, TurnoFijo turno, Guid? zonaId = null, bool activo = true) =>
        new() { CargoId = cargoId, Turno = turno, ZonaId = zonaId, Activo = activo };

    private static CargoService CrearServicio(RepositorioCargos repo, List<Empleado>? empleados = null, List<Mesa>? mesas = null) =>
        new(repo, new CargoRequestValidator(), new EmpleadosFalsos(empleados ?? []), new MesasFalsas(mesas ?? []), new ZonasFalsas());

    private sealed class EmpleadosFalsos(List<Empleado> empleados) : IEmpleadoRepository
    {
        public Task<IReadOnlyList<Empleado>> ListarAsync(bool soloActivos, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<Empleado>>(empleados.Where(e => !soloActivos || e.Activo).ToList());

        public Task<Empleado?> BuscarAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(empleados.FirstOrDefault(e => e.Id == id));

        public Task<bool> ExisteCedulaAsync(string cedula, Guid? excluirId, CancellationToken cancellationToken) => Task.FromResult(false);

        public void Agregar(Empleado empleado) => empleados.Add(empleado);

        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class MesasFalsas(List<Mesa> mesas) : IMesaRepository
    {
        public Task<IReadOnlyList<Mesa>> ListarActivasAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<Mesa>>(mesas);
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

    private sealed class RepositorioCargos(List<Cargo> cargos) : ICargoRepository
    {
        public List<Cargo> Cargos { get; } = cargos;

        public Task<IReadOnlyList<Cargo>> ListarAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<Cargo>>(cargos);

        public Task<Cargo?> BuscarAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(cargos.FirstOrDefault(c => c.Id == id));

        public Task<bool> ExisteNombreAsync(string nombre, Guid? excluirId, CancellationToken cancellationToken) =>
            Task.FromResult(cargos.Any(c => c.Nombre == nombre && (excluirId == null || c.Id != excluirId)));

        public void Agregar(Cargo cargo) => cargos.Add(cargo);

        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
