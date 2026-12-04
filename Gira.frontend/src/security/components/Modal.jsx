import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';

/**
 * Modal compartido. Se monta en document.body con un portal: las páginas tienen la animación `.enter` (transform),
 * y con transform el `position: fixed` del fondo se recortaba dentro de la página en vez de cubrir toda la pantalla.
 */
export default function Modal({ title, children, onClose, wide = false, eyebrow = 'GIRA · SEGURIDAD' }) {
  return createPortal(
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal-card${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <button className="icon-button modal-close" type="button" onClick={onClose} aria-label="Cerrar"><Icon name="close" size={18} /></button>
        <div className="modal-content"><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{children}</div>
      </section>
    </div>,
    document.body,
  );
}
