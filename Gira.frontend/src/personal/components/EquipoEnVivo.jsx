import { useEffect, useState } from 'react';
import { personalService } from '../personalService.js';
import { coincideBusqueda, duracionDesde, equipoDeVista, mensajeDeError, textoTurno, VISTA_EQUIPO } from '../personalFormato.js';
import TextoResaltado from './TextoResaltado.jsx';
import '../personal.css';
import './EquipoEnVivo.css';

// Cada cuánto se vuelve a consultar quién está trabajando. El reloj y el tiempo se actualizan cada segundo.
const INTERVALO_CONSULTA_MS = 30000;
// Filas por página: el mismo tamaño que el Directorio de empleados.
const TAMANO_PAGINA = 8;
const ESTADO = { TRABAJANDO: 'trabajando', SIN_TURNO: 'sin-turno', REVISAR: 'revisar' };
const ETIQUETA_ESTADO = {
  [ESTADO.TRABAJANDO]: 'Trabajando',
  [ESTADO.SIN_TURNO]: 'Sin ponche abierto',
  [ESTADO.REVISAR]: 'Turno muy largo',
};

function estadoDe(empleado) {
  if (empleado.turnoProlongado) return ESTADO.REVISAR;
  return empleado.inicioEn ? ESTADO.TRABAJANDO : ESTADO.SIN_TURNO;
}

// Hora local en la que se ponchó la entrada; sin ponche no hay hora.
function horaDePonche(inicioEn) {
  if (!inicioEn) return '—';
  return new Date(inicioEn).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', hour12: true });
}

/**
 * Equipo en vivo para el Administrador: una fila por empleado con su turno, la hora de su ponche y su estado.
 * Filtros con nombre claro (qué personas ver, estado y turno) y búsqueda; la tabla se pagina de 8 en 8.
 */
export default function EquipoEnVivo() {
  const [equipo, setEquipo] = useState(null);
  const [error, setError] = useState('');
  const [ahora, setAhora] = useState(() => new Date());
  const [busqueda, setBusqueda] = useState('');
  // Por defecto solo quien le toca trabajar hoy; «todos» muestra a todo el personal activo.
  const [vista, setVista] = useState(VISTA_EQUIPO.HOY);
  const [turno, setTurno] = useState(''); // '0' mañana, '1' tarde, o '' (todos)
  // Por defecto solo quien está trabajando ahora (ponche abierto); '' muestra todos los estados.
  const [estado, setEstado] = useState(ESTADO.TRABAJANDO); // ESTADO.* o '' (todos)
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    let activo = true;
    const consultar = () => {
      personalService.listarEquipoEnVivo()
        .then((lista) => { if (activo) { setEquipo(lista); setError(''); } })
        .catch((fallo) => { if (activo) setError(mensajeDeError(fallo, 'No se pudo consultar el equipo.')); });
    };
    consultar();
    const consulta = setInterval(consultar, INTERVALO_CONSULTA_MS);
    const reloj = setInterval(() => setAhora(new Date()), 1000);
    return () => { activo = false; clearInterval(consulta); clearInterval(reloj); };
  }, []);

  // Lo que muestra la vista elegida; los contadores y los filtros salen de esta lista.
  const base = equipoDeVista(equipo ?? [], vista);
  const contadores = {
    [ESTADO.TRABAJANDO]: base.filter((e) => estadoDe(e) === ESTADO.TRABAJANDO).length,
    [ESTADO.SIN_TURNO]: base.filter((e) => estadoDe(e) === ESTADO.SIN_TURNO).length,
    [ESTADO.REVISAR]: base.filter((e) => estadoDe(e) === ESTADO.REVISAR).length,
  };

  const filtrados = base.filter((e) => coincideBusqueda([
    `${e.nombre} ${e.apellido}`, e.cargo, textoTurno(e.turno), ETIQUETA_ESTADO[estadoDe(e)],
  ], busqueda)
    && (turno === '' || String(e.turno) === turno)
    && (estado === '' || estadoDe(e) === estado));
  const paginas = Math.max(1, Math.ceil(filtrados.length / TAMANO_PAGINA));
  // Si la lista se achica, no se queda en una página que ya no existe.
  const paginaActual = Math.min(pagina, paginas);
  const visibles = filtrados.slice((paginaActual - 1) * TAMANO_PAGINA, paginaActual * TAMANO_PAGINA);
  // Cambiar la vista, el texto o un filtro vuelve a la primera página.
  function alFiltrar(cambio) { cambio(); setPagina(1); }

  const prolongados = contadores[ESTADO.REVISAR];
  const hayFiltros = Boolean(busqueda || turno !== '' || estado !== '');

  return (
    <section className="equipo-en-vivo" aria-label="Equipo en vivo">
      <div className="equipo-cabecera">
        <div>
          <h2 className="equipo-titulo sr-only">Equipo en vivo</h2>
          <p className="equipo-nota">Solo lo ves tú como Administrador. Se actualiza cada 30 segundos.</p>
        </div>
        <div className="equipo-reloj" aria-label="Hora actual">
          <span className="equipo-hora">{ahora.toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</span>
          <span className="equipo-fecha">{ahora.toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}

      {!equipo && !error && <p className="table-message"><span className="button-spinner" /> Consultando el equipo…</p>}

      {equipo && (
        <>
          {prolongados > 0 && (
            <div className="equipo-aviso" role="alert">
              <strong>{prolongados === 1 ? 'Un turno lleva' : `${prolongados} turnos llevan`} más de 12 horas abierto.</strong>{' '}
              Revísalo: probablemente se olvidó ponchar la salida. El sistema no lo cierra solo.
            </div>
          )}

          <section className="stats-strip equipo-kpis" aria-label="Resumen">
            <div className="stat-card"><div><span className="stat-label">TRABAJANDO</span><strong>{contadores[ESTADO.TRABAJANDO]}</strong><small className="equipo-kpi-detalle">Con ponche de entrada abierto</small></div></div>
            <div className="stat-card"><div><span className="stat-label">SIN PONCHE ABIERTO</span><strong>{contadores[ESTADO.SIN_TURNO]}</strong><small className="equipo-kpi-detalle">Les toca hoy y no han ponchado</small></div></div>
            <div className="stat-card"><div><span className="stat-label">TURNO MUY LARGO</span><strong>{contadores[ESTADO.REVISAR]}</strong><small className="equipo-kpi-detalle">Un turno lleva más de 12 horas</small></div></div>
          </section>

          <div className="panel users-panel equipo-panel">
            <div className="panel-heading">
              <div>
                <h2>{vista === VISTA_EQUIPO.HOY ? 'Quién trabaja hoy' : 'Todo el personal activo'}</h2>
                <p>{vista === VISTA_EQUIPO.HOY
                  ? 'Personas que les toca trabajar hoy y cuyo turno todavía no termina.'
                  : 'Incluye a quienes hoy no les toca trabajar.'}</p>
              </div>
              <div className="buscador-personal">
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => alFiltrar(() => setBusqueda(e.target.value))}
                  placeholder="Buscar persona, cargo o turno…"
                  aria-label="Buscar en el equipo"
                />
                {hayFiltros && <span className="field-hint">{filtrados.length} de {base.length}</span>}
              </div>
            </div>

            <div className="filter-row">
              <label className="select-wrap">
                <span className="sr-only">Qué personas ver</span>
                <select value={vista} onChange={(e) => alFiltrar(() => setVista(e.target.value))}>
                  <option value={VISTA_EQUIPO.HOY}>Solo los que trabajan hoy</option>
                  <option value={VISTA_EQUIPO.TODOS}>Todo el personal activo</option>
                </select>
              </label>
              <label className="select-wrap">
                <span className="sr-only">Filtrar por estado</span>
                <select value={estado} onChange={(e) => alFiltrar(() => setEstado(e.target.value))}>
                  <option value="">Cualquier estado ({base.length})</option>
                  <option value={ESTADO.TRABAJANDO}>Trabajando ahora ({contadores[ESTADO.TRABAJANDO]})</option>
                  <option value={ESTADO.SIN_TURNO}>Sin ponche abierto ({contadores[ESTADO.SIN_TURNO]})</option>
                  <option value={ESTADO.REVISAR}>Turno muy largo ({contadores[ESTADO.REVISAR]})</option>
                </select>
              </label>
              <label className="select-wrap">
                <span className="sr-only">Filtrar por turno</span>
                <select value={turno} onChange={(e) => alFiltrar(() => setTurno(e.target.value))}>
                  <option value="">Cualquier turno</option>
                  <option value="0">Mañana</option>
                  <option value="1">Tarde</option>
                </select>
              </label>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Nombre</th><th>Cargo</th><th>Turno</th><th>Ponchó a las</th><th>Tiempo</th><th>Estado</th></tr></thead>
                <tbody>
                  {base.length === 0 ? (
                    <tr><td colSpan="6"><div className="empty-state">
                      {vista === VISTA_EQUIPO.TODOS
                        ? <strong>No hay empleados activos</strong>
                        : <><strong>Nadie tiene turno pendiente hoy</strong><p>Aparecen aquí cuando les toca trabajar y su turno no ha terminado. Cambia a «Todo el personal activo» para ver a todos.</p></>}
                    </div></td></tr>
                  ) : visibles.length === 0 ? (
                    <tr><td colSpan="6"><div className="empty-state">
                      <strong>{busqueda ? `Ninguno coincide con «${busqueda}»` : 'Ninguno coincide con los filtros'}</strong>
                      <p>Prueba con otra palabra o quita algún filtro.</p>
                    </div></td></tr>
                  ) : visibles.map((empleado) => {
                    const e = estadoDe(empleado);
                    const trabaja = e !== ESTADO.SIN_TURNO;
                    return (
                      <tr key={empleado.empleadoId}>
                        <td><strong><TextoResaltado texto={`${empleado.nombre} ${empleado.apellido}`} busqueda={busqueda} /></strong></td>
                        <td><TextoResaltado texto={empleado.cargo} busqueda={busqueda} /></td>
                        <td><TextoResaltado texto={textoTurno(empleado.turno)} busqueda={busqueda} /></td>
                        <td>{horaDePonche(empleado.inicioEn)}</td>
                        <td>{trabaja ? duracionDesde(empleado.inicioEn, ahora) : '—'}</td>
                        <td>
                          <span className={`status-pill ${e === ESTADO.TRABAJANDO ? 'active' : e === ESTADO.REVISAR ? 'equipo-pill-alerta' : 'inactive'}`}>
                            <span className="status-dot" />
                            {ETIQUETA_ESTADO[e]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span>Mostrando <strong>{filtrados.length ? (paginaActual - 1) * TAMANO_PAGINA + 1 : 0}–{Math.min(paginaActual * TAMANO_PAGINA, filtrados.length)}</strong> de <strong>{filtrados.length}</strong></span>
              <div className="pagination-actions">
                <button type="button" className="button button-secondary button-small" disabled={paginaActual <= 1} onClick={() => setPagina(paginaActual - 1)}>Anterior</button>
                <span className="page-number">{paginaActual} / {paginas}</span>
                <button type="button" className="button button-secondary button-small" disabled={paginaActual >= paginas} onClick={() => setPagina(paginaActual + 1)}>Siguiente</button>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
