import { NavLink } from 'react-router-dom';
import { useAuth } from '../security/AuthContext.jsx';
import { useTurno } from '../security/turnoAbierto.js';
import { moduloPorId, pantallasPermitidas, rutaLibreSinPonche } from './modulos.js';

/**
 * Cómo se pinta cada juego de pestañas. Cada módulo conserva las clases que ya tenía, así que el
 * aspecto no cambia: solo se unifica de dónde salen las pantallas, sus etiquetas y sus roles.
 */
const VARIANTES = {
  botones: {
    nav: 'pestanas-modulo',
    enlace: (activa) => `button button-small ${activa ? 'button-primary' : 'button-secondary'}`,
  },
  reservas: {
    nav: 'reservas-personal-pestanas',
    enlace: (activa) => `reservas-personal-pestana${activa ? ' reservas-personal-pestana--activa' : ''}`,
  },
  inventario: {
    nav: 'inv-tabs',
    enlace: (activa) => `inv-tab${activa ? ' active' : ''}`,
  },
};

/**
 * Navegación interna de un módulo. Lee las pantallas de navegacion/modulos.js, muestra solo las que
 * el rol del usuario puede abrir y marca la activa (NavLink pone aria-current="page"). Ocultar una
 * pestaña es solo comodidad: la protección real es RequireRole en App.jsx y el backend.
 * No se dibuja nada si al rol le queda una sola pantalla (no hay entre qué elegir).
 */
export default function PestanasModulo({ moduloId }) {
  const { user } = useAuth();
  const { bloqueado } = useTurno();
  const modulo = moduloPorId(moduloId);
  const pantallas = pantallasPermitidas(modulo, user?.roles);
  if (pantallas.length < 2) return null;

  const variante = VARIANTES[modulo.variante] ?? VARIANTES.botones;
  return (
    <nav className={variante.nav} aria-label={modulo.etiquetaNavegacion}>
      {pantallas.map((pantalla) => {
        // Sin ponche, solo las pantallas libres (Mi turno) son enlaces; el resto se muestra deshabilitado.
        if (bloqueado && !rutaLibreSinPonche(pantalla.ruta)) {
          return (
            <span
              key={pantalla.ruta}
              className={`${variante.enlace(false)} pestana-bloqueada`}
              aria-disabled="true"
              title="Marca tu entrada en Mi turno para entrar a esta sección"
            >
              {pantalla.etiqueta}
            </span>
          );
        }
        return (
          <NavLink
            key={pantalla.ruta}
            to={pantalla.ruta}
            className={({ isActive }) => variante.enlace(isActive)}
          >
            {pantalla.etiqueta}
          </NavLink>
        );
      })}
    </nav>
  );
}
