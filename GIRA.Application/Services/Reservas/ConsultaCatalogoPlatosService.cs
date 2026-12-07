using GIRA.Application.DTOs.Reservas;
using GIRA.Application.Interfaces.Repository.Inventario;
using GIRA.Application.Interfaces.Services.Reservas;

namespace GIRA.Application.Services.Reservas;

/// <summary>Implementación de <see cref="IConsultaCatalogoPlatos"/> sobre el repositorio de platos de Inventario.</summary>
public class ConsultaCatalogoPlatosService : IConsultaCatalogoPlatos
{
    private readonly IPlatoRepository _platos;

    /// <summary>Crea el servicio con el repositorio de platos.</summary>
    public ConsultaCatalogoPlatosService(IPlatoRepository platos)
    {
        _platos = platos;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<PlatoCatalogoDto>> ListarActivosAsync(CancellationToken cancellationToken)
    {
        var platos = await _platos.ListarAsync(cancellationToken);
        return platos
            .Where(p => p.Activo)
            .OrderBy(p => p.Nombre)
            .Select(p => new PlatoCatalogoDto(p.Id, p.Nombre, p.RequierePreparacion))
            .ToList();
    }
}
