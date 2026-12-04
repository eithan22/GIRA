import { useCallback, useEffect, useState } from 'react';
import { personalService } from '../personalService.js';
import { DIAS_CORTOS, ETIQUETA_ESTADO_DIA, ESTADO_DIA, mensajeDeError, rangoDelMes, semanasDelMes } from '../personalFormato.js';

// Fecha de hoy en la zona horaria local, como YYYY-MM-DD.
function hoyLocal() {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
}

// Calendario mensual de Mi horario (v1.7): cada día muestra si trabajas, si libras o si el local está cerrado.
// Se vuelve a consultar al cambiar de mes y al volver a la pestaña, para reflejar cambios recientes.
export default function CalendarioHorario() {
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth() + 1);
  const [estados, setEstados] = useState({});
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    const { desde, hasta } = rangoDelMes(anio, mes);
    try {
      const dias = await personalService.obtenerMiCalendario({ desde, hasta });
      setEstados(Object.fromEntries(dias.map((d) => [d.fecha, d.estado])));
      setError('');
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar el calendario.'));
    }
  }, [anio, mes]);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    const alVolver = () => { if (document.visibilityState === 'visible') cargar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [cargar]);

  function mover(delta) {
    const nuevo = new Date(Date.UTC(anio, mes - 1 + delta, 1));
    setAnio(nuevo.getUTCFullYear());
    setMes(nuevo.getUTCMonth() + 1);
  }

  const nombreMes = new Date(Date.UTC(anio, mes - 1, 1)).toLocaleDateString('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const tituloMes = nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1);
  const hoyIso = hoyLocal();

  return (
    <div className="calendario-horario">
      <div className="calendario-cabecera">
        <button type="button" className="button button-secondary button-small" onClick={() => mover(-1)} aria-label="Mes anterior">‹</button>
        <strong className="calendario-mes">{tituloMes}</strong>
        <button type="button" className="button button-secondary button-small" onClick={() => mover(1)} aria-label="Mes siguiente">›</button>
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <table className="calendario-tabla">
        <thead><tr>{DIAS_CORTOS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>{semanasDelMes(anio, mes).map((semana, i) => (
          <tr key={i}>{semana.map((fecha, j) => {
            if (!fecha) return <td key={j} />;
            const estado = estados[fecha];
            const etiqueta = estado === undefined ? '' : ETIQUETA_ESTADO_DIA[estado];
            const clases = ['dia-calendario', estado !== undefined ? `estado-${estado}` : '', fecha === hoyIso ? 'hoy' : ''].join(' ').trim();
            return (
              <td key={j}>
                <div className={clases} aria-label={`${Number(fecha.slice(8))}${etiqueta ? `, ${etiqueta.toLowerCase()}` : ''}`}>
                  <span className="dia-numero">{Number(fecha.slice(8))}</span>
                  {etiqueta && <small>{etiqueta}</small>}
                </div>
              </td>
            );
          })}</tr>
        ))}</tbody>
      </table>
      <ul className="calendario-leyenda">
        <li className={`leyenda-${ESTADO_DIA.TRABAJA}`}><span className={`swatch estado-${ESTADO_DIA.TRABAJA}`} />Trabajas</li>
        <li className={`leyenda-${ESTADO_DIA.LIBRA}`}><span className={`swatch estado-${ESTADO_DIA.LIBRA}`} />Libras</li>
        <li className={`leyenda-${ESTADO_DIA.CERRADO}`}><span className={`swatch estado-${ESTADO_DIA.CERRADO}`} />Restaurante cerrado</li>
      </ul>
    </div>
  );
}
