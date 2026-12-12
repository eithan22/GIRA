import { Link } from 'react-router-dom';
import fotoCocina from '../../assets/login/login-cocina.jpg';
import logoGira from '../../assets/login/gira-logo.png';
import '../styles/index.css';
import '../mi-reserva-rd.css';

/**
 * Marco de /mi-reserva (diseño nuevo): a la izquierda el logo, el menú Reservar / Mi reserva y el contenido de la
 * fase (`children`); a la derecha la foto con la tarjeta "Cómo funciona". Solo es presentación.
 */
export default function MiReservaMarco({ children }) {
  return (
    <div className="reservas-raiz mrd">
      <div className="mrd-pagina">
        <div className="mrd-columna">
          <header className="mrd-cabecera">
            <Link to="/login" className="mrd-logo" aria-label="GIRA, inicio"><img src={logoGira} alt="GIRA" /></Link>
            <nav className="mrd-nav" aria-label="Reservas">
              <Link to="/reservar" className="mrd-nav-link">Reservar</Link>
              <Link to="/mi-reserva" className="mrd-nav-link mrd-nav-link--activo" aria-current="page">Mi reserva</Link>
            </nav>
          </header>
          {children}
        </div>

        <aside className="mrd-foto">
          <img src={fotoCocina} alt="Las manos de un cocinero sirven con una cuchara mientras sube vapor de una olla." />
          <div className="mrd-foto-velo" aria-hidden="true" />
          <div className="mrd-como">
            <span className="mrd-como-etiqueta">TE AYUDAMOS</span>
            <h2>Encuentra tu reserva</h2>
            <ol>
              <li><span aria-hidden="true">01</span><span><strong>Escribe tu teléfono.</strong> Verás tus reservas, cada una con su día y su hora.</span></li>
              <li><span aria-hidden="true">02</span><span><strong>Revisa tu reserva.</strong> Fecha, hora de llegada, personas y estado.</span></li>
              <li><span aria-hidden="true">03</span><span><strong>Cancela si lo necesitas.</strong> Desde tu reserva, con un toque.</span></li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
