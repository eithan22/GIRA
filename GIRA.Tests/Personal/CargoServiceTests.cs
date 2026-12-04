using GIRA.Application.Common;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Services.Personal;
using GIRA.Application.Validations.Personal;
using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Tests.Personal;

/// <summary>Cargos (v1.7): se listan los que tienen tipo de cuenta y el Administrador puede agregar otros con reglas claras.</summary>
public class CargoServiceTests
{
    [Fact]
    public async Task Listar_SoloDevuelveLosCargosConTipoDeCuenta()
    {
        var repo = new RepositorioCargos([
            new Cargo { Nombre = "Bartender" },
            new Cargo { Nombre = "Mesero", RolCuenta = Roles.Mesero },
        ]);

        var resultado = await new CargoService(repo, new CargoRequestValidator()).ListarAsync(default);

        Assert.Equal("Mesero", Assert.Single(resultado.Value!).Nombre);
    }

    [Fact]
    public async Task Crear_AgregaUnCargoPorMesas()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await new CargoService(repo, new CargoRequestValidator()).CrearAsync(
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

        var resultado = await new CargoService(repo, new CargoRequestValidator()).CrearAsync(
            new CargoRequest("Cocinero", null, Roles.Cocina, ModoPersonal.PorTurno, 2, 1), default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Single(repo.Cargos);
    }

    [Fact]
    public async Task Crear_TipoDeCuentaAdministrador_DevuelveValidacion()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await new CargoService(repo, new CargoRequestValidator()).CrearAsync(
            new CargoRequest("Jefe", null, Roles.Administrador, ModoPersonal.PorTurno, 1, 1), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
        Assert.Empty(repo.Cargos);
    }

    [Fact]
    public async Task Crear_PorTurnoSinPersonas_DevuelveValidacion()
    {
        var repo = new RepositorioCargos([]);

        var resultado = await new CargoService(repo, new CargoRequestValidator()).CrearAsync(
            new CargoRequest("Anfitrión", null, Roles.Mesero, ModoPersonal.PorTurno, 0, 1), default);

        Assert.Equal(ErrorType.Validation, resultado.Type);
    }

    private sealed class RepositorioCargos(List<Cargo> cargos) : ICargoRepository
    {
        public List<Cargo> Cargos { get; } = cargos;

        public Task<IReadOnlyList<Cargo>> ListarAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<Cargo>>(cargos);

        public Task<Cargo?> BuscarAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(cargos.FirstOrDefault(c => c.Id == id));

        public Task<bool> ExisteNombreAsync(string nombre, CancellationToken cancellationToken) =>
            Task.FromResult(cargos.Any(c => c.Nombre == nombre));

        public void Agregar(Cargo cargo) => cargos.Add(cargo);

        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
