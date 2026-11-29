// Nombre del cliente: UNA sola regla y UN solo mensaje para las dos pantallas que lo piden — el paso de datos
// del flujo público (components/PasoDatos.jsx) y «Nueva reserva» del personal (personal/components/PanelNuevaReserva.jsx).
// La regex y los textos viven solo aquí: ninguna pantalla los repite.
// Lógica pura, sin React ni DOM, para probarla con `node --test` (camposCliente.test.js).
//
// Qué se acepta: letras Unicode (tildes, ñ, ü…) con sus marcas diacríticas, espacios, apóstrofe (' y ’) y guion.
// «María-José» y «D'Angelo» son válidos; «Juan123», «@ana», «Pedro_» y «A» no. Entre 2 y 60 caracteres ya
// recortados, sin espacios al inicio o al final ni espacios dobles.

import {
  AYUDA_TELEFONO_CODIGO_PAIS,
  MENSAJE_NOMBRE_MUY_LARGO,
  MENSAJE_NOMBRE_OBLIGATORIO,
  MENSAJE_TELEFONO_INVALIDO,
  MENSAJE_TELEFONO_OBLIGATORIO,
} from './reservasTextos.js';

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

// --- Teléfono del cliente ---
// Misma limpieza, mismo texto de ayuda (AYUDA_TELEFONO_FORMATO) y mismos mensajes de error en las dos
// pantallas que lo piden. Única implementación: el panel del personal y el flujo público la importan de aquí.

/** Prefijos de móvil de República Dominicana, los mismos que acepta TelefonoRd.cs en el servidor. */
export const PREFIJOS_TELEFONO = Object.freeze(['809', '829', '849']);

/**
 * Dígitos que se dejan escribir en el campo: 11 y no 10, para que un "+1 809 555 0199" pegado conserve el
 * "1" y se pueda avisar del código de país en vez de recortarlo en silencio y mandar otro número.
 */
export const MAXIMO_DIGITOS_TELEFONO = 11;

/** Deja solo los dígitos: espacios, guiones, paréntesis y el "+" no viajan al servidor. */
export function soloDigitos(texto) {
  return String(texto ?? '').replace(/\D/g, '');
}

/**
 * Lo que se deja escribir (o pegar) en el campo del teléfono: solo dígitos, hasta MAXIMO_DIGITOS_TELEFONO.
 * Nunca quita el "1" del código de país: eso lo detecta la validación y lo corrige el usuario.
 */
export function limpiarTelefonoCliente(texto) {
  return soloDigitos(texto).slice(0, MAXIMO_DIGITOS_TELEFONO);
}

/** true si lo escrito son 11 dígitos que empiezan por 1: un teléfono con el código de país pegado. */
export function tieneCodigoDePais(texto) {
  const digitos = soloDigitos(texto);
  return digitos.length === MAXIMO_DIGITOS_TELEFONO && digitos.startsWith('1');
}

/**
 * Valida el teléfono: 10 dígitos que empiecen con 809, 829 o 849. Devuelve `{ valido, digitos, mensaje }`
 * con el mismo texto que daría el servidor ante el mismo dato. `mensajeVacio` permite que el campo de
 * búsqueda de la agenda (donde «vacío» no es un campo obligatorio) use su propio texto.
 */
export function validarTelefonoCliente(texto, { mensajeVacio = MENSAJE_TELEFONO_OBLIGATORIO } = {}) {
  const digitos = soloDigitos(texto);
  if (!digitos) return { valido: false, digitos, mensaje: mensajeVacio };
  if (tieneCodigoDePais(digitos)) return { valido: false, digitos, mensaje: AYUDA_TELEFONO_CODIGO_PAIS };
  if (digitos.length !== 10 || !PREFIJOS_TELEFONO.includes(digitos.slice(0, 3))) {
    return { valido: false, digitos, mensaje: MENSAJE_TELEFONO_INVALIDO };
  }
  return { valido: true, digitos, mensaje: '' };
}
