// Mi atención: reglas y textos puros (sin React ni axios) para registrar platos por mesa y mostrar el historial.

export const MAX_CANTIDAD_PLATO = 50;
export const MAX_SOLICITANTE = 80;

/**
 * Arma el cuerpo del registro a partir de los platos marcados. `seleccion` es una lista de { platoId, cantidad, marcado }.
 * `solicitadoPor` es el nombre de la persona de la mesa que pidió esos platos; va en cada línea.
 * Un solo plato = registrar «por separado»; varios = «todos a la vez».
 */
export function armarRegistroAtencion(mesaId, seleccion, solicitadoPor = '') {
  const nombre = String(solicitadoPor ?? '').trim();
  const platos = (seleccion ?? [])
    .filter((fila) => fila.marcado)
    .map((fila) => ({ platoId: fila.platoId, cantidad: Number(fila.cantidad), solicitadoPor: nombre }));
  return { mesaId, platos };
}

/**
 * Errores del registro: mesa obligatoria, al menos un plato, cantidades enteras de 1 a 50 y quién lo pidió
 * (obligatorio, hasta 80 caracteres).
 */
export function validarRegistroAtencion(registro) {
  const errores = {};
  if (!registro.mesaId) errores.mesa = 'Elige la mesa a la que llevas los platos.';
  if (registro.platos.length === 0) {
    errores.platos = 'Marca al menos un plato.';
  } else if (registro.platos.some((p) => !Number.isInteger(p.cantidad) || p.cantidad < 1 || p.cantidad > MAX_CANTIDAD_PLATO)) {
    errores.platos = `Cada plato lleva entre 1 y ${MAX_CANTIDAD_PLATO} porciones.`;
  }
  if (registro.platos.length > 0 && registro.platos.some((p) => !p.solicitadoPor || p.solicitadoPor.length > MAX_SOLICITANTE)) {
    errores.solicitadoPor = `Escribe quién pidió los platos (hasta ${MAX_SOLICITANTE} caracteres).`;
  }
  return errores;
}

/** Mesa con su zona para mostrar al personal: «Mesa 5 · Terraza». Sin zona, solo el número. */
export function textoMesa(numero, zona) {
  if (numero === undefined || numero === null || numero === 0) return '—';
  return zona ? `Mesa ${numero} · ${zona}` : `Mesa ${numero}`;
}

/** Texto del estado de una línea de la atención. */
export function etiquetaEstadoPedido(estado) {
  return { Pendiente: 'Pendiente', Servido: 'Servido', Anulado: 'Anulado' }[estado] ?? estado;
}

/** Estado de un plato pendiente en cocina: «Listo» cuando cocina lo marcó, «En cocina» mientras no. */
export function estadoCocinaPedido(pedido) {
  return pedido?.fechaListo ? 'Listo' : 'En cocina';
}

/** Pendientes de una mesa: texto para el botón «Confirmar todos». */
export function textoConfirmarTodos(cantidadPendientes) {
  if (cantidadPendientes === 0) return 'No hay platos pendientes';
  return cantidadPendientes === 1 ? 'Confirmar 1 plato como servido' : `Confirmar los ${cantidadPendientes} platos como servidos`;
}

/** Hora corta en Santo Domingo, de un instante ISO del servidor (UTC sin «Z»): «14:05». */
export function horaCorta(iso) {
  if (!iso) return '—';
  const fecha = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return fecha.toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Santo_Domingo' });
}

/** Fecha corta de una fecha aaaa-mm-dd: «06/12». */
export function fechaDiaCorta(fechaIso) {
  const [anio, mes, dia] = String(fechaIso).split('-');
  return anio && mes && dia ? `${dia}/${mes}` : fechaIso;
}
