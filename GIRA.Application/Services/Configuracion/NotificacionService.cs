using GIRA.Application.Common;
using GIRA.Application.DTOs.Configuracion;
using GIRA.Application.Interfaces.Repository.Configuracion;
using GIRA.Application.Interfaces.Services.Configuracion;
using GIRA.Domain.Entities.Configuracion;
using GIRA.Domain.Enums.Configuracion;
using Microsoft.Extensions.Logging;

namespace GIRA.Application.Services.Configuracion;

/// <summary>Guarda, entrega y lista las notificaciones in-app (RF-CFG-05, RF-CFG-06, RN-CFG-05).</summary>
public class NotificacionService : INotificacionService
{
    /// <summary>Cuántas notificaciones trae la bandeja.</summary>
    public const int TamanoBandeja = 50;

    private readonly INotificacionRepository _repositorio;
    private readonly IEmisorNotificaciones _emisor;
    private readonly TimeProvider _reloj;
    private readonly ILogger<NotificacionService> _logger;

    /// <summary>Crea el servicio.</summary>
    public NotificacionService(
        INotificacionRepository repositorio, IEmisorNotificaciones emisor, TimeProvider reloj, ILogger<NotificacionService> logger)
    {
        _repositorio = repositorio;
        _emisor = emisor;
        _reloj = reloj;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task NotificarAsync(
        IReadOnlyCollection<DestinatarioNotificacion> destinatarios, AvisoNuevo aviso, CancellationToken cancellationToken)
    {
        var unicos = destinatarios.DistinctBy(d => d.UsuarioId).ToList();
        if (unicos.Count == 0)
        {
            _logger.LogInformation("Aviso {Tipo} sin destinatarios activos; no se guardó nada.", aviso.Tipo);
            return;
        }

        // Lo que se envía: avisos nuevos y, si el aviso es agrupable, los sin leer iguales que ya suman uno más.
        var nuevas = new List<Notificacion>();
        var notificaciones = new List<Notificacion>();
        foreach (var destinatario in unicos)
        {
            if (aviso.AgruparSinLeer)
            {
                var existente = await _repositorio.BuscarSinLeerIgualAsync(
                    destinatario.UsuarioId, aviso.Tipo, aviso.Titulo, aviso.Mensaje, cancellationToken);
                if (existente is not null)
                {
                    existente.Cantidad++;
                    notificaciones.Add(existente);
                    continue;
                }
            }

            var nueva = new Notificacion
            {
                UsuarioId = destinatario.UsuarioId,
                Destinatario = destinatario.Motivo,
                Tipo = aviso.Tipo,
                Titulo = aviso.Titulo,
                Mensaje = aviso.Mensaje,
                ReferenciaId = aviso.ReferenciaId
            };
            nuevas.Add(nueva);
            notificaciones.Add(nueva);
        }

        // Primero se guardan: así el aviso no se pierde aunque falle el envío en tiempo real.
        _repositorio.Agregar(nuevas);
        await _repositorio.GuardarCambiosAsync(cancellationToken);

        foreach (var notificacion in notificaciones)
        {
            notificacion.Intentos++;
            try
            {
                await _emisor.EnviarAsync(notificacion.UsuarioId, ToDto(notificacion), cancellationToken);
                notificacion.Estado = EstadoNotificacion.Enviada;
                notificacion.FechaEnvio = _reloj.GetUtcNow().UtcDateTime;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                notificacion.Estado = EstadoNotificacion.Fallida;
                _logger.LogWarning(ex, "No se pudo enviar en tiempo real la notificación {NotificacionId}; queda en la bandeja.", notificacion.Id);
            }
        }
        await _repositorio.GuardarCambiosAsync(cancellationToken);
    }

    /// <inheritdoc />
    public async Task<BandejaNotificacionesDto> ListarMiasAsync(Guid usuarioId, bool? leidas, CancellationToken cancellationToken)
    {
        var notificaciones = await _repositorio.ListarDelUsuarioAsync(usuarioId, leidas, TamanoBandeja, cancellationToken);
        var noLeidas = await _repositorio.ContarNoLeidasAsync(usuarioId, cancellationToken);
        return new BandejaNotificacionesDto(notificaciones.Select(ToDto).ToList(), noLeidas);
    }

    /// <inheritdoc />
    public async Task<OperationResult> MarcarLeidaAsync(Guid id, Guid usuarioId, CancellationToken cancellationToken)
    {
        var notificacion = await _repositorio.BuscarDelUsuarioAsync(id, usuarioId, cancellationToken);
        if (notificacion is null)
        {
            return OperationResult.Failure(ErrorType.NotFound, "La notificación no existe.");
        }

        if (!notificacion.Leida)
        {
            notificacion.Leida = true;
            await _repositorio.GuardarCambiosAsync(cancellationToken);
        }
        return OperationResult.Success();
    }

    /// <inheritdoc />
    public async Task<OperationResult> EliminarAsync(Guid id, Guid usuarioId, CancellationToken cancellationToken)
    {
        var notificacion = await _repositorio.BuscarDelUsuarioAsync(id, usuarioId, cancellationToken);
        if (notificacion is null)
        {
            return OperationResult.Failure(ErrorType.NotFound, "La notificación no existe.");
        }

        // Borrado lógico: el filtro global de la base la deja fuera de la bandeja y del contador de no leídas.
        notificacion.IsDeleted = true;
        await _repositorio.GuardarCambiosAsync(cancellationToken);
        return OperationResult.Success();
    }

    /// <inheritdoc />
    public async Task QuitarPorReferenciaAsync(Guid referenciaId, CancellationToken cancellationToken)
    {
        var notificaciones = await _repositorio.ListarPorReferenciaAsync(referenciaId, cancellationToken);
        if (notificaciones.Count == 0)
        {
            return;
        }

        // Borrado lógico, igual que EliminarAsync: el filtro global de la base las deja fuera de la bandeja.
        foreach (var notificacion in notificaciones)
        {
            notificacion.IsDeleted = true;
        }
        await _repositorio.GuardarCambiosAsync(cancellationToken);

        foreach (var notificacion in notificaciones)
        {
            try
            {
                await _emisor.QuitarAsync(notificacion.UsuarioId, notificacion.Id, cancellationToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Si el aviso no llega en vivo, la campana lo deja de mostrar al recargar la bandeja.
                _logger.LogWarning(ex, "No se pudo avisar en tiempo real que la notificación {NotificacionId} se quitó.", notificacion.Id);
            }
        }
    }

    private static NotificacionDto ToDto(Notificacion n) => new(n.Id, n.Tipo, n.Titulo, n.Mensaje, n.Leida, n.CreatedAt, n.Cantidad);
}
