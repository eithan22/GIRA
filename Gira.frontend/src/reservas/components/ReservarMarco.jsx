import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import fotoReservas from '../../assets/login/login-reservas.jpg';
import logoGira from '../../assets/login/gira-logo.png';
import '../styles/index.css';
import '../mi-reserva-rd.css';
import '../reservar-rd.css';

/**
 * Marco de /reservar (diseño nuevo, mismo lenguaje que /mi-reserva): a la izquierda el logo, el menú Reservar / Mi
 * reserva y la fase actual (`children`); a la derecha la foto con el ticket de la reserva (`ticket`). En celular
 * (≤980px) agrega una tira fija abajo que abre el mismo `ticket` en una hoja; en escritorio no cambia nada.
 */
export default function ReservarMarco({ children, ticket }) {
  const [abierta, setAbierta] = useState(false);
  const botonVerRef = useRef(null);
  const botonCerrarRef = useRef(null);

  useEffect(() => {
    if (!abierta) return;
    botonCerrarRef.current?.focus();

    function alTeclear(evento) {
      if (evento.key === 'Escape') cerrarHoja();
    }
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta]);

  function cerrarHoja() {
    setAbierta(false);
    botonVerRef.current?.focus();
  }

  return (
    <div className="reservas-raiz mrd mrd-con-tira">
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

      <button ref={botonVerRef} type="button" className="mrd-tira-ticket" onClick={() => setAbierta(true)}>
        Ver tu reserva
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>

      {abierta && (
        <div className="mrd-hoja-fondo" onClick={cerrarHoja}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tu reserva"
            className="mrd-hoja"
            onClick={(evento) => evento.stopPropagation()}
          >
            {ticket}
            <button ref={botonCerrarRef} type="button" className="mrd-boton mrd-boton--claro mrd-hoja-cerrar" onClick={cerrarHoja}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
