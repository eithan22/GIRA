import { useEffect, useState } from 'react';
import { personalService } from '../personalService.js';
import { MODO, ROLES_DE_CARGO, aEnvioCargo, mensajeDeError, soloDigitos, soloLetras, validarCargo } from '../personalFormato.js';
import '../personal.css';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';

const FORM_VACIO = { nombre: '', descripcion: '', rolCuenta: '', modo: MODO.POR_TURNO, cantidadPorTurno: '1', mesasPorEmpleado: '1' };

// "1 por turno" o "1 por cada 2 mesas de cada zona".
const textoPersonal = (c) => (c.modo === MODO.POR_MESAS
  ? `1 por cada ${c.mesasPorEmpleado} mesa(s) de cada zona`
  : `${c.cantidadPorTurno} por turno`);

// Catálogo de cargos (GI-362, RF-PER-02): listar, crear y editar.
export default function CargosPage() {
  const [cargos, setCargos] = useState([]);
  const [form, setForm] = useState(FORM_VACIO);
  const [editandoId, setEditandoId] = useState(null);
  const [errores, setErrores] = useState({});
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(true);

  async function cargar() {
    setCargando(true);
    try {
      setCargos(await personalService.listarCargos());
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudieron cargar los cargos.'));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { cargar(); }, []);

  function editar(cargo) {
    setEditandoId(cargo.id);
    setForm({
      nombre: cargo.nombre,
      descripcion: cargo.descripcion ?? '',
      rolCuenta: cargo.rolCuenta ?? '',
      modo: cargo.modo,
      cantidadPorTurno: String(cargo.cantidadPorTurno),
      mesasPorEmpleado: String(cargo.mesasPorEmpleado),
    });
    setErrores({});
    setMensaje('');
  }

  function limpiar() {
    setEditandoId(null);
    setForm(FORM_VACIO);
    setErrores({});
  }

  async function guardar(evento) {
    evento.preventDefault();
    const erroresForm = validarCargo(form);
    setErrores(erroresForm);
    if (Object.keys(erroresForm).length > 0) return;

    try {
      const datos = aEnvioCargo(form);
      if (editandoId) await personalService.actualizarCargo(editandoId, datos);
      else await personalService.crearCargo(datos);
      setMensaje(editandoId ? 'Cargo actualizado.' : 'Cargo creado.');
      limpiar();
      await cargar();
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudo guardar el cargo.'));
    }
  }

  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">PERSONAL Y TURNOS</span>
          <h1>Cargos</h1>
          <p>Define los cargos del personal, como mesero, cocinero o anfitrión.</p>
        </div>
      </div>

      <PestanasModulo moduloId="personal" />

      {mensaje && <p className="form-success" role="status">{mensaje}</p>}

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>
              {editandoId ? 'Editar cargo' : 'Nuevo cargo'}
              {editandoId && <span className="etiqueta-edicion" role="status">Editando</span>}
            </h2>
            <p>Los nombres de cargo no se pueden repetir.</p>
          </div>
        </div>
        <form className="personal-form" onSubmit={guardar} noValidate>
          <div className="form-grid">
            <label className="form-field">
              <span>Nombre <i>*</i></span>
              <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: soloLetras(e.target.value) })} placeholder="Ej. Mesero" maxLength={100} />
            </label>
            <label className="form-field">
              <span>Descripción</span>
              <input value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Opcional" maxLength={250} />
            </label>
            <div className="form-field">
              <span>Tipo de cuenta en GIRA</span>
              <div className="select-wrap">
                <select value={form.rolCuenta} onChange={(e) => setForm({ ...form, rolCuenta: e.target.value })}>
                  <option value="">Sin cuenta (no se puede contratar)</option>
                  {ROLES_DE_CARGO.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <span className="field-hint">Al contratar, la cuenta del empleado recibe este rol.</span>
            </div>
            <div className="form-field">
              <span>Cuánta gente hace falta</span>
              <div className="select-wrap">
                <select value={form.modo} onChange={(e) => setForm({ ...form, modo: Number(e.target.value) })}>
                  <option value={MODO.POR_TURNO}>Una cantidad fija por turno</option>
                  <option value={MODO.POR_MESAS}>Según las mesas de cada zona</option>
                </select>
              </div>
            </div>
            {form.modo === MODO.POR_MESAS ? (
              <label className="form-field">
                <span>Mesas por empleado</span>
                <input value={form.mesasPorEmpleado} onChange={(e) => setForm({ ...form, mesasPorEmpleado: soloDigitos(e.target.value).slice(0, 2) })} inputMode="numeric" />
              </label>
            ) : (
              <label className="form-field">
                <span>Personas por turno</span>
                <input value={form.cantidadPorTurno} onChange={(e) => setForm({ ...form, cantidadPorTurno: soloDigitos(e.target.value).slice(0, 2) })} inputMode="numeric" />
              </label>
            )}
          </div>
          <p className="field-hint">Como cada quien libra un sábado sí y otro no, el sistema contrata el doble de lo que debe estar trabajando en cada turno.</p>
          {Object.values(errores).map((texto) => <p key={texto} className="inline-error">{texto}</p>)}

          <div className="form-actions">
            {editandoId && <button type="button" className="button button-secondary" onClick={limpiar}>Cancelar edición</button>}
            <button type="submit" className="button button-primary">{editandoId ? 'Guardar cambios' : 'Crear cargo'}</button>
          </div>
        </form>
      </div>

      <div className="panel users-panel">
        <div className="panel-heading">
          <div>
            <h2>Catálogo de cargos</h2>
            <p>Edita un cargo para cambiar su nombre o descripción.</p>
          </div>
          <span className="count-badge">{cargos.length} {cargos.length === 1 ? 'cargo' : 'cargos'}</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Nombre</th><th>Descripción</th><th>Cuenta</th><th>Personal</th><th /></tr></thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan="5" className="table-message"><span className="button-spinner" /> Cargando cargos…</td></tr>
              ) : cargos.length ? cargos.map((cargo) => (
                <tr key={cargo.id}>
                  <td><strong>{cargo.nombre}</strong></td>
                  <td>{cargo.descripcion ?? '—'}</td>
                  <td>{cargo.rolCuenta ?? 'Sin cuenta'}</td>
                  <td>{cargo.rolCuenta ? textoPersonal(cargo) : '—'}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="button button-secondary button-small" onClick={() => editar(cargo)}>Editar</button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="5"><div className="empty-state"><strong>Aún no hay cargos</strong><p>Crea el primero con el formulario de arriba.</p></div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
