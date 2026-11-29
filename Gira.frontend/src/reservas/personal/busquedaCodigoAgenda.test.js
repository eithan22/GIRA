// Búsqueda por código en la agenda del personal: mientras está activa se muestra SOLO su resultado (en
// cualquiera de sus estados), la lista del día y su conteo se ocultan, la región aria-live sigue siempre en
// el DOM y «Volver a la agenda» quita la búsqueda y devuelve el foco al campo. Se corre con:
//   node --test src/reservas/personal/busquedaCodigoAgenda.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { busquedaCodigoActiva } from './reservasPersonalFormato.js';
import {
  TEXTO_BUSCANDO_CODIGO,
  TEXTO_BUSQUEDA_LIMITE,
  TEXTO_CODIGO_NO_ENCONTRADO,
  TEXTO_ERROR_CODIGO,
  TEXTO_RESERVA_ENCONTRADA_ANUNCIO,
  TEXTO_VOLVER_A_AGENDA,
} from './reservasPersonalTextos.js';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));
const archivo = (ruta) => fs.readFileSync(path.join(CARPETA, ruta), 'utf8');

const RESULTADO = archivo('components/ResultadoBusquedaCodigo.jsx');
const AGENDA = archivo('pages/AgendaPersonal.jsx');
const HOOK = archivo('hooks/useAgendaReservas.js');
const FILTROS = archivo('components/FiltrosAgenda.jsx');

test('busquedaCodigoActiva: sin búsqueda (idle o sin resultado) la agenda sigue siendo la del día', () => {
  assert.equal(busquedaCodigoActiva({ estado: 'idle', fila: null }), false);
  assert.equal(busquedaCodigoActiva(null), false);
  assert.equal(busquedaCodigoActiva(undefined), false);
  assert.equal(busquedaCodigoActiva({}), false);
});

test('busquedaCodigoActiva: los cinco estados de la búsqueda ocultan la lista del día', () => {
  for (const estado of ['cargando', 'encontrada', 'noEncontrada', 'limite', 'error']) {
    assert.equal(busquedaCodigoActiva({ estado, fila: null }), true, estado);
  }
});

test('cada estado tiene su propio texto, sin signos de exclamación', () => {
  const textos = [
    TEXTO_BUSCANDO_CODIGO,
    TEXTO_RESERVA_ENCONTRADA_ANUNCIO,
    TEXTO_CODIGO_NO_ENCONTRADO,
    TEXTO_BUSQUEDA_LIMITE,
    TEXTO_ERROR_CODIGO,
  ];
  assert.equal(new Set(textos).size, textos.length);
  for (const texto of [...textos, TEXTO_VOLVER_A_AGENDA]) {
    assert.ok(texto.length > 0);
    assert.doesNotMatch(texto, /[!¡]/, texto);
  }
  // El 429 tiene texto propio: nunca el mensaje neutro del servidor.
  assert.match(TEXTO_BUSQUEDA_LIMITE, /muchas búsquedas/);
});

test('la región aria-live del resultado está siempre en el DOM, no montada según el estado', () => {
  // El <p role="status" aria-live="polite"> va suelto dentro del contenedor, sin ningún `&&` que lo envuelva.
  assert.match(
    RESULTADO,
    /<p\s+className=\{`reservas-personal-estado-franjas[^]*?role="status"\s+aria-live="polite"/,
    'la región en vivo dejó de estar suelta en el DOM',
  );
  assert.doesNotMatch(RESULTADO, /\{\s*activa\s*&&\s*\(\s*<p/, 'la región en vivo quedó condicionada al estado');
  assert.doesNotMatch(RESULTADO, /estado\s*!==\s*'idle'\s*&&\s*\(\s*<p/, 'la región en vivo quedó condicionada al estado');
  // La agenda monta el resultado siempre, no solo cuando hay búsqueda.
  assert.doesNotMatch(AGENDA, /buscandoCodigo\s*&&\s*\(?\s*<ResultadoBusquedaCodigo/);
  assert.match(AGENDA, /<ResultadoBusquedaCodigo/);
});

test('con la búsqueda activa se ocultan la lista del día, su paginación y su conteo', () => {
  assert.match(AGENDA, /const buscandoCodigo = busquedaCodigoActiva\(agenda\.resultadoCodigo\)/);
  assert.match(AGENDA, /\{!buscandoCodigo && \(\s*<section aria-labelledby="agenda-resultados"/);
  assert.match(AGENDA, /const conteo = !buscandoCodigo &&/);
});

test('«Volver a la agenda» quita la búsqueda y devuelve el foco al campo de búsqueda', () => {
  assert.match(RESULTADO, /TEXTO_VOLVER_A_AGENDA/);
  assert.match(RESULTADO, /onClick=\{onVolver\}/);
  assert.match(AGENDA, /onVolver=\{volverAAgenda\}/);
  assert.match(AGENDA, /agenda\.volverAAgenda\(\);\s*\n\s*campoBusquedaRef\.current\?\.focus\(\);/);
  assert.match(AGENDA, /<FiltrosAgenda agenda=\{agenda\} campoBusquedaRef=\{campoBusquedaRef\} \/>/);
  assert.match(FILTROS, /id="agenda-busqueda"\s*\n\s*ref=\{campoBusquedaRef\}/);
  // El hook limpia solo la búsqueda: la fecha y los demás filtros quedan como estaban.
  assert.match(HOOK, /const volverAAgenda = useCallback\(\(\) => \{\s*\n\s*setBusqueda\(''\);\s*\n\s*setCodigoAplicado\(''\);/);
  assert.match(HOOK, /\n\s{4}volverAAgenda,/);
});

test('«Ver» en la reserva encontrada abre el mismo panel de detalle que la lista del día', () => {
  // La reserva encontrada se dibuja con ListaReservas, y la agenda le pasa el mismo abrirDetalle.
  assert.match(RESULTADO, /<ListaReservas items=\{\[resultado\.fila\]\}/);
  assert.match(RESULTADO, /onVer=\{onVer\}/);
  assert.match(AGENDA, /<ResultadoBusquedaCodigo[^]*?onVer=\{abrirDetalle\}/);
  assert.match(AGENDA, /<ListaReservas[^]*?onVer=\{abrirDetalle\}/);
  assert.match(AGENDA, /function abrirDetalle\(fila, boton\)/);
});

test('la búsqueda por teléfono no cambia: sigue filtrando la lista del día por teléfono', () => {
  assert.match(HOOK, /actuales\.telefono === telefono \? actuales : \{ \.\.\.actuales, telefono, page: 1 \}/);
  assert.match(AGENDA, /const porTelefono = aplicados\.telefono !== ''/);
  assert.match(AGENDA, /mostrarFecha=\{porTelefono\}/);
});
