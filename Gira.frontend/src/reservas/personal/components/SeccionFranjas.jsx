import { formatearHora } from '../../reservasFormato.js';
import { TEXTO_PESTANA_FRANJAS } from '../reservasPersonalTextos.js';
import EstadoActiva from './EstadoActiva.jsx';
import PanelFranja from './PanelFranja.jsx';
import SeccionSalon from './SeccionSalon.jsx';

const COLUMNAS = [
  { clave: 'nombre', titulo: 'Nombre', render: (franja) => franja.nombre },
  { clave: 'inicio', titulo: 'Hora de inicio', render: (franja) => formatearHora(franja.horaInicio) },
  { clave: 'fin', titulo: 'Hora de fin', render: (franja) => formatearHora(franja.horaFin) },
  { clave: 'estado', titulo: 'Estado', render: (franja) => <EstadoActiva activa={franja.activa} /> },
];

/** Pestaña «Franjas»: lista ordenada por hora de inicio, crear, editar y activar o desactivar. */
export default function SeccionFranjas() {
  return (
    <SeccionSalon
      recurso="franjas"
      titulo={TEXTO_PESTANA_FRANJAS}
      columnas={COLUMNAS}
      Formulario={PanelFranja}
      nombreDe={(franja) => franja.nombre}
    />
  );
}
