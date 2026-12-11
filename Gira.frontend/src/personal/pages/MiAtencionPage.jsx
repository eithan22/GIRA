import { useEffect, useState } from 'react';
import { atencionService } from '../atencionService.js';
import {
  agruparHistorial,
  agruparPendientes,
  armarRegistroAtencion,
  textoEstadoGrupo,
  etiquetaEstadoPedido,
  fechaDiaCorta,
  horaCorta,
  MAX_CANTIDAD_PLATO,
  MAX_SOLICITANTE,
  responsableDeLinea,
  horaDeLinea,
  textoConfirmarTodos,
  textoMesa,
  validarRegistroAtencion,
} from '../atencionFormato.js';
import { mensajeDeError } from '../personalFormato.js';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';
import '../personal.css';

const CANTIDAD_INICIAL = 1;

// Mi atención: el mesero registra los platos que lleva a cada mesa, por separado (uno a uno) o todos a la vez
// (los marcados), los confirma como servidos y ve su historial. Al confirmar se descuenta el inventario por receta.
export default function MiAtencionPage() {
  const [mesas, setMesas] = useState([]);
  const [platos, setPlatos] = useState([]);
  const [mesaId, setMesaId] = useState('');
  const [solicitadoPor, setSolicitadoPor] = useState('');
  const [seleccion, setSeleccion] = useState({});
  const [pendientes, setPendientes] = useState([]);
  const [historial, setHistorial] = useState([]);
  const [filtros, setFiltros] = useState({ desde: '', hasta: '' });
  const [errores, setErrores] = useState({});
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function cargarPendientes(mesa = mesaId) {
    try {
      setPendientes(await atencionService.pendientes(mesa || undefined));
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudieron cargar los platos pendientes.'));
    }
  }

  async function cargarHistorial(f = filtros) {
    try {
      const params = {};
      if (f.desde) params.desde = f.desde;
      if (f.hasta) params.hasta = f.hasta;
      setHistorial(await atencionService.historial(params));
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo cargar el historial.'));
    }
  }

  useEffect(() => {
    async function inicial() {
      try {
        const [listaMesas, listaPlatos] = await Promise.all([atencionService.listarMesas(), atencionService.listarPlatos()]);
        setMesas(listaMesas);
        setPlatos(listaPlatos);
        setSeleccion(Object.fromEntries(listaPlatos.map((p) => [p.id, { cantidad: CANTIDAD_INICIAL, marcado: false }])));
      } catch (error) {
        setMensaje(mensajeDeError(error, 'No se pudieron cargar las mesas y los platos.'));
      }
      await cargarPendientes('');
      await cargarHistorial();
    }
    inicial();
    // La carga inicial se hace una sola vez al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    cargarPendientes(mesaId);
    // Al cambiar de mesa se muestran solo sus pendientes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesaId]);

  function cambiarFila(platoId, cambios) {
    setSeleccion((actual) => ({ ...actual, [platoId]: { ...actual[platoId], ...cambios } }));
  }

  // Registra una lista de platos a la mesa; sirve tanto para «por separado» (uno) como para «todos a la vez».
  async function registrar(registro) {
    const erroresRegistro = validarRegistroAtencion(registro);
    setErrores(erroresRegistro);
    if (Object.keys(erroresRegistro).length > 0) return;

    setOcupado(true);
    try {
      await atencionService.registrar(registro);
      setMensaje(registro.platos.length === 1 ? 'Plato agregado a pendientes.' : 'Platos agregados a pendientes.');
      setSeleccion((actual) => Object.fromEntries(Object.entries(actual).map(([id, fila]) => [id, { ...fila, marcado: false }])));
      await cargarPendientes(mesaId);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo registrar el plato.'));
    } finally {
      setOcupado(false);
    }
  }

  function registrarPorSeparado(platoId) {
    const fila = seleccion[platoId];
    registrar(armarRegistroAtencion(mesaId, [{ platoId, cantidad: fila?.cantidad ?? CANTIDAD_INICIAL, marcado: true }], solicitadoPor));
  }

  function registrarTodosALaVez() {
    const filas = platos.map((p) => ({ platoId: p.id, ...seleccion[p.id] }));
    registrar(armarRegistroAtencion(mesaId, filas, solicitadoPor));
  }

  async function accion(funcion, textoOk, textoError) {
    setOcupado(true);
    try {
      await funcion();
      setMensaje(textoOk);
      await cargarPendientes(mesaId);
      await cargarHistorial();
    } catch (error) {
      setMensaje(mensajeDeError(error, textoError));
    } finally {
      setOcupado(false);
    }
  }

  const marcados = platos.filter((p) => seleccion[p.id]?.marcado).length;
  const grupos = agruparPendientes(pendientes);

  // Sirve o quita las líneas del grupo, una por una (cada línea es un registro del servidor).
  function servirGrupo(grupo) {
    return accion(async () => {
      for (const id of grupo.idsListos) await atencionService.servir(id);
    }, 'Platos servidos.', 'No se pudieron servir los platos.');
  }

  function quitarGrupo(grupo) {
    return accion(async () => {
      for (const id of grupo.idsEnCocina) await atencionService.anular(id);
    }, 'Platos quitados de pendientes.', 'No se pudieron quitar los platos.');
  }
  // Solo se sirven los platos que cocina ya marcó como listos.
  const listos = pendientes.filter((p) => p.fechaListo).length;

  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">MI TRABAJO</span>
          <h1>Mi atención</h1>
          <p>Registra los platos que llevas a cada mesa y quién los pidió. Quedan pendientes hasta que los entregues; al confirmar la entrega se descuenta el inventario según la receta.</p>
        </div>
      </div>

      <PestanasModulo moduloId="mi-trabajo" />

      {mensaje && <p className="form-success" role="status">{mensaje}</p>}

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Registrar platos</h2>
            <p>Agrégalos uno a uno con «Agregar», o marca varios y regístralos todos a la vez.</p>
          </div>
        </div>
        <div className="form-grid">
          <label className="form-field">
            <span>Mesa <i>*</i></span>
            <div className="select-wrap">
              <select value={mesaId} onChange={(e) => setMesaId(e.target.value)}>
                <option value="">Elige una mesa</option>
                {mesas.map((m) => <option key={m.id} value={m.id}>{textoMesa(m.numero, m.zona)}</option>)}
              </select>
            </div>
          </label>
          <label className="form-field">
            <span>Quién lo pidió <i>*</i></span>
            <input
              type="text"
              maxLength={MAX_SOLICITANTE}
              placeholder="Nombre de la persona de la mesa"
              value={solicitadoPor}
              onChange={(e) => setSolicitadoPor(e.target.value)}
            />
          </label>
        </div>
        {errores.mesa && <p className="inline-error">{errores.mesa}</p>}
        {errores.solicitadoPor && <p className="inline-error">{errores.solicitadoPor}</p>}
        {errores.platos && <p className="inline-error">{errores.platos}</p>}

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Llevar</th>
                <th>Plato</th>
                <th>Porciones</th>
                <th>Por separado</th>
              </tr>
            </thead>
            <tbody>
              {platos.map((p) => (
                <tr key={p.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Incluir ${p.nombre} en el registro de todos a la vez`}
                      checked={seleccion[p.id]?.marcado ?? false}
                      onChange={(e) => cambiarFila(p.id, { marcado: e.target.checked })}
                    />
                  </td>
                  <td>{p.nombre}</td>
                  <td>
                    <input
                      type="number"
                      min="1"
                      max={MAX_CANTIDAD_PLATO}
                      aria-label={`Porciones de ${p.nombre}`}
                      value={seleccion[p.id]?.cantidad ?? CANTIDAD_INICIAL}
                      onChange={(e) => cambiarFila(p.id, { cantidad: e.target.value })}
                    />
                  </td>
                  <td>
                    <button type="button" className="button button-secondary" disabled={!mesaId || ocupado} onClick={() => registrarPorSeparado(p.id)}>
                      Agregar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="form-actions">
          <button type="button" className="button button-primary" disabled={!mesaId || marcados === 0 || ocupado} onClick={registrarTodosALaVez}>
            Registrar {marcados > 0 ? `${marcados} ${marcados === 1 ? 'plato' : 'platos'}` : 'seleccionados'} a la vez
          </button>
        </div>
      </div>

      <div className="panel users-panel">
        <div className="panel-heading">
          <div>
            <h2>Pendientes {mesaId ? 'de esta mesa' : ''}</h2>
            <p>Sirve un plato cuando cocina lo marque como listo. Los que aún están en cocina no se pueden servir.</p>
          </div>
          <button
            type="button"
            className="button button-primary"
            disabled={!mesaId || listos === 0 || ocupado}
            onClick={() => accion(() => atencionService.servirTodos(mesaId), 'Platos servidos.', 'No se pudieron servir los platos.')}
          >
            {textoConfirmarTodos(listos)}
          </button>
        </div>
        {pendientes.length === 0 ? (
          <p className="empty-state">No tienes platos pendientes.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Mesa</th><th>Pidió</th><th>Plato</th><th>Porciones</th><th>Cocina</th><th>Registrado</th><th>Acciones</th></tr>
              </thead>
              <tbody>
                {grupos.map((grupo) => (
                  <tr key={grupo.clave}>
                    <td>{textoMesa(grupo.mesaNumero, grupo.zona)}</td>
                    <td>{grupo.solicitadoPor || '—'}</td>
                    <td>{grupo.platoNombre}</td>
                    <td>{grupo.cantidad}</td>
                    <td>
                      <span className={grupo.listos === grupo.lineas ? 'status-pill active' : 'status-pill'}>{textoEstadoGrupo(grupo)}</span>
                    </td>
                    <td>{horaCorta(grupo.creadoEn)}</td>
                    <td className="row-actions acciones-pendientes">
                      <button
                        type="button"
                        className="button button-primary"
                        disabled={ocupado || grupo.listos === 0}
                        title={grupo.listos === 0 ? 'Espera a que cocina lo marque como listo' : undefined}
                        onClick={() => servirGrupo(grupo)}
                      >
                        {grupo.listos === 0 ? 'Esperando cocina' : `Servido${grupo.listos < grupo.lineas ? ` (${grupo.listos} listos)` : ''}`}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={ocupado || grupo.idsEnCocina.length === 0}
                        title={grupo.idsEnCocina.length === 0 ? 'Cocina ya lo preparó; no se puede quitar' : undefined}
                        onClick={() => quitarGrupo(grupo)}
                      >
                        Quitar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Historial</h2>
            <p>Lo que has atendido. Sin fechas, se muestra hoy.</p>
          </div>
        </div>
        <div className="form-grid">
          <label className="form-field">
            <span>Desde</span>
            <input type="date" value={filtros.desde} onChange={(e) => setFiltros({ ...filtros, desde: e.target.value })} />
          </label>
          <label className="form-field">
            <span>Hasta</span>
            <input type="date" value={filtros.hasta} onChange={(e) => setFiltros({ ...filtros, hasta: e.target.value })} />
          </label>
        </div>
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={() => cargarHistorial(filtros)}>Ver historial</button>
        </div>
        {historial.length === 0 ? (
          <p className="empty-state">No hay platos en ese rango.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Fecha</th><th>Hora</th><th>Mesa</th><th>Pidió</th><th>Atendió</th><th>Plato</th><th>Porciones</th><th>Estado</th><th>Listo o cancelado por</th></tr>
              </thead>
              <tbody>
                {agruparHistorial(historial).map((pedido) => (
                  <tr key={`${pedido.fecha}|${pedido.mesaId}|${pedido.solicitadoPor}|${pedido.platoId}|${pedido.estado}|${pedido.atendidoPor ?? ''}|${pedido.listoPor ?? ''}|${pedido.canceladoPor ?? ''}|${horaDeLinea(pedido) ?? ''}`}>
                    <td>{fechaDiaCorta(pedido.fecha)}</td>
                    <td>{horaCorta(horaDeLinea(pedido))}</td>
                    <td>{textoMesa(pedido.mesaNumero, pedido.zona)}</td>
                    <td>{pedido.solicitadoPor || '—'}</td>
                    <td>{pedido.atendidoPor || '—'}</td>
                    <td>{pedido.platoNombre}</td>
                    <td>{pedido.cantidad}</td>
                    <td>{etiquetaEstadoPedido(pedido.estado)}</td>
                    <td>{responsableDeLinea(pedido) || '—'}</td>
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
