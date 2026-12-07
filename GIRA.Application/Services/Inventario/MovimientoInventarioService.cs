using FluentValidation;
using GIRA.Application.Common;
using GIRA.Application.Common.Inventario;
using GIRA.Application.DTOs.Inventario;
using GIRA.Application.Interfaces.Repository.Inventario;
using GIRA.Application.Interfaces.Services.Inventario;
using GIRA.Domain.Entities.Inventario;
using GIRA.Domain.Enums.Inventario;
using GIRA.Domain.Exceptions.Inventario;

namespace GIRA.Application.Services.Inventario;

/// <summary>Entradas, mermas, ajustes, conteo físico, kardex y salidas teóricas.</summary>
public class MovimientoInventarioService : IMovimientoInventarioService
{
    private readonly IInsumoRepository _insumos;
    private readonly IMovimientoInventarioRepository _movimientos;
    private readonly IPlatoRepository _platos;
    private readonly EvaluadorAlertasInventario _evaluador;
    private readonly IValidator<RegistrarMovimientoRequest> _validadorMovimiento;
    private readonly IValidator<KardexRequest> _validadorKardex;
    private readonly IValidator<ConteoFisicoRequest> _validadorConteo;
    private readonly TimeProvider _reloj;

    /// <summary>Crea el servicio.</summary>
    public MovimientoInventarioService(
        IInsumoRepository insumos,
        IMovimientoInventarioRepository movimientos,
        IPlatoRepository platos,
        EvaluadorAlertasInventario evaluador,
        IValidator<RegistrarMovimientoRequest> validadorMovimiento,
        IValidator<KardexRequest> validadorKardex,
        IValidator<ConteoFisicoRequest> validadorConteo,
        TimeProvider reloj)
    {
        _insumos = insumos;
        _movimientos = movimientos;
        _platos = platos;
        _evaluador = evaluador;
        _validadorMovimiento = validadorMovimiento;
        _validadorKardex = validadorKardex;
        _validadorConteo = validadorConteo;
        _reloj = reloj;
    }

    /// <inheritdoc />
    public async Task<OperationResult<MovimientoDto>> RegistrarAsync(RegistrarMovimientoRequest request, Guid? usuarioId, CancellationToken cancellationToken)
    {
        var validacion = await _validadorMovimiento.ValidateAsync(request, cancellationToken);
        if (!validacion.IsValid)
        {
            return OperationResult.Failure<MovimientoDto>(ErrorType.Validation, validacion.ToString());
        }

        var insumo = await _insumos.BuscarPorIdAsync(request.InsumoId, cancellationToken);
        if (insumo is null)
        {
            return OperationResult.Failure<MovimientoDto>(ErrorType.NotFound, "El insumo no existe.");
        }

        if (!insumo.Activo)
        {
            return OperationResult.Failure<MovimientoDto>(ErrorType.Conflict, "El insumo está inactivo; actívalo antes de registrar movimientos.");
        }

        var tipo = ReglasInventario.Leer<TipoMovimientoInventario>(request.Tipo);
        var hoy = _reloj.HoyLocal();
        // Lo que entra a un perecedero (entrada o ajuste hacia arriba) va a un lote, para que lotes y stock cuadren.
        var lote = insumo.Perecedero && (tipo == TipoMovimientoInventario.Entrada || (tipo == TipoMovimientoInventario.Ajuste && request.Cantidad > 0));
        if (lote && request.FechaVencimiento is null)
        {
            return OperationResult.Failure<MovimientoDto>(ErrorType.Validation, "Los insumos perecederos necesitan fecha de vencimiento.");
        }

        if (lote && request.FechaVencimiento < hoy)
        {
            return OperationResult.Failure<MovimientoDto>(ErrorType.Validation, "La fecha de vencimiento ya pasó.");
        }

        var variacion = tipo == TipoMovimientoInventario.Merma ? -request.Cantidad : request.Cantidad;
        if (insumo.CantidadStock + variacion < 0)
        {
            return OperationResult.Failure<MovimientoDto>(
                ErrorType.Validation,
                $"El stock quedaría en {ReglasInventario.Texto(insumo.CantidadStock + variacion)} {insumo.UnidadMedida?.Abreviatura}. No puede quedar por debajo de cero.");
        }

        decimal? costo = tipo == TipoMovimientoInventario.Entrada
            ? request.CostoUnitario ?? insumo.CostoUnitario
            : null;
        var movimiento = await AplicarAsync(insumo, tipo, variacion, request.Motivo, request.Referencia, costo, teorico: false, usuarioId, cancellationToken);
        if (lote)
        {
            _insumos.AgregarLote(new LoteInsumo
            {
                Id = Guid.NewGuid(),
                InsumoId = insumo.Id,
                Cantidad = request.Cantidad,
                CostoUnitario = costo ?? insumo.CostoUnitario,
                FechaEntrada = hoy,
                FechaVencimiento = request.FechaVencimiento!.Value
            });
        }

        var resueltas = new List<Guid>();
        if (tipo == TipoMovimientoInventario.Entrada)
        {
            resueltas.AddRange(await _evaluador.CerrarPorEntradaAsync(insumo, cancellationToken));
        }

        var nuevas = await _evaluador.EvaluarAsync([insumo], cancellationToken);
        var guardado = await GuardarAsync(cancellationToken);
        if (guardado.IsFailure)
        {
            return OperationResult.Failure<MovimientoDto>(guardado.Type!.Value, guardado.Error!);
        }

        await _evaluador.PublicarAsync(nuevas, cancellationToken);
        await _evaluador.PublicarResueltasAsync(resueltas, cancellationToken);
        return OperationResult.Success(ToDto(movimiento, usuario: null));
    }

    /// <inheritdoc />
    public async Task<OperationResult<KardexDto>> KardexAsync(KardexRequest request, CancellationToken cancellationToken)
    {
        var validacion = await _validadorKardex.ValidateAsync(request, cancellationToken);
        if (!validacion.IsValid)
        {
            return OperationResult.Failure<KardexDto>(ErrorType.Validation, validacion.ToString());
        }

        var insumo = await _insumos.BuscarPorIdAsync(request.InsumoId!.Value, cancellationToken);
        if (insumo is null)
        {
            return OperationResult.Failure<KardexDto>(ErrorType.NotFound, "El insumo no existe.");
        }

        var hasta = request.Hasta ?? _reloj.HoyLocal();
        var desde = request.Desde ?? hasta.AddDays(-29);
        if (desde > hasta)
        {
            return OperationResult.Failure<KardexDto>(ErrorType.Validation, "La fecha inicial no puede ser posterior a la final.");
        }

        var desdeUtc = ReglasInventario.InicioDelDiaUtc(desde);
        var hastaUtc = ReglasInventario.InicioDelDiaUtc(hasta.AddDays(1));
        var saldoInicial = await _movimientos.SaldoAntesDeAsync(insumo.Id, desdeUtc, cancellationToken);
        var pagina = await _movimientos.ListarAsync(insumo.Id, desdeUtc, hastaUtc, request.Page, request.PageSize, cancellationToken);
        var totales = await _movimientos.TotalesPorTipoAsync(insumo.Id, desdeUtc, hastaUtc, cancellationToken);

        var movimientos = new PagedResult<MovimientoDto>(
            pagina.Items.Select(l => ToDto(l.Movimiento, l.Usuario)).ToList(), pagina.Total, pagina.Page, pagina.PageSize);

        return OperationResult.Success(new KardexDto(
            insumo.Id,
            insumo.Nombre,
            insumo.UnidadMedida?.Abreviatura ?? string.Empty,
            insumo.CantidadStock,
            desde,
            hasta,
            saldoInicial,
            totales.GetValueOrDefault(TipoMovimientoInventario.Entrada),
            totales.GetValueOrDefault(TipoMovimientoInventario.Salida),
            totales.GetValueOrDefault(TipoMovimientoInventario.Merma),
            totales.GetValueOrDefault(TipoMovimientoInventario.Ajuste),
            movimientos));
    }

    /// <inheritdoc />
    public async Task<OperationResult<ConteoFisicoResultadoDto>> ConteoFisicoAsync(ConteoFisicoRequest request, Guid? usuarioId, CancellationToken cancellationToken)
    {
        var validacion = await _validadorConteo.ValidateAsync(request, cancellationToken);
        if (!validacion.IsValid)
        {
            return OperationResult.Failure<ConteoFisicoResultadoDto>(ErrorType.Validation, validacion.ToString());
        }

        var insumos = (await _insumos.BuscarPorIdsAsync(request.Lineas.Select(l => l.InsumoId).ToList(), cancellationToken))
            .ToDictionary(i => i.Id);
        if (insumos.Count != request.Lineas.Count)
        {
            return OperationResult.Failure<ConteoFisicoResultadoDto>(ErrorType.Validation, "Uno de los insumos contados no existe.");
        }

        var inactivo = insumos.Values.FirstOrDefault(i => !i.Activo);
        if (inactivo is not null)
        {
            return OperationResult.Failure<ConteoFisicoResultadoDto>(ErrorType.Validation, $"{inactivo.Nombre} está inactivo; no se puede contar.");
        }

        var ajustes = new List<MovimientoInventario>();
        var ajustados = new List<Insumo>();
        foreach (var linea in request.Lineas)
        {
            var insumo = insumos[linea.InsumoId];
            var diferencia = linea.CantidadContada - insumo.CantidadStock;
            if (diferencia == 0)
            {
                continue;
            }

            ajustes.Add(await AplicarAsync(insumo, TipoMovimientoInventario.Ajuste, diferencia, request.Motivo, "Conteo físico", null, teorico: false, usuarioId, cancellationToken));
            ajustados.Add(insumo);
            if (diferencia > 0 && insumo.Perecedero)
            {
                // El conteo no pide fecha: el sobrante se suma al lote que vence último. Sin lotes, queda como stock sin lote.
                var ultimo = (await _insumos.ListarLotesConSaldoAsync(insumo.Id, cancellationToken)).LastOrDefault();
                if (ultimo is not null)
                {
                    ultimo.Cantidad += diferencia;
                }
            }
        }

        if (ajustes.Count == 0)
        {
            return OperationResult.Success(new ConteoFisicoResultadoDto(0, []));
        }

        var nuevas = await _evaluador.EvaluarAsync(ajustados, cancellationToken);
        var guardado = await GuardarAsync(cancellationToken);
        if (guardado.IsFailure)
        {
            return OperationResult.Failure<ConteoFisicoResultadoDto>(guardado.Type!.Value, guardado.Error!);
        }

        await _evaluador.PublicarAsync(nuevas, cancellationToken);
        return OperationResult.Success(new ConteoFisicoResultadoDto(ajustes.Count, ajustes.Select(m => ToDto(m, usuario: null)).ToList()));
    }

    /// <inheritdoc />
    public async Task RegistrarSalidasPorPlatosAsync(GIRA.Application.Events.Reservas.PlatosServidosEvent evento, CancellationToken cancellationToken)
    {
        var porPlato = (await _platos.ListarActivosConRecetaAsync(cancellationToken)).ToDictionary(p => p.Id);
        var necesidad = new Dictionary<Guid, decimal>();

        foreach (var servido in evento.Platos)
        {
            if (!porPlato.TryGetValue(servido.PlatoId, out var plato) || plato.Receta is null || plato.Receta.Porciones <= 0)
            {
                continue;
            }

            foreach (var detalle in plato.Receta.Detalles)
            {
                var porcion = detalle.Cantidad / plato.Receta.Porciones;
                necesidad[detalle.InsumoId] = necesidad.GetValueOrDefault(detalle.InsumoId) + porcion * servido.Cantidad;
            }
        }

        if (necesidad.Count == 0)
        {
            return;
        }

        // Mesa y personas que pidieron, para saber de dónde salió el consumo. El mesero va en el campo Usuario.
        var pidieron = string.Join(", ", evento.Platos
            .Select(p => p.SolicitadoPor).Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(n => n, StringComparer.CurrentCultureIgnoreCase));
        var referencia = $"Mesa {evento.MesaNumero} · Platos servidos el {ReglasInventario.Texto(evento.Fecha)} · Pidieron: {pidieron}";
        if (referencia.Length > 200)
        {
            referencia = referencia[..197] + "...";
        }
        var insumos = await _insumos.BuscarPorIdsAsync(necesidad.Keys.ToList(), cancellationToken);
        var afectados = new List<Insumo>();
        foreach (var insumo in insumos.Where(i => i.Activo))
        {
            var pedido = Math.Round(necesidad[insumo.Id], 3);
            var aplicado = Math.Min(pedido, insumo.CantidadStock);
            if (aplicado > 0)
            {
                await AplicarAsync(insumo, TipoMovimientoInventario.Salida, -aplicado, null, referencia, null, teorico: true, usuarioId: evento.UsuarioId, cancellationToken);
                afectados.Add(insumo);
            }
        }

        var alertas = await _evaluador.EvaluarAsync(afectados, cancellationToken);
        await _insumos.GuardarCambiosAsync(cancellationToken);
        await _evaluador.PublicarAsync(alertas, cancellationToken);
    }

    private async Task<MovimientoInventario> AplicarAsync(
        Insumo insumo,
        TipoMovimientoInventario tipo,
        decimal variacion,
        string? motivo,
        string? referencia,
        decimal? costo,
        bool teorico,
        Guid? usuarioId,
        CancellationToken cancellationToken)
    {
        insumo.AplicarMovimiento(variacion);
        if (variacion < 0 && insumo.Perecedero)
        {
            var costoLotes = await DescontarDeLotesAsync(insumo.Id, -variacion, cancellationToken);
            if (tipo is TipoMovimientoInventario.Salida or TipoMovimientoInventario.Merma)
                costo = costoLotes;
        }
        else if (variacion < 0 && tipo is TipoMovimientoInventario.Salida or TipoMovimientoInventario.Merma)
            costo = insumo.CostoUnitario;

        var movimiento = new MovimientoInventario
        {
            Id = Guid.NewGuid(),
            InsumoId = insumo.Id,
            Tipo = tipo,
            Cantidad = variacion,
            CostoUnitario = costo,
            Fecha = _reloj.GetUtcNow().UtcDateTime,
            Motivo = ReglasInventario.Limpio(motivo),
            Referencia = ReglasInventario.Limpio(referencia),
            Teorico = teorico,
            UsuarioId = usuarioId,
            SaldoResultante = insumo.CantidadStock
        };
        _movimientos.Agregar(movimiento);
        return movimiento;
    }

    // Las salidas gastan primero el lote que vence antes, para no avisar el vencimiento de algo que ya se usó.
    private async Task<decimal?> DescontarDeLotesAsync(
        Guid insumoId, decimal cantidad, CancellationToken cancellationToken)
    {
        var cantidadOriginal = cantidad;
        var costoTotal = 0m;
        var completo = true;
        foreach (var lote in await _insumos.ListarLotesConSaldoAsync(insumoId, cancellationToken))
        {
            if (cantidad <= 0)
            {
                break;
            }

            var usar = Math.Min(lote.Cantidad, cantidad);
            if (lote.CostoUnitario is decimal costo)
                costoTotal += usar * costo;
            else
                completo = false;
            lote.Cantidad -= usar;
            cantidad -= usar;
        }

        if (cantidad > 0)
            completo = false;

        return completo && cantidadOriginal > 0 ? costoTotal / cantidadOriginal : null;
    }

    private async Task<OperationResult> GuardarAsync(CancellationToken cancellationToken)
    {
        try
        {
            await _movimientos.GuardarCambiosAsync(cancellationToken);
            return OperationResult.Success();
        }
        catch (InventarioConflictoConcurrenciaException)
        {
            return OperationResult.Failure(ErrorType.Conflict, "El stock cambió mientras guardabas; revisa el stock actual y vuelve a intentarlo.");
        }
    }

    private static MovimientoDto ToDto(MovimientoInventario m, string? usuario) => new(
        m.Id, m.InsumoId, m.Tipo.ToString(), m.Cantidad, m.CostoUnitario, ReglasInventario.Utc(m.Fecha),
        m.Motivo, m.Referencia, m.Teorico, usuario, m.SaldoResultante);
}
