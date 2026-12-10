import { useEffect, useState } from 'react';
import logoClaro from '../../assets/login/gira-logo-claro.png';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { authService } from '../authService.js';
import { useAuth } from '../AuthContext.jsx';
import Icon from './Icon.jsx';
import CampanaNotificaciones from '../../configuracion/CampanaNotificaciones.jsx';
import { SECCIONES, espacioDeTrabajo, moduloDeRuta, modulosVisibles, rutaEntrada, rutaLibreSinPonche } from '../../navegacion/modulos.js';
import { TurnoContext, useTurnoAbierto } from '../turnoAbierto.js';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAdmin = Boolean(user?.roles?.includes('Administrador'));
  const [pendingRequests, setPendingRequests] = useState(0);
  const [menuAbierto, setMenuAbierto] = useState(false);
  // Regla de ponche: sin turno abierto, el personal solo abre Inicio y Mi turno (el resto queda bloqueado).
  const turno = useTurnoAbierto(user);
  const pantallaBloqueada = turno.bloqueado && !rutaLibreSinPonche(pathname);

  // El módulo activo se decide por la ruta actual (prefijo), no por el enlace exacto del menú.
  const moduloActivo = moduloDeRuta(pathname);
  const espacio = espacioDeTrabajo(pathname);
  // Un módulo se muestra si el rol puede entrar a alguna de sus pantallas; una sección vacía no se dibuja.
  const seccionesVisibles = SECCIONES
    .map((seccion) => ({ ...seccion, modulos: modulosVisibles(user?.roles, seccion.id) }))
    .filter((seccion) => seccion.modulos.length > 0);
  const idsMenu = seccionesVisibles.map((seccion) => `menu-${seccion.id}`).join(' ');

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    const load = () => authService.getPendingRequests()
      .then((result) => { if (active) setPendingRequests(result.length); })
      .catch(() => { if (active) setPendingRequests(0); });
    load();
    const interval = setInterval(load, 60000);
    window.addEventListener('focus', load);
    window.addEventListener('gira:solicitudes-actualizadas', load);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('focus', load);
      window.removeEventListener('gira:solicitudes-actualizadas', load);
    };
  }, [isAdmin]);

  async function handleLogout() {
    try {
      await logout();
      navigate('/login', {
        replace: true,
        state: { signedOut: true },
      });
    } catch {
      navigate('/login', {
        replace: true,
        state: {
          signedOut: true,
          notice: 'La sesión se cerró en este dispositivo, pero no se pudo confirmar el cierre en el servidor.',
        },
      });
    }
  }

  return (
    <TurnoContext.Provider value={turno}>
    <div className="app-shell">
      {menuAbierto && <div className="menu-fondo" aria-hidden="true" onClick={() => setMenuAbierto(false)} />}
      <aside className={`sidebar${menuAbierto ? ' sidebar-abierto' : ''}`}>
        <button type="button" className="menu-tres-puntos" aria-expanded={menuAbierto} aria-controls={idsMenu} aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setMenuAbierto((abierto) => !abierto)}>
          <Icon name="more" size={20} />
        </button>
        <Link to="/inicio" className="brand brand-logo" aria-label="GIRA, inicio"><img src={logoClaro} alt="GIRA" /></Link>
        <div className="workspace-label">ESPACIO DE TRABAJO</div>
        <div className="restaurant-switcher"><span className="restaurant-avatar">{espacio.nombre.charAt(0)}</span><span className="restaurant-name">{espacio.nombre}<small>{espacio.descripcion}</small></span><Icon name="chevron" size={15} /></div>
        {seccionesVisibles.map((seccion, indice) => (
          <nav
            key={seccion.id}
            className={`side-nav${indice > 0 ? ' side-nav-secundario' : ''}`}
            id={`menu-${seccion.id}`}
            aria-label={seccion.etiqueta}
          >
            <div className="nav-heading">{seccion.titulo}</div>
            {seccion.modulos.map((modulo) => {
              const activo = moduloActivo?.id === modulo.id;
              const destino = rutaEntrada(modulo, user?.roles);
              if (turno.bloqueado && !rutaLibreSinPonche(destino)) {
                return (
                  <span
                    key={modulo.id}
                    className="nav-link nav-link-bloqueado"
                    aria-disabled="true"
                    title="Marca tu entrada en Mi turno para entrar a este módulo"
                  >
                    <Icon name={modulo.icono} size={17} /><span>{modulo.etiqueta}</span>
                  </span>
                );
              }
              return (
                <Link
                  to={rutaEntrada(modulo, user?.roles)}
                  key={modulo.id}
                  onClick={() => setMenuAbierto(false)}
                  className={`nav-link${activo ? ' active' : ''}`}
                  aria-current={activo ? 'page' : undefined}
                >
                  <Icon name={modulo.icono} size={17} /><span>{modulo.etiqueta}</span>
                  {modulo.badge && pendingRequests > 0 && <><span className="nav-badge" aria-hidden="true">{pendingRequests > 9 ? '9+' : pendingRequests}</span><span className="sr-only">{pendingRequests === 1 ? '1 solicitud de contraseña pendiente' : `${pendingRequests} solicitudes de contraseña pendientes`}</span></>}
                </Link>
              );
            })}
          </nav>
        ))}
        <div className="sidebar-bottom">
          <div className="security-note"><div className="security-note-icon"><Icon name="shield" size={17} /></div><strong>Tu cuenta protegida</strong><p>El acceso a GIRA está protegido según tus permisos.</p></div>
          <Link to="/inicio" className="profile-button">
            <span className="profile-avatar">{user?.nombre?.charAt(0) || 'U'}</span><span className="profile-copy">{user?.nombre}<small>{user?.roles?.join(' · ')}</small></span><Icon name="more" size={18} />
          </Link>
          <button type="button" className="sidebar-logout" onClick={handleLogout}><Icon name="logout" size={16} /> Cerrar sesión</button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>GIRA</span><Icon name="chevron" size={14} /><strong>{locationLabel()}</strong></div>
          <div className="topbar-right"><span className="topbar-secure"><span className="status-dot" /> Sesión segura</span><CampanaNotificaciones /><span className="topbar-avatar">{user?.nombre?.charAt(0)}</span></div>
        </header>
        <div className="page-content">{pantallaBloqueada ? <AvisoSinPonche /> : <Outlet />}</div>
      </main>
    </div>
    </TurnoContext.Provider>
  );
}

/** Lo que ve el personal que intenta abrir una pantalla sin haber ponchado la entrada. */
function AvisoSinPonche() {
  return (
    <section className="panel marcacion-panel enter" role="status">
      <h1>Marca tu entrada para usar esta sección</h1>
      <p>Tu turno no está abierto. Registra tu entrada en Mi turno y luego podrás entrar.</p>
      <Link className="button button-primary" to="/personal/marcaciones">Ir a Mi turno</Link>
    </section>
  );
}

function locationLabel() {
  const path = window.location.pathname;
  if (path.includes('/perfil/cambiar-password')) return 'Cambiar contraseña';
  if (path.includes('/usuarios')) return path.includes('nuevo') ? 'Nuevo usuario' : path.includes('editar') ? 'Editar usuario' : path.split('/').length > 3 ? 'Detalle de usuario' : 'Usuarios';
  if (path.includes('acceso-denegado')) return 'Acceso denegado';
  if (path.startsWith('/personal')) {
    const seccion = { ausencias: 'Ausencias', marcaciones: 'Marcación de turno', 'mis-turnos': 'Mi horario', 'mis-ausencias': 'Mis ausencias', cargos: 'Cargos', 'equipo-en-vivo': 'Equipo en vivo', 'mi-atencion': 'Mi atención', cocina: 'Cocina' };
    return seccion[path.split('/')[2]] ?? 'Empleados';
  }
  if (path.startsWith('/analitica')) return 'Dashboard gerencial';
  if (path.startsWith('/reservas')) {
    if (path.includes('/mapa')) return 'Mapa de mesas';
    if (path.includes('/configuracion')) return 'Zonas, mesas y franjas';
    return 'Agenda de reservas';
  }
  if (path.startsWith('/inventario')) {
    const seccion = { platos: 'Platos y recetas', movimientos: 'Movimientos', kardex: 'Kardex', alertas: 'Alertas', proyeccion: 'Proyección de consumo', catalogos: 'Catálogos' };
    return `Inventario · ${seccion[path.split('/')[2]] ?? 'Insumos'}`;
  }
  return 'Inicio';
}
