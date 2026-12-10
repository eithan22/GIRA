import { useEffect, useRef, useState } from 'react';
import { extraerMensajeError } from '../reservasService.js';
import { usePoliticasReserva } from '../hooks/usePoliticasReserva.js';
import {
  AYUDA_TELEFONO_CORTA,
  AYUDA_TELEFONO_FORMATO,
  AYUDA_TELEFONO_CODIGO_PAIS,
  AYUDA_CODIGO,
  MENSAJE_ERROR_GENERICO,
  TEXTO_CONTACTAR_RESTAURANTE,
} from '../reservasTextos.js';
import { normalizarCodigoReserva } from '../reservasFormato.js';

const DURACION_BLOQUEO_429_MS = 10_000;
const PATRON_TELEFONO = /^(809|829|849)\d{7}$/;

// Mismo orden que PasoDatos.jsx: a) 11 dígitos con 1 inicial -> código de
// país; b) menos de 10 -> incompleto; c) 10 que no empiezan en 809/829/849 ->
// formato. Este endpoint no valida nada en el servidor (un dato mal escrito
// da 404 neutro), pero no tiene sentido dejar mandar un teléfono con el
// código de país pegado por accidente.
function validarTelefono(digitos) {
  if (!digitos) return '';
  if (digitos.length === 11 && digitos.startsWith('1')) return AYUDA_TELEFONO_CODIGO_PAIS;
  if (digitos.length < 10) return AYUDA_TELEFONO_CORTA;
  if (digitos.length === 10 && PATRON_TELEFONO.test(digitos)) return '';
  return AYUDA_TELEFONO_FORMATO;
}

/**
 * Fase "buscar" de /mi-reserva: formulario de código + teléfono.
 * `errorInicial`/`bloqueadoInicial` llegan de MiReserva.jsx cuando la consulta
 * automática (código llegado por location.state) falla: se aplican una sola
 * vez (yaAplicoErrorRef/yaAplicoBloqueoRef) y, de ahí en adelante, el 429 lo
 * maneja este propio componente con su temporizador — nunca se vuelve a
 * sincronizar desde el prop, para no pisar un bloqueo que el usuario se haya
 * ganado después con su propio envío.
 */
export default function BuscarReserva({ inicial, errorInicial, bloqueadoInicial, onBuscar, buscando }) {
  // El teléfono del restaurante sale de las políticas públicas (la petición está compartida y cacheada entre
  // todas las pantallas de /reservar y /mi-reserva); mientras no llegue, o si el restaurante no configuró
  // ninguno, la nota de abajo remite al restaurante sin mostrar ningún número.
  const { politicas } = usePoliticasReserva();
  const [codigo, setCodigo] = useState(inicial?.codigo ?? '');
  const [telefono, setTelefono] = useState(inicial?.telefono ?? '');
  const [telefonoTocado, setTelefonoTocado] = useState(false);
  const [error, setError] = useState(errorInicial ? { tipo: bloqueadoInicial ? '429' : 'otro', mensaje: errorInicial } : null);
  const [bloqueado429, setBloqueado429] = useState(Boolean(bloqueadoInicial));
  const envioEnCursoRef = useRef(false);
  const bloqueoTimerRef = useRef(null);
  const yaAplicoErrorRef = useRef(Boolean(errorInicial));
  const yaAplicoBloqueoRef = useRef(Boolean(bloqueadoInicial));

  useEffect(() => () => {
    if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
  }, []);

  useEffect(() => {
    if (errorInicial && !yaAplicoErrorRef.current) {
      yaAplicoErrorRef.current = true;
      setError({ tipo: bloqueadoInicial ? '429' : 'otro', mensaje: errorInicial });
    }
  }, [errorInicial, bloqueadoInicial]);

  useEffect(() => {
    if (bloqueadoInicial && !yaAplicoBloqueoRef.current) {
      yaAplicoBloqueoRef.current = true;
      setBloqueado429(true);
      if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
      bloqueoTimerRef.current = setTimeout(() => setBloqueado429(false), DURACION_BLOQUEO_429_MS);
    }
  }, [bloqueadoInicial]);

  // aria-invalid solo cuando hay 10 u 11 dígitos inválidos, o tras blur —
  // nunca mientras el usuario todavía está escribiendo los primeros dígitos.
  const telefonoCompleto = telefono.length === 10 || telefono.length === 11;
  const errorTelefonoVisible = (telefonoTocado || telefonoCompleto) ? validarTelefono(telefono) : '';

  // "completo" (para habilitar el botón) siempre valida de verdad, sin
  // importar si ya se mostró el error o no: nunca se manda un teléfono que
  // no pase a)/b)/c).
  const completo = codigo.length === 8 && telefono.length > 0 && !validarTelefono(telefono);

  async function enviar(evento) {
    evento.preventDefault();
    if (envioEnCursoRef.current || !completo) return;

    envioEnCursoRef.current = true;
    setError(null);
    try {
      await onBuscar({ codigo, telefono });
    } catch (err) {
      const mensaje = extraerMensajeError(err, MENSAJE_ERROR_GENERICO);
      if (err.response?.status === 429) {
        setError({ tipo: '429', mensaje });
        setBloqueado429(true);
        if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
        bloqueoTimerRef.current = setTimeout(() => setBloqueado429(false), DURACION_BLOQUEO_429_MS);
      } else {
        setError({ tipo: 'otro', mensaje });
      }
    } finally {
      envioEnCursoRef.current = false;
    }
  }

  return (
    <form onSubmit={enviar} className="mrd-form" noValidate>
      <div className="mrd-campo">
        <label className="mrd-etiqueta" htmlFor="reservas-buscar-codigo">Código de reserva</label>
        <input
          id="reservas-buscar-codigo"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="12345678"
          className="mrd-subrayado mrd-subrayado--codigo"
          value={codigo}
          aria-describedby="reservas-buscar-ayuda-codigo"
          onChange={(evento) => setCodigo(normalizarCodigoReserva(evento.target.value))}
        />
        <span id="reservas-buscar-ayuda-codigo" className="mrd-ayuda">{AYUDA_CODIGO}</span>
      </div>

      <div className="mrd-campo">
        <label className="mrd-etiqueta" htmlFor="reservas-buscar-telefono">Teléfono</label>
        <input
          id="reservas-buscar-telefono"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="809 555 0123"
          className="mrd-subrayado"
          value={telefono}
          aria-invalid={Boolean(errorTelefonoVisible)}
          aria-describedby="reservas-buscar-ayuda-telefono"
          onChange={(evento) => setTelefono(evento.target.value.replace(/\D/g, '').slice(0, 11))}
          onBlur={() => setTelefonoTocado(true)}
        />
        <span
          id="reservas-buscar-ayuda-telefono"
          className={`mrd-ayuda${errorTelefonoVisible ? ' mrd-ayuda--error' : ''}`}
          aria-live="polite"
        >
          {errorTelefonoVisible || AYUDA_TELEFONO_CORTA}
        </span>
      </div>

      {error && (
        <p className="mrd-error" role="alert">{error.mensaje}</p>
      )}

      <button
        type="submit"
        className="mrd-boton"
        disabled={!completo || buscando || bloqueado429}
      >
        {buscando ? 'Buscando…' : (
          <>
            Buscar mi reserva
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </>
        )}
      </button>

      <p className="mrd-nota">
        {politicas.telefonoContacto
          ? <>¿Perdiste tu código? Llama al restaurante: <strong>{politicas.telefonoContacto}</strong>.</>
          : <>¿Perdiste tu código? {TEXTO_CONTACTAR_RESTAURANTE}</>}
      </p>
    </form>
  );
}
