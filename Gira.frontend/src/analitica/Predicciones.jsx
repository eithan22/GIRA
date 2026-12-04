import { useEffect, useState } from 'react';
import { fechaHora, numero, sumarDias } from '../inventario/inventarioFormato.js';
import Icon from '../security/components/Icon.jsx';
import { reservasPersonalService } from '../reservas/personal/reservasPersonalService.js';
import { analiticaService } from './analiticaService.js';
import { compararPredicciones, mensajeErrorAnalitica, sumarReservasConfirmadas, validarFechaPrediccion, validarFranjasPrediccion, validarHistorialPrediccion, validarPredicciones } from './dashboardDatos.js';

export default function Predicciones({ hoy, fechaInicial, recarga }) {
  const [formulario, setFormulario] = useState(fechaInicial);
  const [seleccion, setSeleccion] = useState(formulario);
  const [franjas, setFranjas] = useState([]);
  const [errorFranjas, setErrorFranjas] = useState('');
  const [franjaSeleccionada, setFranjaSeleccionada] = useState('');
  const [revision, setRevision] = useState(0);
  const [errorFecha, setErrorFecha] = useState('');
  const [estado, setEstado] = useState({
    fecha: null, franjaId: '', predicciones: null, historial: null, reservas: null,
    errorPrediccion: '', errorHistorial: '', errorReservas: '',
  });

  useEffect(() => {
    let activo = true;
    setErrorFranjas('');
    reservasPersonalService.listarFranjasOperativas()
      .then(validarFranjasPrediccion)
      .then((datos) => { if (activo) setFranjas(datos); })
      .catch((error) => {
        if (activo) {
          setFranjas([]);
          setErrorFranjas(mensajeErrorAnalitica(error, 'los turnos'));
        }
      });
    return () => { activo = false; };
  }, [recarga, revision]);

  useEffect(() => {
    let activo = true;
    setEstado({
      fecha: seleccion,
      franjaId: franjaSeleccionada,
      predicciones: null,
      historial: null,
      reservas: null,
      errorPrediccion: '',
      errorHistorial: '',
      errorReservas: '',
    });
    const periodo = { desde: seleccion, hasta: seleccion };
    analiticaService.prediccion(periodo, franjaSeleccionada || undefined)
      .then((respuesta) => validarPredicciones(respuesta, seleccion))
      .then((predicciones) => {
        if (!activo) return;
        setEstado((anterior) => ({ ...anterior, predicciones }));
      })
      .catch((error) => { if (activo) setEstado((anterior) => ({ ...anterior, errorPrediccion: mensajeErrorAnalitica(error, 'las predicciones') })); });
    analiticaService.historial(periodo)
      .then((historial) => validarHistorialPrediccion(historial, seleccion))
      .then((historial) => {
        if (activo) setEstado((anterior) => ({ ...anterior, historial }));
      })
      .catch((error) => { if (activo) setEstado((anterior) => ({ ...anterior, errorHistorial: mensajeErrorAnalitica(error, 'la afluencia real') })); });
    sumarReservasConfirmadas(reservasPersonalService.listarReservas, seleccion)
      .then((reservas) => { if (activo) setEstado((anterior) => ({ ...anterior, reservas })); })
      .catch((error) => { if (activo) setEstado((anterior) => ({ ...anterior, errorReservas: mensajeErrorAnalitica(error, 'las reservas confirmadas') })); });
    return () => { activo = false; };
  }, [seleccion, franjaSeleccionada, recarga, revision]);

  function aplicar(evento) {
    evento.preventDefault();
    if (!validarFechaPrediccion(formulario, hoy)) {
      setErrorFecha('Elige una fecha entre los últimos 12 meses y los próximos 14 días.');
      return;
    }
    setErrorFecha('');
    setSeleccion(formulario);
    if (formulario === seleccion) setRevision((valor) => valor + 1);
  }

  const vigente = estado.fecha === seleccion && estado.franjaId === franjaSeleccionada && !errorFecha;
  const filas = vigente && estado.predicciones && estado.historial
    ? compararPredicciones(estado.predicciones, estado.historial)
    : vigente && estado.predicciones?.map((item) => ({ ...item, real: null }));
  const maximo = Math.max(1, ...(filas || []).flatMap((fila) => [fila.afluenciaEstimada, fila.real ?? 0]));
  const comparables = (filas || []).filter((fila) => fila.real !== null);
  const esperados = comparables.reduce((total, fila) => total + fila.afluenciaEstimada, 0);
  const vinieron = comparables.reduce((total, fila) => total + fila.real, 0);
  const diferencia = vinieron - esperados;
  const fechaCompleta = new Intl.DateTimeFormat('es-DO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${seleccion}T00:00:00Z`));
  const estadoReal = estado.errorHistorial ? 'No disponible' : !estado.historial ? 'Cargando…' : 'Pendiente';
  const reservasSeleccionadas = vigente && estado.reservas
    ? franjaSeleccionada ? estado.reservas[franjaSeleccionada] ?? 0
      : Object.values(estado.reservas).reduce((total, cantidad) => total + cantidad, 0)
    : null;
  const asistenciaSeleccionada = vigente && estado.historial
    ? estado.historial.filter((registro) => !franjaSeleccionada || registro.franjaHorariaId === franjaSeleccionada)
    : [];

  return (
    <section className="panel dashboard-predicciones">
      <h2>¿Cuánta gente esperábamos y cuánta vino?</h2>
      <p>Elige un día y un turno para comparar lo que se esperaba con lo que realmente pasó.</p>
      <form className="dashboard-fecha-prediccion" onSubmit={aplicar} noValidate>
        <label>Día
          <input type="date" required min={sumarDias(hoy, -365)} max={sumarDias(hoy, 14)} value={formulario}
            onChange={(evento) => setFormulario(evento.target.value)} />
        </label>
        <label>Turno
          <select value={franjaSeleccionada} disabled={franjas.length === 0}
            aria-describedby={franjas.length === 0 ? 'turno-ayuda' : undefined}
            onChange={(evento) => setFranjaSeleccionada(evento.target.value)}>
            <option value="">Todos los turnos</option>
            {franjas.map((franja) => <option key={franja.id} value={franja.id}>{franja.nombre}{franja.activa ? '' : ' (inactivo)'}</option>)}
          </select>
        </label>
        <button type="submit" className="button button-primary">Ver comparación</button>
      </form>
      <p>Solo busca predicciones ya guardadas; no crea nuevas.</p>
      {franjas.length === 0 && <p id="turno-ayuda">No hay turnos disponibles para seleccionar.</p>}
      {errorFecha && <p className="notice-error" role="alert">{errorFecha}</p>}
      {errorFranjas && <p className="notice-error" role="alert">{errorFranjas}</p>}
      {vigente && estado.errorPrediccion && <p className="notice-error" role="alert">{estado.errorPrediccion}</p>}
      {vigente && estado.errorHistorial && <p className="notice-error" role="alert">{estado.errorHistorial}</p>}
      {vigente && estado.errorReservas && <p className="notice-error" role="alert">{estado.errorReservas}</p>}
      {(errorFranjas || (vigente && (estado.errorPrediccion || estado.errorHistorial || estado.errorReservas))) &&
        <button type="button" className="button button-secondary button-small" onClick={() => setRevision((valor) => valor + 1)}>Reintentar predicción</button>}
      {vigente && <div className="dashboard-reservas-confirmadas">
        <strong>Personas con reserva confirmada: {reservasSeleccionadas === null ? '—' : numero(reservasSeleccionadas, 0)}</strong>
        <p>Estado actual de las reservas para el día y turno seleccionados.</p>
        {!estado.errorReservas && estado.reservas === null && <p role="status">Cargando reservas confirmadas…</p>}
      </div>}
      {vigente && !estado.errorPrediccion && !estado.predicciones && <p role="status">Cargando predicción…</p>}
      {vigente && estado.predicciones?.length === 0 && <div className="dashboard-prediccion-vacia" role="status">
        <Icon name="calendar" size={26} />
        <p>No hay predicción guardada para el {fechaCompleta}. Prueba con otro día.</p>
        <p>Asistencia registrada: {estado.errorHistorial ? 'No disponible' : !estado.historial ? 'Cargando…'
          : asistenciaSeleccionada.length ? numero(asistenciaSeleccionada.reduce((total, item) => total + item.totalComensales, 0), 0) : 'Pendiente'}</p>
      </div>}
      {filas?.length > 0 && (
        <div className="dashboard-comparacion">
          <h3>{fechaCompleta} · {franjaSeleccionada ? filas[0].franja : 'todos los turnos'}</h3>
          <p>Predicción de los turnos mostrados: <strong>{numero(filas.reduce((total, fila) => total + fila.afluenciaEstimada, 0), 0)}</strong> personas.</p>
          <div className="dashboard-comparacion-totales">
            <div><span>Esperados</span><strong>{comparables.length ? numero(esperados, 0) : '—'}</strong></div>
            <div><span>Vinieron</span><strong>{comparables.length ? numero(vinieron, 0) : '—'}</strong></div>
            <div><span>Diferencia</span><strong>{comparables.length ? `${diferencia > 0 ? '+' : ''}${numero(diferencia, 0)}` : '—'}</strong></div>
          </div>
          <ul className="dashboard-prediccion-lista">
            {filas.map((fila) => {
              const cambio = fila.real === null ? null : fila.real - fila.afluenciaEstimada;
              const etiqueta = cambio === null ? estadoReal : cambio === 0 ? 'Igual'
                : `${numero(Math.abs(cambio), 0)} ${cambio > 0 ? 'más' : 'menos'}`;
              const estilo = cambio === null || cambio === 0 ? 'neutro' : cambio > 0 ? 'mas' : 'menos';
              return <li key={fila.franjaHorariaId}>
                <strong className="dashboard-comparacion-turno">{fila.franja}</strong>
                <div className="dashboard-comparacion-contenido">
                  <div className="dashboard-comparacion-barras">
                    <div><span>Esperados</span><div className="dashboard-comparacion-barra" aria-hidden="true"><span className="esperados" style={{ width: `${fila.afluenciaEstimada / maximo * 100}%` }} /></div><strong>{numero(fila.afluenciaEstimada, 0)}</strong></div>
                    <div><span>Vinieron</span><div className="dashboard-comparacion-barra" aria-hidden="true">{fila.real !== null && <span className="vinieron" style={{ width: `${fila.real / maximo * 100}%` }} />}</div><strong>{fila.real === null ? '—' : numero(fila.real, 0)}</strong></div>
                  </div>
                  <small>{fila.bajaConfianza ? 'Baja confianza' : 'Confianza normal'} · Modelo {fila.versionModelo} · Generada {fechaHora(fila.generadaEn)} · {fila.limiteInferior === null ? 'Intervalo de confianza no disponible' : `Intervalo de confianza: ${numero(fila.limiteInferior, 2)}–${numero(fila.limiteSuperior, 2)} comensales`}</small>
                </div>
                <span className={`dashboard-comparacion-etiqueta ${estilo}`}>{etiqueta}</span>
              </li>;
            })}
          </ul>
          <p>Los totales no incluyen los turnos sin afluencia real.</p>
        </div>
      )}
    </section>
  );
}
