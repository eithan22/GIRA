using GIRA.Domain.Base;
using GIRA.Domain.Enums.Reservas;

namespace GIRA.Domain.Entities.Reservas;

/// <summary>
/// Un plato que el mesero llevó a una mesa (línea de la atención). Se registra <c>Pendiente</c> y pasa a
/// <c>Servido</c> cuando se entrega a la mesa; solo al servirse descuenta el inventario según la receta.
/// El nombre del plato se guarda como copia para que el historial no dependa de Inventario.
/// </summary>
public class PedidoPlato : BaseEntity
{
    /// <summary>Fecha de la atención, en hora local de República Dominicana.</summary>
    public DateOnly Fecha { get; set; }

    /// <summary>Mesa a la que se llevó el plato.</summary>
    public Guid MesaId { get; set; }

    /// <summary>Usuario (mesero) que registró el plato.</summary>
    public Guid UsuarioId { get; set; }

    /// <summary>Plato de Inventario servido.</summary>
    public Guid PlatoId { get; set; }

    /// <summary>Nombre del plato al momento de registrarlo.</summary>
    public string PlatoNombre { get; set; } = string.Empty;

    /// <summary>Cantidad de porciones de ese plato.</summary>
    public int Cantidad { get; set; }

    /// <summary>Nombre de la persona de la mesa que pidió el plato (para saber a quién corresponde).</summary>
    public string SolicitadoPor { get; set; } = string.Empty;

    /// <summary>Estado actual de la línea.</summary>
    public EstadoPedidoPlato Estado { get; private set; } = EstadoPedidoPlato.Pendiente;

    /// <summary>Momento en que se confirmó la entrega; null mientras esté pendiente o anulado.</summary>
    public DateTime? FechaServicio { get; private set; }

    /// <summary>
    /// Momento en que el plato quedó listo para servirse: cuando cocina lo marca, o al registrarse si el plato no
    /// requiere preparación (bebidas). Null mientras no lo esté. No cambia el estado: el plato sigue Pendiente
    /// hasta que el mesero lo confirma como servido.
    /// </summary>
    public DateTime? FechaListo { get; private set; }

    /// <summary>true cuando cocina ya marcó el plato como listo.</summary>
    public bool EstaListo => FechaListo is not null;

    /// <summary>
    /// Marca la línea como servida. Solo se puede si cocina ya la marcó como lista: el mesero no entrega
    /// un plato que cocina no terminó. Devuelve false si no estaba pendiente o si aún no está listo.
    /// </summary>
    public bool MarcarServido(DateTime ahora)
    {
        if (Estado != EstadoPedidoPlato.Pendiente || !EstaListo)
        {
            return false;
        }

        Estado = EstadoPedidoPlato.Servido;
        FechaServicio = ahora;
        return true;
    }

    /// <summary>
    /// Usuario de cocina que marcó el plato como listo. Null si no pasó por cocina (bebidas y artículos sin preparación)
    /// o mientras no esté listo.
    /// </summary>
    public Guid? ListoPorId { get; private set; }

    /// <summary>
    /// Cocina marca el plato como listo y deja registrado quién lo hizo. Pasa null al registrar un plato que no
    /// requiere preparación. Devuelve false si ya estaba listo o ya no está pendiente.
    /// </summary>
    public bool MarcarListo(Guid? usuarioId, DateTime ahora)
    {
        if (Estado != EstadoPedidoPlato.Pendiente || FechaListo is not null)
        {
            return false;
        }

        FechaListo = ahora;
        ListoPorId = usuarioId;
        return true;
    }

    /// <summary>Usuario que canceló la línea (mesero o cocina). Null mientras no esté anulada.</summary>
    public Guid? CanceladoPorId { get; private set; }

    /// <summary>Momento en que se canceló la línea; null mientras no esté anulada.</summary>
    public DateTime? FechaCancelado { get; private set; }

    /// <summary>
    /// Cancela la línea antes de que cocina la marque lista, y deja registrado quién la canceló.
    /// Devuelve false si ya no estaba pendiente o ya estaba lista.
    /// </summary>
    public bool Anular(Guid usuarioId, DateTime ahora)
    {
        if (Estado != EstadoPedidoPlato.Pendiente || FechaListo is not null)
        {
            return false;
        }

        Estado = EstadoPedidoPlato.Anulado;
        CanceladoPorId = usuarioId;
        FechaCancelado = ahora;
        return true;
    }
}
