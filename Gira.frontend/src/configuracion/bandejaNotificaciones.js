/**
 * Suma una notificación recibida en tiempo real sin duplicarla (puede llegar mientras se recarga la bandeja).
 * Si llega una que ya está (un aviso agrupado que creció, por ejemplo ×2), reemplaza la anterior y ajusta el contador.
 */
export function agregarNotificacion(bandeja, nueva) {
  const anterior = bandeja.notificaciones.find((n) => n.id === nueva.id);
  if (anterior) {
    return {
      notificaciones: bandeja.notificaciones.map((n) => (n.id === nueva.id ? nueva : n)),
      noLeidas: Math.max(0, bandeja.noLeidas - (anterior.leida ? 0 : 1) + (nueva.leida ? 0 : 1)),
    };
  }
  return {
    notificaciones: [nueva, ...bandeja.notificaciones],
    noLeidas: bandeja.noLeidas + (nueva.leida ? 0 : 1),
  };
}

/** Marca una como leída en la bandeja local. */
export function marcarLeidaLocal(bandeja, id) {
  const objetivo = bandeja.notificaciones.find((n) => n.id === id);
  if (!objetivo || objetivo.leida) return bandeja;
  return {
    notificaciones: bandeja.notificaciones.map((n) => (n.id === id ? { ...n, leida: true } : n)),
    noLeidas: Math.max(0, bandeja.noLeidas - 1),
  };
}

/** Quita una notificación de la bandeja local; si no estaba leída, baja el contador. */
export function eliminarLocal(bandeja, id) {
  const objetivo = bandeja.notificaciones.find((n) => n.id === id);
  if (!objetivo) return bandeja;
  return {
    notificaciones: bandeja.notificaciones.filter((n) => n.id !== id),
    noLeidas: objetivo.leida ? bandeja.noLeidas : Math.max(0, bandeja.noLeidas - 1),
  };
}

/**
 * Ruta a la que lleva un aviso al hacer clic; null si el tipo no tiene pantalla propia (solo se marca como leído).
 * Las alertas de inventario (stock bajo, quiebre o lote por vencer) llevan a Insumos, donde se ve el stock.
 */
export function rutaDeNotificacion(tipo) {
  if (tipo === 'SolicitudAusencia') return '/personal/ausencias';
  if (tipo === 'AlertaInventario') return '/inventario/insumos';
  if (tipo === 'PlatoListo') return '/personal/mi-atencion';
  return null;
}

/** Fecha corta en hora de Santo Domingo: «26/11, 14:05». */
export function fechaCorta(iso) {
  // El servidor guarda UTC sin la «Z»; se agrega para que el navegador no la lea como hora local.
  const fecha = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return fecha.toLocaleString('es-DO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Santo_Domingo' });
}
