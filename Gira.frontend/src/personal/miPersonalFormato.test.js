import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validarSolicitudPropia,
  aEnvioSolicitudPropia,
} from './miPersonalFormato.js';

test('validarSolicitudPropia exige fechas en orden y limita el motivo', () => {
  assert.deepEqual(validarSolicitudPropia({ fechaDesde: '2026-12-07', fechaHasta: '2026-12-08', motivo: 'Viaje' }), {});

  const errores = validarSolicitudPropia({ fechaDesde: '2026-12-10', fechaHasta: '2026-12-08', motivo: '' });
  assert.match(errores.fechaHasta, /anterior/);

  const sinFechas = validarSolicitudPropia({ fechaDesde: '', fechaHasta: '', motivo: 'x' });
  assert.ok(sinFechas.fechaDesde);
  assert.ok(sinFechas.fechaHasta);
  assert.ok(validarSolicitudPropia({ fechaDesde: '2026-12-07', fechaHasta: '2026-12-07', motivo: 'x'.repeat(251) }).motivo);
});

test('aEnvioSolicitudPropia manda el tipo como número y el motivo vacío como null', () => {
  assert.deepEqual(
    aEnvioSolicitudPropia({ fechaDesde: '2026-12-07', fechaHasta: '2026-12-08', tipo: '1', motivo: '  ' }),
    { fechaDesde: '2026-12-07', fechaHasta: '2026-12-08', tipo: 1, motivo: null });
});
