import { useEffect, useState } from 'react';
import { personalService } from '../personalService.js';
import { mensajeDeError, textoDescanso, textoTurno } from '../personalFormato.js';
import PestanasModulo from '../../navegacion/PestanasModulo.jsx';
import CalendarioHorario from '../components/CalendarioHorario.jsx';
import EquipoEnVivo from '../components/EquipoEnVivo.jsx';
import { useAuth } from '../../security/AuthContext.jsx';
import '../personal.css';

const ADMINISTRADOR = 'Administrador';

// Mi horario (v1.7): el horario fijo que le dio el sistema al contratarlo. Es de solo lectura.
// El Administrador no es empleado: en esta misma zona ve la lista en vivo del equipo, y no pide horario propio.
export default function MisTurnosPage() {
  const { user } = useAuth();
  const esAdministrador = user?.roles?.includes(ADMINISTRADOR) ?? false;
  const [horario, setHorario] = useState(null);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    if (esAdministrador) return;
    personalService.obtenerMiHorario()
      .then(setHorario)
      .catch((error) => setMensaje(mensajeDeError(error, 'No se pudo cargar tu horario.')));
  }, [esAdministrador]);

  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">MI TRABAJO</span>
          <h1>{esAdministrador ? 'Equipo en vivo' : 'Mi horario'}</h1>
          <p>{esAdministrador
            ? 'Quién está trabajando ahora y desde cuándo, según el ponche de entrada.'
            : 'Tu horario es fijo. Llega 15 minutos antes a ponchar. Si tienes dudas, consulta con tu supervisor.'}</p>
        </div>
      </div>

      <PestanasModulo moduloId="mi-trabajo" />

      {esAdministrador && <EquipoEnVivo />}

      {!esAdministrador && mensaje && <p className="inline-error" role="alert">{mensaje}</p>}

      {!esAdministrador && !mensaje && (
        <div className="panel">
          {!horario ? (
            <p className="table-message"><span className="button-spinner" /> Cargando tu horario…</p>
          ) : horario.turno === null || horario.turno === undefined ? (
            <div className="empty-state"><strong>Aún no tienes horario</strong><p>Un Administrador te lo asigna desde Personal.</p></div>
          ) : (
            <div className="ficha-grid">
              <section><h3>Horario</h3><dl>
                <dt>Turno</dt><dd>{textoTurno(horario.turno)}</dd>
                <dt>Descansas</dt><dd>{textoDescanso(horario)}</dd>
                {horario.zona && <><dt>Zona</dt><dd>{horario.zona}</dd></>}
              </dl></section>
            </div>
          )}
          {horario?.turno !== null && horario?.turno !== undefined && <CalendarioHorario />}
        </div>
      )}
    </section>
  );
}
