// Nombre del cliente (módulo compartido): tabla de casos válidos e inválidos, lo que el campo descarta
// mientras se escribe, y que las DOS pantallas que piden el nombre usan este módulo y no su propia copia.
// Se corre con el ejecutor de Node, sin instalar nada:
//   node --test src/reservas/camposCliente.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAXIMO_NOMBRE_CLIENTE,
  MENSAJE_NOMBRE_CORTO,
  MENSAJE_NOMBRE_FORMATO,
  MINIMO_NOMBRE_CLIENTE,
  limpiarNombreCliente,
  validarNombreCliente,
} from './camposCliente.js';
import { MENSAJE_NOMBRE_MUY_LARGO, MENSAJE_NOMBRE_OBLIGATORIO } from './reservasTextos.js';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));

test('los límites del nombre son de 2 a 60 caracteres', () => {
  assert.equal(MINIMO_NOMBRE_CLIENTE, 2);
  assert.equal(MAXIMO_NOMBRE_CLIENTE, 60);
  assert.equal(MENSAJE_NOMBRE_MUY_LARGO, 'El nombre no puede superar 60 caracteres.');
});

test('validarNombreCliente: casos válidos (tildes, ñ, diéresis, apóstrofe y guion)', () => {
  const validos = [
    'Ana',
    'María-José',
    "D'Angelo",
    'D’Angelo',
    'Ñuño Müller',
    'Ana María de los Ángeles',
    'Jo',
    'a'.repeat(MAXIMO_NOMBRE_CLIENTE),
  ];
  for (const nombre of validos) {
    const resultado = validarNombreCliente(nombre);
    assert.equal(resultado.valido, true, nombre);
    assert.equal(resultado.mensaje, '', nombre);
    assert.equal(resultado.nombre, nombre.trim(), nombre);
  }
});

test('validarNombreCliente: devuelve el nombre recortado, que es el que viaja al servidor', () => {
  assert.equal(validarNombreCliente('  Ana  ').nombre, 'Ana');
  assert.equal(validarNombreCliente('  Ana  ').valido, true);
});

test('validarNombreCliente: casos inválidos con su mensaje', () => {
  const casos = [
    ['', MENSAJE_NOMBRE_OBLIGATORIO],
    ['   ', MENSAJE_NOMBRE_OBLIGATORIO],
    [null, MENSAJE_NOMBRE_OBLIGATORIO],
    ['A', MENSAJE_NOMBRE_CORTO],
    ['Á', MENSAJE_NOMBRE_CORTO],
    ['a'.repeat(61), MENSAJE_NOMBRE_MUY_LARGO],
    ['Juan123', MENSAJE_NOMBRE_FORMATO],
    ['@ana', MENSAJE_NOMBRE_FORMATO],
    ['Pedro_', MENSAJE_NOMBRE_FORMATO],
    ['Ana 🙂', MENSAJE_NOMBRE_FORMATO],
    ['Ana  María', MENSAJE_NOMBRE_FORMATO],
    ['Ana.', MENSAJE_NOMBRE_FORMATO],
    ['-Ana', MENSAJE_NOMBRE_FORMATO],
    ['Ana-', MENSAJE_NOMBRE_FORMATO],
    ["'", MENSAJE_NOMBRE_FORMATO],
    ['42', MENSAJE_NOMBRE_FORMATO],
  ];
  for (const [nombre, mensaje] of casos) {
    const resultado = validarNombreCliente(nombre);
    assert.equal(resultado.valido, false, String(nombre));
    assert.equal(resultado.mensaje, mensaje, String(nombre));
  }
});

test('los mensajes no llevan signos de exclamación', () => {
  for (const mensaje of [MENSAJE_NOMBRE_CORTO, MENSAJE_NOMBRE_FORMATO, MENSAJE_NOMBRE_MUY_LARGO, MENSAJE_NOMBRE_OBLIGATORIO]) {
    assert.doesNotMatch(mensaje, /[!¡]/, mensaje);
  }
});

test('limpiarNombreCliente descarta lo que la regla no acepta mientras se escribe', () => {
  assert.equal(limpiarNombreCliente('Juan123'), 'Juan');
  assert.equal(limpiarNombreCliente('@ana'), 'ana');
  assert.equal(limpiarNombreCliente('Pedro_'), 'Pedro');
  assert.equal(limpiarNombreCliente('Ana 🙂'), 'Ana ');
  assert.equal(limpiarNombreCliente("María-José D'Angelo"), "María-José D'Angelo");
  assert.equal(limpiarNombreCliente('Ana\tMaría'), 'AnaMaría');
  assert.equal(limpiarNombreCliente(null), '');
});

test('limpiarNombreCliente nunca deja espacios al inicio ni dobles, y deja seguir escribiendo', () => {
  assert.equal(limpiarNombreCliente('   Ana'), 'Ana');
  assert.equal(limpiarNombreCliente('Ana   María'), 'Ana María');
  // Un espacio al final sí se conserva: hace falta para escribir el segundo nombre.
  assert.equal(limpiarNombreCliente('Ana '), 'Ana ');
  assert.equal(limpiarNombreCliente('a'.repeat(80)).length, MAXIMO_NOMBRE_CLIENTE);
});

test('las dos pantallas que piden el nombre usan el módulo compartido, sin su propia regex ni su propio límite', () => {
  const pantallas = [
    path.join(CARPETA, 'components/PasoDatos.jsx'),
    path.join(CARPETA, 'personal/components/PanelNuevaReserva.jsx'),
  ];
  for (const ruta of pantallas) {
    const texto = fs.readFileSync(ruta, 'utf8');
    const nombre = path.basename(ruta);
    assert.match(texto, /camposCliente\.js'/, `${nombre}: no importa el módulo compartido`);
    assert.match(texto, /validarNombreCliente/, `${nombre}: no valida el nombre con la regla compartida`);
    assert.match(texto, /limpiarNombreCliente\(evento\.target\.value\)/, `${nombre}: el campo no descarta lo no permitido`);
    assert.match(texto, /maxLength=\{MAXIMO_NOMBRE_CLIENTE\}/, `${nombre}: el máximo del campo no sale del módulo`);
    assert.doesNotMatch(texto, /150/, `${nombre}: queda el límite viejo de 150`);
    assert.doesNotMatch(texto, /\\p\{L\}/, `${nombre}: repite la regex del nombre`);
  }
});

test('ningún otro archivo de reservas define su propio límite de nombre de cliente', () => {
  const archivos = [];
  (function recorrer(carpeta) {
    for (const entrada of fs.readdirSync(carpeta, { withFileTypes: true })) {
      const ruta = path.join(carpeta, entrada.name);
      if (entrada.isDirectory()) recorrer(ruta);
      else if (/\.(js|jsx)$/.test(entrada.name) && !entrada.name.endsWith('.test.js')) archivos.push(ruta);
    }
  }(CARPETA));

  for (const archivo of archivos) {
    const texto = fs.readFileSync(archivo, 'utf8');
    const nombre = path.basename(archivo);
    assert.doesNotMatch(texto, /MAX_LARGO_NOMBRE|MAXIMO_NOMBRE\b/, `${nombre}: constante propia de nombre de cliente`);
    assert.doesNotMatch(texto, /superar 150 caracteres/, `${nombre}: texto con el límite viejo`);
  }
});
