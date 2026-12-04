import { useEffect, useState } from 'react';
import { personalService } from '../personalService.js';
import { duracionDesde, mensajeDeError, textoTurno } from '../personalFormato.js';
import './EquipoEnVivo.css';

// Cada cuánto se vuelve a consultar quién está trabajando. El reloj y el tiempo se actualizan cada segundo.
const INTERVALO_CONSULTA_MS = 30000;

/**
 * Lista en vivo del equipo para el Administrador: quién está trabajando (ponche de entrada abierto)
 * y desde cuánto tiempo. Solo se muestra en Mi horario cuando el usuario es Administrador.
 */
export default function EquipoEnVivo() {
  const [equipo, setEquipo] = useState(null);
  const [error, setError] = useState('');
  const [ahora, setAhora] = useState(() => new Date());

  useEffect(() => {
    let activo = true;
    const consultar = () => {
      personalService.listarEquipoEnVivo()
        .then((lista) => { if (activo) { setEquipo(lista); setError(''); } })
        .catch((fallo) => { if (activo) setError(mensajeDeError(fallo, 'No se pudo consultar el equipo.')); });
    };
    consultar();
    const consulta = setInterval(consultar, INTERVALO_CONSULTA_MS);
    const reloj = setInterval(() => setAhora(new Date()), 1000);
    return () => { activo = false; clearInterval(consulta); clearInterval(reloj); };
  }, []);

  const trabajando = (equipo ?? []).filter((e) => e.inicioEn);
  const sinTurno = (equipo ?? []).filter((e) => !e.inicioEn);
  // El servidor marca los turnos abiertos desde hace 12 horas o más (MarcacionTurnoService.UmbralTurnoProlongado).
  const prolongados = trabajando.filter((e) => e.turnoProlongado);

  return (
    <section className="panel equipo-en-vivo" aria-label="Equipo en vivo">
      <div className="equipo-cabecera">
        <p className="equipo-nota">Solo lo ves tú como Administrador. Se actualiza cada 30 segundos.</p>
        <div className="equipo-reloj" aria-label="Hora actual">
          <span className="equipo-hora">{ahora.toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</span>
          <span className="equipo-fecha">{ahora.toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}

      {!equipo && !error && <p className="table-message"><span className="button-spinner" /> Consultando el equipo…</p>}

      {equipo && (
        <>
          {prolongados.length > 0 && (
            <div className="equipo-aviso" role="alert">
              <strong>{prolongados.length === 1 ? 'Un turno lleva' : `${prolongados.length} turnos llevan`} más de 12 horas abierto.</strong>{' '}
              Revísalo: probablemente se olvidó ponchar la salida. El sistema no lo cierra solo.
            </div>
          )}

          <div className="equipo-resumen">
            <div className="equipo-chip activo"><strong>{trabajando.length}</strong> trabajando ahora</div>
            <div className="equipo-chip"><strong>{sinTurno.length}</strong> sin turno abierto</div>
            {prolongados.length > 0 && <div className="equipo-chip alerta"><strong>{prolongados.length}</strong> por revisar</div>}
          </div>

          {equipo.length === 0 ? (
            <div className="empty-state"><strong>No hay empleados activos</strong></div>
          ) : (
            <table className="equipo-tabla">
              <thead>
                <tr>
                  <th scope="col">Empleado</th>
                  <th scope="col">Turno</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Tiempo desde el ponche</th>
                </tr>
              </thead>
              <tbody>
                {equipo.map((empleado) => {
                  const trabaja = Boolean(empleado.inicioEn);
                  const revisar = Boolean(empleado.turnoProlongado);
                  return (
                    <tr key={empleado.empleadoId}>
                      <td>
                        <span className="equipo-nombre">{empleado.nombre} {empleado.apellido}</span>
                        <small className="equipo-cargo">{empleado.cargo}</small>
                      </td>
                      <td>{textoTurno(empleado.turno)}</td>
                      <td>
                        <span className="equipo-estado">
                          <span className={`equipo-punto${trabaja ? ' activo' : ''}${revisar ? ' alerta' : ''}`} aria-hidden="true" />
                          {revisar ? 'Revisar: turno muy largo' : trabaja ? 'Trabajando' : 'Sin turno abierto'}
                        </span>
                      </td>
                      <td className={`equipo-tiempo${trabaja ? '' : ' vacio'}${revisar ? ' alerta' : ''}`}>
                        {trabaja ? duracionDesde(empleado.inicioEn, ahora) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
