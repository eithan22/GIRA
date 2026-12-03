import { test } from 'node:test';
import { deepStrictEqual, throws } from 'node:assert';
import { avanceEntrenamiento, compararPredicciones, diasGrafico, validarFechaPrediccion, validarKpis, validarPredicciones, validarRecomendaciones } from './dashboardDatos.js';
import { sumarDias } from '../inventario/inventarioFormato.js';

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

test('el avance cuenta fechas con comensales en los 70 días previos por franja activa', () => {
  const hoy = '2026-11-30';
  const franjas = [{ id: 'a', nombre: 'Cena', activa: true }, { id: 'b', nombre: 'Cerrada', activa: false }];
  const completo = Array.from({ length: 70 }, (_, indice) => ({
    fecha: sumarDias(hoy, indice - 70), franjaHorariaId: 'a', totalComensales: 2,
  }));
  deepStrictEqual(avanceEntrenamiento(franjas, completo, hoy), [{ id: 'a', nombre: 'Cena', observados: 70 }]);
  deepStrictEqual(avanceEntrenamiento(franjas, [...completo.slice(1), { ...completo[1] }], hoy),
    [{ id: 'a', nombre: 'Cena', observados: 69 }]);
  deepStrictEqual(avanceEntrenamiento(franjas, [{ ...completo[0], totalComensales: 0 }], hoy),
    [{ id: 'a', nombre: 'Cena', observados: 0 }]);
  throws(() => avanceEntrenamiento(franjas, [{ ...completo[0], fecha: hoy }], hoy));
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
