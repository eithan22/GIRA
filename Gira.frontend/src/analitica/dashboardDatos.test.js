import { test } from 'node:test';
import { deepStrictEqual, rejects, throws } from 'node:assert';
import { avanceEntrenamiento, compararPredicciones, diasGrafico, inicioSemana, resumirAfluenciaSemana, sumarReservasConfirmadas, validarFechaPrediccion, validarFranjasPrediccion, validarHistorialPrediccion, validarHistorialRango, validarKpis, validarPredicciones, validarRecomendaciones, validarTotalPeriodo } from './dashboardDatos.js';
import { sumarDias } from '../inventario/inventarioFormato.js';

test('valida el total y el período consultado', () => {
  const periodo = { desde: '2026-11-01', hasta: '2026-11-30' };
  deepStrictEqual(validarTotalPeriodo({ ...periodo, total: 0 }, periodo), 0);
  deepStrictEqual(validarTotalPeriodo({ ...periodo, total: 18 }, periodo), 18);
  for (const datos of [{ ...periodo, total: -1 }, { ...periodo, total: null },
    { ...periodo, total: 1.5 }, { ...periodo, hasta: '2026-11-29', total: 1 }]) {
    throws(() => validarTotalPeriodo(datos, periodo));
  }
});

test('distingue fechas sin registros de ceros recibidos y suma las franjas', () => {
  const registros = [
    { fecha: '2026-11-18', totalComensales: 0 },
    { fecha: '2026-11-20', totalComensales: 3 },
    { fecha: '2026-11-20', totalComensales: 2 },
  ];
  deepStrictEqual(diasGrafico(registros, '2026-11-18', '2026-11-20'), [
    { fecha: '2026-11-18', total: 0 },
    { fecha: '2026-11-19', total: null },
    { fecha: '2026-11-20', total: 5 },
  ]);
});

test('resume la semana de lunes a domingo incluso al cruzar el año', () => {
  const inicio = inicioSemana('2021-01-03');
  deepStrictEqual(inicio, '2020-12-28');
  const registros = [
    { fecha: '2020-12-28', franjaHorariaId: 'a', totalComensales: 0 },
    { fecha: '2020-12-30', franjaHorariaId: 'a', totalComensales: 3 },
    { fecha: '2020-12-30', franjaHorariaId: 'b', totalComensales: 2 },
    { fecha: '2021-01-04', franjaHorariaId: 'a', totalComensales: 8 },
  ];
  const resumen = resumirAfluenciaSemana(registros, inicio);
  deepStrictEqual(resumen.dias[6], '2021-01-03');
  deepStrictEqual(resumen.totales, [0, null, 5, null, null, null, null]);
  deepStrictEqual(resumen.total, 5);
  deepStrictEqual(resumen.registros.get('2020-12-28|a'), 0);
  deepStrictEqual(resumirAfluenciaSemana([], inicio).total, null);
  deepStrictEqual(resumirAfluenciaSemana(registros.slice(0, 1), inicio).total, 0);
});

test('valida fechas, cantidades y agrupaciones del historial semanal', () => {
  const fila = { fecha: '2020-12-30', franjaHorariaId: 'a', totalComensales: 0,
    comensalesConReserva: 0, comensalesSinReserva: 0, reservasCompletadas: 1, reservasNoAsistidas: 1 };
  const validar = (datos) => validarHistorialRango(datos, '2020-12-28', '2021-01-03');
  deepStrictEqual(validar([fila]), [fila]);
  for (const datos of [[fila, fila], [{ ...fila, totalComensales: -1 }],
    [{ ...fila, fecha: '2021-01-04' }], [{ ...fila, fecha: '2020-12-31extra' }],
    [{ ...fila, franjaHorariaId: '' }], [{ ...fila, comensalesSinReserva: 1 }],
    [{ ...fila, reservasNoAsistidas: null }], [{ ...fila, comensalesConReserva: undefined }],
    [{ ...fila, reservasCompletadas: null }], [{ ...fila, reservasCompletadas: -1 }],
    [fila, { ...fila, franjaHorariaId: 'b', reservasNoAsistidas: Number.MAX_SAFE_INTEGER }],
    [fila, { ...fila, franjaHorariaId: 'b', reservasCompletadas: Number.MAX_SAFE_INTEGER }]]) throws(() => validar(datos));
});

test('valida fechas históricas y futuras sin sustituir la fecha introducida', () => {
  for (const valor of ['2025-11-20', '2026-11-20', '2026-12-04']) {
    deepStrictEqual(validarFechaPrediccion(valor, '2026-11-20'), true);
  }
  for (const valor of ['', '2025-11-19', '2026-02-30', '2026-12-05']) {
    deepStrictEqual(validarFechaPrediccion(valor, '2026-11-20'), false);
  }
});

test('compara por fecha y franja sin cruzar días ni inventar asistencia', () => {
  const predicciones = [
    { fecha: '2026-11-20', franjaHorariaId: 'a', afluenciaEstimada: 10 },
    { fecha: '2026-11-20', franjaHorariaId: 'b', afluenciaEstimada: 0 },
  ];
  deepStrictEqual(compararPredicciones(predicciones, [
    { fecha: '2026-11-19', franjaHorariaId: 'a', totalComensales: 4 },
    { fecha: '2026-11-20', franjaHorariaId: 'b', totalComensales: 0 },
  ]), [
    { fecha: '2026-11-20', franjaHorariaId: 'a', afluenciaEstimada: 10, real: null },
    { fecha: '2026-11-20', franjaHorariaId: 'b', afluenciaEstimada: 0, real: 0 },
  ]);
});

test('suma personas confirmadas de todas las páginas sin aceptar resultados inconsistentes', async () => {
  const fecha = '2026-12-03';
  const filas = Array.from({ length: 102 }, (_, i) => ({
    id: `${i}`, fecha, estado: 'Confirmada', franjaId: i < 100 ? 'almuerzo' : 'cena', personas: 2,
  }));
  const cargar = async ({ page }) => ({ items: filas.slice((page - 1) * 100, page * 100), total: filas.length, page, pageSize: 100 });
  deepStrictEqual(await sumarReservasConfirmadas(cargar, fecha), { almuerzo: 200, cena: 4 });
  deepStrictEqual(await sumarReservasConfirmadas(async () => ({ items: [], total: 0, page: 1, pageSize: 100 }), fecha), {});
  await rejects(sumarReservasConfirmadas(async (filtro) => {
    const pagina = await cargar(filtro);
    if (filtro.page === 2) pagina.items[0] = filas[0];
    return pagina;
  }, fecha));
  await rejects(sumarReservasConfirmadas(async (filtro) => {
    const pagina = await cargar(filtro);
    if (filtro.page === 2) pagina.total++;
    return pagina;
  }, fecha));
  await rejects(sumarReservasConfirmadas(async () => ({
    items: [{ ...filas[0], estado: 'Cancelada' }], total: 1, page: 1, pageSize: 100,
  }), fecha));
});

test('valida la lista de turnos independientemente de las predicciones', () => {
  const turno = { id: 'cena', nombre: 'Cena', activa: true };
  deepStrictEqual(validarFranjasPrediccion([turno]), [turno]);
  throws(() => validarFranjasPrediccion([turno, turno]));
  throws(() => validarFranjasPrediccion([{ ...turno, activa: null }]));
});

test('valida asistencia por fecha y franja antes de mostrarla', () => {
  const fila = { fecha: '2026-12-03', franjaHorariaId: 'cena', totalComensales: 0 };
  deepStrictEqual(validarHistorialPrediccion([fila], fila.fecha), [fila]);
  throws(() => validarHistorialPrediccion([fila, fila], fila.fecha));
  throws(() => validarHistorialPrediccion([{ ...fila, totalComensales: null }], fila.fecha));
  throws(() => validarHistorialPrediccion([fila], '2026-12-04'));
});

test('el avance cuenta fechas con comensales en los 30 días previos por franja activa', () => {
  const hoy = '2026-11-30';
  const franjas = [{ id: 'a', nombre: 'Cena', activa: true }, { id: 'b', nombre: 'Cerrada', activa: false }];
  const completo = Array.from({ length: 30 }, (_, indice) => ({
    fecha: sumarDias(hoy, indice - 30), franjaHorariaId: 'a', totalComensales: 2,
  }));
  deepStrictEqual(avanceEntrenamiento(franjas, completo, hoy), [{ id: 'a', nombre: 'Cena', observados: 30 }]);
  deepStrictEqual(avanceEntrenamiento(franjas, [...completo.slice(1), { ...completo[1] }], hoy),
    [{ id: 'a', nombre: 'Cena', observados: 29 }]);
  deepStrictEqual(avanceEntrenamiento(franjas, [{ ...completo[0], totalComensales: 0 }], hoy),
    [{ id: 'a', nombre: 'Cena', observados: 0 }]);
  throws(() => avanceEntrenamiento(franjas, [{ ...completo[0], fecha: hoy }], hoy));
  throws(() => avanceEntrenamiento(franjas, [{ ...completo[0], fecha: sumarDias(hoy, -31) }], hoy));
  throws(() => avanceEntrenamiento(franjas, [{ ...completo[0], totalComensales: null }], hoy));
});

test('rechaza respuestas incompletas, de otra fecha o franjas duplicadas', () => {
  const dato = {
    fecha: '2026-11-21', franjaHorariaId: 'a', franja: 'Cena', afluenciaEstimada: 0,
    limiteInferior: null, limiteSuperior: null, bajaConfianza: true,
    generadaEn: '2026-11-20T12:00:00Z', versionModelo: 'base-1',
  };
  deepStrictEqual(validarPredicciones([dato], dato.fecha), [dato]);
  deepStrictEqual(validarPredicciones([], dato.fecha), []);
  throws(() => validarPredicciones([{ ...dato, bajaConfianza: undefined }], dato.fecha));
  throws(() => validarPredicciones([dato], '2026-11-22'));
  throws(() => validarPredicciones([dato, dato], dato.fecha));
});

test('rechaza KPI incompletos o de otro período sin confundir cero con ausencia', () => {
  const periodo = { desde: '2026-11-01', hasta: '2026-11-20' };
  const datos = {
    ...periodo, comensalesAtendidos: 0, tasaOcupacion: null, tasaNoShow: 0,
    tasaCancelacion: null, proporcionWalkIns: null, precisionModelo: null,
    costoInsumosPorComensal: null, merma: null, horasPersonalPorComensal: null,
    alertasAbiertas: 0, afluenciaPromedio: [],
  };
  deepStrictEqual(validarKpis(datos, periodo), datos);
  deepStrictEqual(validarKpis({ ...datos, capacidadEstimada: 0 }, periodo).capacidadEstimada, 0);
  throws(() => validarKpis({ ...datos, capacidadEstimada: -1 }, periodo));
  throws(() => validarKpis({ ...datos, capacidadEstimada: null }, periodo));
  throws(() => validarKpis({ ...datos, tasaNoShow: undefined }, periodo));
  throws(() => validarKpis(datos, { ...periodo, hasta: '2026-11-19' }));
});

test('limita la gráfica a los últimos catorce días del período', () => {
  const dias = diasGrafico([], '2026-10-01', '2026-11-20');
  deepStrictEqual([dias.length, dias[0].fecha, dias.at(-1).fecha], [14, '2026-11-07', '2026-11-20']);
});

test('valida recomendaciones y rechaza estados o respuestas incompletas', () => {
  const item = { id: 'a', fecha: '2026-11-20', tipo: 'Analítica', mensaje: 'Faltan datos',
    prioridad: 'Media', estado: 'Nueva', origen: 'Predicción', fechaGeneracion: '2026-11-20T12:00:00Z' };
  deepStrictEqual(validarRecomendaciones([item]), [item]);
  deepStrictEqual(validarRecomendaciones([]), []);
  throws(() => validarRecomendaciones([{ ...item, estado: 'otro' }]));
  throws(() => validarRecomendaciones([item, item]));
  throws(() => validarRecomendaciones([{ ...item, mensaje: undefined }]));
});
