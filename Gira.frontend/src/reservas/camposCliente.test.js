// Nombre y teléfono del cliente (módulo compartido): tabla de casos válidos e inválidos, lo que los campos
// descartan mientras se escribe, y que las DOS pantallas que los piden (flujo público y «Nueva reserva» del
// personal) usan este módulo y no su propia copia.
// Se corre con el ejecutor de Node, sin instalar nada:
//   node --test src/reservas/camposCliente.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAXIMO_DIGITOS_TELEFONO,
  MAXIMO_NOMBRE_CLIENTE,
  MENSAJE_NOMBRE_CORTO,
  MENSAJE_NOMBRE_FORMATO,
  MINIMO_NOMBRE_CLIENTE,
  PREFIJOS_TELEFONO,
  limpiarNombreCliente,
  limpiarTelefonoCliente,
  soloDigitos,
  tieneCodigoDePais,
  validarNombreCliente,
  validarTelefonoCliente,
} from './camposCliente.js';
import {
  AYUDA_TELEFONO_CODIGO_PAIS,
  AYUDA_TELEFONO_CORTA,
  AYUDA_TELEFONO_FORMATO,
  MENSAJE_NOMBRE_MUY_LARGO,
  MENSAJE_NOMBRE_OBLIGATORIO,
  MENSAJE_TELEFONO_INVALIDO,
  MENSAJE_TELEFONO_OBLIGATORIO,
} from './reservasTextos.js';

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

// --- Teléfono ---

test('el texto de ayuda del teléfono es el acordado, y los otros dos no cambian', () => {
  assert.equal(AYUDA_TELEFONO_FORMATO, 'Escribe los 10 dígitos, sin +1. Debe empezar con 809, 829 o 849.');
  assert.equal(
    AYUDA_TELEFONO_CODIGO_PAIS,
    'Escribe solo los 10 dígitos de tu teléfono (809, 829 o 849), sin código de país.',
  );
  assert.equal(AYUDA_TELEFONO_CORTA, 'Puedes escribirlo con guiones o espacios.');
  for (const texto of [AYUDA_TELEFONO_FORMATO, AYUDA_TELEFONO_CODIGO_PAIS, MENSAJE_TELEFONO_INVALIDO]) {
    assert.doesNotMatch(texto, /[!¡]/, texto);
  }
});

test('validarTelefonoCliente acepta 10 dígitos con 809, 829 o 849, con cualquier separador', () => {
  for (const telefono of ['8095550199', '829 555 0199', '849-555-0199', '(809) 555 0199']) {
    const resultado = validarTelefonoCliente(telefono);
    assert.equal(resultado.valido, true, telefono);
    assert.equal(resultado.digitos, telefono.replace(/\D/g, ''), telefono);
    assert.equal(resultado.mensaje, '', telefono);
  }
  assert.deepEqual([...PREFIJOS_TELEFONO], ['809', '829', '849']);
});

test('validarTelefonoCliente: vacío es obligatorio y el resto da el mensaje del servidor', () => {
  assert.equal(validarTelefonoCliente('').mensaje, MENSAJE_TELEFONO_OBLIGATORIO);
  assert.equal(validarTelefonoCliente(null).mensaje, MENSAJE_TELEFONO_OBLIGATORIO);
  assert.equal(validarTelefonoCliente('   ').mensaje, MENSAJE_TELEFONO_OBLIGATORIO);
  // Un texto sin ningún dígito ("abc") se queda en el caso vacío: el campo solo guarda dígitos.
  assert.equal(validarTelefonoCliente('abc').mensaje, MENSAJE_TELEFONO_OBLIGATORIO);
  for (const telefono of ['809555019', '8095', '7015550199', '8105550199', '80955501999']) {
    const resultado = validarTelefonoCliente(telefono);
    assert.equal(resultado.valido, false, telefono);
    assert.equal(resultado.mensaje, MENSAJE_TELEFONO_INVALIDO, telefono);
  }
  // El campo de búsqueda de la agenda usa su propio texto para el valor vacío.
  assert.equal(validarTelefonoCliente('', { mensajeVacio: MENSAJE_TELEFONO_INVALIDO }).mensaje, MENSAJE_TELEFONO_INVALIDO);
});

test('pegar "+1 (809) 555-0199" avisa del código de país y NO recorta el 1 en silencio', () => {
  const pegado = '+1 (809) 555-0199';
  // Lo que queda en el campo conserva el 1: 11 dígitos, no 10.
  const enElCampo = limpiarTelefonoCliente(pegado);
  assert.equal(enElCampo, '18095550199');
  assert.equal(enElCampo.length, MAXIMO_DIGITOS_TELEFONO);
  assert.equal(enElCampo.startsWith('1'), true);
  assert.equal(tieneCodigoDePais(enElCampo), true);
  // Y el aviso es el del código de país, no el genérico.
  const resultado = validarTelefonoCliente(enElCampo);
  assert.equal(resultado.valido, false);
  assert.equal(resultado.mensaje, AYUDA_TELEFONO_CODIGO_PAIS);
  assert.equal(resultado.digitos, '18095550199');
  // Lo mismo validando directamente el texto pegado, sin pasar por el campo.
  assert.equal(validarTelefonoCliente(pegado).mensaje, AYUDA_TELEFONO_CODIGO_PAIS);
  // 11 dígitos que no empiezan por 1 no son un código de país.
  assert.equal(tieneCodigoDePais('80955501999'), false);
});

test('limpiarTelefonoCliente deja solo dígitos y corta en 11', () => {
  assert.equal(limpiarTelefonoCliente('809 555 0199'), '8095550199');
  assert.equal(limpiarTelefonoCliente('(829) 555-0199 ext. 4'), '82955501994');
  assert.equal(limpiarTelefonoCliente('8095550199123456'), '80955501991');
  assert.equal(limpiarTelefonoCliente('8095550199123456').length, MAXIMO_DIGITOS_TELEFONO);
  assert.equal(limpiarTelefonoCliente('abc'), '');
  assert.equal(limpiarTelefonoCliente(null), '');
  assert.equal(soloDigitos('+1 (809) 555-0199'), '18095550199');
});

// --- Las dos pantallas usan el módulo compartido ---

test('las dos pantallas que piden nombre y teléfono usan el módulo compartido, sin su propia copia', () => {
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
    // Teléfono: misma limpieza, mismo validador y mismo texto de ayuda en las dos pantallas.
    assert.match(texto, /validarTelefonoCliente/, `${nombre}: no valida el teléfono con la regla compartida`);
    assert.match(texto, /limpiarTelefonoCliente\(evento\.target\.value\)/, `${nombre}: el campo no limpia a dígitos`);
    assert.match(texto, /AYUDA_TELEFONO_FORMATO/, `${nombre}: no muestra el texto de ayuda compartido`);
    assert.doesNotMatch(texto, /replace\(\/\\D\/g/, `${nombre}: repite la limpieza a dígitos`);
    assert.doesNotMatch(texto, /809\|829\|849/, `${nombre}: repite la regex del teléfono`);
    assert.doesNotMatch(texto, /maxLength=\{20\}/, `${nombre}: el teléfono sigue admitiendo 20 caracteres`);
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
