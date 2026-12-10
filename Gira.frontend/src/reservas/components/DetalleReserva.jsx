import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { reservasService, extraerMensajeError, codigoDeError, CODIGOS_ERROR } from '../reservasService.js';
import { formatearFechaCorta, formatearHora, formatearCodigoVisual, primerNombre } from '../reservasFormato.js';
import {
  ESTADOS_RESERVA,
  ESTADO_DESCONOCIDO,
  ETIQUETA_ZONA,
  MENSAJE_ERROR_GENERICO,
  textoLimiteCancelacion,
  TEXTO_RESERVA_CANCELADA,
  TEXTO_DIALOGO_CANCELAR_TITULO,
  TEXTO_DIALOGO_CANCELAR_CUERPO,
} from '../reservasTextos.js';
import { usePoliticasReserva } from '../hooks/usePoliticasReserva.js';

const DURACION_BLOQUEO_429_MS = 10_000;

// Los 3 tipos de 409 que puede devolver /codigo/{codigo}/cancelar, por el código estable del
// servidor (nunca por el texto, que puede cambiar de redacción).
function tipoDe409(codigo) {
  if (codigo === CODIGOS_ERROR.CANCELACION_FUERA_DE_PLAZO) return '409-anticipacion'; // límite de 2h
  if (codigo === CODIGOS_ERROR.CAMBIO_CONCURRENTE) return '409-concurrencia';
  return '409-ya-no-confirmada'; // CODIGOS_ERROR.RESERVA_NO_CANCELABLE, o un código que no se reconozca
}

const TIPOS_409_CON_VOLVER_A_CONSULTAR = ['409-concurrencia', '409-ya-no-confirmada'];

/** Fase "detalle" de /mi-reserva: datos de la reserva y su cancelación. */
export default function DetalleReserva({ reserva, credenciales, onCancelada, onVolverAConsultar, onNueva }) {
  const { politicas } = usePoliticasReserva();
  const navigate = useNavigate();
  const [estadoLocal, setEstadoLocal] = useState(null);
  const [confirmando, setConfirmando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [siempreFallara, setSiempreFallara] = useState(false);
  const [errorCancelar, setErrorCancelar] = useState(null);
  const [bloqueado429, setBloqueado429] = useState(false);
  const [recargando, setRecargando] = useState(false);

  const envioEnCursoRef = useRef(false);
  const bloqueoTimerRef = useRef(null);
  const botonCancelarRef = useRef(null);
  const botonMantenerRef = useRef(null);
  const tituloRef = useRef(null);
  const avisoExitoRef = useRef(null);

  useEffect(() => () => {
    if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
  }, []);

  // El h1 de esta fase vive aquí, no en MiReserva.jsx: se enfoca al montarse.
  useEffect(() => {
    tituloRef.current?.focus();
  }, []);

  // Tras cancelar con éxito, el foco pasa al propio aviso (tabIndex=-1): es
  // lo que realmente cambió en la pantalla, más útil que quedarse en el h1.
  useEffect(() => {
    if (estadoLocal === 'Cancelada') {
      avisoExitoRef.current?.focus();
    }
  }, [estadoLocal]);

  useEffect(() => {
    if (!confirmando) return;
    botonMantenerRef.current?.focus();

    function alTeclear(evento) {
      // Mientras se está cancelando, Escape se ignora: no hay nada seguro
      // que cerrar a mitad de una petición en curso.
      if (evento.key === 'Escape' && !cancelando) cerrarDialogo();
    }
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [confirmando, cancelando]);

  const estadoActual = estadoLocal ?? reserva.estado;
  const info = ESTADOS_RESERVA[estadoActual] ?? ESTADO_DESCONOCIDO;
  const etiqueta = ESTADOS_RESERVA[estadoActual]?.etiqueta ?? estadoActual;

  function abrirDialogo() {
    setErrorCancelar(null);
    setSiempreFallara(false);
    setConfirmando(true);
  }

  function cerrarDialogo() {
    if (cancelando) return;
    setConfirmando(false);
    setErrorCancelar(null);
    setSiempreFallara(false);
    botonCancelarRef.current?.focus();
  }

  async function confirmarCancelacion() {
    if (envioEnCursoRef.current) return;
    envioEnCursoRef.current = true;
    setCancelando(true);
    setErrorCancelar(null);

    try {
      await reservasService.cancelarPorCodigo(credenciales.codigo, credenciales.telefono);
      setEstadoLocal('Cancelada');
      setConfirmando(false);
      onCancelada?.();
    } catch (err) {
      const status = err.response?.status;
      const mensaje = extraerMensajeError(err, MENSAJE_ERROR_GENERICO);

      if (status === 429) {
        setErrorCancelar({ tipo: '429', mensaje });
        setBloqueado429(true);
        if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
        bloqueoTimerRef.current = setTimeout(() => setBloqueado429(false), DURACION_BLOQUEO_429_MS);
      } else if (status === 409) {
        const tipo = tipoDe409(codigoDeError(err));
        setErrorCancelar({ tipo, mensaje });
        // Fuera del límite de anticipación: reintentar siempre va a volver a
        // fallar (el tiempo no retrocede), así que "Sí, cancelar" queda
        // deshabilitado hasta que se cierre y se vuelva a abrir el diálogo.
        if (tipo === '409-anticipacion') setSiempreFallara(true);
      } else {
        // 404 y red/500.
        setErrorCancelar({ tipo: 'otro', mensaje });
      }
    } finally {
      envioEnCursoRef.current = false;
      setCancelando(false);
    }
  }

  async function volverAConsultar() {
    setRecargando(true);
    try {
      await onVolverAConsultar?.();
      setErrorCancelar(null);
      setConfirmando(false);
    } catch (err) {
      setErrorCancelar({ tipo: 'otro', mensaje: extraerMensajeError(err, MENSAJE_ERROR_GENERICO) });
    } finally {
      setRecargando(false);
    }
  }

  const activa = estadoActual === 'Confirmada' || estadoActual === 'EnCurso';
  const filas = [
    ['A nombre de', reserva.nombreCliente],
    ['Fecha', formatearFechaCorta(reserva.fecha)],
    ['Franja', `${reserva.franjaNombre} · ${formatearHora(reserva.franjaHoraInicio)} – ${formatearHora(reserva.franjaHoraFin)}`],
    ['Personas', reserva.personas === 1 ? '1 persona' : `${reserva.personas} personas`],
    ...(reserva.zonaNombre ? [[ETIQUETA_ZONA, reserva.zonaNombre]] : []),
  ];

  return (
    <div className="mrd-subir mrd-detalle">
      <button type="button" className="mrd-volver" onClick={onNueva}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        Buscar otra reserva
      </button>

      <h1 ref={tituloRef} tabIndex={-1} className="mrd-titulo mrd-titulo--detalle">
        Tu reserva,<br /><span>{primerNombre(reserva.nombreCliente)}.</span>
      </h1>

      {estadoLocal === 'Cancelada' && (
        <div ref={avisoExitoRef} tabIndex={-1} className="mrd-cancelada" role="status">{TEXTO_RESERVA_CANCELADA}</div>
      )}

      <div className="mrd-codigo-fila">
        <div>
          <span className="mrd-etiqueta">Código de reserva</span>
          <span className="mrd-codigo">{formatearCodigoVisual(reserva.codigo)}</span>
        </div>
        <span className={`mrd-pill${activa ? ' mrd-pill--oscura' : ''}`}>
          <span className="mrd-pill-punto" aria-hidden="true" />
          {etiqueta}
        </span>
      </div>

      <dl className="mrd-datos">
        {filas.map(([nombre, valor]) => (
          <div key={nombre} className="mrd-dato">
            <dt>{nombre}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>

      {info.puedeCancelar && !confirmando && (
        <div className="mrd-cancelar-fila">
          <span className="mrd-cancelar-texto"><strong>{textoLimiteCancelacion(politicas)}</strong></span>
          <button ref={botonCancelarRef} type="button" className="mrd-boton mrd-boton--peligro" onClick={abrirDialogo}>
            Cancelar reserva
          </button>
        </div>
      )}

      {confirmando && (
        <div
          role="alertdialog"
          aria-labelledby="reservas-dialogo-titulo"
          aria-describedby="reservas-dialogo-texto"
          aria-busy={cancelando}
          className="mrd-dialogo mrd-subir"
        >
          <h2 id="reservas-dialogo-titulo">{TEXTO_DIALOGO_CANCELAR_TITULO}</h2>
          <p id="reservas-dialogo-texto">{TEXTO_DIALOGO_CANCELAR_CUERPO}</p>

          {errorCancelar && !TIPOS_409_CON_VOLVER_A_CONSULTAR.includes(errorCancelar.tipo) && (
            <p className="mrd-error" role="alert">{errorCancelar.mensaje}</p>
          )}
          {errorCancelar && TIPOS_409_CON_VOLVER_A_CONSULTAR.includes(errorCancelar.tipo) && (
            <p className="mrd-error" role="alert">
              {errorCancelar.mensaje}{' '}
              <button type="button" className="mrd-enlace" onClick={volverAConsultar} disabled={recargando}>
                {recargando ? 'Consultando…' : 'Volver a consultar'}
              </button>
            </p>
          )}

          <div className="mrd-dialogo-acciones">
            <button
              ref={botonMantenerRef}
              type="button"
              className="mrd-boton mrd-boton--claro"
              onClick={cerrarDialogo}
              disabled={cancelando}
            >
              Mantener mi reserva
            </button>
            <button
              type="button"
              className="mrd-boton"
              onClick={confirmarCancelacion}
              disabled={bloqueado429 || siempreFallara || cancelando}
            >
              {cancelando ? 'Cancelando…' : 'Sí, cancelar reserva'}
            </button>
          </div>
        </div>
      )}

      {estadoLocal === 'Cancelada' && (
        <button type="button" className="mrd-boton" onClick={() => navigate('/reservar')}>
          Hacer una nueva reserva
        </button>
      )}
    </div>
  );
}
