import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../security/components/Icon.jsx';
import { inventarioService } from '../inventario/inventarioService.js';
import { TIPOS_ALERTA, fecha, hoyLocal, numero, sumarDias } from '../inventario/inventarioFormato.js';
import { analiticaService } from './analiticaService.js';
import { diasGrafico, mensajeErrorAnalitica, validarKpis, validarTotalPeriodo } from './dashboardDatos.js';
import Predicciones from './Predicciones.jsx';
import Recomendaciones from './Recomendaciones.jsx';
import ModelosAnalitica from './ModelosAnalitica.jsx';
import CalendarioFeriados from './CalendarioFeriados.jsx';
import './dashboard.css';

function Tarjeta({ titulo, valor, detalle, icono, tono = 'violet', desgloseId, desglose, ventana = false }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <article className={`dashboard-stat${desgloseId ? ' dashboard-stat-desglose' : ''}`}
      onKeyDown={ventana ? (evento) => { if (evento.key === 'Escape') setAbierta(false); } : undefined}>
      <div className={`stat-symbol ${tono}`}><Icon name={icono} size={19} /></div>
      <div>
        <span>{titulo}</span><strong>{valor}</strong><small>{detalle}</small>
        {desgloseId && <button type="button" className="dashboard-desglose-boton"
          aria-describedby={ventana ? undefined : desgloseId} aria-expanded={ventana ? abierta : undefined}
          aria-controls={ventana && abierta ? desgloseId : undefined}
          onClick={ventana ? () => setAbierta((valor) => !valor) : undefined}>Ver desglose</button>}
      </div>
      {desgloseId && (ventana ? abierta && <div id={desgloseId} className="dashboard-ventana" role="dialog" aria-label={`Desglose de ${titulo}`}>
        <button type="button" className="dashboard-ventana-cerrar" aria-label="Cerrar desglose" onClick={() => setAbierta(false)}>×</button>
        {desglose}
      </div> : <div id={desgloseId} className="dashboard-desglose" role="tooltip">{desglose}</div>)}
    </article>
  );
}

const porcentaje = (valor) => valor === null ? '—' : `${numero(valor, 1)} %`;

function DesgloseOcupacion({ kpis, cargando }) {
  if (cargando) return <p>Consultando el cálculo…</p>;
  if (!kpis) return <p>No se pudo consultar el indicador.</p>;
  if (kpis.capacidadEstimada === undefined) return <p>El detalle no está disponible en esta versión de la API.</p>;
  if (kpis.tasaOcupacion === null || kpis.comensalesAtendidos === null || kpis.capacidadEstimada === 0)
    return <p>No hay datos suficientes para calcular la ocupación.</p>;

  const { comensalesAtendidos, capacidadEstimada, tasaOcupacion } = kpis;
  const calculada = comensalesAtendidos * 100 / capacidadEstimada;
  if (comensalesAtendidos < 0 || Math.abs(calculada - tasaOcupacion) > 0.000001)
    return <p>Los datos del cálculo no coinciden. Actualiza el dashboard.</p>;

  return <>
    <h3>¿De dónde sale la ocupación?</h3>
    {tasaOcupacion <= 100 ? <>
      <div className="dashboard-ocupacion-pastel" aria-hidden="true"
        style={{ background: `conic-gradient(#6a55d6 ${tasaOcupacion}%, #e8e5f4 0)` }} />
      <div className="dashboard-ocupacion-leyenda">
        <p><i className="registrados" />Comensales registrados <strong>{numero(comensalesAtendidos, 0)}</strong></p>
        <p><i />Capacidad no cubierta por registros <strong>{numero(capacidadEstimada - comensalesAtendidos, 0)}</strong></p>
      </div>
    </> : <p>Los comensales registrados superan la capacidad estimada; no se puede representar como un gráfico de partes de un total.</p>}
    <div className="dashboard-ocupacion-formula">
      <strong>Fórmula</strong>
      <p>{numero(comensalesAtendidos, 0)} ÷ {numero(capacidadEstimada, 0)} × 100 = {porcentaje(tasaOcupacion)}</p>
    </div>
    <p className="dashboard-ocupacion-nota">Capacidad acumulada estimada con la configuración actual. La parte restante no confirma lugares libres ni sustituye los datos que faltan.</p>
  </>;
}

const FILAS_BLOQUES = 10;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const estadoVacio = { clave: '', cargandoHistorial: true, cargandoAlertas: true, cargandoKpis: true, historial: null, alertas: null, kpis: null, errorHistorial: '', errorAlertas: '', errorKpis: '' };

export default function Dashboard() {
  const hoy = hoyLocal();
  const [formulario, setFormulario] = useState(() => ({ desde: sumarDias(hoy, -13), hasta: hoy }));
  const [periodo, setPeriodo] = useState(formulario);
  const [recarga, setRecarga] = useState(0);
  const [seleccion, setSeleccion] = useState(null);
  const [resultado, setEstado] = useState(estadoVacio);
  const [resultadoReservas, setResultadoReservas] = useState({ clave: '', total: null, error: '' });
  const [resultadoNoAsistidas, setResultadoNoAsistidas] = useState({ clave: '', total: null, error: '' });
  const [resultadoCanceladas, setResultadoCanceladas] = useState({ clave: '', total: null, error: '' });
  const [resultadoSinReserva, setResultadoSinReserva] = useState({ clave: '', total: null, error: '' });
  const [errorRango, setErrorRango] = useState('');
  const clave = `${periodo.desde}|${periodo.hasta}|${recarga}`;
  const estado = resultado.clave === clave ? resultado : estadoVacio;
  const reservas = resultadoReservas.clave === clave ? resultadoReservas : { total: null, error: '' };
  const noAsistidas = resultadoNoAsistidas.clave === clave ? resultadoNoAsistidas : { total: null, error: '' };
  const canceladas = resultadoCanceladas.clave === clave ? resultadoCanceladas : { total: null, error: '' };
  const sinReserva = resultadoSinReserva.clave === clave ? resultadoSinReserva : { total: null, error: '' };

  useEffect(() => { document.title = 'Dashboard gerencial · GIRA'; }, []);
  useEffect(() => {
    let activo = true;
    setResultadoReservas({ clave, total: null, error: '' });
    analiticaService.reservas(periodo)
      .then((respuesta) => validarTotalPeriodo(respuesta, periodo))
      .then((total) => { if (activo) setResultadoReservas({ clave, total, error: '' }); })
      .catch((error) => {
        if (activo) setResultadoReservas({ clave, total: null, error: mensajeErrorAnalitica(error, 'las reservas') });
      });
    return () => { activo = false; };
  }, [periodo, clave]);
  useEffect(() => {
    let activo = true;
    setResultadoNoAsistidas({ clave, total: null, error: '' });
    analiticaService.reservasNoAsistidas(periodo)
      .then((respuesta) => validarTotalPeriodo(respuesta, periodo))
      .then((total) => { if (activo) setResultadoNoAsistidas({ clave, total, error: '' }); })
      .catch((error) => {
        if (activo) setResultadoNoAsistidas({ clave, total: null, error: mensajeErrorAnalitica(error, 'las reservas no asistidas') });
      });
    return () => { activo = false; };
  }, [periodo, clave]);
  useEffect(() => {
    let activo = true;
    setResultadoCanceladas({ clave, total: null, error: '' });
    analiticaService.reservasCanceladas(periodo)
      .then((respuesta) => validarTotalPeriodo(respuesta, periodo))
      .then((total) => { if (activo) setResultadoCanceladas({ clave, total, error: '' }); })
      .catch((error) => {
        if (activo) setResultadoCanceladas({ clave, total: null, error: mensajeErrorAnalitica(error, 'las reservas canceladas') });
      });
    return () => { activo = false; };
  }, [periodo, clave]);
  useEffect(() => {
    let activo = true;
    setResultadoSinReserva({ clave, total: null, error: '' });
    analiticaService.personasSinReserva(periodo)
      .then((respuesta) => validarTotalPeriodo(respuesta, periodo))
      .then((total) => { if (activo) setResultadoSinReserva({ clave, total, error: '' }); })
      .catch((error) => {
        if (activo) setResultadoSinReserva({ clave, total: null, error: mensajeErrorAnalitica(error, 'las personas sin reserva') });
      });
    return () => { activo = false; };
  }, [periodo, clave]);
  useEffect(() => {
    let activo = true;
    setEstado({ ...estadoVacio, clave });
    analiticaService.historial(periodo)
      .then((historial) => { if (activo) setEstado((anterior) => ({ ...anterior, historial, cargandoHistorial: false })); })
      .catch((error) => { if (activo) setEstado((anterior) => ({ ...anterior, errorHistorial: mensajeErrorAnalitica(error, 'el historial de afluencia'), cargandoHistorial: false })); });
    inventarioService.listarAlertas({ estado: 'Abierta', page: 1, pageSize: 5 })
      .then((alertas) => { if (activo) setEstado((anterior) => ({ ...anterior, alertas, cargandoAlertas: false })); })
      .catch((error) => { if (activo) setEstado((anterior) => ({ ...anterior, errorAlertas: mensajeErrorAnalitica(error, 'las alertas de inventario'), cargandoAlertas: false })); });
    analiticaService.kpis(periodo)
      .then((respuesta) => validarKpis(respuesta, periodo))
      .then((kpis) => { if (activo) setEstado((anterior) => ({ ...anterior, kpis, cargandoKpis: false })); })
      .catch((error) => { if (activo) setEstado((anterior) => ({ ...anterior, errorKpis: mensajeErrorAnalitica(error, 'los indicadores'), cargandoKpis: false })); });
    return () => { activo = false; };
  }, [periodo, clave]);

  const dias = useMemo(() => estado.historial ? diasGrafico(estado.historial, periodo.desde, periodo.hasta) : [], [estado.historial, periodo]);
  const maximo = Math.max(1, ...dias.map((dia) => dia.total ?? 0));
  const comensalesPorBloque = Math.ceil(maximo / FILAS_BLOQUES);
  const totalPeriodo = dias.reduce((suma, dia) => suma + (dia.total ?? 0), 0);
  const diaMayor = dias.reduce((mayor, dia) => (dia.total ?? 0) > (mayor?.total ?? 0) ? dia : mayor, null);
  const diaActivo = dias.find((dia) => dia.fecha === seleccion) ?? diaMayor;
  const diaActivoEsMayor = Boolean(diaActivo && diaMayor && (diaActivo.total ?? 0) === diaMayor.total);
  const valorKpi = (valor, formatear = (v) => numero(v, 0)) =>
    estado.cargandoKpis ? '…' : estado.kpis ? formatear(valor) : '—';
  const detallePrecision = estado.cargandoKpis ? 'Consultando predicciones verificables'
    : !estado.kpis ? 'Indicador no disponible'
      : estado.kpis.precisionModelo === null ? 'Sin predicciones verificables en el período'
        : 'Error absoluto medio de predicciones ya cumplidas';
  function aplicar(evento) {
    evento.preventDefault();
    if (!formulario.desde || !formulario.hasta || formulario.desde > formulario.hasta || formulario.hasta > hoy) {
      setErrorRango('Selecciona un intervalo válido que no incluya fechas futuras.');
      return;
    }
    setErrorRango('');
    setPeriodo({ ...formulario });
  }

  function seleccionarUltimosDias(cantidad) {
    const fechaActual = hoyLocal();
    const seleccion = { desde: sumarDias(fechaActual, 1 - cantidad), hasta: fechaActual };
    setFormulario(seleccion);
    setErrorRango('');
    setPeriodo(seleccion);
  }

  return (
    <section className="page-section dashboard enter">
      <div className="page-heading-row">
        <div><span className="eyebrow">ANALÍTICA · GIRA</span><h1>Dashboard gerencial</h1><p>Una vista de la afluencia y las alertas que requieren atención.</p></div>
        <button type="button" className="button button-secondary" onClick={() => setRecarga((valor) => valor + 1)} disabled={estado.cargandoHistorial || estado.cargandoAlertas || estado.cargandoKpis}>Actualizar</button>
      </div>
      <form className="dashboard-filtros panel" onSubmit={aplicar}>
        <div><strong>Período de análisis</strong><small>La afluencia corresponde a las fechas seleccionadas.</small></div>
        <label>Desde <input type="date" required max={hoy} value={formulario.desde} onChange={(e) => setFormulario({ ...formulario, desde: e.target.value })} /></label>
        <label>Hasta <input type="date" required max={hoy} value={formulario.hasta} onChange={(e) => setFormulario({ ...formulario, hasta: e.target.value })} /></label>
        <button type="submit" className="button button-primary">Aplicar</button>
      </form>
      <div className="dashboard-hoy">
        <div className="dashboard-periodos-rapidos">
          <button type="button" className="button button-secondary" onClick={() => seleccionarUltimosDias(1)}>Hoy</button>
          {[5, 7, 30].map((dias) => (
            <button type="button" className="button button-secondary" key={dias} onClick={() => seleccionarUltimosDias(dias)}>
              Últimos {dias} días
            </button>
          ))}
        </div>
        <p>Fecha de hoy: {fecha(hoy)}</p>
      </div>
      {errorRango && <div className="notice-error" role="alert">{errorRango}</div>}
      {!errorRango && <>
      {(estado.errorHistorial || estado.errorAlertas || estado.errorKpis) && (
        <div className="notice-error" role="alert">
          {[estado.errorHistorial, estado.errorAlertas, estado.errorKpis].filter(Boolean).join(' ')}
          <button type="button" className="button button-secondary button-small" onClick={() => setRecarga((valor) => valor + 1)}>Reintentar</button>
        </div>
      )}
      <p className="dashboard-nota">La afluencia muestra los eventos registrados por Analítica. Los hechos anteriores disponibles en Reservas pueden recuperarse manualmente; no se recuperan automáticamente.</p>
      <p className="dashboard-nota">Período mostrado: {fecha(periodo.desde)} al {fecha(periodo.hasta)}.</p>
      <p className="dashboard-nota">Los indicadores corresponden al período seleccionado, salvo las alertas abiertas, que son actuales. Para comparar con los períodos del SRS, selecciona un día, semana o mes según el indicador.</p>
      <div className="dashboard-stats" aria-live="polite">
        <Tarjeta titulo="Reservas" valor={reservas.error ? '—' : reservas.total === null ? '…' : numero(reservas.total, 0)}
          detalle={reservas.error || 'Todas las reservas por fecha de servicio'} icono="users"
          desgloseId="desglose-reservas" desglose={<p>Incluye todos los estados. Cuenta reservas, no personas; excluye las visitas sin reserva.</p>} />
        <Tarjeta titulo="Tasa de ocupación" valor={valorKpi(estado.kpis?.tasaOcupacion, porcentaje)} detalle="Estimación con capacidad y horarios actuales; puede cambiar en fechas pasadas" icono="users" desgloseId="desglose-ocupacion" ventana desglose={
          <DesgloseOcupacion kpis={estado.kpis} cargando={estado.cargandoKpis} />
        } />
        <Tarjeta titulo="No asistieron" valor={noAsistidas.error ? '—' : noAsistidas.total === null ? '…' : numero(noAsistidas.total, 0)}
          detalle={noAsistidas.error || 'Reservas no asistidas por fecha de servicio'} icono="calendar" tono="amber"
          desgloseId="desglose-no-asistieron" ventana desglose={
            noAsistidas.error ? <p>{noAsistidas.error}</p> : noAsistidas.total === null ? <p>Consultando reservas no asistidas…</p> : <>
              <h3>Reservas no asistidas</h3>
              <p>Total: <strong>{numero(noAsistidas.total, 0)}</strong></p>
              <p>Se cuenta cada reserva con estado actual «No asistió» y fecha de servicio en el período. No se cuentan personas.</p>
            </>
          } />
        <Tarjeta titulo="Cancelación" valor={canceladas.error ? '—' : canceladas.total === null ? '…' : numero(canceladas.total, 0)}
          detalle={canceladas.error || 'Reservas canceladas por fecha de servicio'} icono="calendar" tono="amber"
          desgloseId="desglose-cancelacion" ventana desglose={
            canceladas.error ? <p>{canceladas.error}</p> : canceladas.total === null ? <p>Consultando reservas canceladas…</p> : <>
              <h3>Reservas canceladas</h3>
              <p>Total: <strong>{numero(canceladas.total, 0)}</strong></p>
              <p>Se cuenta cada reserva con estado actual «Cancelada» y fecha de servicio en el período. No se cuentan personas.</p>
            </>
          } />
        <Tarjeta titulo="Sin reserva" valor={sinReserva.error ? '—' : sinReserva.total === null ? '…' : numero(sinReserva.total, 0)}
          detalle={sinReserva.error || 'Personas atendidas sin reserva por fecha de visita'} icono="users" tono="green"
          desgloseId="desglose-sin-reserva" ventana desglose={
            sinReserva.error ? <p>{sinReserva.error}</p> : sinReserva.total === null ? <p>Consultando personas sin reserva…</p> : <>
              <h3>Personas atendidas sin reserva</h3>
              <p>Total: <strong>{numero(sinReserva.total, 0)}</strong></p>
              <p>Se suman las personas registradas en las visitas sin reserva del período. No se cuenta el número de visitas.</p>
            </>
          } />
        <Tarjeta titulo="Precisión del modelo" valor={valorKpi(estado.kpis?.precisionModelo)} detalle={detallePrecision} icono="calendar" />
        <Tarjeta titulo="Alertas abiertas" valor={valorKpi(estado.kpis?.alertasAbiertas)} detalle="Inventario · estado actual" icono="alert" tono="amber" />
        <Tarjeta titulo="Horas de personal por comensal" valor={valorKpi(estado.kpis?.horasPersonalPorComensal, (v) => v === null || v === undefined ? '—' : `${numero(v, 2)} h`)} detalle="Se calcula con turnos que tengan entrada y salida registradas" icono="users" />
      </div>
      <section className="panel dashboard-promedio">
        <h2>Afluencia promedio por día y franja</h2>
        <p>Período seleccionado · usa solo fechas con registros; no interpreta las fechas sin registros como cero. Los nombres de franjas son los actuales.</p>
        {estado.cargandoKpis ? <p>Cargando promedio…</p>
          : !estado.kpis ? <p>No se pudo consultar el promedio.</p>
            : estado.kpis.afluenciaPromedio.length === 0 ? <p>No hay fechas observadas en el período.</p>
              : <ul>{estado.kpis.afluenciaPromedio.map((item) => (
                <li key={`${item.diaSemana}-${item.franjaHorariaId}`}>
                  <strong>{diasSemana[item.diaSemana]} · {item.franja}</strong>
                  <span>{numero(item.promedio, 1)} comensales · {item.fechasObservadas} fecha(s) observada(s)</span>
                </li>
              ))}</ul>}
      </section>
      <div className="dashboard-contenido">
        <section className="panel dashboard-panel">
          <div className="panel-heading"><div><h2>Afluencia real</h2><p>Últimos 14 días del período · comensales por día</p></div><span className="count-badge">REAL</span></div>
          {estado.cargandoHistorial ? <p className="dashboard-mensaje">Cargando afluencia…</p>
            : !estado.historial ? <p className="dashboard-mensaje">No se puede mostrar el gráfico sin el historial.</p>
              : dias.every((dia) => dia.total === null) ? <p className="dashboard-mensaje">No hay registros de afluencia en las fechas mostradas.</p>
              : <>
                <ol className="dashboard-bloques" aria-label="Comensales atendidos por día">
                  {dias.map((dia, indice) => {
                    const [dd, mm] = fecha(dia.fecha).split('/');
                    const rellenos = dia.total ? Math.ceil(dia.total / comensalesPorBloque) : 0;
                    const destacado = diaActivo && dia.fecha === diaActivo.fecha;
                    return (
                      <li key={dia.fecha} className={destacado ? 'es-mayor' : undefined}>
                        <button type="button" onClick={() => setSeleccion(dia.fecha === seleccion ? null : dia.fecha)} aria-pressed={destacado}
                          aria-label={`${dd}/${mm}: ${dia.total === null ? 'sin datos' : `${numero(dia.total, 0)} comensales`}`}>
                          <strong className="dashboard-bloques-valor">{dia.total === null ? '–' : numero(dia.total, 0)}</strong>
                          <span className="dashboard-bloques-columna" aria-hidden="true">
                            {Array.from({ length: FILAS_BLOQUES }, (_, fila) => {
                              const lleno = FILAS_BLOQUES - fila <= rellenos;
                              const traza = dia.total === 0 && fila === FILAS_BLOQUES - 1;
                              return <span key={fila} className={lleno ? 'lleno' : traza ? 'traza' : undefined} />;
                            })}
                          </span>
                          <span className="dashboard-bloques-dia">{dd}</span>
                          <small>{indice === 0 || dd === '01' ? MESES[Number(mm) - 1] : ''}</small>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <div className="dashboard-bloques-leyenda">
                  <span><i className="lleno" />comensal = {comensalesPorBloque === 1 ? '1 comensal' : `${comensalesPorBloque} comensales`}</span>
                  <span><i />Sin datos</span>
                </div>
                <div className="dashboard-bloques-resumen" aria-live="polite">
                  <div>
                    <small>{diaActivoEsMayor ? 'Día con más afluencia' : 'Afluencia'}</small>
                    <strong>{diaActivo ? `${fecha(diaActivo.fecha).slice(0, 5)} · ${diaActivo.total === null ? 'Sin datos' : numero(diaActivo.total, 0)}` : '—'}</strong>
                  </div>
                  <div><small>Total del período</small><strong>{numero(totalPeriodo, 0)} comensales</strong></div>
                </div>
              </>}
          <p className="dashboard-pendiente">La comparación por fecha y franja se presenta en la sección de predicciones cuando hay datos disponibles.</p>
        </section>
        <section className="panel dashboard-panel">
          <div className="panel-heading"><div><h2>Alertas de inventario</h2><p>Las más recientes que siguen abiertas</p></div><Link className="dashboard-enlace" to="/inventario/alertas">Ver todas <Icon name="arrow" size={14} /></Link></div>
          {estado.cargandoAlertas ? <p className="dashboard-mensaje">Cargando alertas…</p>
            : !estado.alertas ? <p className="dashboard-mensaje">No se pueden mostrar las alertas.</p>
              : estado.alertas.items.length === 0 ? <p className="dashboard-mensaje">No hay alertas abiertas.</p>
                : <ul className="dashboard-alertas">{estado.alertas.items.map((alerta) => (
                  <li key={alerta.id}><span className="dashboard-alerta-icono"><Icon name="alert" size={16} /></span><div><strong>{TIPOS_ALERTA[alerta.tipo] ?? alerta.tipo}</strong><p>{alerta.insumo}</p></div></li>
                ))}</ul>}
        </section>
      </div>
      </>}
      <Predicciones key={`${periodo.desde}|${periodo.hasta}`} hoy={hoy}
        fechaInicial={periodo.hasta} recarga={recarga} />
      <Recomendaciones recarga={recarga} />
      <ModelosAnalitica hoy={hoy} recarga={recarga} />
      <CalendarioFeriados hoy={hoy} recarga={recarga} />
    </section>
  );
}
