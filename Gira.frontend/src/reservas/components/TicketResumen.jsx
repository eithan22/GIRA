import { formatearFechaLarga, horaLimiteLlegada } from '../reservasFormato.js';
import { usePoliticasReserva } from '../hooks/usePoliticasReserva.js';

/**
 * Tarjeta oscura "Tu reserva" que va sobre la foto de /reservar (diseño nuevo): fecha, personas y, una vez
 * elegida la hora, la hora límite de llegada y la zona. Las páginas la pasan al marco como `ticket`.
 */
export default function TicketResumen({ fecha, franja, personas, zonaNombre, onCambiar }) {
  const { politicas } = usePoliticasReserva();
  const hayFranja = Boolean(franja);
  const personasTexto = personas === 1 ? '1 persona' : `${personas} personas`;

  return (
    <div className="mrd-como">
      <div className="mrd-ticket-cabecera">
        <span className="mrd-como-etiqueta">TU RESERVA</span>
        {onCambiar && <button type="button" className="mrd-ticket-cambiar" onClick={onCambiar}>Cambiar</button>}
      </div>

      <h2 className="mrd-ticket-titulo">{fecha ? formatearFechaLarga(fecha) : '—'}</h2>
      <p className="mrd-ticket-resumen">
        {hayFranja
          ? personasTexto
          : <>{personasTexto} · <span className="mrd-ticket-pendiente">Elige la hora de tu mesa</span></>}
      </p>

      <div className="mrd-como-linea" aria-hidden="true" />

      <ul className="mrd-ticket-notas">
        {hayFranja && (
          <li>
            <strong>Llega antes de las {horaLimiteLlegada(franja.horaInicio, politicas.toleranciaNoShowMinutos)}.</strong>
            {' '}Pasado ese tiempo, tu mesa se libera.
          </li>
        )}
        {zonaNombre && <li>Zona: {zonaNombre}. La mesa exacta la asignamos nosotros.</li>}
        <li>Al confirmar recibirás tu código de reserva.</li>
      </ul>
    </div>
  );
}
