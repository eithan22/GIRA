import { mesaConZonaInactiva } from '../reservasPersonalFormato.js';
import { TEXTO_PESTANA_MESAS, TEXTO_ZONA_INACTIVA_ETIQUETA } from '../reservasPersonalTextos.js';
import EstadoActiva from './EstadoActiva.jsx';
import PanelMesa from './PanelMesa.jsx';
import SeccionSalon from './SeccionSalon.jsx';

// Color del cuadrito de cada zona, como el diseño; las zonas con otro nombre usan el gris neutro.
const COLORES_ZONA = { 'Salón principal': '#2d5beb', Terraza: '#2e9e5b', Barra: '#d99a1e' };
const colorZona = (nombre) => COLORES_ZONA[nombre] ?? '#8b93a5';

/**
 * Pestaña «Mesas»: lista filtrable por zona y estado. Una mesa activa cuya zona está inactiva lleva
 * además la etiqueta «Zona inactiva» (con texto): no se ofrece mientras la zona siga inactiva.
 */
export default function SeccionMesas({ zonas }) {
  const columnas = [
    { clave: 'numero', titulo: 'Número', render: (mesa) => `Mesa ${mesa.numero}` },
    {
      clave: 'zona',
      titulo: 'Zona',
      render: (mesa) => (<><span className="reservas-salon-zona-color" style={{ background: colorZona(mesa.zonaNombre) }} aria-hidden="true" />{mesa.zonaNombre}</>),
    },
    { clave: 'capacidad', titulo: 'Capacidad', render: (mesa) => (<><strong>{mesa.capacidad}</strong> <span className="reservas-salon-personas">personas</span><span className="reservas-salon-puntos" aria-hidden="true">{'●'.repeat(Math.min(Number(mesa.capacidad) || 0, 12))}</span></>) },
    {
      clave: 'estado',
      titulo: 'Estado',
      render: (mesa) => (
        <EstadoActiva
          activa={mesa.activa}
          extra={mesaConZonaInactiva(mesa, zonas.zonas) ? TEXTO_ZONA_INACTIVA_ETIQUETA : undefined}
        />
      ),
    },
  ];

  return (
    <SeccionSalon
      recurso="mesas"
      titulo={TEXTO_PESTANA_MESAS}
      columnas={columnas}
      Formulario={PanelMesa}
      nombreDe={(mesa) => String(mesa.numero)}
      zonas={zonas}
      filtroZona
    />
  );
}
