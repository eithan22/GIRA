// Pruebas a nivel de código fuente (mismo criterio que restauranteCerradoSoloAviso.test.js: sin un renderizador
// de React instalado, se lee el .jsx y se comprueba el texto/estructura con regex) de los cambios de GI-226/
// GI-404 (hora de llegada) y GI-184/185 (consultar por teléfono, cancelar con código).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));
const archivo = (ruta) => fs.readFileSync(path.join(CARPETA, ruta), 'utf8');

test('TicketResumen: "Llega antes de las" solo con hora elegida; la zona solo si hay zona; nunca el límite de vigentes', () => {
  const ticket = archivo('components/TicketResumen.jsx');
  assert.match(ticket, /\{hayFranja && \(/);
  assert.match(ticket, /Llega antes de las \{horaLimiteLlegada\(/);
  assert.match(ticket, /\{zonaNombre && <li>Zona: \{zonaNombre\}\. La mesa exacta la asignamos nosotros\.<\/li>\}/);
  assert.match(ticket, /Al confirmar recibirás tu código de reserva\./);
  assert.doesNotMatch(ticket, /textoLimiteVigentesTicket|textoZonaTicket|textoLimiteCancelacion/);
});

test('TicketResumen: el resumen muestra solo "N personas" con hora elegida, y el pendiente sin ella', () => {
  const ticket = archivo('components/TicketResumen.jsx');
  assert.match(ticket, /\{hayFranja\s*\n\s*\? personasTexto/);
  assert.match(ticket, /Elige la hora de tu mesa/);
});

test('PasoDatos: ya no muestra el límite de reservas vigentes junto a "Tu teléfono es tu llave"', () => {
  const pasoDatos = archivo('components/PasoDatos.jsx');
  assert.doesNotMatch(pasoDatos, /textoLimiteVigentesDatos/);
  assert.match(pasoDatos, /Tu teléfono es tu llave\.<\/strong> Lo usamos solo para identificar tu reserva y no lo mostramos en ningún enlace\.<\/span>/);
});

test('ReservaConfirmada y DetalleReserva: la fila es "Hora de llegada" con el valor del servidor, no "Franja"', () => {
  for (const ruta of ['components/ReservaConfirmada.jsx', 'components/DetalleReserva.jsx']) {
    const contenido = archivo(ruta);
    assert.match(contenido, /\['Hora de llegada', `Antes de las \$\{formatearHora\(reserva\.horaLimiteLlegada\)\}`\]/);
    assert.doesNotMatch(contenido, /\['Franja',/);
  }
});

test('DetalleReserva: la fila de cancelar es un texto simple "¿Quieres cancelar?", sin negrita ni límite de cancelación', () => {
  const detalle = archivo('components/DetalleReserva.jsx');
  assert.match(detalle, /<span className="mrd-cancelar-texto">¿Quieres cancelar\?<\/span>/);
  assert.doesNotMatch(detalle, /textoLimiteCancelacion/);
});

test('MiReservaMarco: los nuevos 3 pasos, sin la nota de seguridad ni el límite de cancelación fijo', () => {
  const marco = archivo('components/MiReservaMarco.jsx');
  assert.match(marco, /TE AYUDAMOS/);
  assert.match(marco, /Encuentra tu reserva/);
  assert.match(marco, /Escribe tu teléfono\.<\/strong> Verás tus reservas, cada una con su día y su hora\./);
  assert.match(marco, /Revisa tu reserva\.<\/strong> Fecha, hora de llegada, personas y estado\./);
  assert.match(marco, /Cancela si lo necesitas\.<\/strong> Desde tu reserva, con un toque\./);
  assert.doesNotMatch(marco, /Por seguridad, si algún dato no coincide/);
  assert.doesNotMatch(marco, /Hasta 2 horas antes/);
});

test('BuscarReserva: solo pide teléfono (sin campo de código) y el botón dice "Ver mis reservas"', () => {
  const buscar = archivo('components/BuscarReserva.jsx');
  assert.doesNotMatch(buscar, /reservas-buscar-codigo/);
  assert.match(buscar, /Ver mis reservas/);
  assert.match(buscar, /textoDudasLlamaAlRestaurante\(politicas\)/);
});

test('ListaReservas: compara fecha y hora de inicio de franja antes de cancelar, y usa el código estable del error', () => {
  const lista = archivo('components/ListaReservas.jsx');
  assert.match(lista, /encontrada\.fecha === reserva\.fecha && encontrada\.franjaHoraInicio === reserva\.franjaHoraInicio/);
  assert.match(lista, /TEXTO_CODIGO_NO_CORRESPONDE/);
  assert.match(lista, /reserva\.puedeCancelar/);
  assert.match(lista, /textoLlamaAlRestaurante\(politicas\)/);
});

test('MiReserva: el flujo de la confirmación (código+teléfono por location.state) sigue abriendo el detalle directo', () => {
  const miReserva = archivo('pages/MiReserva.jsx');
  assert.match(miReserva, /credencialesIniciales/);
  assert.match(miReserva, /consultarPorCodigo\(credencialesIniciales\)/);
  assert.match(miReserva, /setFase\('detalle'\)/);
  // La búsqueda manual usa la nueva lista por teléfono, no por código.
  assert.match(miReserva, /consultarPorTelefono\(\{ telefono: telefonoBuscado \}\)/);
});
