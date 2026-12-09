import { sumarDias } from '../inventario/inventarioFormato.js';

export function validarTotalPeriodo(datos, periodo) {
  if (!datos || datos.desde !== periodo.desde || datos.hasta !== periodo.hasta
    || !Number.isSafeInteger(datos.total) || datos.total < 0) {
    throw new Error('Respuesta de total inválida');
  }
  return datos.total;
}

export function diasGrafico(registros, desde, hasta) {
  const inicio = sumarDias(hasta, -13);
  const primeraFecha = desde > inicio ? desde : inicio;
  const totales = new Map();
  for (const registro of registros) {
    totales.set(registro.fecha, (totales.get(registro.fecha) ?? 0) + registro.totalComensales);
  }
  const dias = [];
  for (let fecha = primeraFecha; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    dias.push({ fecha, total: totales.has(fecha) ? totales.get(fecha) : null });
  }
  return dias;
}

export function inicioSemana(fecha) {
  const dia = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  return sumarDias(fecha, -((dia + 6) % 7));
}

export function validarHistorialRango(historial, desde, hasta) {
  if (!Array.isArray(historial)) throw new Error('Respuesta de afluencia real inválida');
  const claves = new Set();
  for (const registro of historial) {
    const clave = `${registro?.fecha}|${registro?.franjaHorariaId}`;
    const fechaValida = typeof registro?.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(registro.fecha)
      && !Number.isNaN(Date.parse(`${registro.fecha}T00:00:00Z`))
      && new Date(`${registro.fecha}T00:00:00Z`).toISOString().slice(0, 10) === registro.fecha;
    if (!registro || !fechaValida || registro.fecha < desde || registro.fecha > hasta
      || typeof registro.franjaHorariaId !== 'string' || !registro.franjaHorariaId
      || ![registro.totalComensales, registro.comensalesConReserva, registro.comensalesSinReserva,
        registro.reservasCompletadas, registro.reservasNoAsistidas]
        .every((valor) => Number.isSafeInteger(valor) && valor >= 0)
      || registro.comensalesConReserva + registro.comensalesSinReserva !== registro.totalComensales || claves.has(clave)) {
      throw new Error('Respuesta de afluencia real inválida');
    }
    claves.add(clave);
  }
  if (!Number.isSafeInteger(historial.reduce((total, registro) => total + registro.totalComensales, 0))
    || !Number.isSafeInteger(historial.reduce((total, registro) => total + registro.reservasCompletadas, 0))
    || !Number.isSafeInteger(historial.reduce((total, registro) => total + registro.reservasNoAsistidas, 0))) {
    throw new Error('Total de afluencia real inválido');
  }
  return historial;
}

export function resumirAfluenciaSemana(historial, desde) {
  const dias = Array.from({ length: 7 }, (_, indice) => sumarDias(desde, indice));
  const registros = new Map(historial.filter((r) => r.fecha >= desde && r.fecha <= dias[6])
    .map((r) => [`${r.fecha}|${r.franjaHorariaId}`, r.totalComensales]));
  const totales = dias.map((fecha) => {
    const valores = historial.filter((r) => r.fecha === fecha).map((r) => r.totalComensales);
    return valores.length ? valores.reduce((total, valor) => total + valor, 0) : null;
  });
  return { dias, registros, totales, total: totales.some((valor) => valor !== null)
    ? totales.reduce((suma, valor) => suma + (valor ?? 0), 0) : null };
}

export function validarFechaPrediccion(valor, hoy) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.valueOf()) && fecha.toISOString().slice(0, 10) === valor
    && valor >= sumarDias(hoy, -365) && valor <= sumarDias(hoy, 14);
}

export function compararPredicciones(predicciones, historial) {
  const reales = new Map(historial.map((registro) =>
    [`${registro.fecha}|${registro.franjaHorariaId}`, registro.totalComensales]));
  return predicciones.map((prediccion) => ({
    ...prediccion,
    real: reales.get(`${prediccion.fecha}|${prediccion.franjaHorariaId}`) ?? null,
  }));
}

export async function sumarReservasConfirmadas(cargarPagina, fecha) {
  const totales = {};
  const ids = new Set();
  let total;
  for (let page = 1; ; page++) {
    const respuesta = await cargarPagina({ fecha, estado: 'Confirmada', page, pageSize: 100 });
    if (!respuesta || !Array.isArray(respuesta.items) || !Number.isSafeInteger(respuesta.total)
      || respuesta.total < 0 || respuesta.page !== page || respuesta.pageSize !== 100
      || (total !== undefined && total !== respuesta.total)
      || respuesta.items.length !== Math.min(100, Math.max(0, respuesta.total - (page - 1) * 100))) {
      throw new Error('Respuesta de reservas confirmadas inválida o modificada durante la consulta');
    }
    total = respuesta.total;
    for (const reserva of respuesta.items) {
      if (!reserva || typeof reserva.id !== 'string' || !reserva.id || ids.has(reserva.id)
        || reserva.fecha !== fecha || reserva.estado !== 'Confirmada'
        || typeof reserva.franjaId !== 'string' || !reserva.franjaId
        || !Number.isSafeInteger(reserva.personas) || reserva.personas < 1) {
        throw new Error('Respuesta de reservas confirmadas inválida');
      }
      ids.add(reserva.id);
      totales[reserva.franjaId] = (totales[reserva.franjaId] ?? 0) + reserva.personas;
      if (!Number.isSafeInteger(totales[reserva.franjaId])) throw new Error('Total de reservas inválido');
    }
    if (ids.size === total) return totales;
  }
}

export function validarFranjasPrediccion(franjas) {
  if (!Array.isArray(franjas)) throw new Error('Respuesta de turnos inválida');
  const ids = new Set();
  for (const franja of franjas) {
    if (!franja || typeof franja.id !== 'string' || !franja.id || ids.has(franja.id)
      || typeof franja.nombre !== 'string' || !franja.nombre || typeof franja.activa !== 'boolean') {
      throw new Error('Respuesta de turnos inválida');
    }
    ids.add(franja.id);
  }
  return franjas;
}

export function validarHistorialPrediccion(historial, fecha) {
  if (!Array.isArray(historial)) throw new Error('Respuesta de afluencia real inválida');
  const franjas = new Set();
  for (const registro of historial) {
    if (!registro || registro.fecha !== fecha || typeof registro.franjaHorariaId !== 'string'
      || !registro.franjaHorariaId || franjas.has(registro.franjaHorariaId)
      || !Number.isSafeInteger(registro.totalComensales) || registro.totalComensales < 0) {
      throw new Error('Respuesta de afluencia real inválida');
    }
    franjas.add(registro.franjaHorariaId);
  }
  return historial;
}

export const DIAS_HISTORIAL_ENTRENAMIENTO = 30;

export function avanceEntrenamiento(franjas, historial, hoy) {
  if (!Array.isArray(franjas) || !Array.isArray(historial)
    || franjas.some((franja) => !franja || typeof franja.id !== 'string' || !franja.id
      || typeof franja.nombre !== 'string' || !franja.nombre || typeof franja.activa !== 'boolean')
    || historial.some((registro) => !registro || typeof registro.franjaHorariaId !== 'string'
      || !registro.franjaHorariaId || !validarFechaPrediccion(registro.fecha, hoy)
      || registro.fecha < sumarDias(hoy, -DIAS_HISTORIAL_ENTRENAMIENTO) || registro.fecha >= hoy
      || !Number.isInteger(registro.totalComensales) || registro.totalComensales < 0)) {
    throw new Error('Respuesta de avance de entrenamiento inválida');
  }
  return franjas.filter((franja) => franja.activa).map((franja) => {
    const fechas = new Set(historial
      .filter((registro) => registro.franjaHorariaId === franja.id && registro.totalComensales > 0)
      .map((registro) => registro.fecha));
    return { id: franja.id, nombre: franja.nombre, observados: fechas.size };
  });
}

export function validarPredicciones(datos, fecha) {
  if (!Array.isArray(datos)) throw new Error('Respuesta de predicciones inválida');
  const franjas = new Set();
  for (const item of datos) {
    if (!item || item.fecha !== fecha || typeof item.franjaHorariaId !== 'string'
      || !item.franjaHorariaId || franjas.has(item.franjaHorariaId)
      || typeof item.franja !== 'string' || !item.franja
      || !Number.isInteger(item.afluenciaEstimada) || item.afluenciaEstimada < 0
      || typeof item.bajaConfianza !== 'boolean'
      || typeof item.versionModelo !== 'string' || !item.versionModelo
      || typeof item.generadaEn !== 'string' || Number.isNaN(Date.parse(item.generadaEn))
      || !((item.limiteInferior === null && item.limiteSuperior === null)
        || (Number.isFinite(item.limiteInferior) && Number.isFinite(item.limiteSuperior)
          && item.limiteInferior >= 0 && item.limiteSuperior >= item.limiteInferior))) {
      throw new Error('Respuesta de predicciones inválida');
    }
    franjas.add(item.franjaHorariaId);
  }
  return datos;
}

export function validarKpis(datos, periodo) {
  const campos = ['comensalesAtendidos', 'tasaOcupacion', 'tasaNoShow', 'tasaCancelacion',
    'proporcionWalkIns', 'precisionModelo', 'costoInsumosPorComensal', 'horasPersonalPorComensal'];
  if (!datos || datos.desde !== periodo.desde || datos.hasta !== periodo.hasta
    || campos.some((campo) => datos[campo] !== null && !Number.isFinite(datos[campo]))
    || (datos.capacidadEstimada !== undefined
      && (!Number.isSafeInteger(datos.capacidadEstimada) || datos.capacidadEstimada < 0))
    || !Number.isInteger(datos.alertasAbiertas) || datos.alertasAbiertas < 0
    || !Array.isArray(datos.afluenciaPromedio)
    || datos.afluenciaPromedio.some((item) => !item || !Number.isInteger(item.diaSemana)
      || item.diaSemana < 0 || item.diaSemana > 6
      || typeof item.franjaHorariaId !== 'string' || typeof item.franja !== 'string'
      || !Number.isFinite(item.promedio) || !Number.isInteger(item.fechasObservadas)
      || item.fechasObservadas < 1)) {
    throw new Error('Respuesta de indicadores inválida');
  }
  return datos;
}

export function validarRecomendaciones(datos) {
  if (!Array.isArray(datos)) throw new Error('Respuesta de recomendaciones inválida');
  const ids = new Set();
  for (const item of datos) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)
      || typeof item.fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.fecha)
      || typeof item.tipo !== 'string' || !item.tipo
      || typeof item.mensaje !== 'string' || !item.mensaje
      || typeof item.prioridad !== 'string' || !item.prioridad
      || !['Nueva', 'Vista', 'Descartada'].includes(item.estado)
      || typeof item.origen !== 'string' || !item.origen
      || typeof item.fechaGeneracion !== 'string' || Number.isNaN(Date.parse(item.fechaGeneracion))) {
      throw new Error('Respuesta de recomendaciones inválida');
    }
    ids.add(item.id);
  }
  return datos;
}

export function mensajeErrorAnalitica(error, recurso) {
  const estado = error?.response?.status;
  console.error(`Error al consultar ${recurso}`, { estado: estado ?? 'sin respuesta' });
  if (estado === 401) return 'Tu sesión ha vencido. Inicia sesión de nuevo.';
  if (estado === 403) return 'No tienes autorización para consultar esta información.';
  if (estado === 400) return 'La fecha o los parámetros de consulta no son válidos.';
  return `No se pudo consultar ${recurso}. Intenta nuevamente.`;
}
