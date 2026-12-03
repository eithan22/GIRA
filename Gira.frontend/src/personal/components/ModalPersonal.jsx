import { createPortal } from 'react-dom';
import Icon from '../../security/components/Icon.jsx';

/**
 * Modal de Personal con el mismo aspecto que el de Seguridad. Se monta en document.body con un portal:
 * la sección de cada página tiene la animación `.enter` (transform), y con transform el `position: fixed`
 * del fondo se recorta dentro de esa sección en vez de cubrir toda la pantalla.
 */
export default function ModalPersonal({ title, eyebrow, children, onClose, wide = false }) {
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
