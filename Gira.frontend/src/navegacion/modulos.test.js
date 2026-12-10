// Contrato de la navegación por módulos. Cada rol tiene que ver exactamente los mismos módulos,
// pestañas y rutas que veía con el menú plano de 15 entradas: esta reorganización no da ni quita
// acceso a nadie. Se corre con:
//   node --test src/navegacion/modulos.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ESPACIO_NEUTRO,
  MODULOS,
  RUTAS_SIN_PONCHE,
  rutaLibreSinPonche,
  SECCIONES,
  TODOS_LOS_ROLES,
  espacioDeTrabajo,
  moduloDeRuta,
  moduloPorId,
  modulosVisibles,
  pantallasPermitidas,
  puedeVerModulo,
  rutaEntrada,
  tieneAlgunRol,
} from './modulos.js';
import { ROLES_ATENDER, ROLES_CONSULTAR, ROLES_GESTIONAR } from '../inventario/inventarioFormato.js';
import {
  ETIQUETA_NAVEGACION_RESERVAS,
  TEXTO_PESTANA_AGENDA,
  TEXTO_PESTANA_CONFIGURACION,
  TEXTO_PESTANA_MAPA,
} from '../reservas/personal/reservasPersonalTextos.js';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));
const APP = fs.readFileSync(path.join(CARPETA, '../App.jsx'), 'utf8');

const etiquetas = (lista) => lista.map((elemento) => elemento.etiqueta);

/**
 * Tabla de control: lo que cada rol veía en el menú plano, traducido a módulos y pestañas.
 * `menu` son las entradas de la sección principal; `miTrabajo`, las de la sección separada;
 * `pestanas`, la navegación interna de cada módulo; `entrada`, a dónde lleva cada entrada del menú.
 */
const CONTRATO = {
  Administrador: {
    menu: ['Inicio', 'Reservas', 'Inventario', 'Personal', 'Analítica', 'Seguridad'],
    miTrabajo: ['Mi trabajo'],
    pestanas: {
      inicio: [],
      reservas: ['Agenda', 'Mapa', 'Configuración'],
      personal: ['Empleados', 'Ausencias', 'Cargos', 'Equipo en vivo'],
      inventario: ['Insumos', 'Platos y recetas', 'Movimientos', 'Kardex', 'Alertas', 'Proyección', 'Catálogos'],
      analitica: ['Dashboard'],
      seguridad: ['Usuarios'],
      'mi-trabajo': ['Mi turno', 'Mi horario', 'Mis ausencias', 'Mi atención', 'Cocina'],
    },
    entrada: {
      inicio: '/inicio',
      reservas: '/reservas/agenda',
      personal: '/personal/empleados',
      inventario: '/inventario/insumos',
      analitica: '/analitica/dashboard',
      seguridad: '/seguridad/usuarios',
      'mi-trabajo': '/personal/marcaciones',
    },
  },
  Gerente: {
    menu: ['Inicio', 'Reservas', 'Inventario', 'Personal', 'Analítica'],
    miTrabajo: ['Mi trabajo'],
    pestanas: {
      inicio: [],
      reservas: ['Agenda', 'Mapa', 'Configuración'],
      personal: ['Empleados', 'Ausencias', 'Equipo en vivo'],
      inventario: ['Insumos', 'Platos y recetas', 'Movimientos', 'Kardex', 'Alertas', 'Proyección', 'Catálogos'],
      analitica: ['Dashboard'],
      seguridad: [],
      'mi-trabajo': ['Mi turno', 'Mi horario', 'Mis ausencias', 'Mi atención', 'Cocina'],
    },
    entrada: {
      inicio: '/inicio',
      reservas: '/reservas/agenda',
      personal: '/personal/empleados',
      inventario: '/inventario/insumos',
      analitica: '/analitica/dashboard',
      'mi-trabajo': '/personal/marcaciones',
    },
  },
  Supervisor: {
    menu: ['Inicio', 'Reservas', 'Inventario'],
    miTrabajo: ['Mi trabajo'],
    pestanas: {
      inicio: [],
      reservas: ['Agenda', 'Mapa'],
      personal: [],
      inventario: ['Insumos', 'Platos y recetas', 'Movimientos', 'Kardex', 'Alertas', 'Proyección'],
      analitica: [],
      seguridad: [],
      'mi-trabajo': ['Mi turno', 'Mi horario', 'Mis ausencias'],
    },
    entrada: {
      inicio: '/inicio',
      reservas: '/reservas/agenda',
      inventario: '/inventario/insumos',
      'mi-trabajo': '/personal/marcaciones',
    },
  },
  Mesero: {
    menu: ['Inicio', 'Reservas'],
    miTrabajo: ['Mi trabajo'],
    pestanas: {
      inicio: [],
      reservas: ['Agenda', 'Mapa'],
      personal: [],
      inventario: [],
      analitica: [],
      seguridad: [],
      'mi-trabajo': ['Mi turno', 'Mi horario', 'Mis ausencias', 'Mi atención'],
    },
    entrada: {
      inicio: '/inicio',
      reservas: '/reservas/agenda',
      'mi-trabajo': '/personal/marcaciones',
    },
  },
  Cocina: {
    menu: ['Inicio', 'Inventario'],
    miTrabajo: ['Mi trabajo'],
    pestanas: {
      inicio: [],
      reservas: [],
      personal: [],
      inventario: ['Insumos', 'Platos y recetas', 'Movimientos'],
      analitica: [],
      seguridad: [],
      'mi-trabajo': ['Mi turno', 'Mi horario', 'Mis ausencias', 'Cocina'],
    },
    entrada: {
      inicio: '/inicio',
      inventario: '/inventario/insumos',
      'mi-trabajo': '/personal/marcaciones',
    },
  },
};

// --- Módulos y pestañas visibles por rol ---

for (const [rol, esperado] of Object.entries(CONTRATO)) {
  test(`${rol}: ve exactamente estos módulos en el menú principal`, () => {
    assert.deepEqual(etiquetas(modulosVisibles([rol], 'principal')), esperado.menu);
  });

  test(`${rol}: ve exactamente estos módulos en «Mi trabajo»`, () => {
    assert.deepEqual(etiquetas(modulosVisibles([rol], 'mi-trabajo')), esperado.miTrabajo);
  });

  test(`${rol}: las pestañas de cada módulo son las esperadas`, () => {
    for (const [id, pestanas] of Object.entries(esperado.pestanas)) {
      assert.deepEqual(etiquetas(pantallasPermitidas(moduloPorId(id), [rol])), pestanas, id);
    }
  });

  test(`${rol}: cada entrada del menú lleva a su pantalla de entrada`, () => {
    for (const [id, ruta] of Object.entries(esperado.entrada)) {
      assert.equal(rutaEntrada(moduloPorId(id), [rol]), ruta, id);
    }
  });

  test(`${rol}: solo se muestran los módulos donde tiene al menos una pantalla`, () => {
    const visibles = [...esperado.menu, ...esperado.miTrabajo];
    for (const modulo of MODULOS) {
      assert.equal(puedeVerModulo(modulo, [rol]), visibles.includes(modulo.etiqueta), modulo.id);
    }
  });
}

test('todos los roles juntos ven todos los módulos', () => {
  assert.deepEqual(etiquetas(modulosVisibles(TODOS_LOS_ROLES)), MODULOS.map((modulo) => modulo.etiqueta));
});

test('sin sesión o con un rol desconocido no se muestra ningún módulo', () => {
  assert.deepEqual(modulosVisibles(undefined), []);
  assert.deepEqual(modulosVisibles([]), []);
  assert.deepEqual(modulosVisibles(['Cliente']), []);
});

test('tieneAlgunRol no revienta con datos incompletos', () => {
  assert.equal(tieneAlgunRol(['Mesero'], ['Mesero', 'Cocina']), true);
  assert.equal(tieneAlgunRol(['Mesero'], ['Cocina']), false);
  assert.equal(tieneAlgunRol(null, ['Cocina']), false);
  assert.equal(tieneAlgunRol(['Cocina'], undefined), false);
});

// --- Coherencia interna de la tabla de módulos ---

test('los ids, las etiquetas y las rutas de entrada no se repiten', () => {
  const ids = MODULOS.map((modulo) => modulo.id);
  assert.equal(new Set(ids).size, ids.length);
  const nombres = MODULOS.map((modulo) => modulo.etiqueta);
  assert.equal(new Set(nombres).size, nombres.length);
  const rutas = MODULOS.flatMap((modulo) => modulo.pantallas.map((pantalla) => pantalla.ruta));
  assert.equal(new Set(rutas).size, rutas.length);
});

test('los roles de cada módulo son la unión de los roles de sus pantallas', () => {
  for (const modulo of MODULOS) {
    if (modulo.pantallas.length === 0) continue;
    const union = TODOS_LOS_ROLES.filter((rol) => modulo.pantallas.some((pantalla) => pantalla.roles.includes(rol)));
    assert.deepEqual([...modulo.roles].sort(), union.sort(), modulo.id);
  }
});

test('cada módulo tiene un icono, una descripción corta y una sección conocida', () => {
  const secciones = SECCIONES.map((seccion) => seccion.id);
  for (const modulo of MODULOS) {
    assert.ok(modulo.icono, modulo.id);
    assert.ok(modulo.descripcion.length > 0 && modulo.descripcion.length <= 30, `${modulo.id}: ${modulo.descripcion}`);
    assert.ok(secciones.includes(modulo.seccion), modulo.id);
    assert.ok(modulo.etiquetaNavegacion.length > 0, modulo.id);
  }
});

test('la ruta de entrada de cada módulo es una de sus pantallas (salvo Inicio, que no tiene pestañas)', () => {
  for (const modulo of MODULOS) {
    if (modulo.pantallas.length === 0) continue;
    assert.ok(modulo.pantallas.some((pantalla) => pantalla.ruta === modulo.ruta), modulo.id);
  }
});

// --- Módulo activo por ruta (coincidencia por prefijo) ---

test('la ruta actual decide el módulo activo, también en las rutas hijas y las redirecciones', () => {
  const casos = {
    '/inicio': 'inicio',
    '/reservas': 'reservas',
    '/reservas/agenda': 'reservas',
    '/reservas/mapa': 'reservas',
    '/reservas/visitas': 'reservas',
    '/reservas/configuracion': 'reservas',
    '/personal': 'personal',
    '/personal/empleados': 'personal',
    '/inventario': 'inventario',
    '/inventario/kardex': 'inventario',
    '/analitica/dashboard': 'analitica',
    '/gerencia/dashboard': 'analitica',
    '/seguridad/usuarios': 'seguridad',
    '/seguridad/usuarios/nuevo': 'seguridad',
    '/seguridad/usuarios/7f3a/editar': 'seguridad',
    '/personal/marcaciones': 'mi-trabajo',
    '/personal/mis-turnos': 'mi-trabajo',
    '/personal/equipo-en-vivo': 'personal',
    '/personal/mis-ausencias': 'mi-trabajo',
  };
  for (const [ruta, id] of Object.entries(casos)) {
    assert.equal(moduloDeRuta(ruta)?.id, id, ruta);
  }
});

test('las pantallas de «Mi trabajo» no activan el módulo Personal aunque compartan el prefijo /personal', () => {
  assert.equal(moduloDeRuta('/personal/mis-ausencias').id, 'mi-trabajo');
  assert.equal(moduloDeRuta('/personal/marcaciones').id, 'mi-trabajo');
  assert.equal(moduloDeRuta('/personal/mis-turnos').id, 'mi-trabajo');
  assert.equal(moduloDeRuta('/personal/equipo-en-vivo').id, 'personal');
  assert.equal(moduloDeRuta('/personal/empleados').id, 'personal');
});

test('las rutas transversales y las públicas no pertenecen a ningún módulo', () => {
  for (const ruta of ['/', '/acceso-denegado', '/perfil/cambiar-password', '/login', '/reservar', '/mi-reserva']) {
    assert.equal(moduloDeRuta(ruta), null, ruta);
  }
  assert.equal(moduloDeRuta(''), null);
  assert.equal(moduloDeRuta(undefined), null);
});

test('sin ponche solo se abren Inicio, Mi turno, cambiar contraseña y acceso denegado', () => {
  assert.equal(rutaLibreSinPonche('/inicio'), true);
  assert.equal(rutaLibreSinPonche('/personal/marcaciones'), true);
  assert.equal(rutaLibreSinPonche('/personal/marcaciones/'), true);
  assert.equal(rutaLibreSinPonche('/perfil/cambiar-password'), true);
  assert.equal(rutaLibreSinPonche('/acceso-denegado'), true);
  assert.equal(rutaLibreSinPonche('/personal/mi-atencion'), false);
  assert.equal(rutaLibreSinPonche('/personal/mis-turnos'), false);
  assert.equal(rutaLibreSinPonche('/inventario/insumos'), false);
  assert.equal(rutaLibreSinPonche(''), false);
  assert.equal(rutaLibreSinPonche(null), false);
});

test('todas las rutas libres sin ponche existen en App.jsx', () => {
  const rutas = rutasDeApp();
  for (const ruta of RUTAS_SIN_PONCHE) {
    assert.ok(rutas.includes(ruta), `${ruta} no está en App.jsx`);
  }
});

test('la barra final no cambia el módulo', () => {
  assert.equal(moduloDeRuta('/reservas/agenda/').id, 'reservas');
});

// --- Tarjeta «Espacio de trabajo» ---

test('la tarjeta muestra el módulo actual con su descripción corta', () => {
  assert.deepEqual(espacioDeTrabajo('/seguridad/usuarios'), { nombre: 'Seguridad', descripcion: 'Acceso y usuarios' });
  assert.deepEqual(espacioDeTrabajo('/reservas/mapa'), { nombre: 'Reservas', descripcion: 'Agenda y salón' });
  assert.deepEqual(espacioDeTrabajo('/personal/mis-turnos'), { nombre: 'Mi trabajo', descripcion: 'Tu horario y ausencias' });
});

test('en Inicio y en las rutas sin módulo la tarjeta usa un texto neutro', () => {
  assert.deepEqual(espacioDeTrabajo('/inicio'), ESPACIO_NEUTRO);
  assert.deepEqual(espacioDeTrabajo('/perfil/cambiar-password'), ESPACIO_NEUTRO);
  assert.deepEqual(espacioDeTrabajo('/acceso-denegado'), ESPACIO_NEUTRO);
});

// --- Cobertura contra las rutas reales de App.jsx ---

// Rutas que a propósito no pertenecen a ningún módulo: las públicas (sin menú) y las transversales.
const RUTAS_SIN_MODULO = [
  '/login',
  '/recuperar-password',
  '/reservar',
  '/mi-reserva',
  '/acceso-denegado',
  '/perfil/cambiar-password',
];

function rutasDeApp() {
  const encontradas = [...APP.matchAll(/path="([^"]+)"/g)].map((coincidencia) => coincidencia[1]);
  assert.ok(encontradas.length > 20, 'no se pudieron leer las rutas de App.jsx');
  return [...new Set(encontradas)]
    .filter((ruta) => ruta !== '*')
    .map((ruta) => (ruta.startsWith('/') ? ruta : `/${ruta}`));
}

test('ninguna ruta de App.jsx queda sin pertenecer a un módulo', () => {
  const huerfanas = rutasDeApp()
    .filter((ruta) => !RUTAS_SIN_MODULO.includes(ruta))
    .filter((ruta) => moduloDeRuta(ruta) === null);
  assert.deepEqual(huerfanas, []);
});

test('todas las pantallas de modulos.js existen como ruta en App.jsx', () => {
  const rutas = rutasDeApp();
  for (const modulo of MODULOS) {
    assert.ok(rutas.includes(modulo.ruta), `${modulo.id}: falta ${modulo.ruta} en App.jsx`);
    for (const pantalla of modulo.pantallas) {
      assert.ok(rutas.includes(pantalla.ruta), `${modulo.id}: falta ${pantalla.ruta} en App.jsx`);
    }
  }
});

test('las rutas sin módulo de la lista siguen existiendo en App.jsx', () => {
  const rutas = rutasDeApp();
  for (const ruta of RUTAS_SIN_MODULO) {
    assert.ok(rutas.includes(ruta), ruta);
  }
});

// --- Sin textos ni roles duplicados con los módulos dueños ---

test('los roles de las pestañas de Inventario son los mismos de inventarioFormato.js', () => {
  const porRuta = Object.fromEntries(moduloPorId('inventario').pantallas.map((p) => [p.ruta, p.roles]));
  assert.deepEqual(porRuta['/inventario/insumos'], ROLES_CONSULTAR);
  assert.deepEqual(porRuta['/inventario/platos'], ROLES_CONSULTAR);
  assert.deepEqual(porRuta['/inventario/movimientos'], ROLES_CONSULTAR);
  assert.deepEqual(porRuta['/inventario/kardex'], ROLES_ATENDER);
  assert.deepEqual(porRuta['/inventario/alertas'], ROLES_ATENDER);
  assert.deepEqual(porRuta['/inventario/proyeccion'], ROLES_ATENDER);
  assert.deepEqual(porRuta['/inventario/catalogos'], ROLES_GESTIONAR);
});

test('las pestañas de Reservas conservan los textos de reservasPersonalTextos.js', () => {
  const reservas = moduloPorId('reservas');
  assert.equal(reservas.etiquetaNavegacion, ETIQUETA_NAVEGACION_RESERVAS);
  assert.deepEqual(etiquetas(reservas.pantallas), [TEXTO_PESTANA_AGENDA, TEXTO_PESTANA_MAPA, TEXTO_PESTANA_CONFIGURACION]);
});

// Cada grupo <RequireRole roles={[...]}> de App.jsx con sus rutas (los grupos no se anidan entre sí).
function rolesPorRutaDeApp() {
  const roles = new Map();
  for (const grupo of APP.matchAll(/RequireRole roles=\{\[([^\]]*)\]\} \/>\}>((?:\s*<Route path="[^"]+"[^\n]*\/>)+)/g)) {
    const permitidos = [...grupo[1].matchAll(/'([^']+)'/g)].map((r) => r[1]);
    for (const [, ruta] of grupo[2].matchAll(/path="([^"]+)"/g)) {
      roles.set(`/${ruta}`, permitidos);
    }
  }
  return roles;
}

test('quien ve una pantalla en el menú también puede abrirla (RequireRole de App.jsx)', () => {
  const roles = rolesPorRutaDeApp();
  assert.deepEqual(roles.get('/personal/empleados'), ['Administrador', 'Gerente']);
  for (const modulo of MODULOS) {
    for (const pantalla of modulo.pantallas) {
      const permitidos = roles.get(pantalla.ruta);
      if (!permitidos) continue; // rutas fuera de un grupo con roles (solo piden sesión)
      for (const rol of pantalla.roles ?? modulo.roles) {
        assert.ok(permitidos.includes(rol), `${rol} ve ${pantalla.ruta} en el menú pero App.jsx no lo deja entrar`);
      }
    }
  }
});

test('Empleado solo ve Inicio y, en Mi trabajo, Mi turno y Mi horario', () => {
  const empleado = ['Empleado'];
  const visibles = SECCIONES.flatMap((seccion) => modulosVisibles(empleado, seccion.id)).map((modulo) => modulo.id);
  assert.deepEqual(visibles, ['inicio', 'mi-trabajo']);
  assert.deepEqual(etiquetas(pantallasPermitidas(moduloPorId('mi-trabajo'), empleado)), ['Mi turno', 'Mi horario']);
});

test('Mis ausencias no aparece para Empleado, pero sí para el resto del personal', () => {
  const ausencias = moduloPorId('mi-trabajo').pantallas.find((pantalla) => pantalla.ruta === '/personal/mis-ausencias');
  assert.ok(!ausencias.roles.includes('Empleado'));
  assert.ok(ausencias.roles.includes('Mesero'));
});
