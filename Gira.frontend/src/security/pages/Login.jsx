import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import LoginShell from '../components/LoginShell.jsx';

export default function Login() {
  const { user, login, sessionError, clearUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const signedOut = Boolean(location.state?.signedOut);

  useEffect(() => {
    if (signedOut) clearUser();
  }, [signedOut, clearUser]);

  if (user && !signedOut) return <Navigate to={defaultPath(user)} replace />;
  const returnUrl = location.state?.from?.pathname
    ? `${location.state.from.pathname}${location.state.from.search || ''}${location.state.from.hash || ''}`
    : searchParams.get('returnUrl');
  const redirectTo = (authenticatedUser) => {
    const target = isSafeInternalPath(returnUrl) ? returnUrl : defaultPath(authenticatedUser);
    navigate(target || defaultPath(authenticatedUser), { replace: true });
  };

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const authenticatedUser = await login({ email: email.trim(), password });
      redirectTo(authenticatedUser);
    } catch (requestError) {
      const data = requestError.response?.data;
      setError(data?.detail || data?.message || data?.title || 'No pudimos iniciar sesión. Revisa tu correo y contraseña.');
    } finally {
      setLoading(false);
    }
  }

  const aviso = error || sessionError;

  return (
    <LoginShell>
      <div className="lrd-rise">
        <div className="lrd-cabecera">
          <h1 className="lrd-titulo">Iniciar sesión</h1>
          <p className="lrd-texto">Usa el correo y la contraseña que te dio el administrador.</p>
        </div>
        {location.state?.notice && <p className="lrd-aviso lrd-aviso--info" role="status">{location.state.notice}</p>}
        {aviso && <p className="lrd-aviso" role="alert">{aviso}</p>}
        <form className="lrd-form" onSubmit={submit}>
          <div>
            <label className="lrd-etiqueta" htmlFor="email">Correo electrónico</label>
            <input className="lrd-input" id="email" type="email" autoComplete="username" placeholder="nombre@restaurante.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div>
            <label className="lrd-etiqueta" htmlFor="password">Contraseña</label>
            <div className="lrd-campo">
              <input className="lrd-input" id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={1} style={{ paddingRight: 84 }} />
              <button className="lrd-enlace lrd-ver" type="button" onClick={() => setShowPassword(!showPassword)} aria-pressed={showPassword} aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
            </div>
          </div>
          <div><Link className="lrd-enlace lrd-olvido" to="/recuperar-password">¿Olvidaste tu contraseña?</Link></div>
          <button className="lrd-boton" type="submit" disabled={loading}>{loading ? <><span className="lrd-giro" aria-hidden="true" /> Verificando credenciales…</> : 'Iniciar sesión'}</button>
        </form>
        <Link to="/login" className="sr-only">Inicio de sesión</Link>
      </div>
    </LoginShell>
  );
}

function defaultPath(user) {
  return user?.roles?.includes('Administrador') ? '/seguridad/usuarios' : '/inicio';
}

function isSafeInternalPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false;
  try {
    return new URL(path, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}
