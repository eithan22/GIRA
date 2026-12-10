import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { authService } from '../authService.js';
import { useAuth } from '../AuthContext.jsx';
import LoginShell from '../components/LoginShell.jsx';

export default function ForgotPassword() {
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!cooldown) return undefined;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (user) return <Navigate to={defaultPath(user)} replace />;

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authService.forgotPassword(email.trim());
      setSent(true);
    } catch (requestError) {
      if (requestError.response?.status === 429) {
        setCooldown(60);
        setError('Ya enviaste una solicitud hace poco. Espera unos minutos antes de intentar de nuevo.');
      } else {
        setError('No pudimos enviar tu solicitud. Revisa tu conexión e intenta nuevamente.');
      }
    } finally { setLoading(false); }
  }

  return (
    <LoginShell>
      {sent ? (
        <div className="lrd-rise lrd-hecho">
          <h1 className="lrd-titulo lrd-titulo--chico">Habla con tu administrador</h1>
          <p>Si tu correo está registrado, notificamos a un administrador. <strong>Contacta a tu administrador</strong> para recibir una nueva contraseña temporal.</p>
          <span className="lrd-sutil">Te pedirá cambiarla la primera vez que entres.</span>
          <Link className="lrd-boton" to="/login">Volver a iniciar sesión</Link>
        </div>
      ) : (
        <div className="lrd-rise">
          <div className="lrd-cabecera">
            <Link to="/login" className="lrd-volver">← Volver a iniciar sesión</Link>
            <h1 className="lrd-titulo lrd-titulo--chico">Recuperar acceso</h1>
            <p className="lrd-texto" style={{ fontSize: 14 }}>Escribe tu correo y avisaremos a un administrador para que te entregue una contraseña temporal.</p>
          </div>
          {error && <p className="lrd-aviso" role="alert">{error}</p>}
          <form className="lrd-form lrd-form--junto" onSubmit={submit}>
            <div>
              <label className="lrd-etiqueta" htmlFor="recover-email">Correo electrónico</label>
              <input className="lrd-input" id="recover-email" type="email" autoComplete="username" placeholder="nombre@restaurante.com" value={email} onChange={(event) => setEmail(event.target.value)} disabled={loading} required />
            </div>
            <button className="lrd-boton" type="submit" disabled={loading || cooldown > 0}>{loading ? <><span className="lrd-giro" aria-hidden="true" /> Enviando…</> : 'Solicitar restablecimiento'}</button>
          </form>
          <p className="lrd-nota">Por seguridad no confirmamos si un correo está registrado. Nadie recibe tu contraseña por mensaje ni por correo.</p>
        </div>
      )}
    </LoginShell>
  );
}

function defaultPath(user) {
  return user?.roles?.includes('Administrador') ? '/seguridad/usuarios' : '/inicio';
}
