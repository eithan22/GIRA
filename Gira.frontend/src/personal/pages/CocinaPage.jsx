import { useEffect, useState } from 'react';
import { atencionService } from '../atencionService.js';
import { horaCorta, textoMesa } from '../atencionFormato.js';
import { mensajeDeError } from '../personalFormato.js';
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
