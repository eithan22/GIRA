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

/**
 * Quién hizo la acción principal de la línea: quien la canceló si está anulada, o quien la marcó lista en cocina.
 * Null si todavía no pasó por ninguno de los dos (o si es un plato sin preparación, que no tiene responsable).
 */
export function responsableDeLinea(pedido) {
  if (pedido?.estado === 'Anulado') return pedido.canceladoPor || null;
  return pedido?.listoPor || null;
}

/** Momento en que se hizo la acción de «Realizado por»: la cancelación si está anulada, o el momento en que cocina la marcó lista. */
export function horaDeLinea(pedido) {
  if (pedido?.estado === 'Anulado') return pedido.fechaCancelado || null;
  return pedido?.fechaListo || null;
}


/**
 * Agrupa los pendientes del mesero por mesa, persona y plato, para verlos como una sola fila con la cantidad
 * total. Cada línea original se conserva en `idsListos` / `idsEnCocina`, porque cocina y el servicio siguen
 * trabajando línea por línea. Las filas salen en el orden en que se registraron (la más antigua primero).
 */
export function agruparPendientes(pedidos) {
  const grupos = new Map();
  for (const pedido of pedidos ?? []) {
    const solicitadoPor = pedido.solicitadoPor ?? '';
    const clave = `${pedido.mesaId}|${solicitadoPor}|${pedido.platoId}`;
    if (!grupos.has(clave)) {
      grupos.set(clave, {
        clave,
        mesaId: pedido.mesaId,
        mesaNumero: pedido.mesaNumero,
        zona: pedido.zona,
        solicitadoPor,
        platoNombre: pedido.platoNombre,
        cantidad: 0,
        lineas: 0,
        listos: 0,
        idsListos: [],
        idsEnCocina: [],
        creadoEn: pedido.creadoEn,
      });
    }
    const grupo = grupos.get(clave);
    grupo.cantidad += Number(pedido.cantidad) || 0;
    grupo.lineas += 1;
    if (pedido.fechaListo) {
      grupo.listos += 1;
      grupo.idsListos.push(pedido.id);
    } else {
      grupo.idsEnCocina.push(pedido.id);
    }
    if (pedido.creadoEn && pedido.creadoEn < grupo.creadoEn) grupo.creadoEn = pedido.creadoEn;
  }
  return [...grupos.values()];
}

/**
 * Junta en una sola fila los platos del historial iguales en el mismo día (misma mesa, persona, plato y estado),
 * con la cantidad sumada. Las filas salen en el orden en que aparecen por primera vez.
 */
export function agruparHistorial(pedidos) {
  const grupos = new Map();
  for (const pedido of pedidos ?? []) {
    const solicitadoPor = pedido.solicitadoPor ?? '';
    // Quien atendió, quien marcó listo y quien canceló forman parte de la clave: no se mezclan personas distintas.
    const minuto = horaDeLinea(pedido)?.slice(0, 16) ?? '';
    const clave = `${pedido.fecha}|${pedido.mesaId}|${solicitadoPor}|${pedido.platoId}|${pedido.estado}|${pedido.atendidoPor ?? ''}|${pedido.listoPor ?? ''}|${pedido.canceladoPor ?? ''}|${minuto}`;
    if (!grupos.has(clave)) {
      grupos.set(clave, { ...pedido, solicitadoPor, cantidad: 0 });
    }
    grupos.get(clave).cantidad += Number(pedido.cantidad) || 0;
  }
  return [...grupos.values()];
}

/** Estado de un grupo de pendientes: «Listo», «En cocina» o «2 de 3 listos». */
export function textoEstadoGrupo(grupo) {
  if (grupo.listos === grupo.lineas) return 'Listo';
  if (grupo.listos === 0) return 'En cocina';
  return `${grupo.listos} de ${grupo.lineas} listos`;
}

/** Estado de un plato pendiente en cocina: «Listo» cuando cocina lo marcó, «En cocina» mientras no. */
export function estadoCocinaPedido(pedido) {
  return pedido?.fechaListo ? 'Listo' : 'En cocina';
}

/**
 * Texto del botón «Confirmar todos»: cuenta solo los platos que cocina ya marcó como listos.
 * Sin ninguno listo, el botón explica por qué no se puede pulsar.
 */
export function textoConfirmarTodos(cantidadListos) {
  if (cantidadListos === 0) return 'Ningún plato listo todavía';
  return cantidadListos === 1 ? 'Servir 1 plato listo' : `Servir los ${cantidadListos} platos listos`;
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
