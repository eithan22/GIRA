namespace GIRA.Domain.Enums.Reservas;

/// <summary>
/// Estado de un plato que el mesero registró para una mesa. <c>Pendiente</c> mientras no se entrega;
/// <c>Servido</c> al confirmar la entrega (ahí se descuenta el inventario); <c>Anulado</c> si se quitó antes de servirlo.
/// </summary>
public enum EstadoPedidoPlato
{
    /// <summary>Registrado por el mesero, todavía no entregado a la mesa.</summary>
    Pendiente = 0,

    /// <summary>Entregado a la mesa y confirmado; ya descontó el inventario.</summary>
    Servido = 1,

    /// <summary>Quitado antes de servirse; no descuenta nada.</summary>
    Anulado = 2
}
