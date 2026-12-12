// Pruebas de funciones puras de /reservar (GI-226): políticas, personas, franjas y textos. Se corren con el
// ejecutor de Node, sin instalar nada:
//   node --test src/reservas/reservasFormato.test.js
// No se importa desde ningún componente, así que Vite no las empaqueta.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAXIMO_CHIPS_PERSONAS,
  normalizarCodigoReserva,
  MOTIVO_RESTAURANTE_CERRADO,
  POLITICAS_POR_DEFECTO,
  cantidadChipsPersonas,
  diaCerradoEnFranjas,
  estadoFranjaCliente,
  formatearDuracionMinutos,
  franjaSigueDisponible,
  generarDiasChip,
  horaLimiteLlegada,
  normalizarPoliticas,
  obtenerLimiteFechas,
  telefonoEnmascarado,
  usaCampoNumericoPersonas,
  validarPersonasCliente,
} from './reservasFormato.js';
import {
  TEXTO_CONTACTAR_RESTAURANTE,
  textoGrupoGrande,
  textoLimiteCancelacion,
  textoMasDePersonas,
  textoMensajeConTelefono,
  textoSinDisponibilidad,
  textoVentanaReserva,
} from './reservasTextos.js';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));
const HOY = { anio: 2026, mes: 11, dia: 1 }; // 1 de diciembre de 2026 (mes 0-based)

// --- Valores por defecto: un solo sitio, espejo de ParametrosReservaService.ValoresPorDefecto ---

test('POLITICAS_POR_DEFECTO: refleja los valores por defecto del backend (2 h, 30 días, 2 h, 15 min, 8 personas)', () => {
  assert.equal(POLITICAS_POR_DEFECTO.antelacionMinimaMinutos, 120);
  assert.equal(POLITICAS_POR_DEFECTO.antelacionMaximaDias, 30);
  assert.equal(POLITICAS_POR_DEFECTO.limiteCancelacionMinutos, 120);
  assert.equal(POLITICAS_POR_DEFECTO.toleranciaNoShowMinutos, 15);
  assert.equal(POLITICAS_POR_DEFECTO.maxPersonas, 8);
  // No hay teléfono por defecto: mientras no se configure uno, los textos no muestran ningún número.
  assert.equal(POLITICAS_POR_DEFECTO.telefonoContacto, null);
  assert.deepEqual([...POLITICAS_POR_DEFECTO.diasCerrados], []);
});

test('los valores por defecto viven solo en reservasFormato.js y no quedan topes fijos en /reservar', () => {
  const archivos = [];
  (function recorrer(carpeta) {
    for (const entrada of fs.readdirSync(carpeta, { withFileTypes: true })) {
      const ruta = path.join(carpeta, entrada.name);
      if (entrada.isDirectory()) {
        if (entrada.name !== 'personal') recorrer(ruta); // el personal tiene su propia carpeta y sus propias pruebas
      } else if (/\.(js|jsx)$/.test(entrada.name) && !entrada.name.endsWith('.test.js')) {
        archivos.push(ruta);
      }
    }
  }(CARPETA));

  const conDefectos = archivos.filter((a) => /maxPersonas:\s*8\b/.test(fs.readFileSync(a, 'utf8')));
  assert.deepEqual(conDefectos.map((a) => path.basename(a)), ['reservasFormato.js']);

  for (const archivo of archivos) {
    const texto = fs.readFileSync(archivo, 'utf8');
    const nombre = path.basename(archivo);
    assert.doesNotMatch(texto, /sumarDiasLocal\([^)]*,\s*30\)/, `${nombre}: tope fijo de 30 días`);
    assert.doesNotMatch(texto, /MAX_PERSONAS_CHIPS/, `${nombre}: 8 chips fijos`);
    assert.doesNotMatch(texto, /TEXTO_(VENTANA_RESERVA|MAS_DE_8|LIMITE_CANCELACION)/, `${nombre}: textos con valores fijos`);
    // El teléfono del restaurante sale de las políticas: ya no queda ningún placeholder sin rellenar.
    assert.doesNotMatch(texto, /TELEFONO_RESTAURANTE|TELÉFONO DEL RESTAURANTE/, `${nombre}: placeholder de teléfono`);
  }
});

// --- normalizarPoliticas ---

test('normalizarPoliticas: toma lo que llega del servidor y completa lo que falte o venga mal con el defecto', () => {
  assert.deepEqual(
    normalizarPoliticas({
      antelacionMinimaMinutos: 45, antelacionMaximaDias: 60, limiteCancelacionMinutos: 0, toleranciaNoShowMinutos: 20,
      maxPersonas: 4, maxReservasVigentesPorTelefono: 3, telefonoContacto: '809 555 0199', diasCerrados: ['2026-12-25'],
    }),
    {
      antelacionMinimaMinutos: 45, antelacionMaximaDias: 60, limiteCancelacionMinutos: 0, toleranciaNoShowMinutos: 20,
      maxPersonas: 4, maxReservasVigentesPorTelefono: 3, telefonoContacto: '809 555 0199', diasCerrados: ['2026-12-25'],
    },
  );
  assert.equal(normalizarPoliticas(null), POLITICAS_POR_DEFECTO);
  assert.equal(normalizarPoliticas({ antelacionMaximaDias: 'x', maxPersonas: 0 }).antelacionMaximaDias, 30);
  assert.equal(normalizarPoliticas({ antelacionMaximaDias: 'x', maxPersonas: 0 }).maxPersonas, 8);
  assert.equal(normalizarPoliticas({ toleranciaNoShowMinutos: 'x' }).toleranciaNoShowMinutos, 15);
  assert.equal(normalizarPoliticas({ toleranciaNoShowMinutos: 0 }).toleranciaNoShowMinutos, 0);
  assert.deepEqual(normalizarPoliticas({ diasCerrados: 'no' }).diasCerrados, []);
});

test('normalizarPoliticas: un teléfono vacío, con solo espacios o ausente queda en null', () => {
  assert.equal(normalizarPoliticas({ telefonoContacto: '' }).telefonoContacto, null);
  assert.equal(normalizarPoliticas({ telefonoContacto: '   ' }).telefonoContacto, null);
  assert.equal(normalizarPoliticas({ telefonoContacto: null }).telefonoContacto, null);
  assert.equal(normalizarPoliticas({}).telefonoContacto, null);
  assert.equal(normalizarPoliticas({ telefonoContacto: ' 809 555 0199 ' }).telefonoContacto, '809 555 0199');
});

// --- Textos desde las políticas ---

test('formatearDuracionMinutos: horas exactas en horas, el resto en minutos', () => {
  assert.equal(formatearDuracionMinutos(120), '2 horas');
  assert.equal(formatearDuracionMinutos(60), '1 hora');
  assert.equal(formatearDuracionMinutos(90), '90 minutos');
  assert.equal(formatearDuracionMinutos(1), '1 minuto');
});

test('los textos usan los valores de las políticas, no 30 días / 2 horas / 8 personas', () => {
  const politicas = { ...POLITICAS_POR_DEFECTO, antelacionMaximaDias: 45, antelacionMinimaMinutos: 90, limiteCancelacionMinutos: 180, maxPersonas: 20 };

  assert.equal(textoVentanaReserva(politicas), 'Reservamos desde hoy hasta 45 días adelante y con al menos 90 minutos de anticipación.');
  assert.match(textoLimiteCancelacion(politicas), /^Puedes cancelar hasta 3 horas antes de la hora de tu reserva\./);
  assert.match(textoMasDePersonas(politicas), /^¿Más de 20\?/);
  assert.match(textoGrupoGrande(politicas), /^Para grupos de más de 20 personas, llama al restaurante\./);
});

test('los textos con los valores por defecto dicen lo mismo que decían antes', () => {
  assert.equal(textoVentanaReserva(POLITICAS_POR_DEFECTO), 'Reservamos desde hoy hasta 30 días adelante y con al menos 2 horas de anticipación.');
  assert.match(textoLimiteCancelacion(POLITICAS_POR_DEFECTO), /^Puedes cancelar hasta 2 horas antes de la hora de tu reserva\./);
  assert.match(textoMasDePersonas(POLITICAS_POR_DEFECTO), /^¿Más de 8\?/);
});

test('textoLimiteCancelacion sin "gratis": con teléfono invita a llamar, sin teléfono remite al restaurante', () => {
  const conTelefono = { ...POLITICAS_POR_DEFECTO, telefonoContacto: '809 555 0199' };
  assert.equal(textoLimiteCancelacion(conTelefono), 'Puedes cancelar hasta 2 horas antes de la hora de tu reserva. Después, llama al 809 555 0199.');
  assert.equal(textoLimiteCancelacion(POLITICAS_POR_DEFECTO), 'Puedes cancelar hasta 2 horas antes de la hora de tu reserva. Después, contacta directamente al restaurante.');
  for (const texto of [textoLimiteCancelacion(conTelefono), textoLimiteCancelacion(POLITICAS_POR_DEFECTO)]) {
    assert.doesNotMatch(texto, /gratis|gratuita|sin costo/i);
  }
});

test('con teléfono configurado los textos invitan a llamar a ese número', () => {
  const politicas = { ...POLITICAS_POR_DEFECTO, telefonoContacto: '809 555 0199' };
  assert.equal(textoMasDePersonas(politicas), '¿Más de 8? Llama al 809 555 0199.');
  assert.match(textoGrupoGrande(politicas), /llama al restaurante\. 809 555 0199$/);
  assert.match(textoSinDisponibilidad(politicas), /Prueba otro día o llámanos al 809 555 0199\.$/);
  assert.equal(textoMensajeConTelefono('Llama al restaurante.', politicas), 'Llama al restaurante. 809 555 0199');
});

test('sin teléfono configurado ningún texto deja un hueco: se remite al restaurante', () => {
  const politicas = POLITICAS_POR_DEFECTO; // telefonoContacto = null
  assert.equal(textoMasDePersonas(politicas), `¿Más de 8? ${TEXTO_CONTACTAR_RESTAURANTE}`);
  assert.equal(textoGrupoGrande(politicas), 'Para grupos de más de 8 personas, llama al restaurante.');
  assert.match(textoSinDisponibilidad(politicas), /Prueba otro día\. Contacta directamente al restaurante\.$/);
  assert.equal(textoMensajeConTelefono('Llama al restaurante.', politicas), 'Llama al restaurante.');
  for (const texto of [textoMasDePersonas(politicas), textoGrupoGrande(politicas), textoSinDisponibilidad(politicas)]) {
    assert.doesNotMatch(texto, /\[|\]|null|undefined/);
  }
});

test('textoVentanaReserva usa el singular con 1 día; textoLimiteCancelacion con 0 minutos habla de la hora de la reserva', () => {
  assert.match(textoVentanaReserva({ ...POLITICAS_POR_DEFECTO, antelacionMaximaDias: 1 }), /hasta 1 día adelante/);
  assert.match(textoLimiteCancelacion({ ...POLITICAS_POR_DEFECTO, limiteCancelacionMinutos: 0 }), /^Puedes cancelar hasta la hora de tu reserva\./);
});

// --- Fechas: el tope sale de la antelación máxima ---

test('obtenerLimiteFechas: el máximo es hoy + la antelación máxima de las políticas', () => {
  assert.deepEqual(obtenerLimiteFechas(POLITICAS_POR_DEFECTO, HOY), { min: '2026-12-01', max: '2026-12-31' });
  assert.deepEqual(obtenerLimiteFechas({ ...POLITICAS_POR_DEFECTO, antelacionMaximaDias: 7 }, HOY), { min: '2026-12-01', max: '2026-12-08' });
  assert.deepEqual(obtenerLimiteFechas({ ...POLITICAS_POR_DEFECTO, antelacionMaximaDias: 90 }, HOY), { min: '2026-12-01', max: '2027-03-01' });
});

test('generarDiasChip: 6 chips por defecto, pero nunca más allá de la antelación máxima', () => {
  assert.equal(generarDiasChip(5, POLITICAS_POR_DEFECTO, HOY).length, 6);
  const corto = generarDiasChip(5, { ...POLITICAS_POR_DEFECTO, antelacionMaximaDias: 2 }, HOY);
  assert.deepEqual(corto.map((d) => d.iso), ['2026-12-01', '2026-12-02', '2026-12-03']);
});

// --- Personas: chips hasta 12 y campo numérico por encima ---

test('cantidadChipsPersonas y usaCampoNumericoPersonas: chips hasta min(máximo, 12); campo numérico si el máximo es mayor', () => {
  assert.equal(MAXIMO_CHIPS_PERSONAS, 12);
  assert.equal(cantidadChipsPersonas({ ...POLITICAS_POR_DEFECTO, maxPersonas: 4 }), 4);
  assert.equal(cantidadChipsPersonas({ ...POLITICAS_POR_DEFECTO, maxPersonas: 12 }), 12);
  assert.equal(cantidadChipsPersonas({ ...POLITICAS_POR_DEFECTO, maxPersonas: 30 }), 12);
  assert.equal(usaCampoNumericoPersonas({ ...POLITICAS_POR_DEFECTO, maxPersonas: 12 }), false);
  assert.equal(usaCampoNumericoPersonas({ ...POLITICAS_POR_DEFECTO, maxPersonas: 13 }), true);
  assert.equal(usaCampoNumericoPersonas(POLITICAS_POR_DEFECTO), false);
});

test('validarPersonasCliente: entero entre 1 y el máximo efectivo', () => {
  assert.deepEqual(validarPersonasCliente('14', 20), { valido: true, valor: 14, error: null });
  assert.deepEqual(validarPersonasCliente(' 1 ', 20), { valido: true, valor: 1, error: null });
  assert.deepEqual(validarPersonasCliente('20', 20), { valido: true, valor: 20, error: null });
  assert.equal(validarPersonasCliente('21', 20).error, 'maximo');
  assert.equal(validarPersonasCliente('0', 20).error, 'minimo');
  for (const texto of ['', 'abc', '2.5', '-3', '1e1']) {
    assert.equal(validarPersonasCliente(texto, 20).error, 'formato', texto);
  }
});

// --- Franjas: todas llegan; las no seleccionables traen su motivo ---

test('estadoFranjaCliente: disponible es seleccionable; no disponible lleva el motivo del servidor', () => {
  assert.deepEqual(estadoFranjaCliente({ id: 'a', disponible: true }), { seleccionable: true, motivo: null });
  assert.deepEqual(
    estadoFranjaCliente({ id: 'b', disponible: false, motivoNoDisponible: 'Esta franja ya pasó.' }),
    { seleccionable: false, motivo: 'Esta franja ya pasó.' },
  );
});

test('estadoFranjaCliente: sin el campo disponible se considera seleccionable; sin motivo usa uno genérico', () => {
  assert.equal(estadoFranjaCliente({ id: 'c' }).seleccionable, true);
  const sinMotivo = estadoFranjaCliente({ id: 'd', disponible: false });
  assert.equal(sinMotivo.seleccionable, false);
  assert.ok(sinMotivo.motivo.length > 0);
});

test('diaCerradoEnFranjas: solo si todas salen deshabilitadas por el restaurante cerrado', () => {
  const cerrada = (id) => ({ id, disponible: false, motivoNoDisponible: MOTIVO_RESTAURANTE_CERRADO });
  assert.equal(diaCerradoEnFranjas([cerrada('a'), cerrada('b')]), true);
  assert.equal(diaCerradoEnFranjas([cerrada('a'), { id: 'b', disponible: true }]), false);
  assert.equal(diaCerradoEnFranjas([cerrada('a'), { id: 'b', disponible: false, motivoNoDisponible: 'Esta franja ya pasó.' }]), false);
  assert.equal(diaCerradoEnFranjas([]), false);
});

test('franjaSigueDisponible: la elegida debe existir en la lista nueva y poder elegirse', () => {
  const lista = [{ id: 'a', disponible: true }, { id: 'b', disponible: false, motivoNoDisponible: 'x' }];
  assert.equal(franjaSigueDisponible({ id: 'a' }, lista), true);
  assert.equal(franjaSigueDisponible({ id: 'b' }, lista), false);
  assert.equal(franjaSigueDisponible({ id: 'z' }, lista), false);
  assert.equal(franjaSigueDisponible(null, lista), false);
});

test("normalizarCodigoReserva: acepta el código como se muestra (espacio) o con guion y deja 8 dígitos", () => {
  assert.equal(normalizarCodigoReserva("7272 6016"), "72726016");
  assert.equal(normalizarCodigoReserva("7272-6016"), "72726016");
  assert.equal(normalizarCodigoReserva("  7272 - 6016 "), "72726016");
  assert.equal(normalizarCodigoReserva("72726016"), "72726016");
});

test("normalizarCodigoReserva: quita lo que no es dígito, recorta a 8 y tolera vacío o nulo", () => {
  assert.equal(normalizarCodigoReserva("abc7272x6016zz"), "72726016");
  assert.equal(normalizarCodigoReserva("7272 6016 99"), "72726016");
  assert.equal(normalizarCodigoReserva("7272"), "7272");
  assert.equal(normalizarCodigoReserva(""), "");
  assert.equal(normalizarCodigoReserva(null), "");
  assert.equal(normalizarCodigoReserva(undefined), "");
});

// --- horaLimiteLlegada (GI-226/GI-404): hora de inicio + tolerancia, con vuelta de medianoche ---

test('horaLimiteLlegada: suma la tolerancia a la hora de inicio (15, 30 y 0 minutos)', () => {
  assert.equal(horaLimiteLlegada('12:00:00', 15), '12:15');
  assert.equal(horaLimiteLlegada('12:00:00', 30), '12:30');
  assert.equal(horaLimiteLlegada('12:00:00', 0), '12:00');
});

test('horaLimiteLlegada: cruza la medianoche y se limita a 23:59', () => {
  assert.equal(horaLimiteLlegada('23:00:00', 120), '23:59');
  assert.equal(horaLimiteLlegada('23:59:00', 1), '23:59');
  // Justo en el límite: 23:00 + 59 min = 23:59, todavía el mismo día (sin recorte).
  assert.equal(horaLimiteLlegada('23:00:00', 59), '23:59');
  // Un minuto más ya cruza: 23:00 + 60 min sería 00:00 del día siguiente; se limita a 23:59.
  assert.equal(horaLimiteLlegada('23:00:00', 60), '23:59');
});

// --- telefonoEnmascarado (GI-184/185): solo los últimos 4 dígitos visibles ---

test('telefonoEnmascarado: oculta todo menos los últimos 4 dígitos', () => {
  assert.equal(telefonoEnmascarado('8095551234'), '•••••• 1234');
  assert.equal(telefonoEnmascarado('809-555-1234'), '•••••• 1234');
  assert.equal(telefonoEnmascarado('1234'), '1234');
  assert.equal(telefonoEnmascarado(''), '');
});
