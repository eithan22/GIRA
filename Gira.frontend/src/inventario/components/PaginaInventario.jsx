import { useEffect } from 'react';
import Icon from '../../security/components/Icon.jsx';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';
import '../inventario.css';

/**
 * Esqueleto de las pantallas de Inventario: título, pestañas y contenido. Las pestañas (sus
 * etiquetas y sus roles) salen de navegacion/modulos.js, que es la única fuente de verdad de la
 * navegación; aquí solo se conservan las clases inv-tab* del módulo.
 */
export default function PaginaInventario({ titulo, descripcion, accion, children }) {
  useEffect(() => { document.title = `${titulo} · GIRA`; }, [titulo]);

  return (
    <section className="page-section enter inventario">
      <div className="page-heading-row">
        <div><span className="eyebrow">INVENTARIO INTELIGENTE</span><h1>{titulo}</h1><p>{descripcion}</p></div>
        {accion}
      </div>
      <PestanasModulo moduloId="inventario" />
      {children}
    </section>
  );
}

/** Aviso de error que se puede cerrar o, si falló una carga, reintentar. */
export function AvisoError({ mensaje, onCerrar, onReintentar }) {
  if (!mensaje) return null;
  return (
    <div className="notice-error" role="alert">
      <span>!</span>{mensaje}
      {onReintentar && <button type="button" className="button button-secondary button-small inv-reintentar" onClick={onReintentar}>Reintentar</button>}
      {onCerrar && <button type="button" className="notice-dismiss" onClick={onCerrar} aria-label="Cerrar aviso"><Icon name="close" size={16} /></button>}
    </div>
  );
}

/** Pie de tabla con «Anterior / Siguiente». */
export function Paginacion({ page, pageSize, total, cargando, onCambiar }) {
  const paginas = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pagination">
      <span>Mostrando <strong>{total ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)}</strong> de <strong>{total}</strong></span>
      <div className="pagination-actions">
        <button type="button" className="button button-secondary button-small" disabled={page <= 1 || cargando} onClick={() => onCambiar(page - 1)}>Anterior</button>
        <span className="page-number">{page} / {paginas}</span>
        <button type="button" className="button button-secondary button-small" disabled={page >= paginas || cargando} onClick={() => onCambiar(page + 1)}>Siguiente</button>
      </div>
    </div>
  );
}

/** Fila de tabla para «cargando» o «vacío». */
export function FilaEstado({ columnas, cargando, vacio }) {
  return (
    <tr>
      <td colSpan={columnas} className={cargando ? 'table-message' : undefined}>
        {cargando
          ? <><span className="button-spinner" /> Cargando…</>
          : <div className="empty-state"><span className="empty-icon"><Icon name="search" size={21} /></span><strong>{vacio}</strong></div>}
      </td>
    </tr>
  );
}
