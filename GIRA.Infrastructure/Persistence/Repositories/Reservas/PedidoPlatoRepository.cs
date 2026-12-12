using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Domain.Entities.Reservas;
using GIRA.Domain.Enums.Reservas;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Infrastructure.Persistence.Repositories.Reservas;

/// <summary>Implementación de <see cref="IPedidoPlatoRepository"/> sobre <see cref="GiraDbContext"/>.</summary>
public class PedidoPlatoRepository : IPedidoPlatoRepository
{
    private readonly GiraDbContext _contexto;

    /// <summary>Crea el repositorio con el contexto de la base de datos.</summary>
    public PedidoPlatoRepository(GiraDbContext contexto)
    {
        _contexto = contexto;
    }

    /// <inheritdoc />
    public void Agregar(IEnumerable<PedidoPlato> pedidos) => _contexto.PedidosPlato.AddRange(pedidos);

    /// <inheritdoc />
    public Task<PedidoPlato?> BuscarPorIdAsync(Guid id, CancellationToken cancellationToken) =>
        _contexto.PedidosPlato.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);

    /// <inheritdoc />
    public async Task<IReadOnlyList<PedidoPlato>> ListarPendientesAsync(
        Guid usuarioId, DateOnly fecha, Guid? mesaId, CancellationToken cancellationToken) =>
        await _contexto.PedidosPlato
            .Where(p => p.UsuarioId == usuarioId && p.Fecha == fecha && p.Estado == EstadoPedidoPlato.Pendiente
                && (mesaId == null || p.MesaId == mesaId))
            .OrderBy(p => p.CreatedAt)
            .ToListAsync(cancellationToken);

    /// <inheritdoc />
    public async Task<IReadOnlyList<PedidoPlato>> ListarParaCocinaAsync(DateOnly fecha, CancellationToken cancellationToken) =>
        await _contexto.PedidosPlato
            .Where(p => p.Fecha == fecha && p.Estado == EstadoPedidoPlato.Pendiente && p.FechaListo == null)
            .OrderBy(p => p.CreatedAt)
            .ToListAsync(cancellationToken);

    /// <inheritdoc />
    public async Task<IReadOnlyList<PedidoPlato>> ListarHistorialAsync(
        DateOnly desde, DateOnly hasta, Guid? usuarioId, Guid? mesaId, int limite, CancellationToken cancellationToken) =>
        await _contexto.PedidosPlato.AsNoTracking()
            .Where(p => p.Fecha >= desde && p.Fecha <= hasta
                && (usuarioId == null || p.UsuarioId == usuarioId)
                && (mesaId == null || p.MesaId == mesaId))
            .OrderByDescending(p => p.Fecha).ThenByDescending(p => p.CreatedAt)
            .Take(limite)
            .ToListAsync(cancellationToken);

    /// <inheritdoc />
    public async Task<IReadOnlyDictionary<Guid, string>> ObtenerNombresUsuariosAsync(
        IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await _contexto.Users
            .AsNoTracking()
            .Where(u => ids.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.NombreCompleto, cancellationToken);
    }

    /// <inheritdoc />
    public Task GuardarCambiosAsync(CancellationToken cancellationToken) => _contexto.SaveChangesAsync(cancellationToken);
}
