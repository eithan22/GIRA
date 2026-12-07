using GIRA.Application.DTOs.Personal;
using GIRA.Domain.Entities.Personal;

namespace GIRA.Application.Interfaces.Repository.Personal;

public interface IMarcacionTurnoRepository
{
    Task<MarcacionTurno?> ObtenerAbiertaAsync(Guid usuarioId, CancellationToken cancellationToken);
    /// <summary>Turnos abiertos que empezaron antes de <paramref name="corte"/>, para cerrarlos al cumplir la duración máxima.</summary>
    Task<IReadOnlyList<MarcacionTurno>> ListarAbiertasAntesDeAsync(DateTimeOffset corte, CancellationToken cancellationToken);
    /// <summary>Empleados activos con su turno abierto, si lo tienen (solo para el Administrador).</summary>
    Task<IReadOnlyList<EquipoEnVivoDto>> ListarEquipoEnVivoAsync(CancellationToken cancellationToken);
    Task AgregarAsync(MarcacionTurno marcacion, CancellationToken cancellationToken);
    Task GuardarAsync(CancellationToken cancellationToken);
}
