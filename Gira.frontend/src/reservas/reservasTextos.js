import { formatearDuracionMinutos, telefonoEnmascarado } from './reservasFormato.js';

// El teléfono del restaurante NO vive aquí: llega en las políticas del servidor
// (politicas.telefonoContacto, GET /api/reservas/politicas) y puede no estar
// configurado. Cuando no lo está, los textos que invitaban a llamar usan esta
// frase en vez de mostrar un número inventado o un hueco sin rellenar.
export const TEXTO_CONTACTAR_RESTAURANTE = 'Contacta directamente al restaurante.';

// Para 500 o sin red: nunca se muestra el detalle crudo del servidor.
export const MENSAJE_ERROR_GENERICO = 'No pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo.';

// --- Paso 1: Fecha y franja ---

export const TEXTO_CARGANDO_DISPONIBILIDAD = 'Buscando mesas disponibles…';

// Con teléfono configurado invita a llamar; sin él, solo sugiere otro día y remite al restaurante.
export const textoSinDisponibilidad = (politicas) =>
  (politicas.telefonoContacto
    ? `No hay mesas disponibles para esa fecha y esa cantidad de personas. Prueba otro día o llámanos al ${politicas.telefonoContacto}.`
    : `No hay mesas disponibles para esa fecha y esa cantidad de personas. Prueba otro día. ${TEXTO_CONTACTAR_RESTAURANTE}`);

// Los textos que dependen de las políticas de reserva (GI-226) reciben las políticas: nunca llevan 30 días,
// 2 horas ni 8 personas escritos a mano.
export const textoVentanaReserva = (politicas) => {
  const dias = politicas.antelacionMaximaDias;
  // Con antelación mínima 0 no se dice «con al menos 0 minutos de anticipación»: se reserva sin antelación mínima.
  const antelacion = politicas.antelacionMinimaMinutos > 0
    ? `con al menos ${formatearDuracionMinutos(politicas.antelacionMinimaMinutos)} de anticipación`
    : 'sin antelación mínima';
  return `Reservamos desde hoy hasta ${dias} ${dias === 1 ? 'día' : 'días'} adelante y ${antelacion}.`;
};

export const textoMasDePersonas = (politicas) =>
  (politicas.telefonoContacto
    ? `¿Más de ${politicas.maxPersonas}? Llama al ${politicas.telefonoContacto}.`
    : `¿Más de ${politicas.maxPersonas}? ${TEXTO_CONTACTAR_RESTAURANTE}`);

// Nota bajo "Personas" en el Paso 1 (reemplaza a textoVentanaReserva + textoMasDePersonas ahí: el cliente no
// necesita saber la ventana de reserva, solo el máximo de personas y a dónde llamar si son más).
export const textoHastaPersonas = (politicas) =>
  (politicas.telefonoContacto
    ? `Hasta ${politicas.maxPersonas} personas. Para más, llama al ${politicas.telefonoContacto}.`
    : `Hasta ${politicas.maxPersonas} personas. Para más, llama al restaurante.`);

// Mismo texto que el servidor ("Para grupos de más de N personas, llama al restaurante.") más el teléfono cuando
// está configurado. Sin teléfono se queda solo con el texto del servidor: ya dice que hay que llamar al
// restaurante, así que repetir «Contacta directamente al restaurante.» sobraría.
export const textoGrupoGrande = (politicas) =>
  (politicas.telefonoContacto
    ? `Para grupos de más de ${politicas.maxPersonas} personas, llama al restaurante. ${politicas.telefonoContacto}`
    : `Para grupos de más de ${politicas.maxPersonas} personas, llama al restaurante.`);

/**
 * Mensaje del servidor que invita a llamar al restaurante, con el teléfono configurado pegado al final. Sin
 * teléfono se devuelve tal cual: el mensaje del servidor ya se entiende solo y nunca se muestra un hueco vacío.
 */
export const textoMensajeConTelefono = (mensaje, politicas) =>
  (politicas.telefonoContacto ? `${mensaje} ${politicas.telefonoContacto}` : mensaje);

// Regla de cancelación que el diseño repite en Confirmación y en Mi reserva · Detalle. Sin la palabra "gratis":
// cancelar no tiene costo en ningún caso, así que no hace falta decirlo; lo relevante es el plazo.
export const textoLimiteCancelacion = (politicas) => {
  if (politicas.limiteCancelacionMinutos === 0) {
    return 'Puedes cancelar hasta la hora de tu reserva. Para cambiar algo, cancela y vuelve a reservar.';
  }
  const despues = politicas.telefonoContacto
    ? `llama al ${politicas.telefonoContacto}.`
    : 'contacta directamente al restaurante.';
  return `Puedes cancelar hasta ${formatearDuracionMinutos(politicas.limiteCancelacionMinutos)} antes de la hora de tu reserva. Después, ${despues}`;
};

// Límite de reservas vigentes por teléfono: el número sale de las políticas públicas (maxReservasVigentesPorTelefono),
// nunca escrito a mano, y concuerda en singular y plural (1 reserva vigente, 2 reservas vigentes).
export const textoReservasVigentes = (cantidad) => (cantidad === 1 ? '1 reserva vigente' : `${cantidad} reservas vigentes`);
export const textoLimiteVigentesTicket = (politicas) => `Hasta ${textoReservasVigentes(politicas.maxReservasVigentesPorTelefono)} por teléfono.`;
export const textoLimiteVigentesDatos = (politicas) => `Puedes tener hasta ${textoReservasVigentes(politicas.maxReservasVigentesPorTelefono)} con el mismo número.`;

// --- Franjas y personas (Paso 1) ---

export const BADGE_FRANJA_DISPONIBLE = 'Disponible';
export const BADGE_FRANJA_NO_DISPONIBLE = 'No disponible';
export const AVISO_DIA_CERRADO = 'El restaurante está cerrado ese día. Elige otra fecha.';

export const ETIQUETA_PERSONAS_NUMERO = 'Número de personas';
export const textoAyudaPersonas = (politicas) => `Entre 1 y ${politicas.maxPersonas} personas.`;
export const ERROR_PERSONAS_FORMATO = 'Escribe solo números, por ejemplo 4.';
export const ERROR_PERSONAS_MINIMO = 'Debe haber al menos 1 persona.';

// Aviso de éxito tras cancelar, como en Detalle.dc.html.
export const TEXTO_RESERVA_CANCELADA =
  'Tu reserva fue cancelada. La mesa quedó libre. Puedes reservar de nuevo cuando quieras.';

// --- Mi reserva · buscar por teléfono (GI-184/185) ---

export const textoDudasLlamaAlRestaurante = (politicas) =>
  (politicas.telefonoContacto ? `¿Dudas? Llama al restaurante: ${politicas.telefonoContacto}` : '¿Dudas? Contacta directamente al restaurante.');

// --- Lista de reservas por teléfono (GI-184/185) ---

export const textoReservasDelTelefono = (cantidad, telefono) => {
  const numero = cantidad === 1 ? '1 reserva' : `${cantidad} reservas`;
  return `${numero} con el teléfono ${telefonoEnmascarado(telefono)}`;
};

export const TEXTO_SIN_RESERVAS_POR_TELEFONO = 'No encontramos reservas con ese teléfono.';

export const textoLlamaAlRestaurante = (politicas) =>
  (politicas.telefonoContacto ? `Llama al restaurante: ${politicas.telefonoContacto}` : TEXTO_CONTACTAR_RESTAURANTE);

export const TEXTO_CODIGO_NO_CORRESPONDE = 'Ese código no corresponde a esta reserva.';
export const ETIQUETA_CODIGO_DE_ESTA_RESERVA = 'Código de esta reserva';
export const AYUDA_CODIGO_DE_ESTA_RESERVA = 'Son los 8 dígitos que recibiste al reservar.';

// --- Ayuda de campos ---

// Paso 2 (Tus datos) y el teléfono de «Nueva reserva» del personal: el mismo texto en las dos pantallas,
// porque el campo se comporta igual en las dos (camposCliente.js).
export const AYUDA_TELEFONO_FORMATO =
  'Escribe los 10 dígitos, sin +1. Debe empezar con 809, 829 o 849.';

// Mi reserva (Buscar): versión corta, como en Consulta.dc.html.
export const AYUDA_TELEFONO_CORTA = 'Puedes escribirlo con guiones o espacios.';

// Mismo texto, carácter por carácter, que CrearReservaRequestValidator.cs y
// TelefonoRd.cs en el backend — para que la validación en cliente nunca diga
// algo distinto de lo que diría el servidor ante el mismo dato. Se usa cuando
// el cliente escribe 11 dígitos empezando en 1 (o pega "+1..."); nunca se
// recorta ni se le quita el 1 automáticamente, para que el cliente lo corrija
// él mismo y nunca se mande al servidor un teléfono así.
export const AYUDA_TELEFONO_CODIGO_PAIS =
  'Escribe solo los 10 dígitos de tu teléfono (809, 829 o 849), sin código de país.';

// No hay un texto de ayuda para el código en ningún .dc.html (solo el placeholder
// "12345678" y el maxLength); este texto es propio del frontend, no del diseño.
export const AYUDA_CODIGO = 'Los 8 dígitos que recibiste al reservar; puedes pegarlos con espacio o guion.';

// --- Validación de campos (antes vivían sueltos en los componentes) ---

export const MENSAJE_NOMBRE_OBLIGATORIO = 'El nombre es obligatorio.';
// 60 es el límite del nombre del cliente (MAXIMO_NOMBRE_CLIENTE en camposCliente.js, el módulo que
// comparten el flujo público y el panel del personal); se deja fijo en el texto, no interpolado.
export const MENSAJE_NOMBRE_MUY_LARGO = 'El nombre no puede superar 60 caracteres.';
export const MENSAJE_TELEFONO_OBLIGATORIO = 'El teléfono es obligatorio.';
// Mismo texto que TelefonoRd.cs y ListarReservasRequestValidator.cs en el backend. Es el único mensaje de
// teléfono inválido del módulo: lo usan el flujo público, «Nueva reserva» del personal y la búsqueda de la
// agenda (que lo reexporta desde reservasPersonalTextos.js).
export const MENSAJE_TELEFONO_INVALIDO = 'El teléfono debe tener 10 dígitos y empezar con 809, 829 o 849.';

// --- Diálogo de cancelar (Mi reserva · Detalle) ---

export const TEXTO_DIALOGO_CANCELAR_TITULO = '¿Cancelar esta reserva?';
export const TEXTO_DIALOGO_CANCELAR_CUERPO =
  'La mesa quedará libre para otras personas y esta acción no se puede deshacer. Podrás hacer una nueva reserva cuando quieras.';

// Confirmación (desktop y móvil): se usa el mismo texto en ambos tamaños, no hay
// una variante corta aparte — la diferencia entre Confirmacion.dc.html y
// MovilConfirmacion.dc.html es solo de layout, que resuelve el CSS con media queries.
// Separado en título/cuerpo para que el componente pueda poner el título en negrita.
export const AVISO_SIN_CORREO_TITULO = 'No te enviamos correo.';
export const AVISO_SIN_CORREO_CUERPO =
  'Toma una captura o anota el código; sin él no podremos recuperar tu reserva. Para consultarla necesitas tu teléfono; para cancelarla, este código.';

// --- Mapa de estados (Mi reserva · Detalle) ---
//
// Confirmada y Cancelada usan los colores exactos de project/Detalle.dc.html.
// EnCurso, Completada y NoAsistio no tienen color propio en ningún .dc.html; en
// project/Mensajes.dc.html las tres se agrupan bajo la misma paleta "gris" neutra
// (fila "Reserva EnCurso, Completada o NoAsistio"), así que las tres reutilizan
// ese mismo gris en vez de inventar un color nuevo por estado.
export const ESTADOS_RESERVA = {
  Confirmada: {
    etiqueta: 'Confirmada',
    fondo: '#d9f3e8',
    texto: '#0b5a43',
    punto: '#20a77d',
    puedeCancelar: true,
  },
  EnCurso: {
    etiqueta: 'En curso',
    fondo: '#e9ebf2',
    texto: '#3d485b',
    punto: '#5d687c',
    puedeCancelar: false,
  },
  Completada: {
    etiqueta: 'Completada',
    fondo: '#e9ebf2',
    texto: '#3d485b',
    punto: '#5d687c',
    puedeCancelar: false,
  },
  Cancelada: {
    etiqueta: 'Cancelada',
    fondo: '#ffe3e5',
    texto: '#8a2a33',
    punto: '#d15c65',
    puedeCancelar: false,
  },
  NoAsistio: {
    etiqueta: 'No asististe',
    fondo: '#e9ebf2',
    texto: '#3d485b',
    punto: '#5d687c',
    puedeCancelar: false,
  },
};

// Si el servidor manda un Estado que no está en ESTADOS_RESERVA (por ejemplo,
// uno nuevo agregado después y no reflejado aquí todavía), el componente usa
// este neutro con el texto crudo del servidor en vez de romper la pantalla.
export const ESTADO_DESCONOCIDO = {
  fondo: '#e9ebf2',
  texto: '#3d485b',
  punto: '#5d687c',
  puedeCancelar: false,
};

// --- Zona opcional (GI-4xx) ---
export const ETIQUETA_ZONA = 'Zona';
export const TITULO_SELECTOR_ZONA = '¿Dónde prefieres sentarte?';
export const ETIQUETA_SIN_PREFERENCIA = 'Sin preferencia';
export const AYUDA_SELECTOR_ZONA =
  'Solo mostramos las zonas con mesa libre a esa hora. Si se llena antes de confirmar, te avisamos y eliges de nuevo.';
export const TEXTO_TICKET_SIN_ZONA = 'Te asignaremos una mesa en la zona disponible.';
// Resumen del ticket: la zona elegida, o el aviso de que se asigna en la zona disponible. Nunca el número de mesa.
export const textoZonaTicket = (zonaNombre) =>
  (zonaNombre ? `Zona elegida: ${zonaNombre}. La mesa exacta la asignamos nosotros.` : TEXTO_TICKET_SIN_ZONA);
