import { useRef, useState } from 'react';
import Aviso from '../../components/Aviso.jsx';
import { useListaSalon } from '../hooks/useListaSalon.js';
import { TAMANO_PAGINA_SALON, activaDeFiltro, opcionesFiltroZona } from '../reservasPersonalFormato.js';
import {
  AVISO_ZONAS_TRUNCADAS,
  RECURSOS_SALON,
  TEXTO_DESACTIVAR,
  TEXTO_EDITAR,
  TEXTO_FILTRO_ZONA_TODAS,
  TEXTO_REACTIVAR,
  TEXTO_ZONAS_NO_CARGARON,
  textoConteoSalon,
  textoEstadoCambiado,
  textoSinElementos,
} from '../reservasPersonalTextos.js';
import EstadoPagina from './EstadoPagina.jsx';
import FiltroEstadoSalon from './FiltroEstadoSalon.jsx';
import PaginacionPersonal from './PaginacionPersonal.jsx';
import PanelCambioEstado from './PanelCambioEstado.jsx';
import TablaSalon from './TablaSalon.jsx';

/** Cifras de las mesas mostradas (solo cuando caben todas en la página, para que los totales sean exactos). */
function ResumenMesas({ filas, filtrada }) {
  const activas = filas.filter((mesa) => mesa.activa);
  const capacidades = activas.map((mesa) => Number(mesa.capacidad) || 0);
  const cifras = [
    [filas.length, filtrada ? 'Mesas en la zona' : 'Mesas en total'],
    [activas.length, 'Mesas activas'],
    [capacidades.reduce((suma, c) => suma + c, 0), 'Capacidad total'],
    [capacidades.length ? Math.max(...capacidades) : 0, 'Capacidad máxima por mesa'],
  ];
  return (
    <section aria-label="Resumen de mesas" className="reservas-salon-kpis">
      {cifras.map(([valor, texto]) => (
        <div key={texto}><strong>{valor}</strong><span>{texto}</span></div>
      ))}
    </section>
  );
}

/**
 * Sección genérica de Configuración (zonas, mesas o franjas): filtros, lista paginada de 20, botón
 * de crear y los paneles de crear/editar y de cambiar estado. Tras guardar, la fila se actualiza con
 * la respuesta del servidor sin recargar la lista (al crear se recarga, porque la posición cambia) y
 * `onCambio` avisa para refrescar las listas que dependen de este recurso.
 * `Formulario` es el panel de crear/editar del recurso; `zonas` (mesas) alimenta el filtro y el aviso
 * de más de 100 zonas. `ordenarFilas` reordena las filas de la página antes de dibujarlas (las zonas
 * ponen las inactivas al final); el orden entre páginas lo sigue dando el servidor.
 */
export default function SeccionSalon({
  recurso, titulo, columnas, Formulario, nombreDe, zonas, filtroZona = false, ordenarFilas,
  onCambio, referenciaTitulo,
}) {
  const textos = RECURSOS_SALON[recurso];
  const [filtroEstado, setFiltroEstado] = useState('todas');
  const [zonaId, setZonaId] = useState('');
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState(null); // { tipo: 'crear' | 'editar' | 'estado', item? }
  const [mensaje, setMensaje] = useState('');
  const origenRef = useRef(null);
  const tituloRef = useRef(null);

  const lista = useListaSalon({
    recurso, activa: activaDeFiltro(filtroEstado), zonaId: zonaId || undefined, page,
  });

  const conFiltros = filtroEstado !== 'todas' || zonaId !== '';
  const filas = ordenarFilas ? ordenarFilas(lista.items) : lista.items;

  function cambiarFiltro(poner) {
    return (valor) => { poner(valor); setPage(1); setMensaje(''); };
  }

  function abrir(nuevo, boton) {
    origenRef.current = boton;
    setMensaje('');
    setPanel(nuevo);
  }

  function alGuardar(dto, esNuevo) {
    setPanel(null);
    if (esNuevo) lista.recargar();
    else lista.reemplazar(dto);
    setMensaje(esNuevo ? textos.creada : textos.actualizada);
    onCambio?.(dto);
  }

  function alCambiarEstado(dto) {
    setPanel(null);
    lista.reemplazar(dto);
    setMensaje(textoEstadoCambiado(textos.singular, dto.activa));
    onCambio?.(dto);
  }

  const acciones = (fila) => (
    <>
      <button
        type="button"
        className="reservas-icono-accion"
        title={TEXTO_EDITAR}
        onClick={(evento) => abrir({ tipo: 'editar', item: fila }, evento.currentTarget)}
        aria-label={`${TEXTO_EDITAR} ${textos.singular} ${nombreDe(fila)}`}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20l4.2-1 10-10a2.1 2.1 0 00-3-3l-10 10L4 20z" /><path d="M13.5 7.5l3 3" /></svg>
      </button>
      <button
        type="button"
        className={`reservas-icono-accion${fila.activa ? ' reservas-icono-accion--peligro' : ''}`}
        title={fila.activa ? TEXTO_DESACTIVAR : TEXTO_REACTIVAR}
        onClick={(evento) => abrir({ tipo: 'estado', item: fila }, evento.currentTarget)}
        aria-label={`${fila.activa ? TEXTO_DESACTIVAR : TEXTO_REACTIVAR} ${textos.singular} ${nombreDe(fila)}`}
      >
        {fila.activa ? (
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
        ) : (
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 017.5-2" /></svg>
        )}
      </button>
    </>
  );

  return (
    <section className="reservas-personal-seccion reservas-personal-seccion--tarjeta" aria-labelledby={`seccion-${recurso}`}>
      <div className="reservas-personal-resumen reservas-salon-cab">
        <div>
          <h2 id={`seccion-${recurso}`} ref={tituloRef} tabIndex={-1} className="reservas-personal-subtitulo">{titulo}</h2>
          {/* Con la lista vacía solo se anuncia el aviso de «no hay…», no también el conteo (sería doble). */}
          <p className="reservas-personal-conteo" role="status" aria-live="polite">
            {lista.estado === 'listo' && filas.length > 0 ? textoConteoSalon(lista.total, textos.singular, textos.plural) : ''}
          </p>
        </div>
        <button
          type="button"
          className="reservas-boton reservas-boton--chico reservas-boton--primario reservas-personal-boton-auto"
          onClick={(evento) => abrir({ tipo: 'crear' }, evento.currentTarget)}
        >{textos.nueva}</button>
      </div>

      <div className="reservas-personal-tarjeta reservas-personal-filtros reservas-salon-filtros">
        <div className="reservas-personal-filtros-grid">
          {filtroZona && (
            <div className="reservas-campo">
              <label className="reservas-campo-etiqueta" htmlFor="filtro-zona-mesas">Zona</label>
              <select
                id="filtro-zona-mesas"
                className="reservas-input"
                value={zonaId}
                onChange={(evento) => cambiarFiltro(setZonaId)(evento.target.value)}
                disabled={zonas.estado !== 'listo'}
              >
                <option value="">{TEXTO_FILTRO_ZONA_TODAS}</option>
                {/* Las zonas inactivas sí se pueden elegir aquí (para ver las mesas de una zona ya inactiva):
                    van al final de la lista y con «(inactiva)» en el texto. */}
                {opcionesFiltroZona(zonas.zonas).map((zona) => (
                  <option key={zona.id} value={zona.id}>{zona.etiqueta}</option>
                ))}
              </select>
            </div>
          )}
          <FiltroEstadoSalon id={`filtro-estado-${recurso}`} valor={filtroEstado} onCambiar={cambiarFiltro(setFiltroEstado)} />
        </div>
        {filtroZona && zonas.estado === 'error' && <Aviso tipo="error">{TEXTO_ZONAS_NO_CARGARON}</Aviso>}
        {filtroZona && zonas.truncado && <Aviso tipo="advertencia">{AVISO_ZONAS_TRUNCADAS}</Aviso>}
      </div>

      {recurso === 'mesas' && lista.estado === 'listo' && filas.length > 0 && lista.total === filas.length && (
        <ResumenMesas filas={filas} filtrada={zonaId !== ''} />
      )}
      {/* Aviso ya es una región role="status": sin envoltura, para no anidar regiones en vivo. */}
      {mensaje && <Aviso tipo="exito">{mensaje}</Aviso>}

      {lista.estado === 'cargando' && filas.length === 0 && <EstadoPagina estado="cargando" />}
      {lista.estado === 'error' && <EstadoPagina estado="error" mensaje={lista.error} onReintentar={lista.recargar} />}
      {lista.estado === 'listo' && filas.length === 0 && (
        <EstadoPagina estado="vacio" mensaje={textoSinElementos(textos.plural, conFiltros)} />
      )}
      {lista.estado !== 'error' && filas.length > 0 && (
        <>
          <TablaSalon
            titulo={referenciaTitulo ?? titulo}
            columnas={columnas}
            filas={filas}
            acciones={acciones}
            atenuada={(fila) => !fila.activa}
          />
          <PaginacionPersonal
            page={page}
            total={lista.total}
            pageSize={TAMANO_PAGINA_SALON}
            deshabilitada={lista.estado === 'cargando'}
            onIr={(pagina) => { setPage(pagina); setMensaje(''); }}
          />
        </>
      )}

      {(panel?.tipo === 'crear' || panel?.tipo === 'editar') && (
        <Formulario
          key={panel.item?.id ?? 'nuevo'}
          item={panel.item ?? null}
          zonas={zonas}
          origenRef={origenRef}
          fallbackFocoRef={tituloRef}
          onCerrar={() => setPanel(null)}
          onGuardada={alGuardar}
        />
      )}
      {panel?.tipo === 'estado' && (
        <PanelCambioEstado
          key={panel.item.id}
          recurso={recurso}
          item={panel.item}
          activar={!panel.item.activa}
          nombre={nombreDe(panel.item)}
          origenRef={origenRef}
          fallbackFocoRef={tituloRef}
          onCerrar={() => setPanel(null)}
          onCambiada={alCambiarEstado}
        />
      )}
    </section>
  );
}
