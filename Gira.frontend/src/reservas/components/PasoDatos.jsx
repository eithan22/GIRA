import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CODIGOS_ERROR, codigoDeError, extraerMensajeError } from '../reservasService.js';
import {
  AYUDA_TELEFONO_FORMATO,
  MENSAJE_ERROR_GENERICO,
  textoLimiteVigentesDatos,
} from '../reservasTextos.js';
import {
  MAXIMO_NOMBRE_CLIENTE,
  limpiarNombreCliente,
  limpiarTelefonoCliente,
  validarNombreCliente,
  validarTelefonoCliente,
} from '../camposCliente.js';
import { usePoliticasReserva } from '../hooks/usePoliticasReserva.js';
import Aviso from './Aviso.jsx';

// Nombre y teléfono se validan con el módulo compartido camposCliente.js: la misma regla, la misma limpieza
// y los mismos mensajes que «Nueva reserva» del personal, y los campos descartan mientras se escribe lo que
// la regla no acepta. El teléfono deja escribir (o pegar) hasta 11 dígitos — nunca 10 — para no recortar en
// silencio un "+1 809 555 1234" pegado y mandar otro número sin que el cliente se dé cuenta: es
// validarTelefonoCliente quien detecta ese caso y pide corregirlo, sin tocar lo que escribió.
const DURACION_BLOQUEO_429_MS = 10_000;

function validarNombre(nombre) {
  return validarNombreCliente(nombre).mensaje;
}

function validarTelefono(telefono) {
  return validarTelefonoCliente(telefono).mensaje;
}

/** Paso 2 del wizard de /reservar: nombre y teléfono, y el envío final. */
export default function PasoDatos({ valor, onCambiar, onAtras, onConfirmar, enviando }) {
  const { nombre, telefono } = valor;
  const { politicas } = usePoliticasReserva();
  const [tocado, setTocado] = useState({ nombre: false, telefono: false });
  const [enviandoLocal, setEnviandoLocal] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState(null);
  const [bloqueado429, setBloqueado429] = useState(false);
  const envioEnCursoRef = useRef(false);
  const bloqueoTimerRef = useRef(null);

  useEffect(() => () => {
    if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
  }, []);

  const errorNombre = tocado.nombre ? validarNombre(nombre) : '';
  const errorTelefono = tocado.telefono ? validarTelefono(telefono) : '';
  const enviandoAhora = enviandoLocal || Boolean(enviando);

  async function enviar(evento) {
    evento.preventDefault();
    if (envioEnCursoRef.current) return;

    setTocado({ nombre: true, telefono: true });
    const mensajeNombre = validarNombre(nombre);
    const mensajeTelefono = validarTelefono(telefono);
    if (mensajeNombre || mensajeTelefono) return;

    envioEnCursoRef.current = true;
    setEnviandoLocal(true);
    setErrorEnvio(null);

    try {
      await onConfirmar({ nombre: nombre.trim(), telefono });
    } catch (err) {
      const status = err.response?.status;

      if (status === 429) {
        setErrorEnvio({ tipo: '429', mensaje: extraerMensajeError(err, MENSAJE_ERROR_GENERICO) });
        setBloqueado429(true);
        if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
        bloqueoTimerRef.current = setTimeout(() => setBloqueado429(false), DURACION_BLOQUEO_429_MS);
      } else if (status === 409) {
        const mensaje = extraerMensajeError(err, MENSAJE_ERROR_GENERICO);
        // Por código, no por texto: con máximo 1 o 3 el mensaje no dice "2 reservas vigentes".
        setErrorEnvio({
          tipo: codigoDeError(err) === CODIGOS_ERROR.LIMITE_VIGENTES ? '409-limite' : '409-mesa',
          mensaje,
        });
      } else if (status === 400) {
        setErrorEnvio({ tipo: '400', mensaje: extraerMensajeError(err, MENSAJE_ERROR_GENERICO) });
      } else {
        setErrorEnvio({ tipo: 'generico', mensaje: MENSAJE_ERROR_GENERICO });
      }
    } finally {
      envioEnCursoRef.current = false;
      setEnviandoLocal(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate>
      <div className="mrd-campo">
        <label className="mrd-etiqueta" htmlFor="reservas-nombre">Nombre completo</label>
        <input
          id="reservas-nombre"
          type="text"
          autoComplete="name"
          maxLength={MAXIMO_NOMBRE_CLIENTE}
          className="mrd-subrayado"
          placeholder="Camila Fernández"
          value={nombre}
          aria-invalid={Boolean(errorNombre)}
          aria-describedby="reservas-ayuda-nombre"
          onChange={(evento) => onCambiar({ nombre: limpiarNombreCliente(evento.target.value) })}
          onBlur={() => setTocado((t) => ({ ...t, nombre: true }))}
        />
        <span id="reservas-ayuda-nombre" className="mrd-ayuda mrd-ayuda--error" aria-live="polite">{errorNombre}</span>
      </div>

      <div className="mrd-campo">
        <label className="mrd-etiqueta" htmlFor="reservas-telefono">Teléfono</label>
        <input
          id="reservas-telefono"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          className="mrd-subrayado"
          placeholder="809 555 0123"
          value={telefono}
          aria-invalid={Boolean(errorTelefono)}
          aria-describedby="reservas-ayuda-telefono"
          onChange={(evento) => onCambiar({ telefono: limpiarTelefonoCliente(evento.target.value) })}
          onBlur={() => setTocado((t) => ({ ...t, telefono: true }))}
        />
        <span
          id="reservas-ayuda-telefono"
          className={`mrd-ayuda${errorTelefono ? ' mrd-ayuda--error' : ''}`}
          aria-live="polite"
        >
          {errorTelefono || AYUDA_TELEFONO_FORMATO}
        </span>
      </div>

      <p className="mrd-privacidad" role="note">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="11" width="16" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        <span><strong>Tu teléfono es tu llave.</strong> Lo usamos solo para identificar tu reserva y no lo mostramos en ningún enlace. {textoLimiteVigentesDatos(politicas)}</span>
      </p>

      {errorEnvio?.tipo === '409-limite' && (
        <Aviso tipo="error">
          {errorEnvio.mensaje} <Link to="/mi-reserva">Ir a Mi reserva</Link>
        </Aviso>
      )}
      {errorEnvio && errorEnvio.tipo !== '409-limite' && (
        <Aviso
          tipo={errorEnvio.tipo === '429' ? 'advertencia' : 'error'}
          rol={errorEnvio.tipo === '429' ? 'alert' : undefined}
        >
          {errorEnvio.mensaje}
        </Aviso>
      )}

      <div className="mrd-acciones mrd-acciones--juntos">
        <button type="button" className="mrd-boton mrd-boton--claro" onClick={onAtras} disabled={enviandoAhora}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          Atrás
        </button>
        <button type="submit" className="mrd-boton" disabled={enviandoAhora || bloqueado429}>
          {enviandoAhora ? 'Confirmando…' : 'Confirmar reserva'}
        </button>
      </div>
    </form>
  );
}
