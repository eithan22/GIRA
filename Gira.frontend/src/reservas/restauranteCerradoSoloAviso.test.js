// Bug Z: con el restaurante cerrado se muestra SOLO el aviso, nunca el aviso y debajo lo que no se puede usar.
//   1) Paso 1 de /reservar (PasoFecha.jsx): el aviso de día cerrado en lugar de la grilla de franjas marcadas
//      «No disponible» (cuatro veces el mismo motivo) y de cualquier otro aviso. Fecha y personas siguen ahí.
//   2) Formulario de visita sin reserva (personal/components/FormularioVisita.jsx): solo el aviso, más
//      «Cerrar» si el componente recibe onCerrar.
// Se corre con el ejecutor de Node, sin instalar nada:
//   node --test src/reservas/restauranteCerradoSoloAviso.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOTIVO_RESTAURANTE_CERRADO, vistaFranjasPaso1 } from './reservasFormato.js';
import { AVISO_DIA_CERRADO } from './reservasTextos.js';
import { vistaFormularioVisita } from './personal/reservasPersonalFormato.js';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));
const archivo = (ruta) => fs.readFileSync(path.join(CARPETA, ruta), 'utf8');

const cerrada = (id) => ({ id, nombre: id, disponible: false, motivoNoDisponible: MOTIVO_RESTAURANTE_CERRADO });
const FRANJAS_DIA_CERRADO = ['almuerzo', 'tarde', 'cena', 'noche'].map(cerrada);
const FRANJAS_ABIERTAS = [
  { id: 'almuerzo', nombre: 'Almuerzo', disponible: true },
  { id: 'cena', nombre: 'Cena', disponible: false, motivoNoDisponible: 'No disponible para esa fecha y esa cantidad de personas.' },
];

// --- Caso 1: paso 1 de /reservar ---

test('vistaFranjasPaso1: con el día cerrado solo el aviso, no la grilla de franjas', () => {
  assert.equal(vistaFranjasPaso1({ cargando: false, hayError: false, franjas: FRANJAS_DIA_CERRADO }), 'diaCerrado');
});

test('vistaFranjasPaso1: cargando y error mandan sobre todo lo demás', () => {
  assert.equal(vistaFranjasPaso1({ cargando: true, hayError: false, franjas: FRANJAS_DIA_CERRADO }), 'cargando');
  assert.equal(vistaFranjasPaso1({ cargando: false, hayError: true, franjas: FRANJAS_DIA_CERRADO }), 'error');
});

test('vistaFranjasPaso1: sin franjas es «sin disponibilidad», no día cerrado', () => {
  assert.equal(vistaFranjasPaso1({ cargando: false, hayError: false, franjas: [] }), 'sinResultados');
  assert.equal(vistaFranjasPaso1({ cargando: false, hayError: false, franjas: undefined }), 'sinResultados');
});

test('vistaFranjasPaso1: con alguna franja que no es por restaurante cerrado se dibuja la grilla', () => {
  assert.equal(vistaFranjasPaso1({ cargando: false, hayError: false, franjas: FRANJAS_ABIERTAS }), 'franjas');
  // Una sola franja cerrada entre varias no es un día cerrado.
  assert.equal(
    vistaFranjasPaso1({ cargando: false, hayError: false, franjas: [FRANJAS_ABIERTAS[0], cerrada('cena')] }),
    'franjas',
  );
});

test('PasoFecha: la grilla, el selector de zona y los demás avisos no se dibujan con el día cerrado', () => {
  const paso = archivo('components/PasoFecha.jsx');
  assert.match(paso, /const vista = vistaFranjasPaso1\(/);
  assert.match(paso, /\{vista === 'diaCerrado' && <Aviso tipo="neutro">\{AVISO_DIA_CERRADO\}<\/Aviso>\}/);
  assert.match(paso, /\{vista === 'franjas' && \(\s*\n\s*<div className="reservas-franjas"/);
  assert.match(paso, /\{vista !== 'diaCerrado' && aviso && <Aviso/);
  assert.match(paso, /\{vista === 'sinResultados' && <Aviso/);
  assert.match(paso, /\{vista === 'franjas' && franja && \(\s*\n\s*<SelectorZona/);
  // Los controles de fecha y de personas no dependen de la vista: siguen visibles y funcionando.
  assert.match(paso, /id="reservas-otra-fecha"/);
  assert.match(paso, /role="group" aria-labelledby="reservas-h-dia"/);
  assert.match(paso, /aria-labelledby="reservas-h-pers"|id="reservas-personas-numero"/);
  // El aviso del día cerrado dice lo que hay que hacer, sin signos de exclamación.
  assert.equal(AVISO_DIA_CERRADO, 'El restaurante está cerrado ese día. Elige otra fecha.');
});

// --- Caso 2: formulario de visita sin reserva ---

const base = {
  franjasEstado: 'listo', cantidadFranjas: 4, restauranteCerrado: false, hayFranjaVigente: true,
};

test('vistaFormularioVisita: con el restaurante cerrado solo el aviso, sin el formulario debajo', () => {
  assert.equal(vistaFormularioVisita({ ...base, restauranteCerrado: true }), 'cerrado');
  // Cerrado y sin ninguna franja empezada (de madrugada): manda el aviso de cerrado.
  assert.equal(vistaFormularioVisita({ ...base, restauranteCerrado: true, hayFranjaVigente: false }), 'cerrado');
});

test('vistaFormularioVisita: el resto de los casos no cambia', () => {
  assert.equal(vistaFormularioVisita(base), 'formulario');
  assert.equal(vistaFormularioVisita({ ...base, hayFranjaVigente: false }), 'sinFranjaEmpezada');
  assert.equal(vistaFormularioVisita({ ...base, franjasEstado: 'cargando', cantidadFranjas: 0 }), 'cargando');
  assert.equal(vistaFormularioVisita({ ...base, franjasEstado: 'error', cantidadFranjas: 0 }), 'error');
  assert.equal(vistaFormularioVisita({ ...base, franjasEstado: 'listo', cantidadFranjas: 0 }), 'vacias');
  // Con franjas ya cargadas, una recarga en curso o fallida no borra el formulario.
  assert.equal(vistaFormularioVisita({ ...base, franjasEstado: 'error' }), 'formulario');
});

test('FormularioVisita: el aviso de cerrado ya no va dentro del formulario, y lleva «Cerrar» si hay onCerrar', () => {
  const formulario = archivo('personal/components/FormularioVisita.jsx');
  assert.match(formulario, /const vista = vistaFormularioVisita\(\{/);
  assert.match(formulario, /if \(vista === 'cerrado'\) return panelCerrado;/);
  assert.match(formulario, /const panelCerrado = \(\s*\n\s*<div className="reservas-personal-bloque">\s*\n\s*\{avisoCerrado\}/);
  assert.match(formulario, /\{onCerrar && \(\s*\n\s*<button[^]*?>Cerrar<\/button>\s*\n\s*\)\}/);
  // Ya no queda el aviso suelto arriba del <form>.
  assert.doesNotMatch(formulario, /noValidate\s*\n\s*>\s*\n\s*\{avisoCerrado\}/);
});
