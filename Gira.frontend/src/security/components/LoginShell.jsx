import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import fotoReservas from '../../assets/login/login-reservas.jpg';
import fotoCocina from '../../assets/login/login-cocina.jpg';
import fotoInventario from '../../assets/login/login-inventario.jpg';
import logoGira from '../../assets/login/gira-logo.png';
import '../login-rd.css';

const FOTOS = [
  { src: fotoReservas, titulo: '01 — Reservas', posicion: '62% 35%', alt: 'Un anfitrión sonríe mientras registra una reserva en una tableta, en el atril de entrada del comedor.' },
  { src: fotoCocina, titulo: '02 — Cocina', posicion: '50% 50%', alt: 'Las manos de un cocinero sirven con una cuchara mientras sube vapor de una olla.' },
  { src: fotoInventario, titulo: '03 — Inventario', posicion: '35% 50%', alt: 'Un cocinero revisa el inventario con una tablilla en la despensa, entre estantes con frascos.' },
];
const SEGUNDOS_POR_FOTO = 5.5;

/**
 * Marco de las pantallas sin sesión del personal (Login y Recuperar contraseña): a la izquierda la ruleta de fotos
 * del restaurante y a la derecha el panel con el formulario (`children`). Solo es presentación: no conoce la
 * autenticación. La ruleta se puede pausar y se detiene sola si el sistema pide menos movimiento.
 */
export default function LoginShell({ children }) {
  const [indice, setIndice] = useState(0);
  const [reproduciendo, setReproduciendo] = useState(() => !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const menosMovimiento = useRef(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (!reproduciendo) return undefined;
    const temporizador = setTimeout(() => setIndice((valor) => (valor + 1) % FOTOS.length), SEGUNDOS_POR_FOTO * 1000);
    return () => clearTimeout(temporizador);
  }, [indice, reproduciendo]);

  return (
    <div className="lrd">
      <section className="lrd-fotos" aria-label="Fotografías del restaurante">
        {FOTOS.map((foto, i) => (
          <div key={foto.titulo} className={`lrd-foto${i === indice ? ' lrd-foto--activa' : ''}${menosMovimiento.current ? ' lrd-foto--quieta' : ''}`}>
            <img src={foto.src} alt={foto.alt} style={{ objectPosition: foto.posicion }} />
          </div>
        ))}
        <div className="lrd-velo" aria-hidden="true" />
        <span className="lrd-leyenda">{FOTOS[indice].titulo}</span>
        <div className="lrd-controles">
          <div className="lrd-puntos">
            {FOTOS.map((foto, i) => (
              <button
                key={foto.titulo}
                type="button"
                className="lrd-punto-boton"
                onClick={() => setIndice(i)}
                aria-label={`Mostrar imagen ${i + 1}`}
                aria-current={i === indice ? 'true' : undefined}
              ><span className={`lrd-punto${i === indice ? ' lrd-punto--activo' : ''}`} /></button>
            ))}
          </div>
          <button type="button" className="lrd-pausa" onClick={() => setReproduciendo((valor) => !valor)}>
            {reproduciendo ? 'Pausar' : 'Reanudar'}
          </button>
        </div>
      </section>

      <main className="lrd-panel">
        <header className="lrd-logo-fila">
          <Link to="/login" aria-label="GIRA, inicio de sesión" className="lrd-logo"><img src={logoGira} alt="GIRA" /></Link>
        </header>
        <div className="lrd-contenido">{children}</div>
        <footer className="lrd-pie">
          <p>¿No tienes cuenta? Pídesela al administrador. Si quieres reservar una mesa, <Link to="/reservar">hazlo aquí.</Link></p>
        </footer>
      </main>
    </div>
  );
}
