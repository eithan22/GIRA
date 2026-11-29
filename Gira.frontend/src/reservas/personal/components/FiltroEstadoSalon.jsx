import { FILTROS_ESTADO_SALON } from '../reservasPersonalTextos.js';

/**
 * Filtro de estado de las listas de configuración: Todas, Activas o Inactivas (parámetro `activa` en las
 * listas paginadas, o filtrarZonasPorEstado cuando la lista ya está cargada). `etiqueta` permite precisar
 * de qué estado se habla cuando en la misma pantalla hay otros estados (por ejemplo, el mapa de mesas).
 */
export default function FiltroEstadoSalon({ id, valor, onCambiar, etiqueta = 'Estado' }) {
  return (
    <div className="reservas-campo">
      <label className="reservas-campo-etiqueta" htmlFor={id}>{etiqueta}</label>
      <select id={id} className="reservas-input" value={valor} onChange={(evento) => onCambiar(evento.target.value)}>
        {FILTROS_ESTADO_SALON.map(([clave, etiqueta]) => <option key={clave} value={clave}>{etiqueta}</option>)}
      </select>
    </div>
  );
}
