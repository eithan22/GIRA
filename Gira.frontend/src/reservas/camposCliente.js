// Nombre del cliente: UNA sola regla y UN solo mensaje para las dos pantallas que lo piden — el paso de datos
// del flujo público (components/PasoDatos.jsx) y «Nueva reserva» del personal (personal/components/PanelNuevaReserva.jsx).
// La regex y los textos viven solo aquí: ninguna pantalla los repite.
// Lógica pura, sin React ni DOM, para probarla con `node --test` (camposCliente.test.js).
//
// Qué se acepta: letras Unicode (tildes, ñ, ü…) con sus marcas diacríticas, espacios, apóstrofe (' y ’) y guion.
// «María-José» y «D'Angelo» son válidos; «Juan123», «@ana», «Pedro_» y «A» no. Entre 2 y 60 caracteres ya
// recortados, sin espacios al inicio o al final ni espacios dobles.

import { MENSAJE_NOMBRE_MUY_LARGO, MENSAJE_NOMBRE_OBLIGATORIO } from './reservasTextos.js';

export const MINIMO_NOMBRE_CLIENTE = 2;
export const MAXIMO_NOMBRE_CLIENTE = 60;

export const MENSAJE_NOMBRE_CORTO = `El nombre debe tener al menos ${MINIMO_NOMBRE_CLIENTE} caracteres.`;
export const MENSAJE_NOMBRE_FORMATO = 'Usa solo letras, espacios, apóstrofe y guion, sin espacios dobles.';

// Lo que NO se puede escribir (números, símbolos, emojis, puntuación): se descarta mientras se teclea o se pega.
const NO_PERMITIDO = /[^\p{L}\p{M} '’-]/gu;

// Forma válida del nombre completo: grupos de letras separados por un solo espacio, apóstrofe o guion.
const FORMATO_NOMBRE = /^[\p{L}\p{M}]+(?:[ '’-][\p{L}\p{M}]+)*$/u;

/**
 * Lo que se deja escribir en el campo: descarta los caracteres no permitidos, nunca deja dos espacios
 * seguidos ni un espacio al inicio y corta en el máximo. Un espacio al final sí se conserva: hace falta
 * para poder escribir el segundo nombre.
 */
export function limpiarNombreCliente(texto) {
  return String(texto ?? '')
    .replace(NO_PERMITIDO, '')
    .replace(/ {2,}/g, ' ')
    .replace(/^ +/, '')
    .slice(0, MAXIMO_NOMBRE_CLIENTE);
}

/**
 * Valida el nombre ya recortado (el mismo valor que viaja al servidor). Devuelve
 * `{ valido, nombre, mensaje }`; `mensaje` es '' cuando es válido.
 */
export function validarNombreCliente(texto) {
  const nombre = String(texto ?? '').trim();
  if (!nombre) return { valido: false, nombre: '', mensaje: MENSAJE_NOMBRE_OBLIGATORIO };
  if (nombre.length > MAXIMO_NOMBRE_CLIENTE) return { valido: false, nombre, mensaje: MENSAJE_NOMBRE_MUY_LARGO };
  if (!FORMATO_NOMBRE.test(nombre)) return { valido: false, nombre, mensaje: MENSAJE_NOMBRE_FORMATO };
  if (nombre.length < MINIMO_NOMBRE_CLIENTE) return { valido: false, nombre, mensaje: MENSAJE_NOMBRE_CORTO };
  return { valido: true, nombre, mensaje: '' };
}
