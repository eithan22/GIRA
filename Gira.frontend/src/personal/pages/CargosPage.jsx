import { useEffect, useState } from 'react';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';
import { personalService } from '../personalService.js';
import { MODO, ROLES_CARGO, aEnvioCargo, mensajeDeError, resumenPorCargo, validarCargo } from '../personalFormato.js';

// Cargos (solo Administrador): los sembrados y los que agrega, con cuántas personas faltan en cada uno.
export default function CargosPage() {
  const [cargos, setCargos] = useState([]);
  const [faltantes, setFaltantes] = useState([]);
  const [faltantesOk, setFaltantesOk] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [agregando, setAgregando] = useState(false);
  const [mensaje, setMensaje] = useState('');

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

  const resumen = resumenPorCargo(cargos, faltantes);
  const totalFaltan = resumen.reduce((total, r) => total + r.faltan, 0);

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

      {!cargando && faltantesOk && (
        <div className={`panel aviso-personal ${totalFaltan ? 'aviso-falta' : ''}`} role="status">
          <p>{totalFaltan ? <><strong>Faltan {totalFaltan} {totalFaltan === 1 ? 'persona' : 'personas'}</strong> en total para cubrir todos los cargos.</> : 'Todos los cargos tienen su personal completo.'}</p>
        </div>
      )}

      <div className="panel">
        <div className="panel-heading"><h2>Lista de cargos</h2></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Cargo</th><th>Tipo de cuenta</th><th>Cómo se cuenta</th><th>Hay</th><th>Necesarios</th><th>Faltan</th></tr></thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan="6" className="table-message"><span className="button-spinner" /> Cargando cargos…</td></tr>
              ) : resumen.length ? resumen.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.nombre}</strong>{r.descripcion && <span className="field-hint">{r.descripcion}</span>}</td>
                  <td>{r.rolCuenta}</td>
                  <td>{r.modo}</td>
                  <td>{faltantesOk && !r.sinPuestos ? r.hay : '—'}</td>
                  <td>{faltantesOk && !r.sinPuestos ? r.necesarios : '—'}</td>
                  <td>{!faltantesOk ? '—' : r.sinPuestos ? <span className="field-hint">Sin puestos todavía</span> : <strong>{r.faltan}</strong>}</td>
                </tr>
              )) : (
                <tr><td colSpan="6"><div className="empty-state"><strong>No hay cargos para mostrar</strong><p>Agrega el primero con el botón de arriba.</p></div></td></tr>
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
  const porMesas = Number(d.modo) === MODO.POR_MESAS;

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
        <div className="form-field"><span>Descripción</span>
          <input value={d.descripcion} onChange={(ev) => setD({ ...d, descripcion: ev.target.value })} maxLength={250} placeholder="Opcional" />
          {errores.descripcion && <p className="inline-error">{errores.descripcion}</p>}
        </div>
        <div className="form-field"><span>Tipo de cuenta *</span><div className="select-wrap">
          <select value={d.rolCuenta} onChange={(ev) => setD({ ...d, rolCuenta: ev.target.value })}>
            <option value="">Elige</option>
            {ROLES_CARGO.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
          <span className="field-hint">Es el rol de GIRA que reciben sus empleados.</span>
          {errores.rolCuenta && <p className="inline-error">{errores.rolCuenta}</p>}
        </div>
        <div className="form-field"><span>Cómo se cuenta *</span><div className="select-wrap">
          <select value={d.modo} onChange={(ev) => setD({ ...d, modo: Number(ev.target.value) })}>
            <option value={MODO.POR_TURNO}>Por turno</option>
            <option value={MODO.POR_MESAS}>Por mesas</option>
          </select>
        </div></div>
        <div className="form-field"><span>{porMesas ? 'Mesas por persona *' : 'Personas a la vez por turno *'}</span>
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
