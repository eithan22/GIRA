import { formatearHora } from '../../reservasFormato.js';

/**
 * Resumen de las franjas del día mostrado en la Agenda: reservas y personas por franja, calculado con las filas
 * ya cargadas (no hace otra petición). No se muestra cuando no hay filas.
 */
export default function FranjasDelDia({ items }) {
  const franjas = [];
  for (const fila of items) {
    const clave = `${fila.franjaNombre}|${fila.franjaHoraInicio}`;
    let franja = franjas.find((f) => f.clave === clave);
    if (!franja) {
      franja = {
        clave,
        nombre: fila.franjaNombre,
        horas: `${formatearHora(fila.franjaHoraInicio)} – ${formatearHora(fila.franjaHoraFin)}`,
        reservas: 0,
        personas: 0,
      };
      franjas.push(franja);
    }
    franja.reservas += 1;
    franja.personas += fila.personasReales ?? fila.personas ?? 0;
  }
  if (franjas.length === 0) return null;

  return (
    <section className="reservas-personal-tarjeta reservas-franjas-dia" aria-labelledby="agenda-franjas-dia">
      <h2 id="agenda-franjas-dia" className="reservas-personal-subtitulo">Franjas del día</h2>
      <ul className="reservas-franjas-dia-lista">
        {franjas.map((f) => (
          <li key={f.clave}>
            <span>
              <strong>{f.nombre}</strong>
              <small>{f.horas}</small>
            </span>
            <span className="reservas-franjas-dia-cifras">
              <strong>{f.reservas} {f.reservas === 1 ? 'reserva' : 'reservas'}</strong>
              <small>{f.personas} {f.personas === 1 ? 'persona' : 'personas'}</small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
