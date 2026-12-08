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
export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const MODO = { POR_TURNO: 0, POR_MESAS: 1 };
export const GRUPOS = [{ valor: 0, etiqueta: 'Grupo A (libra la semana 1)' }, { valor: 1, etiqueta: 'Grupo B (libra la semana 2)' }];

/** Solo el día libre: "Domingo". */
export function textoDia(e) {
  if (e?.diaLibre === null || e?.diaLibre === undefined) return 'Sin horario';
  return DIAS[e.diaLibre];
}

/** Solo el grupo del sábado: "Grupo A" o "Grupo B". */
export function textoGrupo(e) {
  if (e?.grupo === null || e?.grupo === undefined) return 'Sin grupo';
  return e.grupo === 1 ? 'Grupo B' : 'Grupo A';
}

/** "Martes y un sábado sí y otro no (grupo A)". */
export function textoDescanso(e) {
  if (e?.diaLibre === null || e?.diaLibre === undefined) return 'Sin horario';
  return `${DIAS[e.diaLibre]} y un sábado sí y otro no (grupo ${e.grupo === 1 ? 'B' : 'A'})`;
}

export const textoTurno = (valor) => TURNOS.find((t) => t.valor === valor)?.etiqueta ?? '—';

// Equipo en vivo: «hoy» muestra a quien le toca trabajar hoy y cuyo turno aún no termina; «todos» muestra a todo el personal.
export const VISTA_EQUIPO = { HOY: 'hoy', TODOS: 'todos' };
export function equipoDeVista(equipo, vista) {
  if (vista === VISTA_EQUIPO.TODOS) return equipo;
  return equipo.filter((e) => e.leTocaHoy && !e.turnoTerminado);
}

// Cargos (Administrador): tipos de cuenta que se pueden elegir. El Administrador no se asigna por cargo.
export const ROLES_CARGO = ['Gerente', 'Supervisor', 'Mesero', 'Cocina', 'Empleado'];

/**
 * Errores del formulario de cargo nuevo: { campo: mensaje }. Vacío si es válido.
 * El rol de cuenta es opcional: si no se elige, los empleados de ese cargo reciben el rol Empleado.
 */
export function validarCargo(form) {
  const errores = {};
  const nombre = texto(form.nombre);
  if (!nombre) errores.nombre = 'Escribe el nombre del cargo.';
  else if (nombre.length > 100) errores.nombre = 'El nombre no puede superar 100 caracteres.';
  if (texto(form.descripcion).length > 250) errores.descripcion = 'La descripción no puede superar 250 caracteres.';
  if (form.rolCuenta && !ROLES_CARGO.includes(form.rolCuenta)) errores.rolCuenta = 'Elige un rol de cuenta válido.';
  const cantidad = Number(form.cantidad);
  const porMesas = Number(form.modo) === MODO.POR_MESAS;
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) {
    errores.cantidad = porMesas ? 'Indica entre 1 y 50 mesas por persona.' : 'Indica entre 1 y 50 personas por turno.';
  }
  return errores;
}

/** Cuerpo que espera la API para crear un cargo. Sin rol elegido se envía null (la API le da Empleado). */
export function aEnvioCargo(form) {
  const porMesas = Number(form.modo) === MODO.POR_MESAS;
  const cantidad = Number(form.cantidad);
  return {
    nombre: texto(form.nombre),
    descripcion: texto(form.descripcion) || null,
    rolCuenta: form.rolCuenta || null,
    modo: porMesas ? MODO.POR_MESAS : MODO.POR_TURNO,
    cantidadPorTurno: porMesas ? 0 : cantidad,
    mesasPorEmpleado: porMesas ? cantidad : 1,
  };
}

/** "Por turno: 2 personas a la vez" o "Por mesas: 2 mesas por persona". */
export function textoModoCargo(c) {
  if (c.modo === MODO.POR_MESAS) return `Por mesas: ${c.mesasPorEmpleado} ${c.mesasPorEmpleado === 1 ? 'mesa' : 'mesas'} por persona`;
  return `Por turno: ${c.cantidadPorTurno} ${c.cantidadPorTurno === 1 ? 'persona' : 'personas'} a la vez`;
}

// Orden de los roles en la lista de cargos: primero los principales del sistema, y Empleado (el rol por defecto) al final.
const ORDEN_ROLES_CARGO = ['Gerente', 'Supervisor', 'Mesero', 'Cocina', 'Empleado'];

/**
 * Pone los cargos de roles principales primero. Dentro de cada rol se mantiene el orden que llega (por nombre).
 * Los cargos sin un rol de la lista van al final.
 */
export function ordenarPorRolPrincipal(resumen) {
  const posicion = (cargo) => {
    const i = ORDEN_ROLES_CARGO.indexOf(cargo.rolCuenta);
    return i === -1 ? ORDEN_ROLES_CARGO.length : i;
  };
  return [...resumen].sort((a, b) => posicion(a) - posicion(b));
}

/** Por cargo: cuántos hay, cuántos se necesitan y cuántos faltan, sumando sus zonas y turnos. Sin puestos, sinPuestos = true. */
export function resumenPorCargo(cargos, faltantes) {
  return cargos.map((c) => {
    const puestos = faltantes.filter((f) => f.cargoId === c.id);
    const suma = (campo) => puestos.reduce((total, f) => total + f[campo], 0);
    return {
      id: c.id,
      nombre: c.nombre,
      descripcion: c.descripcion ?? null,
      rolCuenta: c.rolCuenta,
      modo: textoModoCargo(c),
      hay: suma('hay'),
      necesarios: suma('necesarios'),
      faltan: suma('faltan'),
      sinPuestos: puestos.length === 0,
    };
  });
}

// Calendario de Mi horario (v1.7): estado de cada día para el empleado. Mismos valores que EstadoDiaHorario en la API.
export const ESTADO_DIA = { TRABAJA: 0, LIBRA: 1, CERRADO: 2 };
export const ETIQUETA_ESTADO_DIA = { [ESTADO_DIA.TRABAJA]: 'Trabajas', [ESTADO_DIA.LIBRA]: 'Libras', [ESTADO_DIA.CERRADO]: 'Cerrado' };
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// Fecha en formato YYYY-MM-DD, la que usa la API.
const iso = (anio, mes, dia) => `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

/** Primer y último día del mes (mes de 1 a 12), en el formato de la API. */
export function rangoDelMes(anio, mes) {
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return { desde: iso(anio, mes, 1), hasta: iso(anio, mes, ultimo) };
}

/** Semanas del mes (filas de 7 días, de domingo a sábado). Las celdas vacías son null. */
export function semanasDelMes(anio, mes) {
  const primero = new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay();
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const celdas = Array(primero).fill(null);
  for (let d = 1; d <= dias; d++) celdas.push(iso(anio, mes, d));
  while (celdas.length % 7 !== 0) celdas.push(null);
  const semanas = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));
  return semanas;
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
    // Todo empleado tiene cuenta de GIRA, así que el correo es obligatorio.
    const correo = texto(form.email);
    if (!correo) errores.email = 'El correo es obligatorio: con él entra a GIRA.';
    else if (!PATRON_CORREO.test(correo)) errores.email = 'Escribe un correo válido: con él entra a GIRA.';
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

/** Cuerpo que espera la API para contratar o editar un empleado. Si el horario va vacío, el sistema lo asigna al contratar. */
export function aEnvioEmpleado(form) {
  const numeroONull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  return {
    nombre: texto(form.nombre),
    apellido: texto(form.apellido),
    cedula: texto(form.cedula),
    telefono: texto(form.telefono),
    email: texto(form.email) || null,
    cargoId: form.cargoId,
    fechaIngreso: form.fechaIngreso,
    sueldo: Number(form.sueldo),
    contactos: (form.contactos ?? []).map((c) => ({ nombre: texto(c.nombre), parentesco: texto(c.parentesco), telefono: texto(c.telefono) })),
    zonaId: form.zonaId || null,
    turno: numeroONull(form.turno),
    grupo: numeroONull(form.grupo),
  };
}

/** Mensaje para mostrar al usuario: el detalle del servidor si lo hay, si no el texto por defecto. */
export function mensajeDeError(error, porDefecto) {
  const detalle = error?.response?.data?.detail;
  return typeof detalle === 'string' && detalle.trim() ? detalle : porDefecto;
}

/** Cuenta de GIRA del empleado: "Con usuario" si ya tiene cuenta para entrar, "Sin usuario" si aún no la tiene. */
export function etiquetaCuenta(tieneCuenta) {
  return tieneCuenta ? 'Con usuario' : 'Sin usuario';
}

/** Se puede dar acceso a GIRA si el empleado está activo, tiene correo y todavía no tiene cuenta. */
export function puedeDarAcceso(empleado) {
  return Boolean(empleado?.activo && !empleado.tieneCuenta && empleado.email);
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

/**
 * Tiempo transcurrido desde el ponche de entrada, en horas y minutos: "47 min", "2 h 05 min".
 * Sin segundos, para que el reloj del equipo se vea como hora/minuto.
 * Se detiene a medianoche del día del ponche (hora local): si nadie ponchó la salida, no sigue contando al día siguiente.
 */
export function duracionDesde(inicioIso, ahora = new Date()) {
  const inicio = new Date(inicioIso);
  if (Number.isNaN(inicio.getTime())) return '—';
  const finDelDia = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 1).getTime();
  const hasta = Math.min(ahora.getTime(), finDelDia);
  const minutos = Math.max(0, Math.floor((hasta - inicio.getTime()) / 60000));
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, '0')} min`;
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

// Búsqueda tipo Ctrl+F para las listas de personal: cada palabra de la búsqueda debe aparecer en alguno de los textos
// de la fila. Ignora mayúsculas y acentos, así «mesero» encuentra «Mesero» y «jose» encuentra «José».
const sinAcentos = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function coincideBusqueda(textos, busqueda) {
  const palabras = sinAcentos(busqueda).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const texto = sinAcentos(textos.filter(Boolean).join(' '));
  return palabras.every((p) => texto.includes(p));
}

// Parte un texto en trozos marcados o no, para resaltar lo que coincide con la búsqueda (como Ctrl+F).
// Usa el mismo criterio que coincideBusqueda: sin mayúsculas ni acentos, pero con las posiciones del texto original.
export function resaltarCoincidencias(texto, busqueda) {
  const original = String(texto ?? '');
  const palabras = sinAcentos(busqueda).split(/\s+/).filter(Boolean);
  if (!original || palabras.length === 0) return [{ texto: original, resaltado: false }];

  // Texto plegado letra a letra y, para cada letra plegada, la posición de la letra original que le toca.
  let plegado = '';
  const origenDe = [];
  for (let i = 0; i < original.length; i++) {
    const letra = sinAcentos(original[i]);
    for (const c of letra) {
      plegado += c;
      origenDe.push(i);
    }
  }

  const marcado = new Array(original.length).fill(false);
  for (const palabra of palabras) {
    let pos = plegado.indexOf(palabra);
    while (pos !== -1) {
      for (let k = 0; k < palabra.length; k++) marcado[origenDe[pos + k]] = true;
      pos = plegado.indexOf(palabra, pos + 1);
    }
  }

  // Agrupa las posiciones seguidas con el mismo estado.
  const partes = [];
  let inicio = 0;
  for (let i = 1; i <= original.length; i++) {
    if (i === original.length || marcado[i] !== marcado[inicio]) {
      partes.push({ texto: original.slice(inicio, i), resaltado: marcado[inicio] });
      inicio = i;
    }
  }
  return partes;
}
