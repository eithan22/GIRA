import { Link } from 'react-router-dom';
import fotoReservas from '../../assets/login/login-reservas.jpg';
import logoGira from '../../assets/login/gira-logo.png';
import '../styles/index.css';
import '../mi-reserva-rd.css';
import '../reservar-rd.css';

/**
 * Marco de /reservar (diseño nuevo, mismo lenguaje que /mi-reserva): a la izquierda el logo, el menú Reservar / Mi
 * reserva y la fase actual (`children`); a la derecha la foto con el ticket de la reserva (`ticket`). Solo es
 * presentación.
 */
export default function ReservarMarco({ children, ticket }) {
  return (
    <div className="reservas-raiz mrd">
      <div className="mrd-pagina">
        <div className="mrd-columna">
          <header className="mrd-cabecera">
            <Link to="/login" className="mrd-logo" aria-label="GIRA, inicio"><img src={logoGira} alt="GIRA" /></Link>
            <nav className="mrd-nav" aria-label="Reservas">
              <Link to="/reservar" className="mrd-nav-link mrd-nav-link--activo" aria-current="page">Reservar</Link>
              <Link to="/mi-reserva" className="mrd-nav-link">Mi reserva</Link>
            </nav>
          </header>
          {children}
        </div>

        <aside className="mrd-foto">
          <img src={fotoReservas} alt="Un anfitrión sonríe mientras registra una reserva en una tableta, en el atril de entrada del comedor." style={{ objectPosition: '62% 30%' }} />
          <div className="mrd-foto-velo" aria-hidden="true" />
          {ticket}
        </aside>
      </div>
    </div>
  );
}
