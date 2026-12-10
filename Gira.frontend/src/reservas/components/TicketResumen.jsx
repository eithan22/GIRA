import { formatearFechaLarga, formatearHora } from '../reservasFormato.js';
import { textoLimiteCancelacion, textoLimiteVigentesTicket, textoZonaTicket } from '../reservasTextos.js';
import { usePoliticasReserva } from '../hooks/usePoliticasReserva.js';

/**
 * Tarjeta oscura "Tu reserva" que va sobre la foto de /reservar (diseño nuevo): fecha, personas y franja elegidas y
 * las notas de zona, límite de reservas y cancelación. Las páginas la pasan al marco como `ticket`.
 */
export default function TicketResumen({ fecha, franja, personas, zonaNombre, onCambiar }) {
  const { politicas } = usePoliticasReserva();
  const hayFranja = Boolean(franja);

  return (
    <div className="mrd-como">
      <div className="mrd-ticket-cabecera">
        <span className="mrd-como-etiqueta">TU RESERVA</span>
        {onCambiar && <button type="button" className="mrd-ticket-cambiar" onClick={onCambiar}>Cambiar</button>}
      </div>

      <h2 className="mrd-ticket-titulo">{fecha ? formatearFechaLarga(fecha) : '—'}</h2>
      <p className="mrd-ticket-resumen">
        {personas === 1 ? '1 persona' : `${personas} personas`} ·{' '}
        {hayFranja
          ? `${franja.nombre} · ${formatearHora(franja.horaInicio)} – ${formatearHora(franja.horaFin)}`
          : <span className="mrd-ticket-pendiente">Elige una franja</span>}
      </p>

      <div className="mrd-como-linea" aria-hidden="true" />

      <ul className="mrd-ticket-notas">
        <li>{textoZonaTicket(zonaNombre)}</li>
        <li>{textoLimiteVigentesTicket(politicas)}</li>
        <li>{textoLimiteCancelacion(politicas)}</li>
      </ul>
    </div>
  );
}
