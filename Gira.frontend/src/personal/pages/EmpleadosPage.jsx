import { useEffect, useState } from 'react';
import { personalService } from '../personalService.js';
import {
  DIAS, GRUPOS, MODO, PASOS_CONTRATAR, TURNOS,
  aEnvioEmpleado, coincideBusqueda, etiquetaCuenta, etiquetaEstado, mensajeDeError, puedeDarAcceso, soloDigitos, soloLetras, textoDescanso, textoDia, textoGrupo, textoTurno, validarPasoEmpleado,
} from '../personalFormato.js';
import { useAuth } from '../../security/AuthContext.jsx';
import Icon from '../../security/components/Icon.jsx';
import Modal from '../../security/components/Modal.jsx';
import TextoResaltado from '../components/TextoResaltado.jsx';
import '../personal.css';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';

const CONTACTO_VACIO = { nombre: '', parentesco: '', telefono: '' };
const hoy = () => new Date().toISOString().slice(0, 10);
const nuevoForm = () => ({
  nombre: '', apellido: '', cedula: '', telefono: '', email: '',
  contactos: [CONTACTO_VACIO], cargoId: '', fechaIngreso: hoy(), sueldo: '',
  zonaId: '', turno: '', grupo: '', conCuenta: true,
});
const pesos = (n) => (n === null || n === undefined ? '—' : `RD$ ${Number(n).toLocaleString('es-DO')}`);
const nombreCompleto = (e) => `${e.nombre} ${e.apellido}`;
// Filas por página del directorio: el mismo tamaño que la tabla de Seguridad.
const TAMANO_PAGINA = 8;

// Empleados (SRS 5.4, v1.7): contratar en 5 pasos con cuenta de GIRA, aviso de cuánta gente falta y ficha.
// Contratan y modifican el Gerente y el Administrador; activar o desactivar es solo del Administrador; el Supervisor solo mira.
export default function EmpleadosPage() {
  const { roles } = useAuth();
  const esAdmin = roles.includes('Administrador');
  const puedeContratar = esAdmin || roles.includes('Gerente');
  const puedeModificar = puedeContratar;
  const [empleados, setEmpleados] = useState([]);
  const [cargos, setCargos] = useState([]);
  const [faltantes, setFaltantes] = useState([]);
  const [soloActivos, setSoloActivos] = useState(false);
  const [busqueda, setBusqueda] = useState(''); // filtra el directorio mientras se escribe (no vuelve a consultar al servidor)
  // Filtros del directorio y página actual: se aplican en el navegador sobre la lista completa.
  const [filtroCargo, setFiltroCargo] = useState('');
  const [filtroZona, setFiltroZona] = useState(''); // id de zona, 'general' para los sin zona, o '' (todas)
  const [filtroTurno, setFiltroTurno] = useState(''); // '0' mañana, '1' tarde, o '' (todos)
  const [filtroCuenta, setFiltroCuenta] = useState(''); // 'con', 'sin' o '' (todos)
  const [pagina, setPagina] = useState(1);
  const [formulario, setFormulario] = useState(null); // { id?: string, inicial: form } mientras se contrata o edita
  const [avisoLleno, setAvisoLleno] = useState(false); // al pulsar Contratar, cuando ya no queda ningún puesto libre
  const [ficha, setFicha] = useState(null);
  // Dar acceso a GIRA en dos pasos: 'confirmar' (qué va a pasar) y 'resultado' (la contraseña temporal, una sola vez).
  const [acceso, setAcceso] = useState(null);
  const [contratado, setContratado] = useState(null);
  const [mensaje, setMensaje] = useState('');
  const [errorEstado, setErrorEstado] = useState(''); // por qué no se pudo activar o desactivar (se muestra junto a la ficha)
  const [cargando, setCargando] = useState(true);

  async function cargar() {
    setCargando(true);
    try {
      const [lista, listaCargos, listaFaltantes] = await Promise.all([
        personalService.listarEmpleados({ soloActivos }),
        personalService.listarCargos(),
        personalService.listarFaltantes(),
      ]);
      setEmpleados(lista);
      setCargos(listaCargos);
      setFaltantes(listaFaltantes);
    } catch (error) {
      setMensaje(mensajeDeError(error, 'No se pudieron cargar los empleados.'));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { cargar(); }, [soloActivos]);

  const cargo = (id) => cargos.find((c) => c.id === id);
  // Las zonas salen de los puestos por mesas: son las que tienen mesas activas.
  const zonas = [...new Map(faltantes.filter((f) => f.zonaId).map((f) => [f.zonaId, f.zona])).entries()];
  const nombreZona = (id) => zonas.find(([z]) => z === id)?.[1] ?? '—';
  // Todos los puestos ocupados: cada cargo (con o sin cuenta) tiene puestos y ninguno le falta gente.
  const todosLlenos = cargos.length > 0 && cargos.every((c) => {
    const puestos = faltantes.filter((f) => f.cargoId === c.id);
    return puestos.length > 0 && puestos.every((f) => f.faltan === 0);
  });
  function abrirContratar(inicial) {
    if (todosLlenos) { setAvisoLleno(true); return; }
    setFormulario({ inicial });
  }
  // Lo que se puede buscar de cada empleado: nombre, cédula, cargo, zona, turno, descanso, estado y cuenta.
  const empleadosFiltrados = empleados.filter((e) => coincideBusqueda([
    nombreCompleto(e), e.cedula, cargo(e.cargoId)?.nombre, e.zonaId ? nombreZona(e.zonaId) : 'General',
    textoTurno(e.turno), textoDescanso(e), textoGrupo(e), etiquetaEstado(e.activo), etiquetaCuenta(e.tieneCuenta),
  ], busqueda)
    && (!filtroCargo || e.cargoId === filtroCargo)
    && (!filtroZona || (e.zonaId ?? 'general') === filtroZona)
    && (filtroTurno === '' || String(e.turno) === filtroTurno)
    && (!filtroCuenta || (filtroCuenta === 'con') === Boolean(e.tieneCuenta)));
  const hayFiltros = Boolean(busqueda || filtroCargo || filtroZona || filtroTurno !== '' || filtroCuenta);
  const paginas = Math.max(1, Math.ceil(empleadosFiltrados.length / TAMANO_PAGINA));
  // Si la lista se achica (por un filtro o al desactivar), no se queda en una página que ya no existe.
  const paginaActual = Math.min(pagina, paginas);
  const visibles = empleadosFiltrados.slice((paginaActual - 1) * TAMANO_PAGINA, paginaActual * TAMANO_PAGINA);
  // Cambiar la búsqueda o un filtro vuelve a la primera página.
  function alFiltrar(cambio) { cambio(); setPagina(1); }

  async function cambiarEstado(empleado) {
    setErrorEstado('');
    try {
      await personalService.cambiarEstadoEmpleado(empleado.id, !empleado.activo);
      setMensaje(empleado.activo ? 'Empleado desactivado: su cuenta de GIRA quedó bloqueada.' : 'Empleado activado: su cuenta de GIRA volvió a funcionar.');
      setFicha(null);
      await cargar();
    } catch (error) {
      // Si el servidor no deja activar (el puesto ya está completo), el aviso se queda en la ficha con el consejo.
      setErrorEstado(mensajeDeError(error, 'No se pudo cambiar el estado.'));
    }
  }

  function pedirAcceso(empleado) {
    setFicha(null);
    setAcceso({ paso: 'confirmar', empleado, enviando: false, error: '' });
  }

  async function confirmarAcceso() {
    setAcceso((a) => ({ ...a, enviando: true, error: '' }));
    try {
      const resultado = await personalService.darAccesoEmpleado(acceso.empleado.id);
      setAcceso({ paso: 'resultado', empleado: resultado.empleado, passwordTemporal: resultado.passwordTemporal });
      await cargar();
    } catch (error) {
      setAcceso((a) => ({ ...a, enviando: false, error: mensajeDeError(error, 'No se pudo dar acceso a GIRA.') }));
    }
  }

  function editar(e) {
    setFicha(null);
    setFormulario({
      id: e.id,
      inicial: {
        ...e,
        telefono: e.telefono ?? '', email: e.email ?? '', sueldo: String(e.sueldo ?? ''),
        contactos: e.contactos.length ? e.contactos : [CONTACTO_VACIO],
        zonaId: e.zonaId ?? '', turno: e.turno ?? '', grupo: e.grupo ?? '', conCuenta: Boolean(e.tieneCuenta),
      },
    });
  }

  async function alGuardar(resultado, editando) {
    setFormulario(null);
    if (editando) setMensaje('Empleado actualizado. Si cambiaste el correo o el cargo, su cuenta se actualizó sola.');
    else setContratado(resultado);
    await cargar();
  }

  if (formulario) {
    return (
      <Contratar
        id={formulario.id}
        inicial={formulario.inicial}
        cargos={cargos}
        faltantes={faltantes}
        zonas={zonas}
        alGuardar={alGuardar}
        alCancelar={() => setFormulario(null)}
      />
    );
  }

  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">PERSONAL Y TURNOS</span>
          <h1>Empleados</h1>
          <p>Toda la información de cada empleado en un solo lugar.</p>
        </div>
        {puedeContratar && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="button button-primary" onClick={() => abrirContratar(nuevoForm())}>+ Contratar empleado</button>
            <button type="button" className="button button-secondary" onClick={() => abrirContratar({ ...nuevoForm(), conCuenta: false })}>+ Contrato fuera de plataforma</button>
          </div>
        )}
      </div>

      <PestanasModulo moduloId="personal" />

      {avisoLleno && (
        <Modal title="No hay puestos libres" eyebrow="PERSONAL Y TURNOS" onClose={() => setAvisoLleno(false)}>
          <p>Todos los puestos ya están ocupados: cada cargo tiene a su personal completo.</p>
          <p>Para contratar a alguien más, ajusta la cantidad de un cargo en Cargos o desactiva a un empleado de ese puesto.</p>
          <div className="modal-actions">
            <button type="button" className="button button-primary" onClick={() => setAvisoLleno(false)}>Entendido</button>
          </div>
        </Modal>
      )}

      {mensaje && <p className="form-success" role="status">{mensaje}</p>}

      {contratado && (
        <ContrasenaTemporal
          titulo="Empleado contratado"
          eyebrow="PERSONAL Y TURNOS"
          texto={(
            <>
              <strong>{nombreCompleto(contratado.empleado)}</strong> quedó en el turno {textoTurno(contratado.empleado.turno)} y descansa {textoDescanso(contratado.empleado).toLowerCase()}. {contratado.passwordTemporal
                ? 'Su cuenta de GIRA ya existe; entrégale esta contraseña temporal en persona: no volverá a mostrarse.'
                : 'Quedó fuera de plataforma: no tiene cuenta de GIRA ni contraseña.'}
            </>
          )}
          password={contratado.passwordTemporal}
          onCerrar={() => setContratado(null)}
        />
      )}

      <div className="panel users-panel">
        <div className="panel-heading">
          <div>
            <h2>Directorio del personal</h2>
            <p>Desactiva a un empleado en vez de eliminarlo: deja de aparecer para turnos y su cuenta se bloquea.</p>
          </div>
          <label className="field-hint">
            <input type="checkbox" checked={soloActivos} onChange={(e) => setSoloActivos(e.target.checked)} /> Mostrar solo activos
          </label>
          <div className="buscador-personal">
            <input
              type="search"
              value={busqueda}
              onChange={(e) => alFiltrar(() => setBusqueda(e.target.value))}
              placeholder="Buscar…"
              aria-label="Buscar empleados"
            />
            {hayFiltros && <span className="field-hint">{empleadosFiltrados.length} de {empleados.length}</span>}
          </div>
        </div>
        <div className="filter-row">
          <label className="select-wrap"><span className="sr-only">Filtrar por cargo</span><select value={filtroCargo} onChange={(e) => alFiltrar(() => setFiltroCargo(e.target.value))}><option value="">Todos los cargos</option>{cargos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
          <label className="select-wrap"><span className="sr-only">Filtrar por zona</span><select value={filtroZona} onChange={(e) => alFiltrar(() => setFiltroZona(e.target.value))}><option value="">Todas las zonas</option><option value="general">General</option>{zonas.map(([z, nombre]) => <option key={z} value={z}>{nombre}</option>)}</select></label>
          <label className="select-wrap"><span className="sr-only">Filtrar por turno</span><select value={filtroTurno} onChange={(e) => alFiltrar(() => setFiltroTurno(e.target.value))}><option value="">Todos los turnos</option>{TURNOS.map((t) => <option key={t.valor} value={String(t.valor)}>{t.etiqueta}</option>)}</select></label>
          <label className="select-wrap"><span className="sr-only">Filtrar por cuenta de GIRA</span><select value={filtroCuenta} onChange={(e) => alFiltrar(() => setFiltroCuenta(e.target.value))}><option value="">Con y sin cuenta</option><option value="con">Con cuenta</option><option value="sin">Sin cuenta</option></select></label>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Nombre</th><th>Cargo</th><th>Zona</th><th>Turno</th><th>Descansa</th><th>Grupo del sábado</th><th>Estado</th><th>Cuenta</th><th /></tr></thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan="9" className="table-message"><span className="button-spinner" /> Cargando empleados…</td></tr>
              ) : visibles.length ? visibles.map((e) => (
                <tr key={e.id}>
                  <td><strong><TextoResaltado texto={nombreCompleto(e)} busqueda={busqueda} /></strong></td>
                  <td><TextoResaltado texto={cargo(e.cargoId)?.nombre ?? '—'} busqueda={busqueda} /></td>
                  <td><TextoResaltado texto={e.zonaId ? nombreZona(e.zonaId) : 'General'} busqueda={busqueda} /></td>
                  <td><TextoResaltado texto={textoTurno(e.turno)} busqueda={busqueda} /></td>
                  <td><TextoResaltado texto={textoDia(e)} busqueda={busqueda} /></td>
                  <td><TextoResaltado texto={textoGrupo(e)} busqueda={busqueda} /></td>
                  <td><span className={`status-pill ${e.activo ? 'active' : 'inactive'}`}><span className="status-dot" /><TextoResaltado texto={etiquetaEstado(e.activo)} busqueda={busqueda} /></span></td>
                  <td><TextoResaltado texto={etiquetaCuenta(e.tieneCuenta)} busqueda={busqueda} /></td>
                  <td><button type="button" className="button button-secondary button-small" onClick={() => setFicha(e)}>Ver ficha</button></td>
                </tr>
              )) : (
                <tr><td colSpan="9"><div className="empty-state">{empleados.length && hayFiltros ? <><strong>{busqueda ? `Ninguno coincide con «${busqueda}»` : 'Ninguno coincide con los filtros'}</strong><p>Prueba con otra palabra o quita algún filtro.</p></> : <><strong>No hay empleados para mostrar</strong><p>Contrata al primero con el botón de arriba.</p></>}</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="pagination"><span>Mostrando <strong>{empleadosFiltrados.length ? (paginaActual - 1) * TAMANO_PAGINA + 1 : 0}–{Math.min(paginaActual * TAMANO_PAGINA, empleadosFiltrados.length)}</strong> de <strong>{empleadosFiltrados.length}</strong></span><div className="pagination-actions"><button type="button" className="button button-secondary button-small" disabled={paginaActual <= 1} onClick={() => setPagina(paginaActual - 1)}>Anterior</button><span className="page-number">{paginaActual} / {paginas}</span><button type="button" className="button button-secondary button-small" disabled={paginaActual >= paginas} onClick={() => setPagina(paginaActual + 1)}>Siguiente</button></div></div>
      </div>

      {ficha && (
        <Modal title={nombreCompleto(ficha)} eyebrow="FICHA DEL EMPLEADO" wide onClose={() => setFicha(null)}>
          <div className="ficha-grid">
            <section><h3>Datos personales</h3><dl>
              <dt>Cédula</dt><dd>{ficha.cedula}</dd><dt>Teléfono</dt><dd>{ficha.telefono ?? '—'}</dd><dt>Correo</dt><dd>{ficha.email ?? '—'}</dd>
            </dl></section>
            <section><h3>Contactos de emergencia</h3><dl>
              {ficha.contactos.length ? ficha.contactos.map((c) => <div key={`${c.nombre}${c.telefono}`}><dt>{c.parentesco}</dt><dd>{c.nombre} · {c.telefono}</dd></div>) : <dd>Sin contactos</dd>}
            </dl></section>
            <section><h3>Contrato</h3><dl>
              <dt>Cargo</dt><dd>{cargo(ficha.cargoId)?.nombre ?? '—'}</dd><dt>Ingreso</dt><dd>{ficha.fechaIngreso}</dd>
              {ficha.sueldo !== null && ficha.sueldo !== undefined && <><dt>Sueldo</dt><dd>{pesos(ficha.sueldo)}</dd></>}
            </dl></section>
            <section><h3>Horario</h3><dl>
              <dt>Zona</dt><dd>{ficha.zonaId ? nombreZona(ficha.zonaId) : 'General'}</dd><dt>Turno</dt><dd>{textoTurno(ficha.turno)}</dd><dt>Descansa</dt><dd>{textoDescanso(ficha)}</dd>
            </dl></section>
          </div>
          {errorEstado && <p className="inline-error" role="alert">{errorEstado}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={() => setFicha(null)}>Cerrar</button>
            {esAdmin && <button type="button" className="button button-secondary" onClick={() => cambiarEstado(ficha)}>{ficha.activo ? 'Desactivar' : 'Activar'}</button>}
            {esAdmin && puedeDarAcceso(ficha, cargo(ficha.cargoId)) && <button type="button" className="button button-secondary" onClick={() => pedirAcceso(ficha)}>Dar acceso a GIRA</button>}
            {puedeModificar && <button type="button" className="button button-primary" onClick={() => editar(ficha)}>Editar</button>}
            {!esAdmin && <span className="field-hint">Solo el Administrador puede activar o desactivar.</span>}
          </div>
        </Modal>
      )}

      {acceso?.paso === 'confirmar' && (
        <Modal title={`Dar acceso a ${nombreCompleto(acceso.empleado)}`} eyebrow="ACCESO A GIRA" onClose={() => setAcceso(null)}>
          <p>Se creará su cuenta de GIRA con el correo <strong>{acceso.empleado.email}</strong> y el rol <strong>{cargo(acceso.empleado.cargoId)?.rolCuenta}</strong> de su cargo.</p>
          <p className="field-hint">Al final verás una contraseña temporal una sola vez: entrégala en persona. La cuenta le pedirá cambiarla al entrar.</p>
          {acceso.error && <p className="inline-error" role="alert">{acceso.error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={() => setAcceso(null)} disabled={acceso.enviando}>Cancelar</button>
            <button type="button" className="button button-primary" onClick={confirmarAcceso} disabled={acceso.enviando}>{acceso.enviando ? 'Dando acceso…' : 'Sí, dar acceso'}</button>
          </div>
        </Modal>
      )}

      {acceso?.paso === 'resultado' && (
        <ContrasenaTemporal
          titulo={`Acceso listo para ${nombreCompleto(acceso.empleado)}`}
          eyebrow="ACCESO A GIRA"
          texto="Su cuenta ya existe con el rol de su cargo. Entrégale esta contraseña temporal en persona: no volverá a mostrarse."
          password={acceso.passwordTemporal}
          onCerrar={() => setAcceso(null)}
        />
      )}
    </section>
  );
}

// Contraseña temporal en un popup, con el mismo patrón que al resetear en Seguridad: se muestra una sola vez y se puede copiar.
function ContrasenaTemporal({ titulo, eyebrow, texto, password, onCerrar }) {
  const [copiada, setCopiada] = useState(false);

  function copiar() {
    navigator.clipboard.writeText(password);
    setCopiada(true);
    setTimeout(() => setCopiada(false), 2000);
  }

  return (
    <Modal title={titulo} eyebrow={eyebrow} onClose={onCerrar}>
      <div className="created-user-info">
        <span className="created-success"><Icon name="check" size={20} /></span>
        <p>{texto}</p>
        {password && (
          <>
            <label className="field-label" htmlFor="password-temporal">CONTRASEÑA TEMPORAL</label>
            <div className="temporary-password">
              <code id="password-temporal">{password}</code>
              <button
                type="button"
                className={`icon-button${copiada ? ' copy-done' : ''}`}
                onClick={copiar}
                title={copiada ? 'Copiada' : 'Copiar contraseña'}
                aria-label={copiada ? 'Contraseña copiada' : 'Copiar contraseña'}
              >
                <Icon name={copiada ? 'check' : 'key'} size={16} />
              </button>
            </div>
            {copiada
              ? <span className="form-success"><Icon name="check" size={14} /> Copiada al portapapeles</span>
              : <span className="field-hint">Se le pedirá cambiarla la primera vez que entre.</span>}
          </>
        )}
      </div>
      <div className="modal-actions">
        <button className="button button-primary" type="button" onClick={onCerrar}>Listo</button>
      </div>
    </Modal>
  );
}

function Campo({ etiqueta, error, pista, children }) {
  return (
    <label className="form-field">
      <span>{etiqueta}</span>
      {children}
      {pista && !error && <span className="field-hint">{pista}</span>}
      {error && <span className="inline-error">{error}</span>}
    </label>
  );
}

// Contratar (sin id) o editar (con id) en 5 pasos. El horario es opcional: si se deja vacío, lo asigna el servidor.
function Contratar({ id, inicial, cargos, faltantes, zonas, alGuardar, alCancelar }) {
  const editando = Boolean(id);
  const [d, setD] = useState(inicial);
  const [paso, setPaso] = useState(1);
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  // Contrato fuera de plataforma: el empleado se registra sin cuenta de GIRA (el correo y la cuenta son opcionales).
  const fueraDePlataforma = !editando && d.conCuenta === false;
  // Fuera de plataforma no hay paso de acceso: el contrato termina en el paso de horario.
  const pasos = fueraDePlataforma ? PASOS_CONTRATAR.slice(0, 4) : PASOS_CONTRATAR;
  const ultimoPaso = pasos.length;

  // Cada campo filtra lo que se escribe: letras en los de texto, dígitos en los numéricos. El correo queda libre.
  const FILTRO = {
    nombre: soloLetras, apellido: soloLetras, parentesco: soloLetras,
    cedula: (t) => soloDigitos(t).slice(0, 11), telefono: (t) => soloDigitos(t).slice(0, 10), sueldo: soloDigitos,
  };
  const pon = (campo) => (ev) => setD({ ...d, [campo]: (FILTRO[campo] ?? String)(ev.target.value) });
  const ponContacto = (i, campo) => (ev) => setD({ ...d, contactos: d.contactos.map((c, j) => (j === i ? { ...c, [campo]: FILTRO[campo](ev.target.value) } : c)) });

  const cargoSel = cargos.find((c) => c.id === d.cargoId);
  const cambiaCargo = editando && d.cargoId !== inicial.cargoId;
  const porMesas = cargoSel?.modo === MODO.POR_MESAS;
  // Puestos (cargo, zona y turno) del cargo, con cuántos faltan en cada uno.
  const puestosDe = (cargoId) => faltantes.filter((f) => f.cargoId === cargoId);
  const faltanDe = (cargoId) => puestosDe(cargoId).reduce((s, f) => s + f.faltan, 0);
  // Completo: tiene puestos y ninguno le falta gente. Aplica a cargos con y sin cuenta.
  const completo = (c) => puestosDe(c.id).length > 0 && puestosDe(c.id).every((f) => f.faltan === 0);
  // ¿Queda hueco en el cargo para esa zona y ese turno? undefined significa cualquiera.
  const hayHueco = (zonaId, turno) => puestosDe(d.cargoId).some((f) =>
    (zonaId === undefined || f.zonaId === zonaId) && (turno === undefined || f.turno === turno) && f.faltan > 0);
  const zonaElegida = porMesas && d.zonaId ? d.zonaId : undefined;
  const turnoElegido = d.turno === '' ? undefined : d.turno;
  // Con cuenta: solo cargos con tipo de cuenta. Fuera de plataforma: solo los que no lo tienen. Al editar, el cargo actual siempre se muestra.
  const cargoValido = (c) => (d.conCuenta === false ? !c.rolCuenta : Boolean(c.rolCuenta)) || (editando && c.id === inicial.cargoId);

  // Reglas de un paso. Se usan al avanzar y, al guardar, para revisar todos los pasos.
  function validarPaso(n) {
    const e = validarPasoEmpleado(n, d);
    if (n === 3 && cargoSel && !cargoValido(cargoSel)) {
      e.cargoId = d.conCuenta === false
        ? `«${cargoSel.nombre}» requiere cuenta de acceso: elige un cargo sin cuenta.`
        : `«${cargoSel.nombre}» no tiene tipo de cuenta: contrátalo fuera de plataforma.`;
    }
    if (n === 3 && cargoSel && cargoSel.id !== inicial.cargoId && completo(cargoSel)) {
      e.cargoId = `No hace falta ningún ${cargoSel.nombre.toLowerCase()} más: ya están todos los que se necesitan para cubrir los turnos.`;
    }
    if (n === 4 && !cambiaCargo) {
      // Horario opcional: si se deja todo vacío, el sistema lo asigna. Si se elige algo, hay que elegir turno y grupo.
      // El día libre es domingo para todo el personal.
      const elegidos = [d.turno, d.grupo].filter((v) => v !== '').length;
      if (elegidos > 0 && elegidos < 2) e.horario = 'Elige turno y grupo del sábado, o déjalos vacíos.';
      if (elegidos === 2 && porMesas && !d.zonaId) {
        e.horario = 'Elige la zona: este cargo se reparte por mesas.';
      } else if (elegidos === 2 && !editando && !hayHueco(zonaElegida, d.turno)) {
        // Al contratar no se puede elegir un puesto ya lleno (el servidor también lo rechaza).
        e.horario = 'Ese puesto ya está completo: elige otra zona o turno.';
      }
    }
    return e;
  }

  // Al editar se salta a cualquier paso con la lista de arriba; las reglas se revisan todas al guardar.
  function irAPaso(n) {
    setErrores({});
    setPaso(n);
  }

  async function siguiente() {
    if (paso === ultimoPaso) {
      // Al guardar se revisan todos los pasos: si uno tiene errores, se vuelve a ese paso.
      for (const n of [1, 2, 3, 4]) {
        const enPaso = validarPaso(n);
        if (Object.keys(enPaso).length) { setPaso(n); setErrores(enPaso); return; }
      }
    }
    const e = validarPaso(paso);
    setErrores(e);
    if (Object.keys(e).length) return;
    if (paso < ultimoPaso) { setPaso(paso + 1); return; }

    setGuardando(true);
    try {
      const datos = aEnvioEmpleado(d);
      const resultado = editando ? await personalService.actualizarEmpleado(id, datos) : await personalService.crearEmpleado(datos);
      await alGuardar(resultado, editando);
    } catch (error) {
      setErrores({ guardar: mensajeDeError(error, 'No se pudo guardar el empleado.') });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">PERSONAL Y TURNOS</span>
          <h1>{editando ? `Editar a ${nombreCompleto(inicial)}` : fueraDePlataforma ? 'Contrato fuera de plataforma' : 'Contratar empleado'}</h1>
          <p>{editando ? 'Haz clic en un paso para ir directo a él. Los datos se revisan todos al guardar.' : fueraDePlataforma ? 'Para quien no tiene cuenta de GIRA: se registra igual, sin usuario ni contraseña.' : 'Todo se registra una sola vez al contratar. Después solo el Administrador puede modificarlo.'}</p>
        </div>
      </div>

      <ol className="pasos-contratar">
        {pasos.map((p, i) => {
          const contenido = <><b>PASO {i + 1}</b>{p}</>;
          return (
            <li key={p} className={i + 1 === paso ? 'actual' : i + 1 < paso ? 'hecho' : ''} aria-current={i + 1 === paso ? 'step' : undefined}>
              {editando ? <button type="button" className="paso-boton" onClick={() => irAPaso(i + 1)}>{contenido}</button> : contenido}
            </li>
          );
        })}
      </ol>

      <div className="panel">
        <div className="panel-heading"><div><h2>{pasos[paso - 1]}</h2></div></div>
        <div className="personal-form">
          {paso === 1 && (
            <div className="form-grid">
              <Campo etiqueta="Nombre *" error={errores.nombre}><input value={d.nombre} onChange={pon('nombre')} placeholder="Ej. Ana" maxLength={100} /></Campo>
              <Campo etiqueta="Apellido *" error={errores.apellido}><input value={d.apellido} onChange={pon('apellido')} placeholder="Ej. Pérez" maxLength={100} /></Campo>
              <Campo etiqueta="Cédula *" error={errores.cedula} pista="Solo los 11 dígitos, sin guiones."><input value={d.cedula} onChange={pon('cedula')} placeholder="40212345678" inputMode="numeric" /></Campo>
              <Campo etiqueta="Teléfono *" error={errores.telefono}><input value={d.telefono} onChange={pon('telefono')} placeholder="8095551234" inputMode="numeric" /></Campo>
              {!fueraDePlataforma && <Campo etiqueta={d.conCuenta === false ? 'Correo' : 'Correo *'} error={errores.email} pista={d.conCuenta === false ? 'Opcional: sin cuenta no entra a GIRA.' : 'Con este correo entra a GIRA.'}><input type="email" value={d.email} onChange={pon('email')} placeholder="nombre@correo.com" maxLength={256} /></Campo>}
            </div>
          )}

          {paso === 2 && (
            <>
              {d.contactos.map((c, i) => (
                <fieldset key={i} className="contacto-emergencia">
                  <legend>Contacto {i + 1}</legend>
                  {i > 0 && <button type="button" className="button button-secondary button-small" onClick={() => setD({ ...d, contactos: d.contactos.filter((_, j) => j !== i) })}>Quitar</button>}
                  <div className="form-grid">
                    <Campo etiqueta="Nombre de la persona *" error={errores[`${i}nombre`]}><input value={c.nombre} onChange={ponContacto(i, 'nombre')} placeholder="Ej. María Pérez" maxLength={100} /></Campo>
                    <Campo etiqueta="Parentesco *" error={errores[`${i}parentesco`]}><input value={c.parentesco} onChange={ponContacto(i, 'parentesco')} placeholder="Ej. Madre, esposo, hermana" maxLength={50} /></Campo>
                    <Campo etiqueta="Teléfono *" error={errores[`${i}telefono`]}><input value={c.telefono} onChange={ponContacto(i, 'telefono')} placeholder="8295551234" inputMode="numeric" /></Campo>
                  </div>
                </fieldset>
              ))}
              {errores.contactos && <p className="inline-error">{errores.contactos}</p>}
              <button type="button" className="button button-secondary" onClick={() => setD({ ...d, contactos: [...d.contactos, CONTACTO_VACIO] })}>+ Agregar otro contacto</button>
            </>
          )}

          {paso === 3 && (
            <div className="form-grid">
              <div className="form-field">
                <span>Cargo *</span>
                <div className="select-wrap">
                  <select value={d.cargoId} onChange={pon('cargoId')}>
                    <option value="">Elige un cargo</option>
                    {cargos.filter(cargoValido).map((c) => (
                      <option key={c.id} value={c.id} disabled={completo(c) && c.id !== inicial.cargoId}>{c.nombre}{completo(c) && c.id !== inicial.cargoId ? ' (completo)' : ''}</option>
                    ))}
                  </select>
                </div>
                {d.conCuenta === false && <span className="field-hint">Solo cargos sin cuenta de acceso.</span>}
                {errores.cargoId && <span className="inline-error">{errores.cargoId}</span>}
              </div>
              <Campo etiqueta="Fecha de ingreso *" error={errores.fechaIngreso}><input type="date" value={d.fechaIngreso} onChange={pon('fechaIngreso')} /></Campo>
              <Campo etiqueta="Sueldo mensual (RD$) *" error={errores.sueldo} pista="Solo lo ven el Gerente y el Administrador."><input value={d.sueldo} onChange={pon('sueldo')} placeholder="25000" inputMode="numeric" /></Campo>
            </div>
          )}

          {paso === 4 && (!cambiaCargo ? (
            <>
            <p className="field-hint">Déjalos vacíos para que el sistema lo ponga donde más falta gente, o elige los cuatro.</p>
            <div className="form-grid">
              <div className="form-field"><span>Zona{cargoSel?.modo === MODO.POR_MESAS ? '' : ' (opcional)'}</span><div className="select-wrap">
                <select value={d.zonaId} onChange={pon('zonaId')}><option value="">{cargoSel?.modo === MODO.POR_MESAS ? 'Elige' : 'Sin zona'}</option>{zonas.map(([z, nombre]) => {
                  // Solo en cargos por mesas la zona tiene cupo; en los demás es una etiqueta y no se bloquea.
                  const llena = cargoSel?.modo === MODO.POR_MESAS && !editando && !hayHueco(z, turnoElegido);
                  return <option key={z} value={z} disabled={llena}>{nombre}{llena ? ' (completa)' : ''}</option>;
                })}</select>
              </div></div>
              <div className="form-field"><span>Turno</span><div className="select-wrap">
                <select value={d.turno} onChange={(ev) => setD({ ...d, turno: ev.target.value === '' ? '' : Number(ev.target.value) })}><option value="">Elige</option>{TURNOS.map((t) => {
                  const lleno = !editando && !hayHueco(zonaElegida, t.valor);
                  return <option key={t.valor} value={t.valor} disabled={lleno}>{t.etiqueta}{lleno ? ' (completo)' : ''}</option>;
                })}</select>
              </div></div>
              <div className="form-field"><span>Grupo del sábado</span><div className="select-wrap">
                <select value={d.grupo} onChange={(ev) => setD({ ...d, grupo: ev.target.value === '' ? '' : Number(ev.target.value) })}><option value="">Elige</option>{GRUPOS.map((g) => <option key={g.valor} value={g.valor}>{g.etiqueta}</option>)}</select>
              </div></div>
              {errores.horario && <p className="inline-error">{errores.horario}</p>}
            </div>
            </>
          ) : (
            <div className="aviso-personal">
              <p><strong>Al cambiar de cargo, el sistema le asigna el horario.</strong> Lo pone donde más falta gente de «{cargoSel?.nombre}»{cargoSel?.modo === MODO.POR_MESAS ? ' (zona y turno)' : ''}, con el domingo como día libre, y un sábado sí y otro no.</p>
              <p>Turnos de 8 horas: Mañana de 8:00 a 16:00 y Tarde de 16:00 a 24:00. Se llega 15 minutos antes a ponchar.</p>
              <p>Ahora faltan {faltanDe(d.cargoId)} de este cargo.</p>
            </div>
          ))}

          {!fueraDePlataforma && paso === 5 && (
            <div className="acceso-grid">
              <section className="acceso-card acceso-card-principal">
                <h3>{d.conCuenta === false ? 'Sin cuenta de GIRA' : 'Cuenta de GIRA'}</h3>
                <dl>
                  <div className="acceso-fila"><dt className="etiqueta-dato">Correo</dt><dd>{d.email || '—'}</dd></div>
                  <div className="acceso-fila"><dt className="etiqueta-dato">Rol</dt><dd>{d.conCuenta === false ? 'Ninguno' : cargoSel?.rolCuenta}</dd></div>
                </dl>
                <p className="acceso-nota">{d.conCuenta === false
                  ? 'No se crea usuario ni contraseña: esta persona no entra a GIRA.'
                  : editando ? 'La cuenta ya existe. Si cambiaste el cargo o el correo, se actualiza sola.' : 'Se crea al guardar, con una contraseña temporal que verás una sola vez.'}</p>
              </section>
              <section className="acceso-card acceso-card-principal">
                <h3>Resumen</h3>
                <dl>
                  <div className="acceso-fila"><dt className="etiqueta-dato">Empleado</dt><dd>{nombreCompleto(d)}</dd></div>
                  <div className="acceso-fila"><dt className="etiqueta-dato">Cargo</dt><dd>{cargoSel?.nombre}</dd></div>
                  <div className="acceso-fila"><dt className="etiqueta-dato">Emergencia</dt><dd>{d.contactos.map((c) => `${c.nombre} · ${c.telefono}`).join(' / ')}</dd></div>
                </dl>
              </section>
            </div>
          )}

          {errores.guardar && <p className="inline-error" role="alert">{errores.guardar}</p>}
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={paso === 1 ? alCancelar : () => { setErrores({}); setPaso(paso - 1); }} disabled={guardando}>{paso === 1 ? 'Cancelar' : 'Atrás'}</button>
            <button type="button" className="button button-primary" onClick={siguiente} disabled={guardando}>
              {guardando ? 'Guardando…' : paso < ultimoPaso ? 'Siguiente' : editando ? 'Guardar cambios' : 'Guardar y contratar'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
