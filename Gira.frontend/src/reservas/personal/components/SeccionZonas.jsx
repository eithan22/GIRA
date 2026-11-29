import { ordenarZonasPorEstado } from '../reservasPersonalFormato.js';
import { TEXTO_PESTANA_ZONAS } from '../reservasPersonalTextos.js';
import EstadoActiva from './EstadoActiva.jsx';
import PanelZona from './PanelZona.jsx';
import SeccionSalon from './SeccionSalon.jsx';

const COLUMNAS = [
  { clave: 'nombre', titulo: 'Nombre', render: (zona) => zona.nombre },
  { clave: 'estado', titulo: 'Estado', render: (zona) => <EstadoActiva activa={zona.activa} /> },
];

/**
 * Pestaña «Zonas»: lista con el filtro Todas / Activas / Inactivas, crear, editar y activar o desactivar.
 * En «Todas», las activas van primero y las inactivas al final, atenuadas (TablaSalon) y con la palabra
 * «Inactiva» en la columna Estado (EstadoActiva): el estado nunca se dice solo con el color.
 */
export default function SeccionZonas({ onCambio }) {
  return (
    <SeccionSalon
      recurso="zonas"
      titulo={TEXTO_PESTANA_ZONAS}
      columnas={COLUMNAS}
      Formulario={PanelZona}
      nombreDe={(zona) => zona.nombre}
      ordenarFilas={ordenarZonasPorEstado}
      onCambio={onCambio}
    />
  );
}
