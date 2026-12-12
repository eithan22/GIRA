import { useEffect, useState } from 'react';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';
import Modal from '../../security/components/Modal.jsx';
import { personalService } from '../personalService.js';
import '../personal.css';
import { MODO, ROLES_CARGO, TURNOS, aEnvioCargo, mensajeDeError, ordenarPorRolPrincipal, resumenPorCargo, validarCargo } from '../personalFormato.js';

// Cargos (solo Administrador): los sembrados y los que agrega, con cuántas personas faltan en cada uno.
export default function CargosPage() {
  const [cargos, setCargos] = useState([]);
  const [faltantes, setFaltantes] = useState([]);
  const [faltantesOk, setFaltantesOk] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [agregando, setAgregando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [editando, setEditando] = useState(null); // cargo que se está editando (nombre y cantidad)
  const [verFaltantes, setVerFaltantes] = useState(null); // { cargoId, nombre } | { cargoId: null }: ventana de faltantes por turno

  // Los cargos y los faltantes se piden por separado: si los faltantes fallan, la lista de cargos sigue mostrándose.
  async function cargar() {
    setCargando(true);
    const [resCargos, resFaltantes] = await Promise.allSettled([personalService.listarCargos(), personalService.listarFaltantes()]);
    if (resCargos.status === 'fulfilled') {
      setCargos(resCargos.value);
    } else {
      setMensaje(mensajeDeError(resCargos.reason, 'No se pudieron cargar los cargos.'));
    }
    setFaltantesOk(resFaltantes.status === 'fulfilled');
    if (resFaltantes.status === 'fulfilled') setFaltantes(resFaltantes.value);
    else setMensaje((actual) => actual || mensajeDeError(resFaltantes.reason, 'No se pudo calcular cuántas personas faltan.'));
    setCargando(false);
  }

  useEffect(() => { cargar(); }, []);

  const resumen = ordenarPorRolPrincipal(resumenPorCargo(cargos, faltantes));
  // Faltantes por puesto (cargo y zona), con cada turno en su columna: cuántos faltan, cuántos hay y cuántos se necesitan.
  const faltanEnPuestos = faltantes.reduce((s, f) => s + f.faltan, 0);
  const faltantesVisibles = verFaltantes?.cargoId ? faltantes.filter((f) => f.cargoId === verFaltantes.cargoId) : faltantes;
  const faltantesPorPuesto = Object.values([...faltantesVisibles].sort((a, b) => b.faltan - a.faltan).reduce((grupos, f) => {
    const clave = `${f.cargoId}|${f.zonaId ?? ''}`;
    grupos[clave] ??= { cargo: f.cargo, zona: f.zona, porTurno: {} };
    grupos[clave].porTurno[f.turno] = f;
    return grupos;
  }, {}));

  async function alGuardarEdicion(texto) {
    setEditando(null);
    setMensaje(texto);
    await cargar();
  }

  async function alGuardar(cargo) {
    setAgregando(false);
    setMensaje(`Cargo «${cargo.nombre}» agregado. Ya aparece en la lista; faltan personas hasta cubrir sus turnos.`);
    await cargar();
  }

  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">PERSONAL Y TURNOS</span>
          <h1>Cargos</h1>
          <p>Los cargos del restaurante y cuántas personas faltan en cada uno.</p>
        </div>
        <button type="button" className="button button-primary" onClick={() => { setMensaje(''); setAgregando(!agregando); }}>
          {agregando ? 'Cerrar' : '+ Agregar cargo'}
        </button>
      </div>

      <PestanasModulo moduloId="personal" />

      {mensaje && <p className="form-success" role="status">{mensaje}</p>}

      {agregando && <FormularioCargo alGuardar={alGuardar} alCancelar={() => setAgregando(false)} />}

      {editando && <EditarCargo cargo={editando} cargos={cargos} alGuardar={alGuardarEdicion} alRecargar={cargar} alCancelar={() => setEditando(null)} />}

      {!cargando && faltantesOk && (
        <div className={`panel aviso-personal ${faltanEnPuestos ? 'aviso-falta' : ''}`} role="status">
          {faltanEnPuestos ? (
            <>
              <strong>Faltan {faltanEnPuestos} {faltanEnPuestos === 1 ? 'empleado' : 'empleados'} para cubrir todos los turnos.</strong>
              <button type="button" className="button button-secondary button-small" onClick={() => setVerFaltantes({ cargoId: null })}>Ver faltantes por turno</button>
            </>
          ) : <strong>Personal completo: todos los turnos están cubiertos todos los días.</strong>}
        </div>
      )}

      {verFaltantes && (
        <Modal wide title={verFaltantes.nombre ? `Faltantes de ${verFaltantes.nombre}` : 'Faltantes por turno'} eyebrow="PERSONAL Y TURNOS" onClose={() => setVerFaltantes(null)}>
          <p className="field-hint aviso-faltantes-nota">En cada turno: cuántos faltan y cuántos hay de los que se necesitan.</p>
          {faltantesPorPuesto.length ? (
            <table className="tabla-faltantes">
              <thead><tr><th>Puesto</th>{TURNOS.map((t) => <th key={t.valor} className="numero">{t.etiqueta}</th>)}</tr></thead>
              <tbody>{faltantesPorPuesto.map((p) => {
                // Un puesto completo en todos sus turnos se pinta en verde, en vez de quitarse de la lista.
                const completo = TURNOS.every((t) => p.porTurno[t.valor]?.faltan === 0);
                return (
                  <tr key={`${p.cargo}|${p.zona ?? ''}`} className={completo ? 'fila-completa' : undefined}>
                    <td>{p.cargo} · {p.zona ?? 'General'}</td>
                    {TURNOS.map((t) => {
                      const f = p.porTurno[t.valor];
                      return (
                        <td key={t.valor} className="numero">
                          {f ? (
                            f.faltan === 0 ? (
                              <>Completo <span className="tabla-faltantes-hay">· hay {f.hay} de {f.necesarios}</span></>
                            ) : (
                              <>
                                <strong>{f.faltan}</strong> {f.faltan === 1 ? 'falta' : 'faltan'} <span className="tabla-faltantes-hay">· hay {f.hay} de {f.necesarios}</span>
                              </>
                            )
                          ) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}</tbody>
            </table>
          ) : <p className="field-hint">Este cargo todavía no tiene puestos.</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={() => setVerFaltantes(null)}>Cerrar</button>
          </div>
        </Modal>
      )}

      <div className="panel">
        <div className="panel-heading"><h2>Lista de cargos</h2></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Cargo</th><th>Tipo de cuenta</th><th>Cómo se cuenta</th><th>Hay</th><th>Necesarios</th><th>Faltan</th><th><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan="7" className="table-message"><span className="button-spinner" /> Cargando cargos…</td></tr>
              ) : resumen.length ? resumen.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.nombre}</strong>{r.descripcion && <span className="field-hint">{r.descripcion}</span>}</td>
                  <td><span className={`etiqueta-cuenta rol-${(r.rolCuenta ?? '').toLowerCase()}`}>{r.rolCuenta}</span></td>
                  <td>{r.modo}</td>
                  <td>{faltantesOk && !r.sinPuestos ? r.hay : '—'}</td>
                  <td>{faltantesOk && !r.sinPuestos ? r.necesarios : '—'}</td>
                  <td>{!faltantesOk ? '—' : r.sinPuestos ? <span className="field-hint">Sin puestos todavía</span> : <strong>{r.faltan}</strong>}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="reservas-icono-accion" title="Ver faltantes por turno" aria-label={`Ver faltantes por turno de ${r.nombre}`} disabled={!faltantesOk || r.sinPuestos} onClick={() => setVerFaltantes({ cargoId: r.id, nombre: r.nombre })}>
                        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                      </button>
                      <button type="button" className="reservas-icono-accion" title="Editar" aria-label={`Editar ${r.nombre}`} onClick={() => { setMensaje(''); setEditando(cargos.find((c) => c.id === r.id)); }}>
                        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="7"><div className="empty-state"><strong>No hay cargos para mostrar</strong><p>Agrega el primero con el botón de arriba.</p></div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

// Formulario para agregar un cargo. El Administrador no se puede asignar como tipo de cuenta.
function FormularioCargo({ alGuardar, alCancelar }) {
  const [d, setD] = useState({ nombre: '', descripcion: '', rolCuenta: '', modo: MODO.POR_TURNO, cantidad: '1' });
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    const e = validarCargo(d);
    setErrores(e);
    if (Object.keys(e).length) return;

    setGuardando(true);
    try {
      const creado = await personalService.crearCargo(aEnvioCargo(d));
      await alGuardar(creado);
    } catch (error) {
      setErrores({ guardar: mensajeDeError(error, 'No se pudo agregar el cargo.') });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="panel personal-form">
      <div className="panel-heading"><div><h2>Agregar cargo</h2></div></div>
      <div className="form-grid">
        <div className="form-field"><span>Nombre *</span>
          <input value={d.nombre} onChange={(ev) => setD({ ...d, nombre: ev.target.value })} maxLength={100} placeholder="Bartender" />
          {errores.nombre && <p className="inline-error">{errores.nombre}</p>}
        </div>
        <div className="form-field"><span>Rol de cuenta</span><div className="select-wrap">
          <select value={d.rolCuenta} onChange={(ev) => setD({ ...d, rolCuenta: ev.target.value })}>
            <option value="">Empleado (por defecto)</option>
            {ROLES_CARGO.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
          <span className="field-hint">Todo empleado de este cargo entra a GIRA. Si no eliges otro rol, recibe Empleado: ve su horario y poncha.</span>
          {errores.rolCuenta && <p className="inline-error">{errores.rolCuenta}</p>}
        </div>
        <div className="form-field"><span>Personas a la vez por turno *</span>
          <input value={d.cantidad} onChange={(ev) => setD({ ...d, cantidad: ev.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" />
          {errores.cantidad && <p className="inline-error">{errores.cantidad}</p>}
        </div>
      </div>
      {errores.guardar && <p className="inline-error" role="alert">{errores.guardar}</p>}
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={alCancelar} disabled={guardando}>Cancelar</button>
        <button type="button" className="button button-primary" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cargo'}</button>
      </div>
    </section>
  );
}

// Edita un cargo en un solo cuadro: nombre y cantidad. Cada cambio se guarda solo si cambió.
// Primero va la cantidad (si no cabe, el servidor la rechaza y no se guarda nada) y después el nombre.
// El tipo de cuenta y el modo no se tocan, así que los empleados que ya están contratados no cambian.
function EditarCargo({ cargo, cargos, alGuardar, alRecargar, alCancelar }) {
  const porMesas = cargo.modo === MODO.POR_MESAS;
  const etiquetaCantidad = porMesas ? 'Mesas por persona' : 'Personas a la vez por turno';
  const cantidadActual = porMesas ? cargo.mesasPorEmpleado : cargo.cantidadPorTurno;
  const [nombre, setNombre] = useState(cargo.nombre);
  const [cantidad, setCantidad] = useState(String(cantidadActual));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    const limpio = nombre.trim();
    const numero = Number(cantidad);
    if (!limpio) {
      setError('El nombre del cargo es obligatorio.');
      return;
    }
    // Mismo chequeo de duplicados que el servidor, para no guardar la cantidad y luego fallar por el nombre.
    if (cargos.some((c) => c.id !== cargo.id && c.nombre.toLowerCase() === limpio.toLowerCase())) {
      setError('Ya existe un cargo con ese nombre.');
      return;
    }
    if (!Number.isInteger(numero) || numero < 1 || numero > 50) {
      setError('Indica un número entre 1 y 50.');
      return;
    }

    const cambiaNombre = limpio !== cargo.nombre;
    const cambiaCantidad = numero !== cantidadActual;
    if (!cambiaNombre && !cambiaCantidad) {
      alCancelar();
      return;
    }

    setGuardando(true);
    setError('');
    let cantidadGuardada = false;
    try {
      if (cambiaCantidad) {
        await personalService.cambiarCantidadCargo(cargo.id, numero);
        cantidadGuardada = true;
      }
      if (cambiaNombre) {
        await personalService.cambiarNombreCargo(cargo.id, limpio);
      }
      await alGuardar(`Cargo «${limpio}» actualizado.${cambiaCantidad ? ' Los faltantes se recalcularon.' : ''}`);
    } catch (e) {
      const mensaje = mensajeDeError(e, 'No se pudo guardar el cargo.');
      // Si la cantidad ya se guardó y el nombre no, se avisa y se recarga la lista para que no quede desfasada.
      setError(cantidadGuardada ? `La cantidad se guardó, pero el nombre no: ${mensaje}` : mensaje);
      if (cantidadGuardada) await alRecargar();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal title={`Editar ${cargo.nombre}`} eyebrow="PERSONAL Y TURNOS" onClose={alCancelar}>
      <p className="field-hint">Cambia el nombre o cuántas personas necesita. No cambia su tipo de cuenta ni cómo se cuenta, y los empleados no cambian.</p>
      <div className="form-field"><span>Nombre del cargo *</span>
        <input value={nombre} onChange={(ev) => setNombre(ev.target.value)} maxLength={100} />
      </div>
      <div className="form-field"><span>{etiquetaCantidad} *</span>
        <input value={cantidad} onChange={(ev) => setCantidad(ev.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" />
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button button-secondary" onClick={alCancelar} disabled={guardando}>Cancelar</button>
        <button type="button" className="button button-primary" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
