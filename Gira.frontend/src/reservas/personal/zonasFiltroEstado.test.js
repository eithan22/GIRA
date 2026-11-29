// Filtro Activas / Inactivas / Todas de las zonas: orden (activas primero, inactivas al final), etiquetas
// con la palabra «inactiva» (el estado nunca se dice solo con el color ni con la posición), opciones
// deshabilitadas donde se ASIGNA una zona y el caso de editar una mesa cuya zona ya está inactiva.
// Se corre con el ejecutor de Node, sin instalar nada:
//   node --test src/reservas/personal/zonasFiltroEstado.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TAMANO_PAGINA_SALON,
  activaDeFiltro,
  filtrarZonasPorEstado,
  opcionesFiltroZona,
  ordenarZonasPorEstado,
  zonasParaMesa,
} from './reservasPersonalFormato.js';
import { etiquetaZonaFiltro, etiquetaZonaMesa } from './reservasPersonalTextos.js';

const CARPETA = path.dirname(fileURLToPath(import.meta.url));

// Como llegan del servidor (GET /api/zonas y el mapa de ocupación): sin ningún orden garantizado por estado.
const ZONAS = [
  { id: 'z2', nombre: 'Terraza', activa: true },
  { id: 'z1', nombre: 'Patio', activa: false },
  { id: 'z3', nombre: 'Barra', activa: true },
  { id: 'z4', nombre: 'Altillo', activa: false },
];

const ids = (lista) => lista.map((zona) => zona.id);

test('ordenarZonasPorEstado: activas primero y inactivas al final, cada grupo por nombre', () => {
  assert.deepEqual(ids(ordenarZonasPorEstado(ZONAS)), ['z3', 'z2', 'z4', 'z1']);
  assert.deepEqual(ordenarZonasPorEstado([]), []);
  assert.deepEqual(ordenarZonasPorEstado(undefined), []);
});

test('ordenarZonasPorEstado no toca la lista original y es estable (aplicarlo dos veces da lo mismo)', () => {
  const copia = [...ZONAS];
  const unaVez = ordenarZonasPorEstado(ZONAS);
  assert.deepEqual(ZONAS, copia);
  assert.deepEqual(ids(ordenarZonasPorEstado(unaVez)), ids(unaVez));
});

test('el orden se aplica a la página recibida y cada página queda igual al volver a ella (paginación)', () => {
  // La lista del servidor viene paginada de 20 en 20: el orden entre páginas lo da el servidor y el cliente
  // solo reordena lo que recibió. Lo que se comprueba es que una misma página siempre se vea igual.
  const muchas = Array.from({ length: TAMANO_PAGINA_SALON * 2 }, (_valor, indice) => ({
    id: `z${indice}`,
    nombre: `Zona ${String(indice).padStart(2, '0')}`,
    activa: indice % 2 === 0,
  }));
  const pagina = (numero) => muchas.slice((numero - 1) * TAMANO_PAGINA_SALON, numero * TAMANO_PAGINA_SALON);

  const primera = ordenarZonasPorEstado(pagina(1));
  const segunda = ordenarZonasPorEstado(pagina(2));
  assert.deepEqual(ids(primera), ids(ordenarZonasPorEstado(pagina(1))));
  assert.deepEqual(ids(ordenarZonasPorEstado(pagina(2))), ids(segunda));
  // Dentro de cada página, ninguna activa queda después de una inactiva.
  for (const lista of [primera, segunda]) {
    const estados = lista.map((zona) => zona.activa);
    assert.deepEqual(estados, [...estados].sort((a, b) => Number(b) - Number(a)));
    assert.equal(lista.length, TAMANO_PAGINA_SALON);
  }
});

test('filtrarZonasPorEstado: los tres filtros, con el mismo orden', () => {
  assert.deepEqual(ids(filtrarZonasPorEstado(ZONAS, 'todas')), ['z3', 'z2', 'z4', 'z1']);
  assert.deepEqual(ids(filtrarZonasPorEstado(ZONAS, 'activas')), ['z3', 'z2']);
  assert.deepEqual(ids(filtrarZonasPorEstado(ZONAS, 'inactivas')), ['z4', 'z1']);
  // Sin filtro (o con uno desconocido) se comporta como «todas», igual que activaDeFiltro.
  assert.equal(activaDeFiltro('todas'), undefined);
  assert.deepEqual(ids(filtrarZonasPorEstado(ZONAS)), ['z3', 'z2', 'z4', 'z1']);
  assert.deepEqual(filtrarZonasPorEstado(undefined, 'activas'), []);
});

test('opcionesFiltroZona: las inactivas sí se pueden elegir, van al final y llevan «(inactiva)»', () => {
  const opciones = opcionesFiltroZona(ZONAS);
  assert.deepEqual(opciones.map((opcion) => opcion.etiqueta), [
    'Barra', 'Terraza', 'Altillo (inactiva)', 'Patio (inactiva)',
  ]);
  // Ninguna opción del filtro se deshabilita: filtrar mesas de una zona ya inactiva es un caso real.
  assert.ok(opciones.every((opcion) => !('deshabilitada' in opcion)));
  assert.deepEqual(ids(opcionesFiltroZona(ZONAS, 'inactivas')), ['z4', 'z1']);
  assert.equal(etiquetaZonaFiltro({ nombre: 'Patio', activa: false }), 'Patio (inactiva)');
  assert.equal(etiquetaZonaFiltro({ nombre: 'Patio', activa: true }), 'Patio');
});

test('zonasParaMesa: al asignar la zona de una mesa, las inactivas van al final y deshabilitadas', () => {
  const opciones = zonasParaMesa(ZONAS);
  assert.deepEqual(ids(opciones), ['z3', 'z2', 'z4', 'z1']);
  assert.deepEqual(opciones.map((zona) => zona.deshabilitada), [false, false, true, true]);
  assert.ok(opciones.every((zona) => zona.actual === false));
});

test('zonasParaMesa: una mesa que ya está en una zona inactiva conserva esa zona como la actual', () => {
  const opciones = zonasParaMesa(ZONAS, 'z1');
  const actual = opciones.find((zona) => zona.id === 'z1');
  assert.equal(actual.actual, true);
  // Sigue deshabilitada (no se puede volver a elegir), pero no desaparece: el valor guardado no se pierde.
  assert.equal(actual.deshabilitada, true);
  assert.equal(etiquetaZonaMesa(actual), 'Patio (inactiva, actual)');
  assert.equal(opciones.length, ZONAS.length);
});

test('etiquetaZonaMesa: activa sin etiqueta, inactiva con «(inactiva)» y la actual con «(inactiva, actual)»', () => {
  assert.equal(etiquetaZonaMesa({ nombre: 'Barra', activa: true, actual: false }), 'Barra');
  assert.equal(etiquetaZonaMesa({ nombre: 'Barra', activa: true, actual: true }), 'Barra');
  assert.equal(etiquetaZonaMesa({ nombre: 'Altillo', activa: false, actual: false }), 'Altillo (inactiva)');
  assert.equal(etiquetaZonaMesa({ nombre: 'Altillo', activa: false, actual: true }), 'Altillo (inactiva, actual)');
});

test('las pantallas que listan zonas usan FiltroEstadoSalon y las funciones compartidas', () => {
  const archivo = (ruta) => fs.readFileSync(path.join(CARPETA, ruta), 'utf8');

  // Pestañas Zonas y Mesas de Configuración: el filtro de estado ya está en la sección genérica.
  const seccion = archivo('components/SeccionSalon.jsx');
  assert.match(seccion, /FiltroEstadoSalon/);
  assert.match(seccion, /opcionesFiltroZona\(zonas\.zonas\)/);
  assert.match(archivo('components/SeccionZonas.jsx'), /ordenarFilas=\{ordenarZonasPorEstado\}/);

  // Mapa de mesas: mismo control de filtro, sobre las zonas que trae el mapa.
  const mapa = archivo('pages/MapaPersonal.jsx');
  assert.match(mapa, /FiltroEstadoSalon/);
  assert.match(mapa, /filtrarZonasPorEstado\(agruparMesasPorZona\(mapa\), filtroZonas\)/);

  // Formulario de la mesa: opciones deshabilitadas y etiqueta compartida, sin armar el texto a mano.
  const panelMesa = archivo('components/PanelMesa.jsx');
  assert.match(panelMesa, /disabled=\{zona\.deshabilitada\}/);
  assert.match(panelMesa, /etiquetaZonaMesa\(zona\)/);

  // Las zonas se piden en un solo sitio (useZonasSalon); las pantallas no vuelven a llamar al servicio.
  for (const ruta of ['components/SeccionSalon.jsx', 'components/PanelMesa.jsx', 'pages/MapaPersonal.jsx']) {
    assert.doesNotMatch(archivo(ruta), /listarZonas/, `${ruta}: duplica la carga de zonas`);
  }
  assert.match(archivo('pages/ConfiguracionPersonal.jsx'), /useZonasSalon\(\)/);
});
