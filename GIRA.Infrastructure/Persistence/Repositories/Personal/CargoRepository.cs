using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Domain.Entities.Personal;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace GIRA.Infrastructure.Persistence.Repositories.Personal;

/// <summary>Implementación de <see cref="ICargoRepository"/> contra <see cref="GiraDbContext"/>.</summary>
public class CargoRepository : ICargoRepository
{
    private readonly GiraDbContext _contexto;

    /// <summary>Crea el repositorio con el contexto de EF Core.</summary>
    public CargoRepository(GiraDbContext contexto)
    {
        _contexto = contexto;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<Cargo>> ListarAsync(CancellationToken cancellationToken) =>
        await _contexto.Cargos
            .AsNoTracking()
            .OrderBy(c => c.Nombre)
            .ToListAsync(cancellationToken);

    /// <inheritdoc />
    public async Task<Cargo?> BuscarAsync(Guid id, CancellationToken cancellationToken) =>
        await _contexto.Cargos.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
}

/// <summary>Registra los repositorios del módulo Personal y Turnos.</summary>
public static class PersonalRepositoriesExtensions
{
    /// <summary>Registra <see cref="ICargoRepository"/>.</summary>
    public static IServiceCollection AddPersonalRepositories(this IServiceCollection services)
    {
        services.AddScoped<ICargoRepository, CargoRepository>();
        services.AddScoped<IEmpleadoRepository, EmpleadoRepository>();
        services.AddScoped<IAusenciaRepository, AusenciaRepository>();
        return services;
    }
}
