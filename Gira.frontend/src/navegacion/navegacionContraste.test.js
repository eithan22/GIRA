// Accesibilidad de lo que añade la navegación por módulos: contraste (WCAG 2.1, 4,5:1) de las
// pestañas de módulo, objetivo táctil de 48 px y estado activo que no depende solo del color.
// Lee los colores reales de styles.css. Se corre con:
//   node --test src/navegacion/navegacionContraste.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));
const ESTILOS = fs.readFileSync(path.join(CARPETA, '../styles.css'), 'utf8');

function variable(nombre) {
  const coincidencia = new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(ESTILOS);
  assert.ok(coincidencia, `falta --${nombre} en styles.css`);
  return coincidencia[1];
}

function regla(selector) {
  const escapado = selector.replace(/[.[\]*+?^${}()|\\]/g, '\\$&');
  const coincidencia = new RegExp(`${escapado}\\s*\\{([^}]*)\\}`).exec(ESTILOS);
  assert.ok(coincidencia, `falta la regla ${selector} en styles.css`);
  return coincidencia[1];
}

function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

test('el contraste de la fórmula es correcto (negro/blanco = 21:1)', () => {
  assert.equal(Math.round(contraste('#000000', '#ffffff')), 21);
});

test('la pestaña activa (texto blanco sobre el morado del tema) llega a 4,5:1', () => {
  const ratio = contraste('#ffffff', variable('purple'));
  assert.ok(ratio >= 4.5, `pestaña activa: ${ratio.toFixed(2)}:1`);
});

test('la pestaña inactiva (texto de .button-secondary sobre blanco) llega a 4,5:1', () => {
  const texto = /\.button-secondary\s*\{\s*color:\s*(#[0-9a-fA-F]{6})/.exec(ESTILOS);
  assert.ok(texto, 'falta el color de .button-secondary');
  const ratio = contraste(texto[1], '#ffffff');
  assert.ok(ratio >= 4.5, `pestaña inactiva: ${ratio.toFixed(2)}:1`);
});

test('las pestañas de módulo tienen un objetivo táctil de al menos 48 px', () => {
  const alto = /min-height:\s*(\d+)px/.exec(regla('.pestanas-modulo .button'));
  assert.ok(alto, 'falta min-height en .pestanas-modulo .button');
  assert.ok(Number(alto[1]) >= 48, `alto de la pestaña: ${alto[1]}px`);
});

test('la pestaña activa y el módulo activo no se distinguen solo por el color', () => {
  assert.match(regla('.pestanas-modulo [aria-current="page"]'), /text-decoration:\s*underline/);
  assert.match(ESTILOS, /\.nav-link\.active\s*\{\s*font-weight:\s*700;\s*\}/);
});

test('el divisor de la sección «Mi trabajo» usa el mismo color de borde que el pie del menú', () => {
  const divisor = /border-top:\s*1px solid (#[0-9a-fA-F]{6})/.exec(regla('.side-nav-secundario'));
  assert.ok(divisor, 'falta el divisor de .side-nav-secundario');
  assert.match(regla('.profile-button'), new RegExp(`border-top:\\s*1px solid ${divisor[1]}`, 'i'));
});
