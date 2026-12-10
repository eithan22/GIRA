import { FILTROS_ESTADO_SALON } from '../reservasPersonalTextos.js';

/**
 * Filtro de estado de las listas de configuración y del mapa: Todas, Activas o Inactivas, como grupo de botones
 * (aria-pressed). Alimenta el parámetro `activa` de las listas paginadas, o filtrarZonasPorEstado cuando la lista
 * ya está cargada. `etiqueta` permite precisar de qué estado se habla cuando en la misma pantalla hay otros
 * estados (por ejemplo, el mapa de mesas).
 */
export default function FiltroEstadoSalon({ id, valor, onCambiar, etiqueta = 'Estado' }) {
  return (
    <div className="reservas-campo">
      <span className="reservas-campo-etiqueta" id={`${id}-etiqueta`}>{etiqueta}</span>
      <div id={id} role="group" aria-labelledby={`${id}-etiqueta`} className="reservas-filtro-estado">
        {FILTROS_ESTADO_SALON.map(([clave, texto]) => (
          <button key={clave} type="button" aria-pressed={valor === clave} onClick={() => onCambiar(clave)}>{texto}</button>
        ))}
      </div>
    </div>
  );
}
