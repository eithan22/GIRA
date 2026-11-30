// Funciones puras de Personal y Turnos: validación de formularios, forma del envío y mensajes de error.
// Sin React ni red, para poder probarlas con node --test.

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function texto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

// ---- Filtros al escribir: los campos de texto solo aceptan letras y los numéricos solo dígitos (el correo queda libre) ----
/** Deja solo letras (con tildes y ñ), espacios, guion y apóstrofo, para nombres como «María-José» u «O'Neil». */
export const soloLetras = (t) => String(t ?? '').replace(/[^\p{L}\s'-]/gu, '');
/** Deja solo los dígitos. */
export const soloDigitos = (t) => String(t ?? '').replace(/\D/g, '');

const esTexto = (t) => /^[\p{L}\s'-]+$/u.test(texto(t));
const telefonoValido = (t) => /^(809|829|849)\d{7}$/.test(texto(t));
const MENSAJE_TELEFONO = 'Usa un teléfono dominicano: 809, 829 u 849 y 7 dígitos.';

// La API envía los enums como números: TurnoFijo, GrupoSabado y ModoPersonal empiezan en 0; DayOfWeek 0 = domingo.
export const TURNOS = [{ valor: 0, etiqueta: 'Mañana (8:00 a 16:00)' }, { valor: 1, etiqueta: 'Tarde (16:00 a 24:00)' }];
export const GRUPOS = [{ valor: 0, etiqueta: 'Grupo A (libra la semana 1)' }, { valor: 1, etiqueta: 'Grupo B (libra la semana 2)' }];
export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const MODO = { POR_TURNO: 0, POR_MESAS: 1 };
// Las cuentas de Administrador no salen de un cargo: se crean en Seguridad.
export const ROLES_DE_CARGO = ['Gerente', 'Supervisor', 'Mesero', 'Cocina'];

/** "Martes y un sábado sí y otro no (grupo A)". */
export function textoDescanso(e) {
  if (e?.diaLibre === null || e?.diaLibre === undefined) return 'Sin horario';
  return `${DIAS[e.diaLibre]} y un sábado sí y otro no (grupo ${e.grupo === 1 ? 'B' : 'A'})`;
}

export const textoTurno = (valor) => TURNOS.find((t) => t.valor === valor)?.etiqueta ?? '—';

/** Errores de un cargo: { campo: mensaje }. Vacío si es válido. */
export function validarCargo({ nombre, descripcion, rolCuenta = '', modo = MODO.POR_TURNO, cantidadPorTurno = '0', mesasPorEmpleado = '1' }) {
  const errores = {};
  const nombreLimpio = texto(nombre);
  if (!nombreLimpio) errores.nombre = 'El nombre del cargo es obligatorio.';
  else if (nombreLimpio.length > 100) errores.nombre = 'El nombre no puede superar 100 caracteres.';
  else if (!esTexto(nombreLimpio)) errores.nombre = 'Escribe el nombre del cargo solo con letras.';
  if (texto(descripcion).length > 250) errores.descripcion = 'La descripción no puede superar 250 caracteres.';
  if (rolCuenta && !ROLES_DE_CARGO.includes(rolCuenta)) errores.rolCuenta = 'Elige un tipo de cuenta de la lista.';
  const enRango = (v, min) => /^\d+$/.test(String(v)) && Number(v) >= min && Number(v) <= 50;
  if (Number(modo) === MODO.POR_MESAS) {
    if (!enRango(mesasPorEmpleado, 1)) errores.mesasPorEmpleado = 'Las mesas por empleado van de 1 a 50.';
  } else if (!enRango(cantidadPorTurno, 0)) errores.cantidadPorTurno = 'Las personas por turno van de 0 a 50.';
  return errores;
}

/** Cuerpo que espera la API para crear o editar un cargo. */
export function aEnvioCargo({ nombre, descripcion, rolCuenta = '', modo = MODO.POR_TURNO, cantidadPorTurno = '0', mesasPorEmpleado = '1' }) {
  return {
    nombre: texto(nombre),
    descripcion: texto(descripcion) || null,
    rolCuenta: rolCuenta || null,
    modo: Number(modo),
    cantidadPorTurno: Number(cantidadPorTurno) || 0,
    mesasPorEmpleado: Number(mesasPorEmpleado) || 1,
  };
}

export const PASOS_CONTRATAR = ['Datos personales', 'Contacto de emergencia', 'Contrato', 'Horario de trabajo', 'Acceso a GIRA'];

/**
 * Errores de un paso del formulario de contratar o editar: { campo: mensaje }. Vacío si es válido.
 * Los errores de contactos llevan el número del contacto: «0nombre», «1telefono»…
 */
export function validarPasoEmpleado(paso, form) {
  const errores = {};
  if (paso === 1) {
    if (!esTexto(form.nombre)) errores.nombre = 'Escribe el nombre solo con letras.';
    if (!esTexto(form.apellido)) errores.apellido = 'Escribe el apellido solo con letras.';
    if (!/^\d{11}$/.test(texto(form.cedula))) errores.cedula = 'La cédula debe tener 11 dígitos.';
    if (!telefonoValido(form.telefono)) errores.telefono = MENSAJE_TELEFONO;
    if (!PATRON_CORREO.test(texto(form.email))) errores.email = 'Escribe un correo válido: con él entra a GIRA.';
  }
  if (paso === 2) {
    if (!form.contactos?.length) errores.contactos = 'Agrega al menos un contacto de emergencia.';
    (form.contactos ?? []).forEach((c, i) => {
      if (!esTexto(c.nombre)) errores[`${i}nombre`] = 'Escribe a quién llamar, solo con letras.';
      if (!esTexto(c.parentesco)) errores[`${i}parentesco`] = 'Escribe el parentesco solo con letras.';
      if (!telefonoValido(c.telefono)) errores[`${i}telefono`] = MENSAJE_TELEFONO;
    });
  }
  if (paso === 3) {
    if (!form.cargoId) errores.cargoId = 'Elige un cargo.';
    if (!form.fechaIngreso) errores.fechaIngreso = 'Elige la fecha de ingreso.';
    if (!/^\d+$/.test(texto(form.sueldo)) || !(Number(form.sueldo) > 0)) errores.sueldo = 'El sueldo debe ser un número mayor que cero.';
  }
  return errores;
}

/** Errores de todos los pasos juntos (para guardar una edición). */
export const validarEmpleado = (form) => ({ ...validarPasoEmpleado(1, form), ...validarPasoEmpleado(2, form), ...validarPasoEmpleado(3, form) });

/** Cuerpo que espera la API para contratar o editar un empleado. Al contratar, el horario lo pone el sistema. */
export function aEnvioEmpleado(form) {
  const numeroONull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  return {
    nombre: texto(form.nombre),
    apellido: texto(form.apellido),
    cedula: texto(form.cedula),
    telefono: texto(form.telefono),
    email: texto(form.email),
    cargoId: form.cargoId,
    fechaIngreso: form.fechaIngreso,
    sueldo: Number(form.sueldo),
    contactos: (form.contactos ?? []).map((c) => ({ nombre: texto(c.nombre), parentesco: texto(c.parentesco), telefono: texto(c.telefono) })),
    zonaId: form.zonaId || null,
    turno: numeroONull(form.turno),
    diaLibre: numeroONull(form.diaLibre),
    grupo: numeroONull(form.grupo),
  };
}

/** Mensaje para mostrar al usuario: el detalle del servidor si lo hay, si no el texto por defecto. */
export function mensajeDeError(error, porDefecto) {
  const detalle = error?.response?.data?.detail;
  return typeof detalle === 'string' && detalle.trim() ? detalle : porDefecto;
}

export function etiquetaEstado(activo) {
  return activo ? 'Activo' : 'Inactivo';
}

// La API envía los enums de Personal como números (sin JsonStringEnumConverter).
export const TIPO_AUSENCIA = { VACACIONES: 0, PERMISO: 1, LICENCIA: 2 };
export const ESTADO_AUSENCIA = { SOLICITADA: 0, APROBADA: 1, RECHAZADA: 2 };

export const TIPOS_AUSENCIA_OPCIONES = [
  { valor: TIPO_AUSENCIA.VACACIONES, etiqueta: 'Vacaciones' },
  { valor: TIPO_AUSENCIA.PERMISO, etiqueta: 'Permiso' },
  { valor: TIPO_AUSENCIA.LICENCIA, etiqueta: 'Licencia' },
];

const ETIQUETAS_ESTADO_AUSENCIA = {
  [ESTADO_AUSENCIA.SOLICITADA]: 'Solicitada',
  [ESTADO_AUSENCIA.APROBADA]: 'Aprobada',
  [ESTADO_AUSENCIA.RECHAZADA]: 'Rechazada',
};

export function etiquetaEstadoAusencia(valor) {
  return ETIQUETAS_ESTADO_AUSENCIA[valor] ?? 'Desconocido';
}

/** Errores de una solicitud de ausencia: { campo: mensaje }. Vacío si es válida. */
export function validarAusencia(form) {
  const errores = {};
  if (!form.empleadoId) errores.empleadoId = 'Elige el empleado.';
  if (!form.fechaDesde) errores.fechaDesde = 'La fecha de inicio es obligatoria.';
  if (!form.fechaHasta) errores.fechaHasta = 'La fecha de fin es obligatoria.';
  if (form.fechaDesde && form.fechaHasta && form.fechaDesde > form.fechaHasta) {
    errores.fechaHasta = 'La fecha de fin no puede ser anterior a la de inicio.';
  }
  if (!TIPOS_AUSENCIA_OPCIONES.some((t) => t.valor === Number(form.tipo))) errores.tipo = 'Elige el tipo de ausencia.';
  if (texto(form.motivo).length > 250) errores.motivo = 'El motivo no puede superar 250 caracteres.';
  return errores;
}

/** Cuerpo que espera la API para registrar una ausencia. */
export function aEnvioAusencia(form) {
  return {
    empleadoId: form.empleadoId,
    fechaDesde: form.fechaDesde,
    fechaHasta: form.fechaHasta,
    tipo: Number(form.tipo),
    motivo: texto(form.motivo) || null,
  };
}

/** Errores de un requerimiento de personal: { campo: mensaje }. Vacío si es válido. */
export function validarRequerimiento({ cargoId, comensalesPorEmpleado, minimoPorFranja }) {
  const errores = {};
  if (!cargoId) errores.cargoId = 'Falta el cargo.';
  if (!Number.isInteger(Number(comensalesPorEmpleado)) || Number(comensalesPorEmpleado) < 1) {
    errores.comensalesPorEmpleado = 'Debe ser un número mayor que cero.';
  }
  if (!Number.isInteger(Number(minimoPorFranja)) || Number(minimoPorFranja) < 1) {
    errores.minimoPorFranja = 'Debe ser un número mayor que cero.';
  }
  return errores;
}

/** Cuerpo que espera la API para guardar un requerimiento. */
export function aEnvioRequerimiento({ cargoId, comensalesPorEmpleado, minimoPorFranja }) {
  return {
    cargoId,
    comensalesPorEmpleado: Number(comensalesPorEmpleado),
    minimoPorFranja: Number(minimoPorFranja),
  };
}

/** Horas decimales que devuelve la API, en texto legible: "5 min", "1 h 30 min" o "2 h". */
export function formatearHoras(horas) {
  if (horas === null || horas === undefined || Number.isNaN(Number(horas))) return '—';
  const minutos = Math.round(Number(horas) * 60);
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
