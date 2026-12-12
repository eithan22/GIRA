using GIRA.Application.Common;
using GIRA.Application.DTOs.Reservas;
using GIRA.Application.Events.Reservas;
using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Domain.Entities.Reservas;

namespace GIRA.Application.Services.Reservas;

/// <summary>Implementación de <see cref="IAtencionService"/> (Mi atención).</summary>
public class AtencionService : IAtencionService
{
    /// <summary>Máximo de platos por registro y de porciones por plato.</summary>
    public const int MaxCantidad = 50;

    /// <summary>Máximo de líneas que trae el historial.</summary>
    public const int TopeHistorial = 500;

    /// <summary>Largo máximo del nombre de quien pidió el plato.</summary>
    public const int MaxSolicitante = 80;

    private const int MaxMesas = 200;
    private const string SinZona = "Sin zona";

    private readonly IPedidoPlatoRepository _pedidos;
    private readonly IMesaGestionRepository _mesas;
    private readonly IZonaRepository _zonas;
    private readonly IZonaDelMesero _zonaDelMesero;
    private readonly IConsultaCatalogoPlatos _catalogo;
    private readonly IPublicadorEventosSeguro _publicador;
    private readonly TimeProvider _reloj;

    /// <summary>Crea el servicio con sus repositorios, la zona del mesero, el catálogo de platos, el publicador de eventos y el reloj.</summary>
    public AtencionService(
        IPedidoPlatoRepository pedidos,
        IMesaGestionRepository mesas,
        IZonaRepository zonas,
        IZonaDelMesero zonaDelMesero,
        IConsultaCatalogoPlatos catalogo,
        IPublicadorEventosSeguro publicador,
        TimeProvider reloj)
    {
        _pedidos = pedidos;
        _mesas = mesas;
        _zonas = zonas;
        _zonaDelMesero = zonaDelMesero;
        _catalogo = catalogo;
        _publicador = publicador;
        _reloj = reloj;
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<MesaAtencionDto>>> ListarMesasAsync(Guid usuarioId, CancellationToken cancellationToken)
    {
        // Un mesero con zona asignada solo ve las mesas de su área; sin zona, ve todas.
        var zona = await _zonaDelMesero.ObtenerAsync(usuarioId, cancellationToken);
        var mesas = await _mesas.ListarAsync(zona, true, 1, MaxMesas, cancellationToken);
        var nombresZona = await _zonas.ObtenerNombresAsync(mesas.Items.Select(m => m.ZonaId).Distinct().ToList(), cancellationToken);
        IReadOnlyList<MesaAtencionDto> lista = mesas.Items
            .OrderBy(m => m.Numero)
            .Select(m => new MesaAtencionDto(m.Id, m.Numero, NombreZona(m.ZonaId, nombresZona)))
            .ToList();
        return OperationResult.Success(lista);
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> RegistrarAsync(
        RegistrarPedidosRequest request, Guid usuarioId, CancellationToken cancellationToken)
    {
        if (request.Platos is null || request.Platos.Count == 0)
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(ErrorType.Validation, "Indica al menos un plato.");
        }

        if (request.Platos.Any(p => p.Cantidad < 1 || p.Cantidad > MaxCantidad))
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(
                ErrorType.Validation, $"La cantidad de cada plato debe estar entre 1 y {MaxCantidad}.");
        }

        if (request.Platos.Any(p => string.IsNullOrWhiteSpace(p.SolicitadoPor) || p.SolicitadoPor.Trim().Length > MaxSolicitante))
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(
                ErrorType.Validation, $"Indica quién pidió cada plato (hasta {MaxSolicitante} caracteres).");
        }

        var mesa = await _mesas.BuscarPorIdAsync(request.MesaId, cancellationToken);
        if (mesa is null)
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(ErrorType.NotFound, "La mesa no existe.");
        }

        if (!mesa.Activa)
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(ErrorType.Validation, "La mesa está inactiva.");
        }

        var zonaMesero = await _zonaDelMesero.ObtenerAsync(usuarioId, cancellationToken);
        if (zonaMesero is { } zona && mesa.ZonaId != zona)
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(
                ErrorType.Validation, "Esa mesa no es de tu zona. Solo puedes atender las mesas de tu área.");
        }

        var menu = (await _catalogo.ListarActivosAsync(cancellationToken)).ToDictionary(p => p.Id);
        if (request.Platos.Any(p => !menu.ContainsKey(p.PlatoId)))
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(
                ErrorType.Validation, "Hay un plato que no existe o está inactivo.");
        }

        var fecha = _reloj.HoyLocal();
        var ahora = _reloj.GetUtcNow().UtcDateTime;
        var nuevos = request.Platos
            .Select(p => new PedidoPlato
            {
                Id = Guid.NewGuid(),
                Fecha = fecha,
                MesaId = mesa.Id,
                UsuarioId = usuarioId,
                PlatoId = p.PlatoId,
                PlatoNombre = menu[p.PlatoId].Nombre,
                Cantidad = p.Cantidad,
                SolicitadoPor = p.SolicitadoPor.Trim(),
                CreatedAt = ahora
            })
            .ToList();

        // Lo que no pasa por cocina (bebidas y artículos sin preparación) queda listo al registrarse: se sirve sin
        // esperar la señal de cocina y no aparece en su lista. No publica PlatoListoEvent: el mesero no necesita aviso.
        for (var i = 0; i < nuevos.Count; i++)
        {
            if (!menu[request.Platos[i].PlatoId].RequierePreparacion)
            {
                nuevos[i].MarcarListo(null, ahora);
            }
        }

        _pedidos.Agregar(nuevos);
        await _pedidos.GuardarCambiosAsync(cancellationToken);
        await _publicador.PublicarAsync(new PlatosRegistradosEvent(mesa.Numero, nuevos.Count), $"MesaId={mesa.Id}", cancellationToken);

        return OperationResult.Success(await MapearAsync(nuevos, cancellationToken));
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> PendientesAsync(Guid usuarioId, Guid? mesaId, CancellationToken cancellationToken)
    {
        var lista = await _pedidos.ListarPendientesAsync(usuarioId, _reloj.HoyLocal(), mesaId, cancellationToken);
        return OperationResult.Success(await MapearAsync(lista, cancellationToken));
    }

    /// <inheritdoc />
    public async Task<OperationResult<PedidoPlatoDto>> ServirAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken)
    {
        var pedido = await _pedidos.BuscarPorIdAsync(pedidoId, cancellationToken);
        if (pedido is null || pedido.UsuarioId != usuarioId)
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.NotFound, "El plato no existe.");
        }

        if (!pedido.EstaListo)
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.Conflict, "Cocina todavía no ha marcado este plato como listo.");
        }

        if (!pedido.MarcarServido(_reloj.GetUtcNow().UtcDateTime))
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.Conflict, "El plato ya no está pendiente.");
        }

        await _pedidos.GuardarCambiosAsync(cancellationToken);
        var mesa = await _mesas.BuscarPorIdAsync(pedido.MesaId, cancellationToken);
        await _publicador.PublicarAsync(
            new PlatosServidosEvent(pedido.Fecha, pedido.MesaId, mesa?.Numero ?? 0, pedido.UsuarioId,
                [new PlatoServidoItem(pedido.PlatoId, pedido.Cantidad, pedido.SolicitadoPor)]),
            $"PedidoPlatoId={pedido.Id}", cancellationToken);

        return OperationResult.Success((await MapearAsync([pedido], cancellationToken))[0]);
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> ServirMesaAsync(Guid mesaId, Guid usuarioId, CancellationToken cancellationToken)
    {
        var fecha = _reloj.HoyLocal();
        var pendientes = await _pedidos.ListarPendientesAsync(usuarioId, fecha, mesaId, cancellationToken);
        if (pendientes.Count == 0)
        {
            return OperationResult.Success<IReadOnlyList<PedidoPlatoDto>>([]);
        }

        // Solo se sirven los platos que cocina ya marcó como listos; los demás siguen pendientes.
        var listos = pendientes.Where(p => p.EstaListo).ToList();
        if (listos.Count == 0)
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(ErrorType.Conflict,
                "Cocina todavía no ha marcado ningún plato de esta mesa como listo.");
        }

        var ahora = _reloj.GetUtcNow().UtcDateTime;
        foreach (var pedido in listos)
        {
            pedido.MarcarServido(ahora);
        }

        await _pedidos.GuardarCambiosAsync(cancellationToken);
        var mesa = await _mesas.BuscarPorIdAsync(mesaId, cancellationToken);
        var platos = listos.Select(p => new PlatoServidoItem(p.PlatoId, p.Cantidad, p.SolicitadoPor)).ToList();
        await _publicador.PublicarAsync(
            new PlatosServidosEvent(fecha, mesaId, mesa?.Numero ?? 0, usuarioId, platos), $"MesaId={mesaId}", cancellationToken);

        return OperationResult.Success(await MapearAsync(listos, cancellationToken));
    }

    /// <inheritdoc />
    public async Task<OperationResult<PedidoPlatoDto>> AnularAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken)
    {
        var pedido = await _pedidos.BuscarPorIdAsync(pedidoId, cancellationToken);
        if (pedido is null || pedido.UsuarioId != usuarioId)
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.NotFound, "El plato no existe.");
        }

        return await AnularPedidoAsync(pedido, usuarioId, cancellationToken);
    }

    /// <inheritdoc />
    public async Task<OperationResult<PedidoPlatoDto>> CancelarComoCocinaAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken)
    {
        var pedido = await _pedidos.BuscarPorIdAsync(pedidoId, cancellationToken);
        if (pedido is null)
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.NotFound, "El plato no existe.");
        }

        return await AnularPedidoAsync(pedido, usuarioId, cancellationToken);
    }

    /// <summary>Cancela la línea y guarda quién lo hizo. Solo se puede mientras esté pendiente y cocina no la haya marcado lista.</summary>
    private async Task<OperationResult<PedidoPlatoDto>> AnularPedidoAsync(PedidoPlato pedido, Guid usuarioId, CancellationToken cancellationToken)
    {
        if (!pedido.Anular(usuarioId, _reloj.GetUtcNow().UtcDateTime))
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.Conflict, "El plato ya no se puede cancelar: cocina lo marcó listo o ya se sirvió.");
        }

        await _pedidos.GuardarCambiosAsync(cancellationToken);
        return OperationResult.Success((await MapearAsync([pedido], cancellationToken))[0]);
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> HistorialAsync(
        ListarAtencionRequest request, Guid usuarioId, bool verTodos, CancellationToken cancellationToken)
    {
        var hoy = _reloj.HoyLocal();
        var desde = request.Desde ?? hoy;
        var hasta = request.Hasta ?? hoy;
        if (desde > hasta)
        {
            return OperationResult.Failure<IReadOnlyList<PedidoPlatoDto>>(ErrorType.Validation, "La fecha inicial no puede ser posterior a la final.");
        }

        // Sin permiso para ver todo, solo lo del propio usuario; el filtro por mesero se ignora.
        Guid? meseroId = verTodos ? request.MeseroId : usuarioId;
        var lista = await _pedidos.ListarHistorialAsync(desde, hasta, meseroId, request.MesaId, TopeHistorial, cancellationToken);
        return OperationResult.Success(await MapearAsync(lista, cancellationToken));
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<PedidoPlatoDto>>> ListarCocinaAsync(CancellationToken cancellationToken)
    {
        var lista = await _pedidos.ListarParaCocinaAsync(_reloj.HoyLocal(), cancellationToken);
        return OperationResult.Success(await MapearAsync(lista, cancellationToken));
    }

    /// <inheritdoc />
    public async Task<OperationResult<PedidoPlatoDto>> MarcarListoAsync(Guid pedidoId, Guid usuarioId, CancellationToken cancellationToken)
    {
        var pedido = await _pedidos.BuscarPorIdAsync(pedidoId, cancellationToken);
        if (pedido is null)
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.NotFound, "El plato no existe.");
        }

        if (!pedido.MarcarListo(usuarioId, _reloj.GetUtcNow().UtcDateTime))
        {
            return OperationResult.Failure<PedidoPlatoDto>(ErrorType.Conflict, "El plato ya estaba listo o ya no está pendiente.");
        }

        await _pedidos.GuardarCambiosAsync(cancellationToken);
        var mesa = await _mesas.BuscarPorIdAsync(pedido.MesaId, cancellationToken);
        await _publicador.PublicarAsync(
            new PlatoListoEvent(pedido.UsuarioId, pedido.Id, pedido.PlatoNombre, mesa?.Numero ?? 0, pedido.SolicitadoPor),
            $"PedidoPlatoId={pedido.Id}", cancellationToken);

        return OperationResult.Success((await MapearAsync([pedido], cancellationToken))[0]);
    }

    /// <summary>
    /// Convierte las líneas en DTOs con el número y la zona de cada mesa. Una mesa ya no activa sigue mostrando
    /// su número y su zona en el historial.
    /// </summary>
    private async Task<IReadOnlyList<PedidoPlatoDto>> MapearAsync(IEnumerable<PedidoPlato> pedidos, CancellationToken cancellationToken)
    {
        var lista = pedidos.ToList();
        var mesas = new Dictionary<Guid, Mesa>();
        foreach (var mesaId in lista.Select(p => p.MesaId).Distinct())
        {
            var mesa = await _mesas.BuscarPorIdAsync(mesaId, cancellationToken);
            if (mesa is not null)
            {
                mesas[mesaId] = mesa;
            }
        }

        var nombresZona = await _zonas.ObtenerNombresAsync(mesas.Values.Select(m => m.ZonaId).Distinct().ToList(), cancellationToken);

        // Nombres de quien atendió (el mesero que registró) y de quien canceló, en una sola consulta.
        var ids = lista.Select(p => p.UsuarioId)
            .Concat(lista.Where(p => p.CanceladoPorId is not null).Select(p => p.CanceladoPorId!.Value))
            .Concat(lista.Where(p => p.ListoPorId is not null).Select(p => p.ListoPorId!.Value))
            .Distinct()
            .ToList();
        var nombresUsuarios = await _pedidos.ObtenerNombresUsuariosAsync(ids, cancellationToken);

        return lista
            .Select(p => Mapear(p, mesas.GetValueOrDefault(p.MesaId), nombresZona, nombresUsuarios))
            .ToList();
    }

    private static PedidoPlatoDto Mapear(
        PedidoPlato p, Mesa? mesa, IReadOnlyDictionary<Guid, string> nombresZona, IReadOnlyDictionary<Guid, string> nombresUsuarios) =>
        new(p.Id, p.Fecha, p.MesaId, mesa?.Numero ?? 0, mesa is null ? SinZona : NombreZona(mesa.ZonaId, nombresZona),
            p.UsuarioId, p.PlatoId, p.PlatoNombre, p.Cantidad, p.SolicitadoPor,
            p.Estado.ToString(), p.FechaServicio, p.FechaListo, p.CreatedAt,
            NombreUsuario(p.UsuarioId, nombresUsuarios),
            p.FechaCancelado,
            p.CanceladoPorId is { } canceladoPor ? NombreUsuario(canceladoPor, nombresUsuarios) : null,
            p.ListoPorId is { } listoPor ? NombreUsuario(listoPor, nombresUsuarios) : null);

    private static string NombreUsuario(Guid usuarioId, IReadOnlyDictionary<Guid, string> nombres) =>
        nombres.TryGetValue(usuarioId, out var nombre) && !string.IsNullOrWhiteSpace(nombre) ? nombre : "Sin nombre";

    private static string NombreZona(Guid zonaId, IReadOnlyDictionary<Guid, string> nombresZona) =>
        nombresZona.TryGetValue(zonaId, out var nombre) ? nombre : SinZona;
}
