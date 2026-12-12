import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agruparHistorial,
  agruparPendientes,
  armarRegistroAtencion,
  estadoCocinaPedido,
  textoEstadoGrupo,
  etiquetaEstadoPedido,
  responsableDeLinea,
  horaDeLinea,
  fechaDiaCorta,
  horaCorta,
  MAX_CANTIDAD_PLATO,
  MAX_SOLICITANTE,
  textoConfirmarTodos,
  textoMesa,
  validarRegistroAtencion,
} from './atencionFormato.js';

test('la mesa se muestra con su zona para saber dónde está', () => {
  assert.equal(textoMesa(5, 'Terraza'), 'Mesa 5 · Terraza');
  assert.equal(textoMesa(3, ''), 'Mesa 3');
  assert.equal(textoMesa(0, 'Terraza'), '—');
});

test('armar el registro solo toma los platos marcados, con su cantidad y quién lo pidió', () => {
  const registro = armarRegistroAtencion('m1', [
    { platoId: 'a', cantidad: '2', marcado: true },
    { platoId: 'b', cantidad: 1, marcado: false },
    { platoId: 'c', cantidad: '3', marcado: true },
  ], '  Juan ');
  assert.deepEqual(registro, {
    mesaId: 'm1',
    platos: [
      { platoId: 'a', cantidad: 2, solicitadoPor: 'Juan' },
      { platoId: 'c', cantidad: 3, solicitadoPor: 'Juan' },
    ],
  });
});

test('el registro exige mesa, al menos un plato, cantidades de 1 a 50 y quién lo pidió', () => {
  assert.equal(validarRegistroAtencion({ mesaId: '', platos: [{ platoId: 'a', cantidad: 1, solicitadoPor: 'Ana' }] }).mesa !== undefined, true);
  assert.equal(validarRegistroAtencion({ mesaId: 'm1', platos: [] }).platos !== undefined, true);
  assert.equal(validarRegistroAtencion({ mesaId: 'm1', platos: [{ platoId: 'a', cantidad: 0, solicitadoPor: 'Ana' }] }).platos !== undefined, true);
  assert.equal(validarRegistroAtencion({ mesaId: 'm1', platos: [{ platoId: 'a', cantidad: MAX_CANTIDAD_PLATO + 1, solicitadoPor: 'Ana' }] }).platos !== undefined, true);
  assert.deepEqual(validarRegistroAtencion({ mesaId: 'm1', platos: [{ platoId: 'a', cantidad: 2, solicitadoPor: 'Ana' }] }), {});
});

test('quién lo pidió es obligatorio y tiene tope de caracteres', () => {
  const sinNombre = validarRegistroAtencion({ mesaId: 'm1', platos: [{ platoId: 'a', cantidad: 1, solicitadoPor: '' }] });
  assert.equal(sinNombre.solicitadoPor !== undefined, true);
  const largo = 'x'.repeat(MAX_SOLICITANTE + 1);
  assert.equal(validarRegistroAtencion({ mesaId: 'm1', platos: [{ platoId: 'a', cantidad: 1, solicitadoPor: largo }] }).solicitadoPor !== undefined, true);
});

test('el estado se muestra en español y un valor desconocido se deja tal cual', () => {
  assert.equal(etiquetaEstadoPedido('Servido'), 'Servido');
  assert.equal(etiquetaEstadoPedido('Pendiente'), 'Pendiente');
  assert.equal(etiquetaEstadoPedido('Otro'), 'Otro');
});

const linea = (id, extra = {}) => ({
  id, mesaId: 'mesa-5', mesaNumero: 5, zona: 'Terraza', solicitadoPor: 'Ana', platoId: 'pollo',
  platoNombre: 'Pollo asado', cantidad: 1, fechaListo: null, creadoEn: '2026-12-06T13:00:00', ...extra,
});

test('pedidos de la misma persona, mesa y plato se suman en una fila, conservando cada línea', () => {
  const grupos = agruparPendientes([
    linea('a'),
    linea('b', { creadoEn: '2026-12-06T13:20:00' }),
  ]);
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0].cantidad, 2);
  assert.equal(grupos[0].lineas, 2);
  assert.deepEqual(grupos[0].idsEnCocina, ['a', 'b']);
  assert.equal(grupos[0].creadoEn, '2026-12-06T13:00:00');
});

test('personas, platos o mesas distintas no se mezclan', () => {
  const grupos = agruparPendientes([
    linea('a'),
    linea('b', { solicitadoPor: 'Luis' }),
    linea('c', { platoId: 'arroz', platoNombre: 'Arroz' }),
    linea('d', { mesaId: 'mesa-7', mesaNumero: 7 }),
  ]);
  assert.equal(grupos.length, 4);
  assert.ok(grupos.every((g) => g.cantidad === 1));
});

test('el grupo separa las líneas listas de las que siguen en cocina, y lo dice en texto', () => {
  const [grupo] = agruparPendientes([
    linea('a', { fechaListo: '2026-12-06T13:10:00' }),
    linea('b'),
    linea('c'),
  ]);
  assert.deepEqual(grupo.idsListos, ['a']);
  assert.deepEqual(grupo.idsEnCocina, ['b', 'c']);
  assert.equal(textoEstadoGrupo(grupo), '1 de 3 listos');
  assert.equal(textoEstadoGrupo({ listos: 0, lineas: 2 }), 'En cocina');
  assert.equal(textoEstadoGrupo({ listos: 2, lineas: 2 }), 'Listo');
});

test('el plato pendiente muestra «En cocina» hasta que cocina lo marca como listo', () => {
  assert.equal(estadoCocinaPedido({ fechaListo: null }), 'En cocina');
  assert.equal(estadoCocinaPedido({}), 'En cocina');
  assert.equal(estadoCocinaPedido({ fechaListo: '2026-12-06T18:30:00' }), 'Listo');
  assert.equal(estadoCocinaPedido(null), 'En cocina');
});

test('el texto de confirmar todos cambia según cuántos pendientes hay', () => {
  assert.equal(textoConfirmarTodos(0), 'Ningún plato listo todavía');
  assert.equal(textoConfirmarTodos(1), 'Servir 1 plato listo');
  assert.equal(textoConfirmarTodos(3), 'Servir los 3 platos listos');
});

test('la hora se muestra en Santo Domingo, también si el servidor manda UTC sin Z', () => {
  assert.equal(horaCorta('2026-12-06T16:05:00'), '12:05');
  assert.equal(horaCorta(null), '—');
});

test('la fecha corta sale de aaaa-mm-dd', () => {
  assert.equal(fechaDiaCorta('2026-12-06'), '06/12');
});

test('el historial junta los platos iguales del mismo día y suma las porciones', () => {
  const filas = agruparHistorial([
    { id: 'a', fecha: '2026-12-07', mesaId: 'm1', mesaNumero: 1, solicitadoPor: 'Manuel', platoId: 'p1', platoNombre: 'La bandera', cantidad: 1, estado: 'Servido' },
    { id: 'b', fecha: '2026-12-07', mesaId: 'm1', mesaNumero: 1, solicitadoPor: 'Manuel', platoId: 'p1', platoNombre: 'La bandera', cantidad: 1, estado: 'Servido' },
    { id: 'c', fecha: '2026-12-07', mesaId: 'm1', mesaNumero: 1, solicitadoPor: 'Manuel', platoId: 'p2', platoNombre: 'Pollo', cantidad: 1, estado: 'Servido' },
    { id: 'd', fecha: '2026-12-06', mesaId: 'm1', mesaNumero: 1, solicitadoPor: 'Manuel', platoId: 'p1', platoNombre: 'La bandera', cantidad: 1, estado: 'Servido' },
  ]);
  assert.deepEqual(filas.map((f) => [f.platoNombre, f.fecha, f.cantidad]), [
    ['La bandera', '2026-12-07', 2],
    ['Pollo', '2026-12-07', 1],
    ['La bandera', '2026-12-06', 1],
  ]);
});

test('el historial separa las filas por quien atendió, aunque sea el mismo plato y mesa', () => {
  const filas = agruparHistorial([
    { fecha: '2026-12-10', mesaId: 'm1', platoId: 'p1', cantidad: 1, estado: 'Servido', atendidoPor: 'Ana Perez' },
    { fecha: '2026-12-10', mesaId: 'm1', platoId: 'p1', cantidad: 2, estado: 'Servido', atendidoPor: 'Ramon Liriano' },
  ]);
  assert.equal(filas.length, 2);
  assert.deepEqual(filas.map((f) => [f.atendidoPor, f.cantidad]), [['Ana Perez', 1], ['Ramon Liriano', 2]]);
});

test('realizado por: quien canceló si está anulada, quien marcó listo si está lista, y nada en otro caso', () => {
  assert.equal(responsableDeLinea({ estado: 'Anulado', canceladoPor: 'Dulce Mota', listoPor: null }), 'Dulce Mota');
  assert.equal(responsableDeLinea({ estado: 'Servido', listoPor: 'Ana Perez' }), 'Ana Perez');
  assert.equal(responsableDeLinea({ estado: 'Pendiente', listoPor: null }), null);
  assert.equal(responsableDeLinea({ estado: 'Servido', listoPor: null }), null);
  assert.equal(responsableDeLinea(null), null);
});

test('la hora de la acción es la de la cancelación o la de cocina, y las acciones en minutos distintos no se juntan', () => {
  assert.equal(horaDeLinea({ estado: 'Anulado', fechaCancelado: '2026-12-11T17:07:12', fechaListo: null }), '2026-12-11T17:07:12');
  assert.equal(horaDeLinea({ estado: 'Servido', fechaListo: '2026-12-11T16:40:05' }), '2026-12-11T16:40:05');
  assert.equal(horaDeLinea({ estado: 'Pendiente' }), null);
  const filas = agruparHistorial([
    { fecha: '2026-12-11', mesaId: 'm1', platoId: 'p1', cantidad: 1, estado: 'Servido', listoPor: 'Ana', fechaListo: '2026-12-11T16:40:05' },
    { fecha: '2026-12-11', mesaId: 'm1', platoId: 'p1', cantidad: 1, estado: 'Servido', listoPor: 'Ana', fechaListo: '2026-12-11T16:52:30' },
  ]);
  assert.equal(filas.length, 2);
});
