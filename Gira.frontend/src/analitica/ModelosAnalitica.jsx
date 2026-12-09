import { useEffect, useState } from 'react';
import { sumarDias } from '../inventario/inventarioFormato.js';
import Icon from '../security/components/Icon.jsx';
import { reservasPersonalService } from '../reservas/personal/reservasPersonalService.js';
import { analiticaService } from './analiticaService.js';
import { avanceEntrenamiento, DIAS_HISTORIAL_ENTRENAMIENTO, mensajeErrorAnalitica } from './dashboardDatos.js';

export default function ModelosAnalitica({ hoy, recarga }) {
  const [revision, setRevision] = useState(0);
  const [modelos, setModelos] = useState(null);
  const [errorModelos, setErrorModelos] = useState('');
  const [avance, setAvance] = useState(null);
  const [errorAvance, setErrorAvance] = useState('');
  useEffect(() => {
    let activo = true;
    setAvance(null);
    setErrorAvance('');
    Promise.all([
      reservasPersonalService.listarFranjasOperativas(),
      analiticaService.historial({ desde: sumarDias(hoy, -DIAS_HISTORIAL_ENTRENAMIENTO), hasta: sumarDias(hoy, -1) }),
    ])
      .then(([franjas, historial]) => avanceEntrenamiento(franjas, historial, hoy))
      .then((resultado) => { if (activo) setAvance(resultado); })
      .catch((error) => {
        if (activo) setErrorAvance(mensajeErrorAnalitica(error, 'el avance del entrenamiento'));
      });
    return () => { activo = false; };
  }, [hoy, recarga, revision]);

  useEffect(() => {
    let activo = true;
    setModelos(null);
    setErrorModelos('');
    analiticaService.modelos()
      .then((respuesta) => {
        if (!Array.isArray(respuesta)) throw new Error('La API devolvió un listado de modelos inválido.');
        if (activo) setModelos(respuesta);
      })
      .catch((error) => {
        if (activo) setErrorModelos(mensajeErrorAnalitica(error, 'los modelos de afluencia'));
      });
    return () => { activo = false; };
  }, [recarga, revision]);

  const activoPorFranja = new Map((modelos ?? []).filter((modelo) => modelo.activo)
    .map((modelo) => [modelo.franjaHorariaId, modelo]));

  return (
    <section className="panel dashboard-modelos">
      <div className="dashboard-modelos-cabecera">
        <div><h2>Predicción de afluencia</h2><p>Cuántos comensales esperar en los próximos 14 días.</p></div>
        <button type="button" className="button button-primary" disabled={avance === null && !errorAvance}
          onClick={() => setRevision((valor) => valor + 1)}>Actualizar ahora</button>
      </div>
      {avance?.length > 0 && avance.some((franja) => franja.observados < DIAS_HISTORIAL_ENTRENAMIENTO) && (
        <div className="dashboard-modelos-aviso">
          <Icon name="alert" size={18} />
          <div><strong>Todavía no hay suficiente historial para entrenar todas las franjas</strong>
            <p>Se necesitan {DIAS_HISTORIAL_ENTRENAMIENTO} días consecutivos con comensales registrados por franja. Si la generación está habilitada y hay datos comparables, puede usarse una estimación de baja confianza.</p></div>
        </div>
      )}
      <h3 className="dashboard-modelos-subtitulo">Avance por franja</h3>
      <p>Últimos {DIAS_HISTORIAL_ENTRENAMIENTO} días anteriores a hoy; los días sin comensales no cuentan para el entrenamiento.</p>
      {errorAvance && <div role="alert" className="notice-error">{errorAvance}{' '}
        <button type="button" className="button button-secondary button-small" onClick={() => setRevision((valor) => valor + 1)}>Reintentar avance</button>
      </div>}
      {errorModelos && <div role="alert" className="notice-error">{errorModelos}{' '}
        <button type="button" className="button button-secondary button-small" onClick={() => setRevision((valor) => valor + 1)}>Reintentar modelos</button>
      </div>}
      {avance === null && !errorAvance && <p role="status">Cargando avance…</p>}
      {avance?.length === 0 && <p>No hay franjas activas.</p>}
      {avance?.length > 0 && <ul className="dashboard-modelos-avance">
        {avance.map((franja) => <li key={franja.id}>
          <div className="dashboard-modelos-franja">
            <strong>{franja.nombre}</strong>
            <span>{activoPorFranja.has(franja.id) ? 'Modelo activo' : franja.observados === 0 ? 'Sin datos' : franja.observados === DIAS_HISTORIAL_ENTRENAMIENTO ? 'Historial completo' : 'En progreso'}</span>
          </div>
          <progress aria-label={`Avance de ${franja.nombre}`} value={franja.observados} max={DIAS_HISTORIAL_ENTRENAMIENTO} />
          <small>{franja.observados} de {DIAS_HISTORIAL_ENTRENAMIENTO} días con comensales · faltan {DIAS_HISTORIAL_ENTRENAMIENTO - franja.observados}</small>
        </li>)}
      </ul>}
      <p className="dashboard-modelos-nota">Si la generación automática está habilitada, las predicciones se revisan después del cierre. Actualizar ahora solo vuelve a consultar los datos.</p>
    </section>
  );
}
