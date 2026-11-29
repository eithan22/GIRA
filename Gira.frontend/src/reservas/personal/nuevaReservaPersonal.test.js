// «Nueva reserva» del personal con las mismas opciones que /reservar: tope de personas avisado antes de
// enviar, teléfono compartido con el flujo público, nota del límite de reservas vigentes por teléfono,
// mensaje del 409 de ese límite con voz de personal (sin las frases del flujo del cliente) y, ahora, la
// misma zona preferida opcional (selector, limpieza al cambiar de franja o al llenarse, y zona visible en
// la confirmación). Lo propio del personal (origen, mesa automática y sin antelación mínima) no cambia.
// Se corre con:
//   node --test src/reservas/personal/nuevaReservaPersonal.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODIGOS_ERROR } from '../reservasErrores.js';
import { POLITICAS_POR_DEFECTO, validarPersonasCliente } from '../reservasFormato.js';
import { textoAyudaPersonas } from '../reservasTextos.js';
import { armarCuerpoCrearReserva, franjasConEstado, validarPersonasPersonal } from './reservasPersonalFormato.js';
import {
  AYUDA_LIMITE_VIGENTES_PERSONAL,
  mensajeMaxPersonasPersonal,
  notaLimiteVigentesPersonal,
} from './reservasPersonalTextos.js';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));
const PANEL = fs.readFileSync(path.join(CARPETA, 'components/PanelNuevaReserva.jsx'), 'utf8');
const PARAMETROS = fs.readFileSync(path.join(CARPETA, 'hooks/useParametrosOperativos.js'), 'utf8');
const RESERVA_CREADA = fs.readFileSync(path.join(CARPETA, 'components/ReservaCreada.jsx'), 'utf8');

// --- Tope de personas (avisado antes de enviar) ---

test('validarPersonasPersonal: entero de 1 al tope configurado', () => {
  for (const texto of ['1', '4', '8']) {
    assert.equal(validarPersonasPersonal(texto, 8).valido, true, texto);
  }
  assert.equal(validarPersonasPersonal('4', 8).valor, 4);
  assert.equal(validarPersonasPersonal('4', 8).mensaje, '');
});

test('validarPersonasPersonal: pasar del tope da el mensaje del personal, no el del cliente', () => {
  const resultado = validarPersonasPersonal('9', 8);
  assert.equal(resultado.valido, false);
  assert.equal(resultado.mensaje, mensajeMaxPersonasPersonal(8));
  assert.match(resultado.mensaje, /máximo configurado es de 8 personas/);
  // Nunca invita a llamar al restaurante (eso es lo que se le dice al cliente, no al personal).
  assert.doesNotMatch(resultado.mensaje, /llama al restaurante/i);
  assert.equal(validarPersonasPersonal('13', 12).mensaje, mensajeMaxPersonasPersonal(12));
  assert.match(mensajeMaxPersonasPersonal(1), /es de 1 persona por reserva/);
});

test('validarPersonasPersonal: formato y mínimo conservan los mensajes del personal', () => {
  assert.equal(validarPersonasPersonal('', 8).mensaje, 'Escribe un número entero de personas.');
  assert.equal(validarPersonasPersonal('2.5', 8).mensaje, 'Escribe un número entero de personas.');
  assert.equal(validarPersonasPersonal('abc', 8).mensaje, 'Escribe un número entero de personas.');
  // Un número negativo no es un entero de personas: no llega a compararse con el mínimo.
  assert.equal(validarPersonasPersonal('-2', 8).mensaje, 'Escribe un número entero de personas.');
  assert.equal(validarPersonasPersonal('0', 8).mensaje, 'Debe haber al menos 1 persona.');
});

test('validarPersonasPersonal reutiliza el helper del flujo público y su tope por defecto', () => {
  // Mismo veredicto que el validador del cliente para los mismos datos.
  for (const texto of ['1', '8', '9', '0', 'x', '']) {
    assert.equal(
      validarPersonasPersonal(texto, 8).valido,
      validarPersonasCliente(texto, 8).valido,
      texto,
    );
  }
  // Sin parámetros cargados todavía: el tope es el de POLITICAS_POR_DEFECTO, no «sin tope».
  const porDefecto = POLITICAS_POR_DEFECTO.maxPersonas;
  assert.equal(validarPersonasPersonal(String(porDefecto)).valido, true);
  assert.equal(validarPersonasPersonal(String(porDefecto + 1)).valido, false);
});

test('el panel avisa el tope antes de enviar: lo valida, lo muestra y limita el campo', () => {
  assert.match(PANEL, /validarPersonasPersonal\(formulario\.personas, maxPersonas\)/);
  assert.match(PANEL, /max=\{maxPersonas\}/);
  assert.match(PANEL, /textoAyudaPersonas\(\{ maxPersonas \}\)/);
  assert.match(PANEL, /id="nueva-personas-ayuda"/);
  assert.match(PANEL, /aria-describedby=\{mostrar\('personas'\)/);
  // El texto de ayuda es el mismo del flujo público.
  assert.equal(textoAyudaPersonas({ maxPersonas: 8 }), 'Entre 1 y 8 personas.');
  // El tope sale de los parámetros configurados, no de un número escrito a mano.
  assert.match(PARAMETROS, /maxPersonas: entero\(p\.maxPersonasPorReserva/);
});

// --- Límite de reservas vigentes por teléfono ---

test('la nota del límite usa el valor configurado, con singular y plural', () => {
  assert.equal(notaLimiteVigentesPersonal(2), 'Hasta 2 reservas vigentes por teléfono.');
  assert.equal(notaLimiteVigentesPersonal(1), 'Hasta 1 reserva vigente por teléfono.');
  assert.match(PANEL, /notaLimiteVigentesPersonal\(maxReservasVigentesPorTelefono\)/);
  assert.match(PARAMETROS, /maxReservasVigentesPorTelefono: entero\(\s*\n?\s*p\.maxReservasVigentesPorTelefono/);
});

test('el 409 del límite muestra el mensaje del servidor más qué hacer desde la agenda', () => {
  // Se decide por el código estable, nunca por el texto del servidor.
  assert.match(PANEL, /codigoDeError\(fallo\) === CODIGOS_ERROR\.LIMITE_VIGENTES/);
  assert.match(PANEL, /\{aviso\.mensaje\}\{aviso\.limiteVigentes \? ` \$\{AYUDA_LIMITE_VIGENTES_PERSONAL\}` : ''\}/);
  assert.match(PANEL, /mensaje: mensajeDeError\(fallo\)/);
  assert.equal(CODIGOS_ERROR.LIMITE_VIGENTES, 'LIMITE_VIGENTES');
  assert.match(AYUDA_LIMITE_VIGENTES_PERSONAL, /agenda/);
});

test('los textos del personal no copian las frases del flujo público del cliente', () => {
  const textos = [
    AYUDA_LIMITE_VIGENTES_PERSONAL,
    notaLimiteVigentesPersonal(2),
    mensajeMaxPersonasPersonal(8),
  ];
  for (const texto of [...textos, PANEL]) {
    assert.doesNotMatch(texto, /tel[eé]fono es tu llave/i, 'frase del cliente en el panel del personal');
    assert.doesNotMatch(texto, /Ir a Mi reserva/i, 'enlace del cliente en el panel del personal');
    assert.doesNotMatch(texto, /mi-reserva/, 'enlace del cliente en el panel del personal');
  }
  for (const texto of textos) {
    assert.doesNotMatch(texto, /[!¡]/, texto);
  }
});

// --- Lo propio del personal sigue igual ---

test('el cuerpo del POST del personal manda la zona elegida (o null), igual que el flujo público', () => {
  const sinZona = armarCuerpoCrearReserva({
    nombre: 'Ana', telefono: '809 555 0199', fecha: '2026-11-30',
    franjaHorariaId: 'f1', personas: 4, origen: 'Telefono',
  });
  assert.deepEqual(
    Object.keys(sinZona).sort(),
    ['fecha', 'franjaHorariaId', 'nombre', 'origen', 'personas', 'telefono', 'zonaId'],
  );
  assert.equal(sinZona.zonaId, null);
  assert.equal(sinZona.telefono, '8095550199');
  assert.equal(sinZona.origen, 1);

  const conZona = armarCuerpoCrearReserva({
    nombre: 'Ana', telefono: '809 555 0199', fecha: '2026-11-30',
    franjaHorariaId: 'f1', personas: 4, origen: 'Telefono', zonaId: 'z-terraza',
  });
  assert.equal(conZona.zonaId, 'z-terraza');
});

test('el panel conserva origen, mesa automática y no añade antelación mínima ni selector de mesa', () => {
  assert.match(PANEL, /TEXTO_ORIGEN_LEYENDA/);
  assert.match(PANEL, /\['Telefono', TEXTO_ORIGEN_TELEFONO, AYUDA_ORIGEN_TELEFONO\]/);
  assert.match(PANEL, /\['Presencial', TEXTO_ORIGEN_PRESENCIAL, AYUDA_ORIGEN_PRESENCIAL\]/);
  assert.match(PANEL, /TEXTO_MESA_AUTOMATICA_CREAR/);
  assert.doesNotMatch(PANEL, /mesaId|SelectorMesa/, 'apareció un selector de mesa');
  assert.doesNotMatch(PANEL, /antelacionMinima/, 'apareció la antelación mínima en el panel del personal');
});

// --- Zona preferida (opcional), igual que /reservar ---
// opcionesSelectorZona/hayEleccionDeZona/zonaSigueDisponible ya se prueban a fondo en zonasReserva.test.js
// (aparece con 2 o más zonas con mesa libre, no con una sola, "Sin preferencia" primero, se cae si la zona
// se llena). Aquí solo se prueba que el panel los conecta: el mismo componente, sin reimplementar la regla.

test('franjasConEstado lleva las zonasDisponibles de cada franja (o [] si no se pudo confirmar)', () => {
  const franjas = [{ id: 'f1', nombre: 'Almuerzo', horaInicio: '12:00:00', horaFin: '15:00:00', activa: true }];
  const zonas = [{ id: 'z1', nombre: 'Terraza' }];

  const conDatos = franjasConEstado(franjas, [{ id: 'f1', zonasDisponibles: zonas }]);
  assert.deepEqual(conDatos[0].zonasDisponibles, zonas);

  const sinEsaFranja = franjasConEstado(franjas, []);
  assert.deepEqual(sinEsaFranja[0].zonasDisponibles, []);

  const sinConfirmar = franjasConEstado(franjas, null);
  assert.deepEqual(sinConfirmar[0].zonasDisponibles, []);
});

test('el panel usa el SelectorZona compartido con /reservar, solo con una franja elegida', () => {
  assert.match(PANEL, /import SelectorZona from '\.\.\/\.\.\/components\/SelectorZona\.jsx'/);
  assert.match(PANEL, /franjaElegida && \(\s*<SelectorZona/);
  assert.match(PANEL, /franja=\{franjaElegida\}/);
  assert.match(PANEL, /zonaId=\{formulario\.zonaId\}/);
  assert.match(PANEL, /onElegir=\{\(id\) => cambiar\('zonaId', id\)\}/);
});

test('el panel limpia la zona con la misma regla del flujo público (zonaSigueDisponible) y al perder la franja', () => {
  assert.match(PANEL, /import \{ zonaSigueDisponible \} from '\.\.\/\.\.\/zonasReserva\.js'/);
  assert.match(PANEL, /zonaSigueDisponible\(formulario\.zonaId, elegida\)/);
  // Al perder la franja elegida (ya no disponible) se limpian las dos, no solo la franja.
  assert.match(PANEL, /franjaId: '', zonaId: null/);
});

test('el panel manda la zona elegida al crear y la limpia ante el 409 ZONA_SIN_MESAS, igual que /reservar', () => {
  assert.match(PANEL, /zonaId: formulario\.zonaId,?\s*\}\);/);
  assert.match(PANEL, /codigoDeError\(fallo\) === CODIGOS_ERROR\.ZONA_SIN_MESAS/);
  assert.equal(CODIGOS_ERROR.ZONA_SIN_MESAS, 'ZONA_SIN_MESAS');
});

test('la confirmación muestra la zona cuando la reserva se creó en una (zonaNombre)', () => {
  assert.match(RESERVA_CREADA, /reserva\.zonaNombre && \(/);
  assert.match(RESERVA_CREADA, /<dt>Zona<\/dt>/);
  assert.match(RESERVA_CREADA, /<dd>\{reserva\.zonaNombre\}<\/dd>/);
});
