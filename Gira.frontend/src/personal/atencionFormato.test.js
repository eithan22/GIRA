import test from 'node:test';
import assert from 'node:assert/strict';
import {
  armarRegistroAtencion,
  estadoCocinaPedido,
  etiquetaEstadoPedido,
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

test('el plato pendiente muestra «En cocina» hasta que cocina lo marca como listo', () => {
  assert.equal(estadoCocinaPedido({ fechaListo: null }), 'En cocina');
  assert.equal(estadoCocinaPedido({}), 'En cocina');
  assert.equal(estadoCocinaPedido({ fechaListo: '2026-12-06T18:30:00' }), 'Listo');
  assert.equal(estadoCocinaPedido(null), 'En cocina');
});

test('el texto de confirmar todos cambia según cuántos pendientes hay', () => {
  assert.equal(textoConfirmarTodos(0), 'No hay platos pendientes');
  assert.equal(textoConfirmarTodos(1), 'Confirmar 1 plato como servido');
  assert.equal(textoConfirmarTodos(3), 'Confirmar los 3 platos como servidos');
});

test('la hora se muestra en Santo Domingo, también si el servidor manda UTC sin Z', () => {
  assert.equal(horaCorta('2026-12-06T16:05:00'), '12:05');
  assert.equal(horaCorta(null), '—');
});

test('la fecha corta sale de aaaa-mm-dd', () => {
  assert.equal(fechaDiaCorta('2026-12-06'), '06/12');
});
