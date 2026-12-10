import { soloDigitos, validarTelefonoCliente } from '../camposCliente.js';
import { POLITICAS_POR_DEFECTO, formatearDuracionMinutos, validarPersonasCliente } from '../reservasFormato.js';
import {
  MENSAJE_BUSQUEDA_INCOMPLETA,
  MENSAJE_BUSQUEDA_INVALIDA,
  MENSAJE_TELEFONO_INVALIDO,
  OPCION_SIN_MESA,
  mensajeMaxPersonasPersonal,
  TEXTO_ORIGEN_PRESENCIAL,
  TEXTO_ORIGEN_TELEFONO,
  TEXTO_VISITA_SIN_HORA,
  etiquetaZonaFiltro,
  textoPersonas,
} from './reservasPersonalTextos.js';

// Funciones puras del personal (sin React, sin DOM): se prueban con `node --test`
// (reservasPersonalFormato.test.js) y no se empaquetan salvo que un componente las importe.
// Nada aquí lee ni escribe storage, URL ni consola: el teléfono solo existe como
// argumento y valor de retorno.

const ZONA_SANTO_DOMINGO = 'America/Santo_Domingo';

// Nombres EXACTOS del enum EstadoReserva del backend (ListarReservasRequestValidator
// los acepta sin distinguir mayúsculas y rechaza números y textos con espacios).
export const ESTADOS_FILTRO = ['Confirmada', 'EnCurso', 'Completada', 'Cancelada', 'NoAsistio'];

export const TAMANO_PAGINA = 20;

function partesEnSantoDomingo(fecha) {
  const formato = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_SANTO_DOMINGO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Object.fromEntries(formato.formatToParts(fecha).map((parte) => [parte.type, parte.value]));
}

/** Fecha de hoy en Santo Domingo como "aaaa-mm-dd", sin pasar por new Date(string). */
export function hoyEnSantoDomingo(ahora = new Date()) {
  const { year, month, day } = partesEnSantoDomingo(ahora);
  return `${year}-${month}-${day}`;
}

/** Hora actual en Santo Domingo como "HH:mm" (para «Actualizado a las HH:mm»). */
export function horaActualSantoDomingo(ahora = new Date()) {
  const { hour, minute } = partesEnSantoDomingo(ahora);
  return `${hour}:${minute}`;
}

/** Suma (o resta) días a "aaaa-mm-dd" con aritmética UTC: sin desfases de zona ni de horario. */
export function sumarDias(fechaIso, cantidad) {
  const [anio, mes, dia] = fechaIso.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia + cantidad));
  const mm = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getUTCDate()).padStart(2, '0');
  return `${fecha.getUTCFullYear()}-${mm}-${dd}`;
}

/** true si es exactamente "aaaa-mm-dd" y una fecha real. */
export function esFechaIso(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  return sumarDias(texto, 0) === texto;
}

// La limpieza a dígitos vive en ../camposCliente.js (un solo lugar para las dos pantallas); se reexporta
// porque media docena de funciones de este archivo y de los componentes del personal ya la importan de aquí.
export { soloDigitos };

/**
 * Valida un teléfono con la regla compartida (../camposCliente.js): 10 dígitos, prefijo 809/829/849 y el
 * aviso propio cuando llega con el código de país. Para el campo «Código o teléfono» de la agenda, donde
 * «vacío» no es un campo obligatorio sino otra cosa que buscar, el texto del valor vacío es el del
 * teléfono inválido. Devuelve { valido, digitos, mensaje }; `mensaje` es '' cuando es válido.
 */
export function validarTelefono(texto) {
  return validarTelefonoCliente(texto, { mensajeVacio: MENSAJE_TELEFONO_INVALIDO });
}

// Solo dígitos ASCII (0-9), espacios, guiones y paréntesis, con un "+" opcional al inicio: lo que alguien teclea o
// pega para un código ("1234 5678") o un teléfono ("+1 (809) 555-0199"). Cualquier otra cosa (letras, puntos, dígitos
// de otros alfabetos) es una entrada inválida.
const FORMATO_BUSQUEDA = /^\s*\+?[0-9\s\-()]*$/;

/**
 * GI-401: clasifica lo escrito en el campo único «Código o teléfono». Devuelve `{ tipo, digitos, mensaje }`:
 * - 'vacia': nada escrito.
 * - 'incompleta': 1 a 7 dígitos, o 9 (aún no es código ni teléfono); `mensaje` es una pista neutra, no un error.
 * - 'codigo': exactamente 8 dígitos (con o sin espacios y guiones); `digitos` es el código.
 * - 'telefono': 10 dígitos que empiezan por 809, 829 o 849; `digitos` es el teléfono.
 * - 'invalida': caracteres no permitidos, o 10 o más dígitos que no forman un teléfono válido (11 con "1" inicial
 *   da el aviso del código de país); `mensaje` explica por qué.
 * Función pura y sin efectos: lo escrito no se guarda ni se muestra en ninguna parte.
 */
export function clasificarBusqueda(texto) {
  const crudo = String(texto ?? '');
  if (crudo.trim() === '') return { tipo: 'vacia', digitos: '', mensaje: '' };
  if (!FORMATO_BUSQUEDA.test(crudo)) return { tipo: 'invalida', digitos: '', mensaje: MENSAJE_BUSQUEDA_INVALIDA };

  const digitos = soloDigitos(crudo);
  if (digitos.length === 0) return { tipo: 'vacia', digitos: '', mensaje: '' };
  if (digitos.length === 8) return { tipo: 'codigo', digitos, mensaje: '' };
  if (digitos.length <= 7 || digitos.length === 9) {
    return { tipo: 'incompleta', digitos, mensaje: MENSAJE_BUSQUEDA_INCOMPLETA };
  }

  const telefono = validarTelefono(digitos);
  return telefono.valido
    ? { tipo: 'telefono', digitos: telefono.digitos, mensaje: '' }
    : { tipo: 'invalida', digitos, mensaje: telefono.mensaje };
}

/**
 * ¿Hay una búsqueda por código en curso o con resultado? `resultado` es useAgendaReservas().resultadoCodigo
 * ({ estado: 'idle' | 'cargando' | 'encontrada' | 'noEncontrada' | 'limite' | 'error' }). Mientras está
 * activa, la agenda muestra SOLO ese resultado: la lista del día y su conteo se ocultan.
 */
export function busquedaCodigoActiva(resultado) {
  const estado = resultado?.estado;
  return Boolean(estado) && estado !== 'idle';
}

/** "8095550199" -> "809 555 0199"; cualquier otra cosa se devuelve tal cual. */
export function formatearTelefono(telefono) {
  const digitos = soloDigitos(telefono);
  if (digitos.length !== 10) return String(telefono ?? '');
  return `${digitos.slice(0, 3)} ${digitos.slice(3, 6)} ${digitos.slice(6)}`;
}

const ETIQUETAS_ORIGEN = { Web: 'Web', Telefono: TEXTO_ORIGEN_TELEFONO, Presencial: TEXTO_ORIGEN_PRESENCIAL };

/** Etiqueta del origen para el personal: Telefono -> "Por llamada", Presencial -> "En persona" (el valor guardado no cambia). */
export function etiquetaOrigen(origen) {
  return ETIQUETAS_ORIGEN[origen] ?? String(origen ?? '');
}

/**
 * Parámetros de GET /api/reservas a partir de los filtros aplicados. Con teléfono, la fecha
 * no se manda (el backend la ignora igual). Estado: solo nombres exactos del enum.
 */
export function armarFiltrosAgenda({ fecha, estado, franjaId, telefono, page }) {
  const filtros = { page: page || 1, pageSize: TAMANO_PAGINA };
  const digitos = soloDigitos(telefono);
  if (digitos) filtros.telefono = digitos;
  else if (fecha) filtros.fecha = fecha;
  if (ESTADOS_FILTRO.includes(estado)) filtros.estado = estado;
  if (franjaId) filtros.franjaId = franjaId;
  return filtros;
}

/** Páginas totales (mínimo 1) a partir del total del servidor. */
export function paginasTotales(total, pageSize = TAMANO_PAGINA) {
  return Math.max(1, Math.ceil((total || 0) / pageSize));
}

/** El detalle trae todos los campos de una fila de la lista: se usa para actualizarla sin recargar. */
export function detalleAFila(detalle) {
  return {
    id: detalle.id,
    codigo: detalle.codigo,
    estado: detalle.estado,
    fecha: detalle.fecha,
    franjaId: detalle.franjaId,
    franjaNombre: detalle.franjaNombre,
    franjaHoraInicio: detalle.franjaHoraInicio,
    franjaHoraFin: detalle.franjaHoraFin,
    mesaNumero: detalle.mesaNumero,
    zonaNombre: detalle.zonaNombre,
    personas: detalle.personas,
    personasReales: detalle.personasReales,
    clienteNombre: detalle.clienteNombre,
    clienteTelefono: detalle.clienteTelefono,
    origen: detalle.origen,
  };
}

const TIENE_ZONA = /(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Instante del servidor -> "dd/mm/aaaa HH:mm" en Santo Domingo. El servidor guarda UTC; si el
 * texto llega sin "Z" ni desplazamiento (SQL Server devuelve Kind sin especificar) se toma como UTC.
 */
export function formatearFechaHoraSantoDomingo(instanteIso) {
  if (!instanteIso) return '';
  // Se recortan los decimales a milisegundos: solo 3 dígitos están garantizados en todos los navegadores.
  const base = String(instanteIso).replace(/(\.\d{3})\d+/, '$1');
  const texto = TIENE_ZONA.test(base) ? base : `${base}Z`;
  const fecha = new Date(texto);
  if (Number.isNaN(fecha.getTime())) return '';
  const { year, month, day, hour, minute } = partesEnSantoDomingo(fecha);
  return `${day}/${month}/${year} ${hour}:${minute}`;
}

/** Validación del check-in en el cliente: entero entre 1 y la capacidad de la mesa. */
export function validarPersonasReales(texto, capacidad) {
  const limpio = String(texto ?? '').trim();
  if (!/^\d+$/.test(limpio)) {
    return { valido: false, valor: null, mensaje: 'Escribe un número entero de personas.' };
  }
  const valor = Number(limpio);
  if (valor < 1) return { valido: false, valor, mensaje: 'Debe haber al menos 1 persona.' };
  if (capacidad && valor > capacidad) {
    return { valido: false, valor, mensaje: `La mesa admite como máximo ${capacidad} personas.` };
  }
  return { valido: true, valor, mensaje: '' };
}

export const MAXIMO_MOTIVO = 500;

/** Motivo de cancelación: obligatorio y de 1 a 500 caracteres ya recortado. */
export function validarMotivo(texto) {
  const limpio = String(texto ?? '').trim();
  if (limpio.length === 0) return { valido: false, motivo: '', mensaje: 'El motivo de la cancelación es obligatorio.' };
  if (limpio.length > MAXIMO_MOTIVO) {
    return { valido: false, motivo: limpio, mensaje: `El motivo no puede superar ${MAXIMO_MOTIVO} caracteres.` };
  }
  return { valido: true, motivo: limpio, mensaje: '' };
}

// --- Nueva reserva y modificar (Lote 3, GI-395) ---

/**
 * ÚNICO lugar donde el origen se convierte al número que espera la API (OrigenReserva del backend:
 * Web = 0, Telefono = 1, Presencial = 2; el JSON no acepta nombres). Web no está aquí a propósito:
 * el personal nunca la envía y el servidor la rechazaría.
 */
export const ORIGEN_API = Object.freeze({ Telefono: 1, Presencial: 2 });

/** "Telefono" -> 1, "Presencial" -> 2. Cualquier otro valor (incluido "Web") lanza un error. */
export function origenAApi(origen) {
  if (typeof origen !== 'string' || !Object.hasOwn(ORIGEN_API, origen)) {
    throw new Error('El origen debe ser Telefono o Presencial.');
  }
  return ORIGEN_API[origen];
}

export const PERSONAS_POR_DEFECTO = '2';

// El nombre del cliente se valida con el módulo compartido ../camposCliente.js: la misma regla y el mismo
// mensaje que el flujo público. «Nueva reserva» lo importa de ahí, no de este archivo.

/**
 * Personas: entero de 1 en adelante, sin tope. La usan la consulta de disponibilidad y el check-in, que no
 * dependen del tamaño máximo de grupo; para el formulario de «Nueva reserva» está validarPersonasPersonal.
 */
export function validarPersonas(texto) {
  const limpio = String(texto ?? '').trim();
  if (!/^\d+$/.test(limpio)) return { valido: false, valor: null, mensaje: 'Escribe un número entero de personas.' };
  const valor = Number(limpio);
  if (valor < 1) return { valido: false, valor, mensaje: 'Debe haber al menos 1 persona.' };
  return { valido: true, valor, mensaje: '' };
}

/**
 * Personas de «Nueva reserva» del personal: el mismo helper del flujo público (validarPersonasCliente) con el
 * tope configurado (`maxPersonas` de los parámetros operativos), para avisar ANTES de enviar y no después con
 * el 400 del servidor. El mensaje del tope es el del personal, no el del cliente (que invita a llamar al
 * restaurante). El tope efectivo del servidor puede ser menor si ninguna mesa activa alcanza: eso solo lo
 * sabe el servidor y su error se muestra tal cual.
 */
export function validarPersonasPersonal(texto, maxPersonas = POLITICAS_POR_DEFECTO.maxPersonas) {
  const resultado = validarPersonasCliente(texto, maxPersonas);
  if (resultado.valido) return { valido: true, valor: resultado.valor, mensaje: '' };
  const mensajes = {
    formato: 'Escribe un número entero de personas.',
    minimo: 'Debe haber al menos 1 persona.',
    maximo: mensajeMaxPersonasPersonal(maxPersonas),
  };
  return { valido: false, valor: resultado.valor, mensaje: mensajes[resultado.error] };
}

/**
 * Ventana de reservas: desde hoy hasta hoy + la antelación máxima configurada (el servidor tiene la última
 * palabra). `dias` sale de GET /api/configuracion/reservas/parametros (useParametrosOperativos); sin él se usa
 * el valor por defecto de POLITICAS_POR_DEFECTO.
 */
export function rangoFechasReserva(hoy, dias = POLITICAS_POR_DEFECTO.antelacionMaximaDias) {
  return { min: hoy, max: sumarDias(hoy, dias) };
}

export function fechaEnRango(fecha, hoy, dias = POLITICAS_POR_DEFECTO.antelacionMaximaDias) {
  const { min, max } = rangoFechasReserva(hoy, dias);
  return esFechaIso(fecha) && fecha >= min && fecha <= max;
}

/**
 * Franjas activas con su disponibilidad: `disponible` es true/false si hay lista de disponibles, o
 * null si no se pudo confirmar (por ejemplo, un 429). Con null la franja sigue siendo elegible.
 * `zonasDisponibles` viaja igual que en el flujo público (GET .../disponibilidad-personal ya la manda
 * por franja): solo las zonas con mesa libre de capacidad suficiente en esa franja; [] si no se pudo
 * confirmar la disponibilidad o la franja no aparece en la lista.
 */
export function franjasConEstado(franjas, disponibles) {
  const activas = (franjas ?? []).filter((franja) => franja.activa);
  if (!Array.isArray(disponibles)) {
    return activas.map((franja) => ({ ...franja, disponible: null, zonasDisponibles: [] }));
  }
  const porId = new Map(disponibles.map((franja) => [franja.id, franja]));
  return activas.map((franja) => {
    const encontrada = porId.get(franja.id);
    return { ...franja, disponible: Boolean(encontrada), zonasDisponibles: encontrada?.zonasDisponibles ?? [] };
  });
}

/**
 * Mesas que se pueden ofrecer al modificar, a partir del mapa de ocupación: las Libres con capacidad
 * suficiente, más la mesa actual de esta reserva (Reservada con su reservaId) si también alcanza.
 */
export function mesasSeleccionables(mapa, personas, reservaId = null) {
  const resultado = [];
  for (const zona of mapa?.zonas ?? []) {
    for (const mesa of zona.mesas ?? []) {
      if (mesa.capacidad < personas) continue;
      const libre = mesa.estado === 'Libre';
      const actual = reservaId !== null && mesa.reservaId === reservaId && mesa.estado === 'Reservada';
      if (libre || actual) {
        resultado.push({
          mesaId: mesa.mesaId, numero: mesa.numero, capacidad: mesa.capacidad, zonaNombre: zona.nombre, actual,
        });
      }
    }
  }
  return resultado.sort((a, b) => a.zonaNombre.localeCompare(b.zonaNombre, 'es') || a.numero - b.numero);
}

/**
 * Filas antes/después para confirmar una modificación. La mesa solo "cambia" si el usuario eligió
 * una distinta de la actual; en automático el servidor decide y la fila lo dice con su texto.
 */
export function resumenCambios(antes, despues) {
  return [
    { clave: 'fecha', etiqueta: 'Fecha', antes: antes.fechaTexto, despues: despues.fechaTexto, cambia: antes.fecha !== despues.fecha },
    { clave: 'franja', etiqueta: 'Franja', antes: antes.franjaTexto, despues: despues.franjaTexto, cambia: antes.franjaId !== despues.franjaId },
    {
      clave: 'personas', etiqueta: 'Personas', antes: String(antes.personas), despues: String(despues.personas),
      cambia: Number(antes.personas) !== Number(despues.personas),
    },
    {
      clave: 'mesa', etiqueta: 'Mesa', antes: antes.mesaTexto, despues: despues.mesaTexto,
      cambia: Boolean(despues.mesaId) && despues.mesaId !== antes.mesaId,
    },
  ];
}

export function hayCambios(filas) {
  return filas.some((fila) => fila.cambia);
}

/** Cuerpo del PUT /api/reservas/{id}: mesaId vacío viaja como null (el servidor conserva o reasigna). */
export function armarModificacion({ fecha, franjaId, personas, mesaId }) {
  return { fecha, franjaHorariaId: franjaId, personas: Number(personas), mesaId: mesaId || null };
}

/**
 * Cuerpo del POST /api/reservas del personal. El origen sale de ORIGEN_API (número, nunca Web) y el
 * teléfono viaja solo con dígitos, en el cuerpo y nunca en la URL. `zonaId` es la misma zona preferida
 * opcional que usa el canal web (null = sin preferencia): el backend la trata igual en los dos canales.
 */
export function armarCuerpoCrearReserva({ nombre, telefono, fecha, franjaHorariaId, personas, origen, zonaId = null }) {
  return {
    nombre: String(nombre ?? '').trim(),
    telefono: soloDigitos(telefono),
    fecha,
    franjaHorariaId,
    personas: Number(personas),
    origen: origenAApi(origen),
    zonaId: zonaId || null,
  };
}

/** true si el formulario de nueva reserva tiene algo escrito o elegido distinto de sus valores iniciales. */
export function esBorradorCrear(formulario, hoy, cliente = null) {
  return Boolean(
    formulario.origen
    || formulario.nombre.trim()
    || soloDigitos(formulario.telefono)
    || formulario.franjaId
    || formulario.personas !== PERSONAS_POR_DEFECTO
    || formulario.fecha !== hoy
    || cliente,
  );
}

// --- Mapa de mesas y visitas sin reserva (Lote 4, GI-396) ---
// "Hoy", "franja actual" y "ya empezó" se calculan SIEMPRE en America/Santo_Domingo con Intl
// (partesEnSantoDomingo), nunca con la zona del navegador. El servidor decide en cada caso.

/** Fecha y hora actuales en Santo Domingo: { hoy: 'aaaa-mm-dd', hora: 'HH:mm' }. */
export function contextoSantoDomingo(ahora = new Date()) {
  return { hoy: hoyEnSantoDomingo(ahora), hora: horaActualSantoDomingo(ahora) };
}

/** "HH:mm" o "HH:mm:ss" -> minutos desde las 00:00. */
export function minutosDeHora(hora) {
  const [horas, minutos] = String(hora ?? '').split(':').map(Number);
  return (horas || 0) * 60 + (minutos || 0);
}

/**
 * Estado de una franja respecto a una hora ("HH:mm"): 'enCurso' (inicio <= hora < fin),
 * 'terminada' (hora >= fin) o 'noEmpezo' (hora < inicio).
 */
export function estadoFranja(franja, hora) {
  const ahora = minutosDeHora(hora);
  if (ahora < minutosDeHora(franja.horaInicio)) return 'noEmpezo';
  if (ahora >= minutosDeHora(franja.horaFin)) return 'terminada';
  return 'enCurso';
}

/**
 * GI-403: true si la franja de HOY solo la puede reservar el personal: ya empezó o empieza en menos de la
 * antelación mínima (el cliente web ya no puede) y todavía no terminó. Informativa; el servidor decide.
 * `fecha` y `hoy` son "aaaa-mm-dd", `hora` es "HH:mm" en Santo Domingo. `antelacionMinimaMinutos` sale de
 * GET /api/configuracion/reservas/parametros (useParametrosOperativos); sin él se usa el valor por defecto.
 */
export function esFranjaSoloPersonal({
  fecha, hoy, hora, franja, antelacionMinimaMinutos = POLITICAS_POR_DEFECTO.antelacionMinimaMinutos,
}) {
  if (!franja || fecha !== hoy) return false;
  if (estadoFranja(franja, hora) === 'terminada') return false;
  return minutosDeHora(franja.horaInicio) < minutosDeHora(hora) + antelacionMinimaMinutos;
}

function activasPorInicio(franjas) {
  return (franjas ?? [])
    .filter((franja) => franja.activa)
    .sort((a, b) => minutosDeHora(a.horaInicio) - minutosDeHora(b.horaInicio));
}

/**
 * Franja que el mapa muestra al abrirse. Si la fecha es hoy: la activa que contiene la hora actual;
 * si no hay una en curso, la próxima que empieza hoy; si ya pasaron todas, la última del día.
 * Si la fecha es otra: la primera franja activa. Nunca elige una inactiva. Sin activas, null.
 */
export function franjaPorDefecto(franjas, { fecha, hoy, hora }) {
  const activas = activasPorInicio(franjas);
  if (activas.length === 0) return null;
  if (fecha !== hoy) return activas[0];
  const enCurso = activas.find((franja) => estadoFranja(franja, hora) === 'enCurso');
  if (enCurso) return enCurso;
  const proxima = activas.find((franja) => estadoFranja(franja, hora) === 'noEmpezo');
  if (proxima) return proxima;
  return activas[activas.length - 1];
}

/** Hora de inicio ("HH:mm:ss") de la primera franja activa, o null. */
export function inicioPrimeraFranja(franjas) {
  return activasPorInicio(franjas)[0]?.horaInicio ?? null;
}

/**
 * Franjas activas con su estado hoy para registrar una visita. El servidor solo acepta la MÁS RECIENTE de las
 * activas que ya empezaron (la actual o, entre franjas, la última que empezó): es la única `elegible`. Las demás
 * salen deshabilitadas, con su estado ('terminada' o 'noEmpezo') como motivo.
 */
export function franjasParaVisita(franjas, hora) {
  const conEstado = activasPorInicio(franjas).map((franja) => ({ ...franja, estado: estadoFranja(franja, hora) }));
  const masReciente = [...conEstado].reverse().find((franja) => franja.estado !== 'noEmpezo');
  return conEstado.map((franja) => ({ ...franja, elegible: franja === masReciente }));
}

/**
 * ¿Está abierto el restaurante AHORA? Solo informativa (el servidor decide y su 409 se muestra tal cual). Espejo de
 * la regla del servidor para registrar visitas: el día de la semana debe estar abierto, la fecha de hoy no debe ser
 * un día cerrado y la hora debe estar entre la apertura (inclusive) y el cierre (exclusivo).
 * `horarios` es GET /api/configuracion/reservas/horario ([{ diaSemana, abierto, horaApertura, horaCierre }]),
 * `diasCerrados` es GET .../dias-cerrados ([{ fecha }]), `hoy` es "aaaa-mm-dd" y `hora` "HH:mm" (Santo Domingo).
 * Devuelve { estado: 'abierto' | 'cerradoHoy' | 'cerradoAhora', apertura, cierre } con las horas como "HH:mm".
 */
export function estadoRestauranteAhora({ horarios, diasCerrados, hoy, hora }) {
  const diaSemana = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  const horario = (horarios ?? []).find((fila) => fila.diaSemana === diaSemana);
  const cerradaLaFecha = (diasCerrados ?? []).some((dia) => String(dia.fecha).slice(0, 10) === hoy);
  if (!horario || !horario.abierto || cerradaLaFecha) return { estado: 'cerradoHoy', apertura: null, cierre: null };
  const apertura = String(horario.horaApertura).slice(0, 5);
  const cierre = String(horario.horaCierre).slice(0, 5);
  const ahora = minutosDeHora(hora);
  const abierto = ahora >= minutosDeHora(apertura) && ahora < minutosDeHora(cierre);
  return { estado: abierto ? 'abierto' : 'cerradoAhora', apertura, cierre };
}

/**
 * Qué muestra el formulario de visita según la carga de las franjas y cuántas franjas hay para elegir (GI-402):
 * 'listas' si hay alguna (aunque una recarga siga en curso o haya fallado: se usan las que ya llegaron),
 * 'cargando' o 'error' si aún no hay ninguna y la carga está en curso o falló, y 'vacias' solo cuando las franjas
 * llegaron de verdad sin ninguna activa. `estado` es el de useFranjas: 'cargando' | 'listo' | 'error' (sin valor = 'listo').
 */
export function estadoFranjasVisita(estado, cantidadFranjas) {
  if (cantidadFranjas > 0) return 'listas';
  if (estado === 'cargando') return 'cargando';
  if (estado === 'error') return 'error';
  return 'vacias';
}

/**
 * Qué muestra el formulario de visita, en orden de prioridad: 'cargando', 'error' o 'vacias' (lo que diga
 * estadoFranjasVisita), 'cerrado' (SOLO el aviso de restaurante cerrado: con el restaurante cerrado no se
 * registra ninguna visita, así que el formulario no se dibuja debajo), 'sinFranjaEmpezada' o 'formulario'.
 * `restauranteCerrado` sale de estadoRestauranteAhora (null = horario sin cargar, no bloquea nada) y
 * `hayFranjaVigente` es que exista la franja que el servidor acepta (franjaDefectoVisita).
 */
export function vistaFormularioVisita({ franjasEstado, cantidadFranjas, restauranteCerrado, hayFranjaVigente }) {
  const franjas = estadoFranjasVisita(franjasEstado, cantidadFranjas);
  if (franjas !== 'listas') return franjas;
  if (restauranteCerrado) return 'cerrado';
  if (!hayFranjaVigente) return 'sinFranjaEmpezada';
  return 'formulario';
}

/** Franja preseleccionada para una visita: la actual o, si no hay, la última ya empezada. */
export function franjaDefectoVisita(franjasConEstado) {
  const elegibles = franjasConEstado.filter((franja) => franja.elegible);
  return elegibles.find((franja) => franja.estado === 'enCurso') ?? elegibles[elegibles.length - 1] ?? null;
}

/**
 * ¿Se ofrecen los botones «Registrar visita» del mapa? Es hoy, el restaurante no está cerrado y existe alguna franja
 * activa que ya empezó (la actual o, entre franjas, la última que empezó: es la que el servidor acepta y la que usa
 * el formulario). NO depende de la franja que el mapa tenga seleccionada: entre franjas el mapa suele mostrar la
 * próxima (que no ha empezado) y aun así se puede registrar la visita en la anterior. `restaurante` es
 * useRestauranteAbierto().restaurante (null si el horario no llegó: no se bloquea, decide el servidor).
 */
export function puedeRegistrarVisita({ fecha, hoy, franjas, hora, restaurante = null }) {
  if (fecha !== hoy) return false;
  if (restaurante && restaurante.estado !== 'abierto') return false;
  return franjasParaVisita(franjas, hora).some((franja) => franja.elegible);
}

/**
 * GI-404: «Marcar No asistió» solo se ofrece en una reserva Confirmada cuya franja ya empezó (fecha
 * anterior a hoy, o hoy con hora >= inicio de la franja). Antes del inicio corresponde cancelar. `fecha` y
 * `hoy` son "aaaa-mm-dd" y `hora` es "HH:mm", los tres en Santo Domingo (contextoSantoDomingo / useAhora),
 * nunca con la zona del navegador. Informativa: el servidor decide y su 409 se muestra tal cual.
 */
export function puedeMarcarNoAsistio({ estado, fecha, hoy, hora, franjaHoraInicio }) {
  if (estado !== 'Confirmada' || !esFechaIso(fecha) || !franjaHoraInicio) return false;
  if (fecha < hoy) return true;
  return fecha === hoy && minutosDeHora(hora) >= minutosDeHora(franjaHoraInicio);
}

export const MAXIMO_PERSONAS_SIN_MESA = 50;

/** Personas de una visita: entero ≥ 1; sin mesa hasta 50 y con mesa hasta su capacidad. */
export function validarPersonasVisita(texto, capacidadMesa = null) {
  const limpio = String(texto ?? '').trim();
  if (!/^\d+$/.test(limpio)) return { valido: false, valor: null, mensaje: 'Escribe un número entero de personas.' };
  const valor = Number(limpio);
  if (valor < 1) return { valido: false, valor, mensaje: 'Debe haber al menos 1 persona.' };
  if (capacidadMesa) {
    if (valor > capacidadMesa) return { valido: false, valor, mensaje: `La mesa admite como máximo ${capacidadMesa} personas.` };
  } else if (valor > MAXIMO_PERSONAS_SIN_MESA) {
    return { valido: false, valor, mensaje: `Sin mesa, el máximo es ${MAXIMO_PERSONAS_SIN_MESA} personas.` };
  }
  return { valido: true, valor, mensaje: '' };
}

/** Cuerpo del POST /api/visitas: sin teléfono ni datos personales; mesa vacía viaja como null. */
export function armarCuerpoVisita({ franjaId, mesaId, personas }) {
  return { franjaHorariaId: franjaId, mesaId: mesaId || null, personas: Number(personas) };
}

/**
 * Mesas que se pueden usar para registrar una visita sin reserva (decisión del líder: la mesa es
 * obligatoria y una mesa admite un solo grupo por franja, GI-166): libres (lo que ya implica mesa y zona
 * activas, ver OcupacionService), sin otra visita en esa fecha y franja, y con capacidad suficiente para
 * las personas indicadas. Ordenadas por capacidad de menor a mayor (la más ajustada primero). A diferencia
 * de mesasSeleccionables (que sirve a «Modificar reserva» y sí ofrece mesas con visita), esta función es
 * específica de Visitas.
 */
export function mesasParaVisita(mapa, personas) {
  const resultado = [];
  for (const zona of mapa?.zonas ?? []) {
    for (const mesa of zona.mesas ?? []) {
      if (mesa.estado !== 'Libre' || mesa.tieneVisita || mesa.capacidad < personas) continue;
      resultado.push({ mesaId: mesa.mesaId, numero: mesa.numero, capacidad: mesa.capacidad, zonaNombre: zona.nombre });
    }
  }
  return resultado.sort((a, b) => a.capacidad - b.capacidad || a.numero - b.numero);
}

/** Última franja activa que ya empezó, con el restaurante todavía abierto: ya no se rotula «Ya terminó». */
export function textoUltimaFranja(horaCierre) {
  return horaCierre ? `Última franja (el restaurante cierra a las ${horaCierre})` : 'Última franja';
}

/** «No hay mesas libres para N personas en esta franja»: la lista de mesas de la visita quedó vacía. */
export function textoSinMesasVisita(personas) {
  return `No hay mesas libres para ${textoPersonas(personas)} en esta franja`;
}

/**
 * Motivo específico por el que una mesa preseleccionada (desde el mapa, o porque cambiaron las personas)
 * ya no se puede usar para una visita: busca la mesa en el mapa actual y distingue si ya tiene otra visita,
 * si ya no alcanza para el grupo, o si ya no está libre. Null si la mesa sí sigue siendo válida (no
 * debería llamarse en ese caso) o si ya no aparece en el mapa (zona o mesa desactivada entretanto).
 */
export function motivoMesaNoDisponibleVisita(mapa, mesaId, personas) {
  const mesa = (mapa?.zonas ?? []).flatMap((zona) => zona.mesas ?? []).find((m) => m.mesaId === mesaId);
  if (!mesa) return 'La mesa que elegiste ya no está disponible.';
  if (mesa.tieneVisita) return `La mesa ${mesa.numero} ya tiene una visita en esta franja.`;
  if (mesa.capacidad < personas) return `La mesa ${mesa.numero} no alcanza para ${textoPersonas(personas)}.`;
  if (mesa.estado !== 'Libre') return `La mesa ${mesa.numero} ya no está libre en esta franja.`;
  return null;
}

/**
 * GI-402: resumen de las visitas sin reserva del día, con singular y plural: «1 visita · 1 persona»,
 * «3 visitas · 11 personas». Los totales vienen del servidor y cuentan todo el día.
 */
export function textoResumenVisitas(totalVisitas, totalPersonas) {
  return `${totalVisitas} ${totalVisitas === 1 ? 'visita' : 'visitas'} · ${textoPersonas(totalPersonas)}`;
}

/** GI-402: aviso cuando el servidor recortó la lista (tope de 200): «Se muestran las 200 más recientes de 215 visitas.» */
export function textoVisitasTruncadas(mostradas, total) {
  return `Se muestran las ${mostradas} más recientes de ${total} visitas.`;
}

/**
 * GI-402: una línea por visita, «14:05 · 4 personas · Almuerzo · Mesa 7». La hora llega como "HH:mm:ss" y puede ser
 * null (visita sin registro de hora): entonces dice «sin hora». Sin mesa dice «Sin mesa». Sin datos personales.
 */
export function descripcionVisita({ horaRegistro, personas, franjaNombre, mesaNumero }) {
  const hora = horaRegistro ? String(horaRegistro).slice(0, 5) : TEXTO_VISITA_SIN_HORA;
  const mesa = mesaNumero != null ? `Mesa ${mesaNumero}` : OPCION_SIN_MESA;
  return `${hora} · ${textoPersonas(personas)} · ${franjaNombre} · ${mesa}`;
}

/** Conteo de estados de las mesas de una zona. */
export function resumenPorZona(zona) {
  const resumen = { libres: 0, reservadas: 0, ocupadas: 0, inactivas: 0, total: 0 };
  for (const mesa of zona.mesas ?? []) {
    resumen.total += 1;
    if (mesa.estado === 'Libre') resumen.libres += 1;
    else if (mesa.estado === 'Reservada') resumen.reservadas += 1;
    else if (mesa.estado === 'Ocupada') resumen.ocupadas += 1;
    else resumen.inactivas += 1;
  }
  return resumen;
}

/** Zonas del mapa ordenadas por nombre (y mesas por número) con su resumen: lista para dibujar. */
export function agruparMesasPorZona(mapa) {
  return [...(mapa?.zonas ?? [])]
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    .map((zona) => {
      const mesas = [...(zona.mesas ?? [])].sort((a, b) => a.numero - b.numero);
      return { ...zona, mesas, resumen: resumenPorZona({ mesas }) };
    });
}

/** Suma de los resúmenes de todas las zonas (sirve para contrastar con el resumen del servidor). */
export function resumenGlobal(zonas) {
  return zonas.reduce(
    (total, zona) => {
      const r = resumenPorZona(zona);
      return {
        libres: total.libres + r.libres,
        reservadas: total.reservadas + r.reservadas,
        ocupadas: total.ocupadas + r.ocupadas,
        inactivas: total.inactivas + r.inactivas,
      };
    },
    { libres: 0, reservadas: 0, ocupadas: 0, inactivas: 0 },
  );
}

/** Mesa inactiva (ella o su zona) que todavía tiene una reserva vigente: conflicto a mostrar. */
export function esConflictoMesaInactiva(mesa) {
  return mesa.estado === 'Inactiva' && Boolean(mesa.reservaId);
}

/**
 * Acción de una mesa del mapa: 'abrirReserva' si tiene reserva (Reservada, Ocupada o Inactiva con
 * reserva), 'registrarVisita' si está Libre y se pueden registrar visitas, o null (solo informativa).
 */
export function accionMesa(mesa, { puedeVisita }) {
  if (mesa.reservaId && ['Reservada', 'Ocupada', 'Inactiva'].includes(mesa.estado)) return 'abrirReserva';
  if (mesa.estado === 'Libre' && puedeVisita) return 'registrarVisita';
  return null;
}

const ESTADO_RESERVA_DE_MESA = { Reservada: 'Confirmada', Ocupada: 'EnCurso' };

/**
 * Fila parcial para abrir PanelDetalleReserva desde una mesa: solo con lo que trae el mapa. Faltan
 * el código, el teléfono y el origen (el panel los completa al cargar el detalle) y, en una mesa
 * inactiva, el estado exacto.
 */
export function filaDesdeMesa(mapa, zona, mesa) {
  return {
    id: mesa.reservaId,
    codigo: '',
    estado: ESTADO_RESERVA_DE_MESA[mesa.estado] ?? '',
    fecha: mapa.fecha,
    franjaId: mapa.franjaId,
    franjaNombre: mapa.franjaNombre,
    franjaHoraInicio: mapa.horaInicio,
    franjaHoraFin: mapa.horaFin,
    mesaNumero: mesa.numero,
    zonaNombre: zona.nombre,
    personas: mesa.personas,
    personasReales: mesa.personasReales ?? null,
    clienteNombre: mesa.clienteNombre ?? '',
    clienteTelefono: '',
    origen: '',
  };
}

// --- Administración de zonas, mesas y franjas (Lote 5, GI-397) ---
// En el cliente solo se repiten las reglas de los validadores del backend (con sus mismos textos).
// Lo que no se puede conocer aquí (nombre o número repetido, solapamiento, reservas futuras) lo
// decide el servidor y su 409 se muestra tal cual.

export const MAXIMO_NOMBRE_ZONA = 40;
export const MAXIMO_NOMBRE_FRANJA = 30;
export const MINIMO_NOMBRE_SALON = 2;
export const CAPACIDAD_MAXIMA_MESA = 50;
export const TAMANO_PAGINA_SALON = 20;
export const TAMANO_LISTA_SELECTORES = 100;

// Nombre de una zona o de una franja: letras Unicode (con sus marcas), números, espacios y guion, con al
// menos una letra. Sin espacios al inicio o al final ni espacios dobles. Misma idea que el nombre del
// cliente (../camposCliente.js), con su propio juego de caracteres y sus propios límites.
const NO_PERMITIDO_SALON = /[^\p{L}\p{M}\p{Nd} -]/gu;
const FORMATO_NOMBRE_SALON = /^[\p{L}\p{M}\p{Nd}]+(?:[ -][\p{L}\p{M}\p{Nd}]+)*$/u;
const TIENE_LETRA = /\p{L}/u;

/**
 * Lo que se deja escribir en el nombre de una zona o una franja: descarta los caracteres no permitidos,
 * nunca deja dos espacios seguidos ni un espacio al inicio y corta en `maximo`.
 */
export function limpiarNombreSalon(texto, maximo) {
  return String(texto ?? '')
    .replace(NO_PERMITIDO_SALON, '')
    .replace(/ {2,}/g, ' ')
    .replace(/^ +/, '')
    .slice(0, maximo);
}

function validarTextoNombre(texto, { vacio, maximo, largo, corto, formato }) {
  const limpio = String(texto ?? '').trim();
  if (!limpio) return { valido: false, valor: '', mensaje: vacio };
  if (limpio.length > maximo) return { valido: false, valor: limpio, mensaje: largo };
  if (!FORMATO_NOMBRE_SALON.test(limpio) || !TIENE_LETRA.test(limpio)) {
    return { valido: false, valor: limpio, mensaje: formato };
  }
  if (limpio.length < MINIMO_NOMBRE_SALON) return { valido: false, valor: limpio, mensaje: corto };
  return { valido: true, valor: limpio, mensaje: '' };
}

export function validarNombreZona(texto) {
  return validarTextoNombre(texto, {
    vacio: 'El nombre de la zona es obligatorio.',
    maximo: MAXIMO_NOMBRE_ZONA,
    largo: `El nombre de la zona no puede superar los ${MAXIMO_NOMBRE_ZONA} caracteres.`,
    corto: `El nombre de la zona debe tener al menos ${MINIMO_NOMBRE_SALON} caracteres.`,
    formato: 'El nombre de la zona solo puede tener letras, números, espacios y guion, con al menos una letra.',
  });
}

export function validarNombreFranja(texto) {
  return validarTextoNombre(texto, {
    vacio: 'El nombre de la franja es obligatorio.',
    maximo: MAXIMO_NOMBRE_FRANJA,
    largo: `El nombre de la franja no puede superar los ${MAXIMO_NOMBRE_FRANJA} caracteres.`,
    corto: `El nombre de la franja debe tener al menos ${MINIMO_NOMBRE_SALON} caracteres.`,
    formato: 'El nombre de la franja solo puede tener letras, números, espacios y guion, con al menos una letra.',
  });
}

/** Número de mesa: entero de 1 en adelante (la unicidad global la valida el servidor). */
export function validarNumeroMesa(texto) {
  const limpio = String(texto ?? '').trim();
  const mensaje = 'El número de la mesa debe ser 1 o mayor.';
  if (limpio === '') return { valido: false, valor: null, mensaje };
  if (!/^-?\d+$/.test(limpio)) return { valido: false, valor: null, mensaje: 'Escribe un número entero.' };
  const valor = Number(limpio);
  return valor >= 1 ? { valido: true, valor, mensaje: '' } : { valido: false, valor, mensaje };
}

/** Capacidad de una mesa: entero de 1 a 50. */
export function validarCapacidadMesa(texto) {
  const limpio = String(texto ?? '').trim();
  const mensaje = `La capacidad debe estar entre 1 y ${CAPACIDAD_MAXIMA_MESA} personas.`;
  if (limpio === '') return { valido: false, valor: null, mensaje };
  if (!/^-?\d+$/.test(limpio)) return { valido: false, valor: null, mensaje: 'Escribe un número entero.' };
  const valor = Number(limpio);
  return valor >= 1 && valor <= CAPACIDAD_MAXIMA_MESA
    ? { valido: true, valor, mensaje: '' }
    : { valido: false, valor, mensaje };
}

export function validarZonaMesa(zonaId) {
  return zonaId ? { valido: true, mensaje: '' } : { valido: false, mensaje: 'Selecciona la zona de la mesa.' };
}

/**
 * "9:05", "09:05" o "09:05:00" -> "09:05:00" (el formato que devuelve y espera la API); si no es una
 * hora válida, cadena vacía. `<input type="time">` entrega "HH:mm", sin segundos.
 */
export function normalizarHora(valor) {
  const partes = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/.exec(String(valor ?? '').trim());
  if (!partes) return '';
  const horas = Number(partes[1]);
  const minutos = Number(partes[2]);
  const segundos = Number(partes[3] ?? 0);
  if (horas > 23 || minutos > 59 || segundos > 59) return '';
  const dos = (numero) => String(numero).padStart(2, '0');
  return `${dos(horas)}:${dos(minutos)}:${dos(segundos)}`;
}

/** Horario de una franja: ambas horas válidas y fin posterior al inicio (mismo texto que el backend). */
export function validarHorarioFranja(inicio, fin) {
  const horaInicio = normalizarHora(inicio);
  const horaFin = normalizarHora(fin);
  const errores = { inicio: '', fin: '' };
  if (!horaInicio) errores.inicio = 'Indica la hora de inicio.';
  if (!horaFin) errores.fin = 'Indica la hora de fin.';
  else if (horaInicio && horaFin <= horaInicio) errores.fin = 'La hora de fin debe ser posterior a la hora de inicio.';
  return { valido: !errores.inicio && !errores.fin, inicio: horaInicio, fin: horaFin, errores };
}

export function armarCuerpoZona({ nombre }) {
  return { nombre: String(nombre ?? '').trim() };
}

export function armarCuerpoMesa({ numero, capacidad, zonaId }) {
  return { numero: Number(numero), capacidad: Number(capacidad), zonaId };
}

/** Las horas viajan normalizadas a "HH:mm:ss". */
export function armarCuerpoFranja({ nombre, horaInicio, horaFin }) {
  return { nombre: String(nombre ?? '').trim(), horaInicio: normalizarHora(horaInicio), horaFin: normalizarHora(horaFin) };
}

/** Filtro de estado de las listas -> parámetro `activa` (undefined = todas). */
export function activaDeFiltro(filtro) {
  if (filtro === 'activas') return true;
  if (filtro === 'inactivas') return false;
  return undefined;
}

/**
 * Zonas para mostrar: las activas primero y las inactivas al final, cada grupo por nombre. El estado nunca
 * se comunica solo con el orden ni con el color: quien las dibuja añade además la palabra «inactiva».
 */
export function ordenarZonasPorEstado(zonas) {
  return [...(zonas ?? [])].sort(
    (a, b) => Number(Boolean(b.activa)) - Number(Boolean(a.activa))
      || String(a.nombre ?? '').localeCompare(String(b.nombre ?? ''), 'es'),
  );
}

/**
 * Filtra una lista de zonas YA cargada (useZonasSalon o el mapa de ocupación) con el valor de
 * FiltroEstadoSalon: 'todas' | 'activas' | 'inactivas'. Siempre devuelve las activas primero y las
 * inactivas al final.
 */
export function filtrarZonasPorEstado(zonas, filtro = 'todas') {
  const activa = activaDeFiltro(filtro);
  const lista = activa === undefined
    ? (zonas ?? [])
    : (zonas ?? []).filter((zona) => Boolean(zona.activa) === activa);
  return ordenarZonasPorEstado(lista);
}

/**
 * Opciones del selector de zona de un FILTRO (por ejemplo el filtro «Zona» de la pestaña Mesas): las
 * inactivas SÍ se pueden elegir — sirven para ver las mesas de una zona ya inactiva —, van al final y
 * llevan «(inactiva)» en el texto.
 */
export function opcionesFiltroZona(zonas, filtro = 'todas') {
  return filtrarZonasPorEstado(zonas, filtro).map((zona) => ({
    id: zona.id,
    nombre: zona.nombre,
    activa: Boolean(zona.activa),
    etiqueta: etiquetaZonaFiltro(zona),
  }));
}

/**
 * Zonas que se ofrecen al ASIGNAR la zona de una mesa: todas, con las activas primero y las inactivas al
 * final y `deshabilitada` (a una mesa no se le asigna una zona inactiva). Al editar una mesa cuya zona ya
 * está inactiva, esa zona sigue en la lista marcada como `actual`: es el valor guardado y no se pierde ni
 * se fuerza a cambiarlo, aunque tampoco se pueda volver a elegir.
 */
export function zonasParaMesa(zonas, zonaActualId = '') {
  return ordenarZonasPorEstado(zonas).map((zona) => ({
    ...zona,
    actual: zona.id === zonaActualId,
    deshabilitada: !zona.activa,
  }));
}

/** Una mesa activa cuya zona está inactiva (no se ofrece mientras la zona siga inactiva). */
export function mesaConZonaInactiva(mesa, zonas) {
  return Boolean(mesa.activa) && (zonas ?? []).find((zona) => zona.id === mesa.zonaId)?.activa === false;
}

/** true si la página pedida no trajo todos los elementos (total mayor que lo recibido). */
export function listaIncompleta(pagina) {
  return (pagina?.total ?? 0) > (pagina?.items?.length ?? 0);
}

/**
 * Mesas de una zona a partir de GET /api/mesas?zonaId=...: el total, y cuántas están activas solo
 * si la página trajo todas (si no, null: no se inventa un dato que no se conoce).
 */
export function contarMesasZona(pagina) {
  const total = pagina?.total ?? 0;
  const items = pagina?.items ?? [];
  return { total, activas: items.length === total ? items.filter((mesa) => mesa.activa).length : null };
}

export function textoImpactoZona({ total, activas }) {
  if (total === 0) return 'Esta zona no tiene mesas.';
  const mesas = `${total} ${total === 1 ? 'mesa' : 'mesas'}`;
  if (activas === null || activas === undefined) return `Esta zona tiene ${mesas}.`;
  return `Esta zona tiene ${mesas} (${activas} ${activas === 1 ? 'activa' : 'activas'}).`;
}

/** true si el mensaje del servidor es el 409 que pide reasignar reservas antes. */
export function esConflictoReasignar(mensaje) {
  return /Reasígnalas antes/.test(String(mensaje ?? ''));
}

/** Reemplaza por id el elemento actualizado dentro de una lista (sin recargarla). */
export function reemplazarPorId(items, actualizado) {
  return items.map((item) => (item.id === actualizado.id ? actualizado : item));
}

// --- Configuración de reservas (GI-226, Lote 6) ---

/**
 * Orden en que se muestran los días del horario: de lunes a domingo. Los valores son el `DayOfWeek` de .NET que
 * usa el backend (0 = domingo, 1 = lunes … 6 = sábado), no el orden de la pantalla.
 */
export const DIAS_HORARIO_ORDEN = Object.freeze([1, 2, 3, 4, 5, 6, 0]);

/** Nombre en español de cada día, por su `DayOfWeek` de .NET. */
export const NOMBRES_DIA = Object.freeze({
  0: 'Domingo', 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes', 6: 'Sábado',
});

/**
 * Las políticas numéricas editables, en el orden en que se muestran. `unidad` se ve junto al campo; `minimo` y
 * `maximo` espejan los rangos del servidor (ActualizarParametrosRequestValidator) solo para dar feedback antes de
 * enviar. El teléfono de contacto NO está aquí: es texto y se trata aparte (telefonoContactoAFormulario /
 * telefonoContactoAApi), porque todo lo de esta lista pasa por Number() y por la validación de enteros.
 */
export const CAMPOS_POLITICAS = Object.freeze([
  { clave: 'antelacionMinimaMinutos', unidad: 'minutos', minimo: 0, legible: 'duracion' },
  { clave: 'antelacionMaximaDias', unidad: 'días', minimo: 1, maximo: 365, legible: 'dias' },
  { clave: 'limiteCancelacionMinutos', unidad: 'minutos', minimo: 0, legible: 'duracion' },
  { clave: 'ventanaCheckInMinutos', unidad: 'minutos', minimo: 0, maximo: 120, legible: 'duracion' },
  { clave: 'toleranciaNoShowMinutos', unidad: 'minutos', minimo: 0, maximo: 120, legible: 'duracion' },
  { clave: 'maxReservasVigentesPorTelefono', unidad: 'reservas', minimo: 1, maximo: 10 },
  { clave: 'maxPersonasPorReserva', unidad: 'personas', minimo: 1, maximo: 50 },
]);

/** Clave del teléfono de contacto: la misma del DTO y de los errores por campo del servidor. */
export const CLAVE_TELEFONO_CONTACTO = 'telefonoContacto';

/** Teléfono de contacto del servidor (puede llegar null) -> valor del campo de texto, que siempre es un string. */
export function telefonoContactoAFormulario(parametros) {
  return String(parametros?.[CLAVE_TELEFONO_CONTACTO] ?? '');
}

/** Valor del campo -> lo que viaja en el PUT: recortado, y null cuando queda vacío («sin teléfono configurado»). */
export function telefonoContactoAApi(texto) {
  const limpio = String(texto ?? '').trim();
  return limpio === '' ? null : limpio;
}

/** true si el teléfono escrito es el mismo que el guardado (ignorando los espacios de los extremos). */
export function telefonosContactoIguales(a, b) {
  return String(a ?? '').trim() === String(b ?? '').trim();
}

export const MAXIMO_TELEFONO_CONTACTO = 30;

// Mismo juego de caracteres que ActualizarParametrosRequestValidator: dígitos, espacios, +, -, paréntesis y punto.
const FORMATO_TELEFONO_CONTACTO = /^[0-9+\-().\s]*$/;

/**
 * Teléfono de contacto: opcional (vacío es válido y significa «sin teléfono configurado»), de hasta 30 caracteres
 * y solo con dígitos, espacios, +, -, ( ) y punto. Mismos rangos y mismos textos que el servidor; se valida el
 * valor recortado, que es exactamente el que viaja en el PUT. Devuelve '' cuando es válido.
 */
export function validarTelefonoContacto(texto) {
  const limpio = String(texto ?? '').trim();
  if (limpio.length > MAXIMO_TELEFONO_CONTACTO) {
    return `El teléfono de contacto no puede superar los ${MAXIMO_TELEFONO_CONTACTO} caracteres.`;
  }
  if (!FORMATO_TELEFONO_CONTACTO.test(limpio)) {
    return 'El teléfono de contacto solo puede tener dígitos, espacios, +, -, ( ) y punto.';
  }
  return '';
}

const MINUTOS_POR_DIA = 24 * 60;

/** Políticas del servidor (números) -> valores de los campos (texto). */
export function politicasAFormulario(parametros) {
  return Object.fromEntries(CAMPOS_POLITICAS.map(({ clave }) => [clave, String(parametros?.[clave] ?? '')]));
}

/** Valores de los campos (texto válido) -> cuerpo del PUT, con números. */
export function formularioAPoliticas(formulario) {
  return Object.fromEntries(CAMPOS_POLITICAS.map(({ clave }) => [clave, Number(formulario[clave])]));
}

export function politicasIguales(a, b) {
  return CAMPOS_POLITICAS.every(({ clave }) => String(a?.[clave] ?? '').trim() === String(b?.[clave] ?? '').trim());
}

function entero(texto) {
  const limpio = String(texto ?? '').trim();
  return /^\d+$/.test(limpio) ? Number(limpio) : null;
}

/**
 * Validación en el cliente de las políticas numéricas: { campo: mensaje } con los mismos textos y rangos que el
 * servidor. Solo da feedback antes de enviar; el servidor decide y sus errores por campo se muestran igual. El
 * teléfono de contacto no se valida aquí: es texto libre y opcional, y su formato lo decide el servidor.
 */
export function validarPoliticas(formulario) {
  const errores = {};
  const valor = Object.fromEntries(CAMPOS_POLITICAS.map(({ clave }) => [clave, entero(formulario[clave])]));
  for (const { clave } of CAMPOS_POLITICAS) {
    if (valor[clave] === null) errores[clave] = 'Escribe un número entero (sin signo ni decimales).';
  }

  const maximaDias = valor.antelacionMaximaDias;
  if (maximaDias !== null && (maximaDias < 1 || maximaDias > 365)) {
    errores.antelacionMaximaDias = 'La antelación máxima debe estar entre 1 y 365 días.';
  }
  const maximaValida = maximaDias !== null && maximaDias >= 1 && maximaDias <= 365;
  const maximaMinutos = maximaValida ? maximaDias * MINUTOS_POR_DIA : null;

  if (valor.antelacionMinimaMinutos !== null && maximaMinutos !== null && valor.antelacionMinimaMinutos >= maximaMinutos) {
    errores.antelacionMinimaMinutos = 'La antelación mínima debe ser menor que la antelación máxima.';
  }
  if (valor.limiteCancelacionMinutos !== null && maximaMinutos !== null && valor.limiteCancelacionMinutos > maximaMinutos) {
    errores.limiteCancelacionMinutos = 'El límite de cancelación no puede superar la antelación máxima.';
  }
  if (valor.ventanaCheckInMinutos !== null && valor.ventanaCheckInMinutos > 120) {
    errores.ventanaCheckInMinutos = 'La ventana de check-in debe estar entre 0 y 120 minutos.';
  }
  if (valor.toleranciaNoShowMinutos !== null && valor.toleranciaNoShowMinutos > 120) {
    errores.toleranciaNoShowMinutos = 'La tolerancia de no-show debe estar entre 0 y 120 minutos.';
  }
  if (valor.maxReservasVigentesPorTelefono !== null
    && (valor.maxReservasVigentesPorTelefono < 1 || valor.maxReservasVigentesPorTelefono > 10)) {
    errores.maxReservasVigentesPorTelefono = 'El máximo de reservas vigentes por teléfono debe estar entre 1 y 10.';
  }
  if (valor.maxPersonasPorReserva !== null && (valor.maxPersonasPorReserva < 1 || valor.maxPersonasPorReserva > 50)) {
    errores.maxPersonasPorReserva = 'El tamaño máximo de grupo debe estar entre 1 y 50 personas.';
  }
  return errores;
}

/** Texto legible junto al campo: "= 2 horas", "= 90 minutos", "= 30 días"; vacío si el valor no es un entero. */
export function textoLegiblePolitica(campo, texto) {
  const n = entero(texto);
  if (n === null) return '';
  if (campo.legible === 'duracion') return `= ${formatearDuracionMinutos(n)}`;
  if (campo.legible === 'dias') return `= ${n} ${n === 1 ? 'día' : 'días'}`;
  return '';
}

/** Horario del servidor ("HH:mm:ss") -> valores del formulario ("HH:mm"). */
export function horarioAFormulario(dto) {
  return {
    diaSemana: dto.diaSemana,
    abierto: Boolean(dto.abierto),
    apertura: String(dto.horaApertura ?? '').slice(0, 5),
    cierre: String(dto.horaCierre ?? '').slice(0, 5),
  };
}

export function horariosIguales(a, b) {
  return a.abierto === b.abierto && a.apertura === b.apertura && a.cierre === b.cierre;
}

/** Si el día está abierto, apertura y cierre son obligatorios y la apertura debe ser anterior al cierre. */
export function validarHorarioDia(formulario) {
  if (!formulario.abierto) return {};
  if (!formulario.apertura) return { horaApertura: 'Indica la hora de apertura.' };
  if (!formulario.cierre) return { horaCierre: 'Indica la hora de cierre.' };
  if (formulario.apertura >= formulario.cierre) {
    return { horaApertura: 'La hora de apertura debe ser anterior a la hora de cierre.' };
  }
  return {};
}

/** Cuerpo del PUT /horario/{dia}: las horas viajan como "HH:mm:ss". */
export function armarCuerpoHorario(formulario) {
  return {
    abierto: formulario.abierto,
    horaApertura: normalizarHora(formulario.apertura || '00:00'),
    horaCierre: normalizarHora(formulario.cierre || '00:00'),
  };
}

export const MAXIMO_MOTIVO_DIA_CERRADO = 200;

/** Fecha de hoy en adelante y motivo de hasta 200 caracteres (mismos textos que el servidor). */
export function validarDiaCerrado({ fecha, motivo }, hoy) {
  const errores = {};
  if (!fecha) errores.fecha = 'La fecha es obligatoria.';
  else if (!esFechaIso(fecha)) errores.fecha = 'Escribe una fecha válida.';
  else if (fecha < hoy) errores.fecha = 'La fecha no puede ser en el pasado.';
  if (String(motivo ?? '').length > MAXIMO_MOTIVO_DIA_CERRADO) {
    errores.motivo = `El motivo no puede superar los ${MAXIMO_MOTIVO_DIA_CERRADO} caracteres.`;
  }
  return errores;
}

export function armarCuerpoDiaCerrado({ fecha, motivo }) {
  const limpio = String(motivo ?? '').trim();
  return { fecha, motivo: limpio === '' ? null : limpio };
}

/** Subtítulo de cabecera con la fecha completa: «Miércoles, 9 de diciembre de 2026». Fecha inválida → `respaldo`. */
export function subtituloFecha(fecha, respaldo) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '') ? new Date(`${fecha}T12:00:00`) : null;
  if (!d || Number.isNaN(d.getTime())) return respaldo || undefined;
  const t = new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
}
