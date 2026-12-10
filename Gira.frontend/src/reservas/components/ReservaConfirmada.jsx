import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatearFechaCorta, formatearHora, formatearCodigoVisual, primerNombre } from '../reservasFormato.js';
import { AVISO_SIN_CORREO_TITULO, AVISO_SIN_CORREO_CUERPO, ETIQUETA_ZONA } from '../reservasTextos.js';

/** Fase final de /reservar: confirmación con el código recién creado. Va dentro de ReservarMarco. */
export default function ReservaConfirmada({ reserva, telefono, onNueva }) {
  const navigate = useNavigate();
  const [copiado, setCopiado] = useState(false);
  const codigoRef = useRef(null);
  const tituloRef = useRef(null);
  const copiadoTimerRef = useRef(null);

  // Esta fase no la enfoca Reservar.jsx (que enfoca el h1 de 'fecha'/'datos'): aquí el h1 vive dentro de este
  // componente, así que se enfoca solo al montarse.
  useEffect(() => {
    tituloRef.current?.focus();
  }, []);

  useEffect(() => () => {
    if (copiadoTimerRef.current) clearTimeout(copiadoTimerRef.current);
  }, []);

  async function copiarCodigo() {
    try {
      await navigator.clipboard.writeText(reserva.codigo);
      setCopiado(true);
      if (copiadoTimerRef.current) clearTimeout(copiadoTimerRef.current);
      copiadoTimerRef.current = setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sin Clipboard API (navegador viejo o sin permiso): selecciona el texto
      // para que el cliente pueda copiarlo a mano con Ctrl/Cmd+C.
      const nodo = codigoRef.current;
      if (nodo && window.getSelection) {
        const seleccion = window.getSelection();
        const rango = document.createRange();
        rango.selectNodeContents(nodo);
        seleccion.removeAllRanges();
        seleccion.addRange(rango);
      }
    }
  }

  function verMiReserva() {
    navigate('/mi-reserva', { state: { codigo: reserva.codigo, telefono } });
  }

  const filas = [
    ['A nombre de', reserva.nombreCliente],
    ['Fecha', formatearFechaCorta(reserva.fecha)],
    ['Franja', `${reserva.franjaNombre} · ${formatearHora(reserva.franjaHoraInicio)} – ${formatearHora(reserva.franjaHoraFin)}`],
    ['Personas', reserva.personas === 1 ? '1 persona' : `${reserva.personas} personas`],
    ...(reserva.zonaNombre ? [[ETIQUETA_ZONA, reserva.zonaNombre]] : []),
  ];

  return (
    <div className="mrd-subir">
      <span className="mrd-etiqueta">Reserva confirmada</span>
      <h1 ref={tituloRef} tabIndex={-1} className="mrd-titulo mrd-titulo--paso">
        ¡Listo, {primerNombre(reserva.nombreCliente)}!<br /><span>Tu mesa te espera.</span>
      </h1>

      <div style={{ margin: '36px 0 8px' }}>
        <span id="reservas-lbl-codigo" className="mrd-etiqueta">Tu código de reserva</span>
        <output ref={codigoRef} aria-labelledby="reservas-lbl-codigo" className="mrd-codigo mrd-codigo--grande">
          {formatearCodigoVisual(reserva.codigo)}
        </output>
      </div>
      <button type="button" className="mrd-boton mrd-boton--claro mrd-codigo-copiar" onClick={copiarCodigo} aria-live="polite">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V6a2 2 0 0 1 2-2h9" />
        </svg>
        {copiado ? '¡Copiado!' : 'Copiar código'}
      </button>

      <p className="mrd-nota-lateral" role="note"><strong>{AVISO_SIN_CORREO_TITULO}</strong> {AVISO_SIN_CORREO_CUERPO}</p>

      <dl className="mrd-datos mrd-datos--ancho">
        {filas.map(([etiqueta, valor]) => (
          <div key={etiqueta} className="mrd-dato"><dt>{etiqueta}</dt><dd>{valor}</dd></div>
        ))}
      </dl>

      <div className="mrd-acciones mrd-acciones--juntos">
        <button type="button" className="mrd-boton" onClick={verMiReserva}>Ver mi reserva</button>
        <button type="button" className="mrd-boton mrd-boton--claro" onClick={onNueva}>Hacer otra reserva</button>
      </div>
    </div>
  );
}
