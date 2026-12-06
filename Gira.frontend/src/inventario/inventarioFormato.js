// Funciones puras del módulo de Inventario (formato, roles, armado de peticiones). Sin React ni axios,
// para poder probarlas con `node --test`.

export const ROLES_CONSULTAR = ['Administrador', 'Gerente', 'Supervisor', 'Cocina'];
export const ROLES_ATENDER = ['Administrador', 'Gerente', 'Supervisor'];
export const ROLES_GESTIONAR = ['Administrador', 'Gerente'];

export const NIVELES = { Normal: 'Normal', Bajo: 'Bajo', Critico: 'Crítico' };
// Solo cambia el texto que se ve; la API sigue usando Entrada, Salida, Merma y Ajuste.
export const TIPOS_MOVIMIENTO = { Entrada: 'Llegada de mercancía', Salida: 'Salida (consumo)', Merma: 'Se dañó o se botó', Ajuste: 'Ajuste de mercancía' };
export const TIPOS_ALERTA = {
  StockBajo: 'Stock bajo',
  QuiebreProyectado: 'Se acabará pronto',
  Vencimiento: 'Por vencer',
  Inconsistencia: 'Inconsistencia',
};
export const ESTADOS_ALERTA = { Abierta: 'Abierta', Atendida: 'Atendida', Descartada: 'Descartada' };

const ZONA = 'America/Santo_Domingo';

/** true si el usuario tiene alguno de los roles. */
export function tieneRol(user, roles) {
  return roles.some((rol) => user?.roles?.includes(rol));
}

/** Número con hasta 3 decimales, en formato dominicano. '—' si no hay valor. */
export function numero(valor, decimales = 3) {
  if (valor === null || valor === undefined || valor === '') return '—';
  return Number(valor).toLocaleString('es-DO', { maximumFractionDigits: decimales });
}

/** Monto en pesos dominicanos. */
export function dinero(valor) {
  if (valor === null || valor === undefined) return '—';
  return `RD$ ${Number(valor).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** 'AAAA-MM-DD' → 'DD/MM/AAAA' sin pasar por Date (evita que la zona horaria mueva el día). */
export function fecha(iso) {
  if (!iso) return '—';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

/** Fecha y hora de un instante UTC, en hora de Santo Domingo. */
export function fechaHora(isoUtc) {
  if (!isoUtc) return '—';
  return new Date(isoUtc).toLocaleString('es-DO', {
    timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

/** Hoy en Santo Domingo, como 'AAAA-MM-DD'. */
export function hoyLocal(ahora = new Date()) {
  return ahora.toLocaleDateString('en-CA', { timeZone: ZONA });
}

/** Suma días a una fecha 'AAAA-MM-DD' (en UTC, así no influye el horario de verano). */
export function sumarDias(iso, dias) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Filtro de un campo de cantidad o dinero mientras se escribe: solo dígitos y un punto decimal.
 * La coma cuenta como punto decimal, salvo que ya haya un punto: entonces es separador de miles y se quita.
 */
export function soloDecimal(texto) {
  const crudo = String(texto ?? '');
  const t = (crudo.includes('.') ? crudo.replace(/,/g, '') : crudo.replace(/,/g, '.')).replace(/[^\d.]/g, '');
  const punto = t.indexOf('.');
  return punto < 0 ? t : t.slice(0, punto + 1) + t.slice(punto + 1).replace(/\./g, '');
}

/** Filtro de un campo de números enteros (porciones, días): solo dígitos. */
export const soloEntero = (texto) => String(texto ?? '').replace(/\D/g, '');

/** Convierte lo escrito en un campo numérico; null si está vacío o trae algo que no sea número. */
export function aNumero(texto) {
  const crudo = String(texto ?? '').trim();
  if (!/^[\d.,]+$/.test(crudo)) return null;
  const limpio = soloDecimal(crudo);
  return limpio === '' || limpio === '.' ? null : Number(limpio);
}

/**
 * Cuerpo de POST /api/movimientos. En un ajuste, `sentido` dice si suma ('+') o resta ('-');
 * en entrada y merma la cantidad siempre va positiva (la merma la resta el servidor).
 */
export function armarMovimiento({ insumoId, tipo, cantidad, sentido = '+', costoUnitario, motivo, referencia, fechaVencimiento }) {
  const valor = aNumero(soloDecimal(cantidad)) ?? 0; // el signo lo pone `sentido`, nunca lo escrito
  return {
    insumoId,
    tipo,
    cantidad: tipo === 'Ajuste' && sentido === '-' ? -valor : valor,
    costoUnitario: tipo === 'Entrada' ? aNumero(costoUnitario) : null,
    motivo: motivo?.trim() || null,
    referencia: referencia?.trim() || null,
    // Lo que entra a un perecedero (entrada o ajuste que suma) lleva fecha de vencimiento para su lote.
    fechaVencimiento: (tipo === 'Entrada' || (tipo === 'Ajuste' && sentido === '+')) && fechaVencimiento ? fechaVencimiento : null,
  };
}

/** Texto del error para mostrar: el `detail` del servidor en 400/404/409, o uno genérico. */
export function mensajeError(error, porDefecto = 'No se pudo completar la acción. Intenta de nuevo.') {
  const estado = error?.response?.status;
  if (estado === 403) return 'No tienes permiso para hacer esto.';
  const datos = error?.response?.data;
  if ([400, 404, 409].includes(estado)) {
    if (typeof datos?.detail === 'string' && datos.detail.trim()) return datos.detail;
    const primero = datos?.errors && Object.values(datos.errors).flat().find((m) => typeof m === 'string');
    if (primero) return primero;
  }
  return porDefecto;
}

/** Quita los parámetros vacíos para no ensuciar el query string. */
export function limpiar(params) {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
}
