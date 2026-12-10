import { formatearFechaLarga, formatearHora } from '../../reservasFormato.js';
import { ESTADOS_MESA, textoResumenMapa } from '../reservasPersonalTextos.js';

/**
 * Contadores del mapa (libres, reservadas, ocupadas, inactivas) con texto, símbolo y color, y una
 * frase en aria-live="polite" que anuncia el resumen al cargar. La frase no lleva la hora de
 * actualización, así que un refresco sin cambios no se vuelve a anunciar.
 */
export default function ResumenMapa({ mapa }) {
  const { resumen } = mapa;
  const frase = textoResumenMapa({
    franja: mapa.franjaNombre,
    horas: `${formatearHora(mapa.horaInicio)}–${formatearHora(mapa.horaFin)}`,
    fechaLarga: formatearFechaLarga(mapa.fecha),
    resumen,
  });
  const contadores = [
    ['Libre', resumen.libres, resumen.libres === 1 ? 'Libre' : 'Libres'],
    ['Reservada', resumen.reservadas, resumen.reservadas === 1 ? 'Reservada' : 'Reservadas'],
    ['Ocupada', resumen.ocupadas, resumen.ocupadas === 1 ? 'Ocupada' : 'Ocupadas'],
    ['Inactiva', resumen.inactivas, resumen.inactivas === 1 ? 'Inactiva' : 'Inactivas'],
  ];

  return (
    <section className="reservas-personal-tarjeta reservas-mapa-resumen" aria-label="Resumen de mesas">
      <p className="reservas-solo-lectores" role="status" aria-live="polite">{frase}</p>
      <h2 className="reservas-mapa-resumen-titulo">Resumen de mesas</h2>
      <p className="reservas-mapa-resumen-franja">{mapa.franjaNombre} · {formatearHora(mapa.horaInicio)}–{formatearHora(mapa.horaFin)}</p>
      <ul className="reservas-mapa-resumen-lista" aria-hidden="true">
        {contadores.map(([estado, cantidad, etiqueta]) => (
          <li key={estado} className={`reservas-mapa-resumen-fila reservas-personal-mesa--${ESTADOS_MESA[estado].clase}`}>
            <span className="reservas-mapa-resumen-simbolo">{ESTADOS_MESA[estado].simbolo}</span>
            <span className="reservas-mapa-resumen-nombre">{etiqueta}</span>
            <strong>{cantidad}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
