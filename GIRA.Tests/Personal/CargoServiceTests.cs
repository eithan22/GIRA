using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Services.Personal;
using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Personal;

namespace GIRA.Tests.Personal;

/// <summary>Los cargos son fijos (v1.7): el servicio solo los lista, y no ofrece los viejos sin tipo de cuenta.</summary>
public class CargoServiceTests
{
    [Fact]
    public async Task Listar_SoloDevuelveLosCargosConTipoDeCuenta()
    {
        var repo = new RepositorioCargos([
            new Cargo { Nombre = "Bartender" },
            new Cargo { Nombre = "Mesero", RolCuenta = Roles.Mesero },
        ]);

        var resultado = await new CargoService(repo).ListarAsync(default);

        Assert.Equal("Mesero", Assert.Single(resultado.Value!).Nombre);
    }

    private sealed class RepositorioCargos(List<Cargo> cargos) : ICargoRepository
    {
        public Task<IReadOnlyList<Cargo>> ListarAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<Cargo>>(cargos);

        public Task<Cargo?> BuscarAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(cargos.FirstOrDefault(c => c.Id == id));
    }
}
