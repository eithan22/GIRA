// Única fuente de verdad de la navegación: menú lateral, pestañas internas de cada módulo y
// tarjeta «Espacio de trabajo». Son datos puros (sin React ni axios) para poder probarlos con
// `node --test`.
//
// IMPORTANTE: los roles de cada pantalla se copiaron tal cual de las <Route> protegidas con
// RequireRole en App.jsx. Este archivo NO concede ni quita permisos: solo decide qué enlaces se
// muestran. La protección real sigue siendo RequireRole en el enrutador y la autorización del
// backend. Si cambias una ruta en App.jsx, cambia también la pantalla de aquí.

export const TODOS_LOS_ROLES = ['Administrador', 'Gerente', 'Supervisor', 'Mesero', 'Cocina', 'Empleado'];

// Empleado solo ve el Inicio, Mi turno (ponche) y Mi horario. Mis ausencias queda para el resto del personal.
const SIN_EMPLEADO = TODOS_LOS_ROLES.filter((rol) => rol !== 'Empleado');

// Grupos de roles con el mismo recorte que los bloques de RequireRole en App.jsx.
const GESTION = ['Administrador', 'Gerente'];
const GESTION_Y_SUPERVISION = ['Administrador', 'Gerente', 'Supervisor'];
const SALON = ['Administrador', 'Gerente', 'Supervisor', 'Mesero'];
const CONSULTA_INVENTARIO = ['Administrador', 'Gerente', 'Supervisor', 'Cocina'];
const SOLO_ADMINISTRADOR = ['Administrador'];
// Mi atención: quien lleva platos a las mesas (el mesero) y la gestión que supervisa el historial.
const ATENCION_MESAS = ['Administrador', 'Gerente', 'Mesero'];
// Cocina: los platos que los meseros registran, para marcarlos como listos. Misma política que el backend (AtenderCocina).
const COCINA_PLATOS = ['Administrador', 'Gerente', 'Cocina'];

/**
 * Secciones del menú lateral, en orden. «Mi trabajo» va aparte, debajo de un divisor.
 * `titulo` es el rótulo visible (en mayúsculas, como el resto del menú) y `etiqueta` es el
 * aria-label del <nav> correspondiente.
 */
export const SECCIONES = [
  { id: 'principal', titulo: 'MENÚ PRINCIPAL', etiqueta: 'Menú principal' },
  { id: 'mi-trabajo', titulo: 'MI TRABAJO', etiqueta: 'Mi trabajo' },
];

/**
 * Módulos de GIRA. Cada uno tiene:
 * - id: identificador estable (lo usan el menú y PestanasModulo).
 * - etiqueta: nombre visible en el menú y en la tarjeta «Espacio de trabajo».
 * - icono: nombre de un icono de security/components/Icon.jsx.
 * - ruta: pantalla de entrada preferida del módulo.
 * - descripcion: una línea corta para la tarjeta «Espacio de trabajo» (cabe en una sola línea).
 * - roles: quién ve el módulo (es la unión de los roles de sus pantallas).
 * - prefijos: rutas extra que pertenecen al módulo (redirecciones y rutas base de App.jsx).
 * - seccion: id de la sección del menú donde aparece.
 * - variante / etiquetaNavegacion: cómo se pintan y cómo se anuncian sus pestañas internas.
 * - pantallas: pantallas hijas con su etiqueta, su ruta y sus roles.
 */
export const MODULOS = [
  {
    id: 'inicio',
    etiqueta: 'Inicio',
    icono: 'grid',
    ruta: '/inicio',
    descripcion: 'Resumen de tu sesión',
    roles: TODOS_LOS_ROLES,
    prefijos: ['/inicio'],
    seccion: 'principal',
    variante: 'botones',
    etiquetaNavegacion: 'Secciones de Inicio',
    pantallas: [],
  },
  {
    id: 'reservas',
    etiqueta: 'Reservas',
    icono: 'calendar',
    ruta: '/reservas/agenda',
    descripcion: 'Agenda y salón',
    roles: SALON,
    prefijos: ['/reservas'],
    seccion: 'principal',
    // Reservas conserva su propio diseño de pestañas (clases reservas-personal-*) y sus textos.
    variante: 'reservas',
    etiquetaNavegacion: 'Secciones de Reservas',
    pantallas: [
      { etiqueta: 'Agenda', ruta: '/reservas/agenda', roles: SALON },
      { etiqueta: 'Mapa', ruta: '/reservas/mapa', roles: SALON },
      { etiqueta: 'Configuración', ruta: '/reservas/configuracion', roles: GESTION },
    ],
  },
  {
    id: 'personal',
    etiqueta: 'Personal',
    icono: 'users',
    ruta: '/personal/empleados',
    descripcion: 'Equipo y horarios',
    roles: GESTION,
    prefijos: ['/personal'],
    seccion: 'principal',
    variante: 'botones',
    etiquetaNavegacion: 'Secciones de Personal',
    pantallas: [
      { etiqueta: 'Empleados', ruta: '/personal/empleados', roles: GESTION },
      { etiqueta: 'Ausencias', ruta: '/personal/ausencias', roles: GESTION },
      { etiqueta: 'Cargos', ruta: '/personal/cargos', roles: SOLO_ADMINISTRADOR },
      { etiqueta: 'Equipo en vivo', ruta: '/personal/equipo-en-vivo', roles: GESTION },
    ],
  },
  {
    id: 'inventario',
    etiqueta: 'Inventario',
    icono: 'box',
    ruta: '/inventario/insumos',
    descripcion: 'Insumos y recetas',
    roles: CONSULTA_INVENTARIO,
    prefijos: ['/inventario'],
    seccion: 'principal',
    // Inventario conserva su propio diseño de pestañas (clases inv-tab*) y sus textos.
    variante: 'inventario',
    etiquetaNavegacion: 'Secciones de inventario',
    pantallas: [
      { etiqueta: 'Insumos', ruta: '/inventario/insumos', roles: CONSULTA_INVENTARIO },
      { etiqueta: 'Platos y recetas', ruta: '/inventario/platos', roles: CONSULTA_INVENTARIO },
      { etiqueta: 'Movimientos', ruta: '/inventario/movimientos', roles: CONSULTA_INVENTARIO },
      { etiqueta: 'Kardex', ruta: '/inventario/kardex', roles: GESTION_Y_SUPERVISION },
      { etiqueta: 'Alertas', ruta: '/inventario/alertas', roles: GESTION_Y_SUPERVISION },
      { etiqueta: 'Proyección', ruta: '/inventario/proyeccion', roles: GESTION_Y_SUPERVISION },
      { etiqueta: 'Catálogos', ruta: '/inventario/catalogos', roles: GESTION },
    ],
  },
  {
    id: 'analitica',
    etiqueta: 'Analítica',
    icono: 'grid',
    ruta: '/analitica/dashboard',
    descripcion: 'Indicadores del negocio',
    roles: GESTION,
    // /gerencia/dashboard es la redirección antigua que sigue viva en App.jsx.
    prefijos: ['/analitica', '/gerencia'],
    seccion: 'principal',
    variante: 'botones',
    etiquetaNavegacion: 'Secciones de Analítica',
    pantallas: [
      { etiqueta: 'Dashboard', ruta: '/analitica/dashboard', roles: GESTION },
    ],
  },
  {
    id: 'seguridad',
    etiqueta: 'Seguridad',
    icono: 'shield',
    ruta: '/seguridad/usuarios',
    descripcion: 'Acceso y usuarios',
    roles: SOLO_ADMINISTRADOR,
    prefijos: ['/seguridad'],
    seccion: 'principal',
    // Contador de solicitudes de contraseña pendientes (solo Administrador).
    badge: true,
    variante: 'botones',
    etiquetaNavegacion: 'Secciones de Seguridad',
    pantallas: [
      { etiqueta: 'Usuarios', ruta: '/seguridad/usuarios', roles: SOLO_ADMINISTRADOR },
    ],
  },
  {
    id: 'mi-trabajo',
    etiqueta: 'Mi trabajo',
    icono: 'clock',
    ruta: '/personal/marcaciones',
    descripcion: 'Tu horario y ausencias',
    roles: TODOS_LOS_ROLES,
    // Sin prefijos propios: sus rutas viven bajo /personal y se reconocen una por una.
    prefijos: [],
    seccion: 'mi-trabajo',
    variante: 'botones',
    etiquetaNavegacion: 'Secciones de Mi trabajo',
    pantallas: [
      { etiqueta: 'Mi turno', ruta: '/personal/marcaciones', roles: TODOS_LOS_ROLES },
      { etiqueta: 'Mi horario', ruta: '/personal/mis-turnos', roles: TODOS_LOS_ROLES },
      { etiqueta: 'Mis ausencias', ruta: '/personal/mis-ausencias', roles: SIN_EMPLEADO },
      { etiqueta: 'Mi atención', ruta: '/personal/mi-atencion', roles: ATENCION_MESAS },
      { etiqueta: 'Cocina', ruta: '/personal/cocina', roles: COCINA_PLATOS },
    ],
  },
];

/** Texto de la tarjeta «Espacio de trabajo» cuando la ruta no pertenece a ningún módulo o es Inicio. */
export const ESPACIO_NEUTRO = { nombre: 'GIRA', descripcion: 'Tu espacio de trabajo' };

/** true si el usuario tiene al menos uno de los roles permitidos. */
export function tieneAlgunRol(rolesUsuario, rolesPermitidos) {
  if (!Array.isArray(rolesUsuario) || !Array.isArray(rolesPermitidos)) return false;
  return rolesPermitidos.some((rol) => rolesUsuario.includes(rol));
}

/** Módulo con ese id, o null. */
export function moduloPorId(id) {
  return MODULOS.find((modulo) => modulo.id === id) ?? null;
}

/** Pantallas del módulo que el rol puede abrir, en el orden declarado. */
export function pantallasPermitidas(modulo, rolesUsuario) {
  if (!modulo) return [];
  return modulo.pantallas.filter((pantalla) => tieneAlgunRol(rolesUsuario, pantalla.roles));
}

/** Un módulo se muestra si el rol puede entrar a al menos una de sus pantallas. */
export function puedeVerModulo(modulo, rolesUsuario) {
  if (!modulo) return false;
  if (modulo.pantallas.length === 0) return tieneAlgunRol(rolesUsuario, modulo.roles);
  return pantallasPermitidas(modulo, rolesUsuario).length > 0;
}

/** Módulos visibles para el rol; si se pasa una sección, solo los de esa sección. */
export function modulosVisibles(rolesUsuario, seccion) {
  return MODULOS.filter((modulo) => (seccion === undefined || modulo.seccion === seccion)
    && puedeVerModulo(modulo, rolesUsuario));
}

/**
 * Ruta a la que lleva la entrada del módulo en el menú: su pantalla de entrada si el rol la puede
 * abrir y, si no, la primera pantalla permitida.
 */
export function rutaEntrada(modulo, rolesUsuario) {
  if (!modulo) return '/inicio';
  const permitidas = pantallasPermitidas(modulo, rolesUsuario);
  if (permitidas.length === 0) return modulo.ruta;
  return permitidas.some((pantalla) => pantalla.ruta === modulo.ruta) ? modulo.ruta : permitidas[0].ruta;
}

/**
 * Rutas que el personal puede abrir sin turno abierto (regla de ponche): Inicio, Mi turno (para ponchar),
 * cambiar contraseña y la pantalla de acceso denegado. Todo lo demás se bloquea hasta la entrada.
 * El Administrador no tiene esta restricción.
 */
export const RUTAS_SIN_PONCHE = ['/inicio', '/personal/marcaciones', '/perfil/cambiar-password', '/acceso-denegado'];

/** true si la ruta se puede abrir sin haber ponchado la entrada. */
export function rutaLibreSinPonche(ruta) {
  if (typeof ruta !== 'string' || ruta === '') return false;
  const limpia = ruta.length > 1 && ruta.endsWith('/') ? ruta.slice(0, -1) : ruta;
  return RUTAS_SIN_PONCHE.includes(limpia);
}

function coincidePrefijo(ruta, prefijo) {
  return ruta === prefijo || ruta.startsWith(`${prefijo}/`);
}

/**
 * Módulo al que pertenece una ruta. La coincidencia es por prefijo (así /seguridad/usuarios/nuevo
 * sigue siendo Seguridad) y gana el prefijo más largo, que es lo que separa /personal/mis-turnos
 * («Mi trabajo») de /personal/empleados («Personal»). Devuelve null para las rutas transversales
 * (/acceso-denegado, /perfil/cambiar-password) y las públicas.
 */
export function moduloDeRuta(ruta) {
  if (typeof ruta !== 'string' || ruta === '') return null;
  const limpia = ruta.length > 1 && ruta.endsWith('/') ? ruta.slice(0, -1) : ruta;
  let encontrado = null;
  let largoMayor = -1;
  for (const modulo of MODULOS) {
    const candidatos = [...modulo.prefijos, ...modulo.pantallas.map((pantalla) => pantalla.ruta)];
    for (const prefijo of candidatos) {
      if (coincidePrefijo(limpia, prefijo) && prefijo.length > largoMayor) {
        largoMayor = prefijo.length;
        encontrado = modulo;
      }
    }
  }
  return encontrado;
}

/** Nombre y descripción del módulo actual para la tarjeta «Espacio de trabajo». */
export function espacioDeTrabajo(ruta) {
  const modulo = moduloDeRuta(ruta);
  if (!modulo || modulo.id === 'inicio') return ESPACIO_NEUTRO;
  return { nombre: modulo.etiqueta, descripcion: modulo.descripcion };
}
