namespace GIRA.Application.DTOs.Reservas;

/// <summary>Plato del menú que el mesero puede registrar.</summary>
/// <summary>Plato del menú para registrarlo. <see cref="RequierePreparacion"/> false = bebida o artículo sin cocina (queda listo al registrarse).</summary>
public sealed record PlatoCatalogoDto(Guid Id, string Nombre, bool RequierePreparacion = true);

/// <summary>Mesa activa a la que el mesero puede llevar platos, con la zona donde está (terraza, salón principal...).</summary>
public sealed record MesaAtencionDto(Guid Id, int Numero, string Zona);

/// <summary>Un plato, su cantidad y la persona de la mesa que lo pidió.</summary>
public sealed record PlatoPedidoItem(Guid PlatoId, int Cantidad, string SolicitadoPor);

/// <summary>Platos que se llevan a una mesa. Uno solo = registrar «por separado»; varios = «todos a la vez».</summary>
public sealed record RegistrarPedidosRequest(Guid MesaId, IReadOnlyList<PlatoPedidoItem> Platos);

/// <summary>Consulta del historial de atención. Sin fechas, hoy. El mesero solo ve lo suyo.</summary>
public sealed record ListarAtencionRequest(DateOnly? Desde, DateOnly? Hasta, Guid? MesaId, Guid? MeseroId);

/// <summary>Una línea de la atención tal como se muestra al personal, con el número y la zona de su mesa.</summary>
public sealed record PedidoPlatoDto(
    Guid Id,
    DateOnly Fecha,
    Guid MesaId,
    int MesaNumero,
    string Zona,
    Guid UsuarioId,
    Guid PlatoId,
    string PlatoNombre,
    int Cantidad,
    string SolicitadoPor,
    string Estado,
    DateTime? FechaServicio,
    DateTime? FechaListo,
    DateTime CreadoEn,
    string AtendidoPor,
    DateTime? FechaCancelado,
    string? CanceladoPor,
    string? ListoPor);
