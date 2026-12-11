import { useEffect, useState } from 'react';
import { atencionService } from '../atencionService.js';
import { horaCorta, textoMesa } from '../atencionFormato.js';
import { mensajeDeError } from '../personalFormato.js';
import { inventarioService } from '../../inventario/inventarioService.js';
import { numero } from '../../inventario/inventarioFormato.js';
import Modal from '../../security/components/Modal.jsx';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';
import '../personal.css';

// Cada cuántos segundos se vuelve a pedir la lista, para ver los platos nuevos sin recargar la página.
const REFRESCO_MS = 10000;

// Cocina: los platos que los meseros registran para sus mesas. Al marcar uno como listo sale de la pantalla
// y su mesero recibe el aviso.
export default function CocinaPage() {
  const [platos, setPlatos] = useState([]);
  const [cargado, setCargado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // Plato que se está por cancelar (abre la ventana de confirmación), o null.
  const [cancelando, setCancelando] = useState(null);
  // Receta que se está viendo: { nombre, receta } o null.
  const [recetaVista, setRecetaVista] = useState(null);

  async function cargarPlatos() {
    try {
      setPlatos(await atencionService.listarCocina());
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudieron cargar los platos de cocina.'));
    } finally {
      setCargado(true);
    }
  }

  useEffect(() => {
    cargarPlatos();
    const intervalo = setInterval(cargarPlatos, REFRESCO_MS);
    return () => clearInterval(intervalo);
    // La lista se carga al entrar y luego cada REFRESCO_MS; cargarPlatos no depende de props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function marcarListo(plato) {
    setOcupado(true);
    try {
      await atencionService.marcarListo(plato.id);
      setMensaje(`${plato.platoNombre} marcado como listo. El mesero recibió el aviso.`);
      await cargarPlatos();
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo marcar el plato como listo.'));
    } finally {
      setOcupado(false);
    }
  }

  async function cancelar(plato) {
    setOcupado(true);
    try {
      await atencionService.cancelarCocina(plato.id);
      setMensaje(`${plato.platoNombre} cancelado. Queda en el historial de atención como cancelado.`);
      setCancelando(null);
      await cargarPlatos();
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo cancelar el plato.'));
    } finally {
      setOcupado(false);
    }
  }

  async function verReceta(plato) {
    setOcupado(true);
    try {
      const receta = await inventarioService.obtenerReceta(plato.platoId);
      setRecetaVista({ nombre: plato.platoNombre, receta });
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo abrir la receta.'));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">MI TRABAJO</span>
          <h1>Cocina</h1>
          <p>Platos de hoy que los meseros llevaron a las mesas. Cuando un plato esté listo, márcalo: sale de esta pantalla y el mesero que lo pidió recibe el aviso.</p>
        </div>
      </div>

      <PestanasModulo moduloId="mi-trabajo" />

      {mensaje && <p className="form-success" role="status">{mensaje}</p>}

      <div className="panel users-panel">
        <div className="panel-heading">
          <div>
            <h2>Por preparar</h2>
            <p>Se actualiza sola cada pocos segundos.</p>
          </div>
          {cargado && <span className="count-badge">{platos.length} {platos.length === 1 ? 'plato' : 'platos'}</span>}
        </div>
        {!cargado ? null : platos.length === 0 ? (
          <p className="empty-state">No hay platos por preparar ahora mismo.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Mesa</th><th>Plato</th><th>Porciones</th><th>Pidió</th><th>Registrado</th><th>Acciones</th></tr>
              </thead>
              <tbody>
                {platos.map((plato) => (
                  <tr key={plato.id}>
                    <td>{textoMesa(plato.mesaNumero, plato.zona)}</td>
                    <td>{plato.platoNombre}</td>
                    <td>{plato.cantidad}</td>
                    <td>{plato.solicitadoPor || '—'}</td>
                    <td>{horaCorta(plato.creadoEn)}</td>
                    <td className="row-actions">
                      <button type="button" className="button button-primary" disabled={ocupado} onClick={() => marcarListo(plato)}>
                        Listo
                      </button>
                      <button type="button" className="button button-secondary" disabled={ocupado} onClick={() => verReceta(plato)}>
                        Receta
                      </button>
                      <button type="button" className="button button-secondary" disabled={ocupado} onClick={() => setCancelando(plato)}>
                        Cancelar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {cancelando && (
        <Modal title="Cancelar plato" eyebrow="COCINA" onClose={() => !ocupado && setCancelando(null)}>
          <div className="personal-page">
            <p className="modal-copy">
              ¿Cancelar <strong>{cancelando.platoNombre}</strong> de {textoMesa(cancelando.mesaNumero, cancelando.zona)}?
              Queda en el historial de atención como cancelado, con tu nombre.
            </p>
            <div className="modal-actions">
              <button type="button" className="button button-secondary" disabled={ocupado} onClick={() => setCancelando(null)}>Volver</button>
              <button type="button" className="button button-primary" disabled={ocupado} onClick={() => cancelar(cancelando)}>
                {ocupado ? 'Cancelando…' : 'Sí, cancelar plato'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {recetaVista && (
        <Modal title={`Receta: ${recetaVista.nombre}`} eyebrow="COCINA" onClose={() => setRecetaVista(null)} wide>
          {/* Mismo contenedor que la página: así la tabla y los textos usan los colores y espacios de Personal. */}
          <div className="personal-page">
            {recetaVista.receta.lineas?.length ? (
              <>
                <p className="modal-copy">Rinde <strong>{recetaVista.receta.porciones}</strong> {recetaVista.receta.porciones === 1 ? 'porción' : 'porciones'}.</p>
                <table className="data-table">
                  <thead><tr><th>INSUMO</th><th>CANTIDAD</th></tr></thead>
                  <tbody>{recetaVista.receta.lineas.map((l) => <tr key={l.insumoId}><td>{l.insumo}</td><td className="inv-num">{numero(l.cantidad)} {l.unidad}</td></tr>)}</tbody>
                </table>
                {recetaVista.receta.instrucciones && <p className="modal-copy">{recetaVista.receta.instrucciones}</p>}
              </>
            ) : <p className="modal-copy">Este plato todavía no tiene receta.</p>}
            <div className="modal-actions"><button type="button" className="button button-primary" onClick={() => setRecetaVista(null)}>Cerrar</button></div>
          </div>
        </Modal>
      )}
    </section>
  );
}
