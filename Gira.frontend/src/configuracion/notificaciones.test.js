import test from 'node:test';
import assert from 'node:assert/strict';
import { agregarNotificacion, eliminarLocal, fechaCorta, marcarLeidaLocal, rutaDeNotificacion } from './bandejaNotificaciones.js';

test('una solicitud de ausencia lleva a Ausencias y una alerta de inventario a Insumos; otros avisos no tienen ruta', () => {
  assert.equal(rutaDeNotificacion('SolicitudAusencia'), '/personal/ausencias');
  assert.equal(rutaDeNotificacion('AlertaInventario'), '/inventario/insumos');
  assert.equal(rutaDeNotificacion('PlatoListo'), '/personal/mi-atencion');
  assert.equal(rutaDeNotificacion('Recomendacion'), null);
  assert.equal(rutaDeNotificacion(undefined), null);
});

const vacia = { notificaciones: [], noLeidas: 0 };
const aviso = { id: 'a', titulo: 'Stock bajo: Arroz', leida: false };

test('una notificación nueva va primero y sube el contador', () => {
  const bandeja = agregarNotificacion({ notificaciones: [{ id: 'b', leida: true }], noLeidas: 0 }, aviso);
  assert.equal(bandeja.notificaciones[0].id, 'a');
  assert.equal(bandeja.noLeidas, 1);
});

test('la misma notificación dos veces no se duplica', () => {
  const bandeja = agregarNotificacion(agregarNotificacion(vacia, aviso), aviso);
  assert.equal(bandeja.notificaciones.length, 1);
  assert.equal(bandeja.noLeidas, 1);
});

test('la fecha del servidor (UTC sin Z) se muestra en hora de Santo Domingo', () => {
  assert.equal(fechaCorta('2026-11-26T18:05:00'), '26/11, 14:05');
});

test('un aviso agrupado que llega de nuevo reemplaza al anterior y no sube el contador dos veces', () => {
  const primera = agregarNotificacion(vacia, { ...aviso, cantidad: 1 });
  const segunda = agregarNotificacion(primera, { ...aviso, cantidad: 2 });
  assert.equal(segunda.notificaciones.length, 1);
  assert.equal(segunda.notificaciones[0].cantidad, 2);
  assert.equal(segunda.noLeidas, 1);
});

test('marcar leída baja el contador una sola vez', () => {
  const una = agregarNotificacion(vacia, aviso);
  const leida = marcarLeidaLocal(marcarLeidaLocal(una, 'a'), 'a');
  assert.equal(leida.noLeidas, 0);
  assert.equal(leida.notificaciones[0].leida, true);
});

test('eliminar quita la notificación de la bandeja y baja el contador solo si no estaba leída', () => {
  const bandeja = {
    notificaciones: [
      { id: 'a', leida: false },
      { id: 'b', leida: true },
    ],
    noLeidas: 1,
  };
  const sinNoLeida = eliminarLocal(bandeja, 'b');
  assert.deepEqual(sinNoLeida.notificaciones.map((n) => n.id), ['a']);
  assert.equal(sinNoLeida.noLeidas, 1);

  const sinLaNoLeida = eliminarLocal(bandeja, 'a');
  assert.deepEqual(sinLaNoLeida.notificaciones.map((n) => n.id), ['b']);
  assert.equal(sinLaNoLeida.noLeidas, 0);

  assert.equal(eliminarLocal(bandeja, 'no-existe'), bandeja);
});
