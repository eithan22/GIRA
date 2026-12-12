import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { reservasService, extraerMensajeError, codigoDeError, CODIGOS_ERROR } from '../reservasService.js';
import { formatearFechaCorta, formatearHora, normalizarCodigoReserva } from '../reservasFormato.js';
import {
  ESTADOS_RESERVA,
  ETIQUETA_ZONA,
  ETIQUETA_CODIGO_DE_ESTA_RESERVA,
  AYUDA_CODIGO_DE_ESTA_RESERVA,
  MENSAJE_ERROR_GENERICO,
  TEXTO_RESERVA_CANCELADA,
  TEXTO_DIALOGO_CANCELAR_TITULO,
  TEXTO_DIALOGO_CANCELAR_CUERPO,
  TEXTO_CODIGO_NO_CORRESPONDE,
  TEXTO_SIN_RESERVAS_POR_TELEFONO,
  textoReservasDelTelefono,
  textoLlamaAlRestaurante,
} from '../reservasTextos.js';
import { usePoliticasReserva } from '../hooks/usePoliticasReserva.js';

const DURACION_BLOQUEO_429_MS = 10_000;

// Los 3 tipos de 409 que puede devolver /codigo/{codigo}/cancelar, por el código estable del
// servidor (nunca por el texto, que puede cambiar de redacción). Mismo criterio que DetalleReserva.jsx.
function tipoDe409(codigo) {
  if (codigo === CODIGOS_ERROR.CANCELACION_FUERA_DE_PLAZO) return '409-anticipacion';
  if (codigo === CODIGOS_ERROR.CAMBIO_CONCURRENTE) return '409-concurrencia';
  return '409-ya-no-confirmada';
}

/**
 * Una tarjeta de la lista: sus datos (mismas filas y estilos que DetalleReserva.jsx) y, al tocar "Cancelar
 * reserva", el diálogo que pide el código de 8 dígitos para confirmar que es ESTA reserva.
 */
function TarjetaReserva({ reserva, telefono, politicas, onCancelada }) {
  const idDialogo = useId();
  const [estadoLocal, setEstadoLocal] = useState(null);
  const [confirmando, setConfirmando] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [cancelando, setCancelando] = useState(false);
  const [siempreFallara, setSiempreFallara] = useState(false);
  const [errorCancelar, setErrorCancelar] = useState(null);
  const [bloqueado429, setBloqueado429] = useState(false);
  const envioEnCursoRef = useRef(false);
  const bloqueoTimerRef = useRef(null);
  const botonMantenerRef = useRef(null);
  const botonCancelarRef = useRef(null);

  useEffect(() => () => {
    if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
  }, []);

  useEffect(() => {
    if (!confirmando) return;
    botonMantenerRef.current?.focus();

    function alTeclear(evento) {
      if (evento.key === 'Escape' && !cancelando) cerrarDialogo();
    }
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmando, cancelando]);

  const estadoActual = estadoLocal ?? reserva.estado;
  const etiqueta = ESTADOS_RESERVA[estadoActual]?.etiqueta ?? estadoActual;
  const activa = estadoActual === 'Confirmada' || estadoActual === 'EnCurso';

  function abrirDialogo() {
    setErrorCancelar(null);
    setSiempreFallara(false);
    setCodigo('');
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
    if (envioEnCursoRef.current || codigo.length !== 8) return;
    envioEnCursoRef.current = true;
    setCancelando(true);
    setErrorCancelar(null);

    try {
      const encontrada = await reservasService.consultarPorCodigo({ codigo, telefono });
      const coincide = encontrada.fecha === reserva.fecha && encontrada.franjaHoraInicio === reserva.franjaHoraInicio;
      if (!coincide) {
        setErrorCancelar({ tipo: 'otro', mensaje: TEXTO_CODIGO_NO_CORRESPONDE });
        return;
      }

      await reservasService.cancelarPorCodigo(codigo, telefono);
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
        if (tipo === '409-anticipacion') setSiempreFallara(true);
      } else {
        // 404 (código o teléfono incorrectos) y red/500: mensaje neutro.
        setErrorCancelar({ tipo: 'otro', mensaje });
      }
    } finally {
      envioEnCursoRef.current = false;
      setCancelando(false);
    }
  }

  const filas = [
    ['Fecha', formatearFechaCorta(reserva.fecha)],
    ['Hora de llegada', `Antes de las ${formatearHora(reserva.horaLimiteLlegada)}`],
    ['Personas', reserva.personas === 1 ? '1 persona' : `${reserva.personas} personas`],
    ...(reserva.zonaNombre ? [[ETIQUETA_ZONA, reserva.zonaNombre]] : []),
  ];

  return (
    <div className="mrd-dialogo mrd-subir">
      <div className="mrd-codigo-fila">
        <span className={`mrd-pill${activa ? ' mrd-pill--oscura' : ''}`}>
          <span className="mrd-pill-punto" aria-hidden="true" />
          {etiqueta}
        </span>
      </div>

      {estadoLocal === 'Cancelada' && (
        <p className="mrd-cancelada" role="status">{TEXTO_RESERVA_CANCELADA}</p>
      )}

      <dl className="mrd-datos">
        {filas.map(([nombre, valor]) => (
          <div key={nombre} className="mrd-dato">
            <dt>{nombre}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>

      {estadoLocal !== 'Cancelada' && !confirmando && (
        reserva.puedeCancelar ? (
          <div className="mrd-cancelar-fila">
            <button ref={botonCancelarRef} type="button" className="mrd-boton mrd-boton--peligro" onClick={abrirDialogo}>
              Cancelar reserva
            </button>
          </div>
        ) : (
          <p className="mrd-nota">{textoLlamaAlRestaurante(politicas)}</p>
        )
      )}

      {confirmando && (
        <div
          role="alertdialog"
          aria-labelledby={`${idDialogo}-titulo`}
          aria-describedby={`${idDialogo}-texto`}
          aria-busy={cancelando}
          className="mrd-dialogo mrd-subir"
        >
          <h2 id={`${idDialogo}-titulo`}>{TEXTO_DIALOGO_CANCELAR_TITULO}</h2>
          <p id={`${idDialogo}-texto`}>{TEXTO_DIALOGO_CANCELAR_CUERPO}</p>

          <div className="mrd-campo">
            <label className="mrd-etiqueta" htmlFor={`${idDialogo}-codigo`}>{ETIQUETA_CODIGO_DE_ESTA_RESERVA}</label>
            <input
              id={`${idDialogo}-codigo`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="12345678"
              className="mrd-subrayado mrd-subrayado--codigo"
              value={codigo}
              aria-describedby={`${idDialogo}-codigo-ayuda`}
              onChange={(evento) => setCodigo(normalizarCodigoReserva(evento.target.value))}
            />
            <span id={`${idDialogo}-codigo-ayuda`} className="mrd-ayuda">{AYUDA_CODIGO_DE_ESTA_RESERVA}</span>
          </div>

          {errorCancelar && (
            <p className="mrd-error" role="alert">{errorCancelar.mensaje}</p>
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
              disabled={codigo.length !== 8 || bloqueado429 || siempreFallara || cancelando}
            >
              {cancelando ? 'Cancelando…' : 'Sí, cancelar reserva'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Fase "lista" de /mi-reserva: todas las reservas vigentes de un teléfono (GI-184/185). */
export default function ListaReservas({ reservas, telefono, onCancelada, onUsarOtroTelefono }) {
  const { politicas } = usePoliticasReserva();

  return (
    <div className="mrd-subir">
      <p className="mrd-etiqueta">Mi reserva</p>
      <h1 className="mrd-titulo">Tus reservas.</h1>
      <p className="mrd-intro">{textoReservasDelTelefono(reservas.length, telefono)}</p>

      {reservas.length === 0 ? (
        <p className="mrd-nota">
          {TEXTO_SIN_RESERVAS_POR_TELEFONO} <Link to="/reservar">Hacer una reserva</Link>
        </p>
      ) : (
        reservas.map((reserva, indice) => (
          <TarjetaReserva
            key={`${reserva.fecha}-${reserva.franjaHoraInicio}-${indice}`}
            reserva={reserva}
            telefono={telefono}
            politicas={politicas}
            onCancelada={onCancelada}
          />
        ))
      )}

      <button type="button" className="mrd-enlace" onClick={onUsarOtroTelefono}>Usar otro teléfono</button>
    </div>
  );
}
