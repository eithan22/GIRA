using GIRA.Domain.Enums.Reservas;

namespace GIRA.Application.DTOs.Reservas;

/// <summary>
/// Datos para crear una reserva. Sin UsuarioId ni Estado: el usuario que registra se toma
/// del token (BaseEntity.CreatedBy, vía AuditoriaSaveChangesInterceptor), nunca del cuerpo.
/// Origen es opcional: el cliente anónimo no lo manda (y si lo manda, se ignora); el
/// personal autenticado debe mandar Telefono o Presencial (GI-222/GI-235).
/// </summary>
/// <param name="ZonaId">
/// Zona preferida (GI-4xx); null = sin preferencia. La usan por igual el canal web
/// (<see cref="OrigenReserva.Web"/>) y el canal del personal (<see cref="OrigenReserva.Telefono"/> y
/// <see cref="OrigenReserva.Presencial"/>): con zona, la mesa se busca solo entre las de esa zona y, si no
/// queda ninguna libre, la respuesta es 409 con el código ZONA_SIN_MESAS.
/// </param>
public record CrearReservaRequest(
    string Nombre, string Telefono, DateOnly Fecha, Guid FranjaHorariaId, int Personas,
    OrigenReserva? Origen = null, Guid? ZonaId = null);
