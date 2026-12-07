using GIRA.Domain.Entities.Personal;

namespace GIRA.Application.Interfaces.Repository.Personal;

/// <summary>Acceso a los cargos del personal (esquema <c>personal</c>).</summary>
public interface ICargoRepository
{
    /// <summary>Lista los cargos vigentes ordenados por nombre, sin seguimiento de cambios.</summary>
    Task<IReadOnlyList<Cargo>> ListarAsync(CancellationToken cancellationToken);

    /// <summary>Busca un cargo por su identificador, con seguimiento de cambios; null si no existe.</summary>
    Task<Cargo?> BuscarAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>
    /// Indica si ya hay un cargo vigente con ese nombre. Si <paramref name="excluirId"/> viene, ese cargo no cuenta
    /// (así un cargo puede guardarse con su mismo nombre al renombrarlo).
    /// </summary>
    Task<bool> ExisteNombreAsync(string nombre, Guid? excluirId, CancellationToken cancellationToken);

    /// <summary>Registra un cargo nuevo; se guarda con <see cref="GuardarCambiosAsync"/>.</summary>
    void Agregar(Cargo cargo);

    /// <summary>Guarda los cambios pendientes. Lanza <c>CargoNombreDuplicadoException</c> si otra solicitud acaba de usar el nombre.</summary>
    Task GuardarCambiosAsync(CancellationToken cancellationToken);
}
