import { useEffect, useRef } from 'react';
import { PANTALLAS, TEXTO_PROXIMAMENTE } from '../reservasPersonalTextos.js';
import EstadoPagina from './EstadoPagina.jsx';
import PestanasModulo from '../../../navegacion/PestanasModulo.jsx';
// El CSS de Eithan se importa desde JS (no con @import dentro de mi CSS) y ANTES que el del personal:
// así, con carga diferida, el empaquetador lo comparte con las pantallas públicas y no lo duplica.
import '../../styles/index.css';
import '../styles/index.css';

/**
 * Esqueleto común de las pantallas del personal: raíz con las variables de
 * Eithan, document.title, h1 enfocable (foco al cambiar `fase`, no en el primer
 * montaje) y el estado «Próximamente» mientras no haya contenido.
 * `clave` es una de las claves de PANTALLAS; `fase` cambia cuando la pantalla
 * cambia de paso; `children` reemplaza el «Próximamente».
 */
export default function PaginaPersonal({ clave, fase, tituloRef: tituloExterno, acciones, descripcion, children }) {
  const pantalla = PANTALLAS[clave];
  const tituloInterno = useRef(null);
  // La página puede pasar su propio ref (por ejemplo, para devolver el foco al h1 al cerrar un panel).
  const tituloRef = tituloExterno ?? tituloInterno;
  const primerMontajeRef = useRef(true);

  useEffect(() => {
    document.title = `${pantalla.titulo} · GIRA`;
  }, [pantalla.titulo]);

  useEffect(() => {
    if (primerMontajeRef.current) {
      primerMontajeRef.current = false;
      return;
    }
    tituloRef.current?.focus();
  }, [fase]);

  return (
    <div className="reservas-raiz reservas-personal">
      <section className="reservas-personal-pagina" data-pantalla={clave}>
        <header className="reservas-personal-encabezado">
          <div className="reservas-personal-encabezado-texto">
            <span className="reservas-personal-eyebrow">{pantalla.eyebrow}</span>
            <h1 ref={tituloRef} tabIndex={-1} className="reservas-personal-titulo">{pantalla.titulo}</h1>
            <p className="reservas-personal-descripcion">{descripcion ?? pantalla.descripcion}</p>
          </div>
          {acciones && <div className="reservas-personal-encabezado-acciones">{acciones}</div>}
        </header>
        <PestanasModulo moduloId="reservas" />
        {children ?? <EstadoPagina estado="vacio" mensaje={TEXTO_PROXIMAMENTE} />}
      </section>
    </div>
  );
}
