import { useEffect, useMemo, useState } from 'react';
import { fecha, numero, sumarDias } from '../inventario/inventarioFormato.js';
import { reservasPersonalService } from '../reservas/personal/reservasPersonalService.js';
import { analiticaService } from './analiticaService.js';
import { inicioSemana, mensajeErrorAnalitica, resumirAfluenciaSemana, validarFranjasPrediccion, validarHistorialRango } from './dashboardDatos.js';

const diasCortos = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const fechaMinima = '1900-01-08';
const formatoDia = new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const formatoMes = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const formatoCorto = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const comoFecha = (valor) => new Date(`${valor}T00:00:00Z`);
const primerDiaMes = (valor) => `${valor.slice(0, 7)}-01`;
const cambiarMes = (valor, cantidad) => {
  const fechaMes = comoFecha(primerDiaMes(valor));
  fechaMes.setUTCMonth(fechaMes.getUTCMonth() + cantidad);
  return fechaMes.toISOString().slice(0, 10);
};
const claseValor = (valor) => valor === null ? 'sin-datos' : valor === 0 ? 'cero'
  : valor < 4 ? 'bajo' : valor < 8 ? 'medio' : 'alto';

function GraficaPorFranja({ franjas, registros, dia }) {
  const valores = franjas.map((franja) => ({
    ...franja, valor: registros.get(`${dia}|${franja.id}`) ?? null,
  }));
  const observados = valores.filter((franja) => franja.valor !== null);
  const mayor = observados.length ? Math.max(...observados.map((franja) => franja.valor)) : null;
  const escala = Math.max(1, mayor ?? 0);
  const ancho = Math.max(480, franjas.length * 120 + 90);
  const x = (indice) => 70 + (indice + 0.5) * (ancho - 90) / franjas.length;
  const y = (valor) => 30 + (1 - valor / escala) * 160;

  return <section className="dashboard-afluencia-grafica" aria-labelledby="grafica-franjas-titulo">
    <h3 id="grafica-franjas-titulo">{fecha(dia)} por franja</h3>
    {franjas.length === 0 ? <p>No hay turnos disponibles.</p> : <>
      {mayor === null ? <p>No hay registros de afluencia para el día elegido.</p> : <>
        <p>Comensales registrados por turno</p>
        <div className="dashboard-afluencia-grafica-desplazamiento" tabIndex="0" aria-label="Gráfica de afluencia por turno, desplazable horizontalmente">
          <svg role="img" aria-label={`Afluencia por turno del ${fecha(dia)}. Los valores se detallan debajo.`}
            viewBox={`0 0 ${ancho} 235`} style={{ minWidth: `${ancho}px` }}>
            {[escala, escala / 2, 0].map((valor) => <g key={valor}>
              <line className="dashboard-afluencia-grafica-guia" x1="70" x2={ancho - 20} y1={y(valor)} y2={y(valor)} />
              <text className="dashboard-afluencia-grafica-eje" x="62" y={y(valor) + 4} textAnchor="end">{numero(valor, 1)}</text>
            </g>)}
            {valores.map((franja, indice) => {
              const siguiente = valores[indice + 1];
              return franja.valor !== null && siguiente && siguiente.valor !== null
                ? <line key={`linea-${franja.id}`} className="dashboard-afluencia-grafica-linea"
                  x1={x(indice)} y1={y(franja.valor)} x2={x(indice + 1)} y2={y(siguiente.valor)} /> : null;
            })}
            {valores.map((franja, indice) => <g key={franja.id}>
              {franja.valor !== null && <circle className={franja.valor === mayor ? 'dashboard-afluencia-grafica-maximo' : 'dashboard-afluencia-grafica-punto'}
                cx={x(indice)} cy={y(franja.valor)} r={franja.valor === mayor ? 7 : 5} />}
              <text className="dashboard-afluencia-grafica-eje" x={x(indice)} y="218" textAnchor="middle">
                <title>{franja.nombre}</title>{franja.nombre.length > 14 ? `${franja.nombre.slice(0, 13)}…` : franja.nombre}
              </text>
            </g>)}
          </svg>
        </div>
        <p>La línea se interrumpe cuando falta un registro. El mayor valor considera solo turnos con datos.</p>
      </>}
      <ul className="dashboard-afluencia-grafica-lista">
        {valores.map((franja) => <li key={franja.id}>
          <strong>{franja.nombre}</strong>
          <span>{franja.valor === null ? 'Sin datos' : `${numero(franja.valor, 0)} comensales`}
            {franja.valor !== null && franja.valor === mayor && <strong className="dashboard-afluencia-grafica-etiqueta">Mayor valor registrado</strong>}</span>
        </li>)}
      </ul>
    </>}
  </section>;
}

export default function AfluenciaReal({ hoy, recarga }) {
  const [seleccion, setSeleccion] = useState(hoy);
  const [mes, setMes] = useState(() => primerDiaMes(hoy));
  const [revisionSemana, setRevisionSemana] = useState(0);
  const [revisionMes, setRevisionMes] = useState(0);
  const [resultadoSemana, setResultadoSemana] = useState({ clave: '', datos: null, franjas: null, error: '' });
  const [resultadoMes, setResultadoMes] = useState({ clave: '', datos: null, error: '' });
  const semana = inicioSemana(seleccion);
  const finSemana = sumarDias(semana, 6);
  const primerCalendario = inicioSemana(mes);
  const ultimoCalendario = sumarDias(primerCalendario, 41);
  const hastaSemana = finSemana > hoy ? hoy : finSemana;
  const hastaMes = ultimoCalendario > hoy ? hoy : ultimoCalendario;
  const claveSemana = `${semana}|${hastaSemana}|${recarga}|${revisionSemana}`;
  const claveMes = `${primerCalendario}|${hastaMes}|${recarga}|${revisionMes}`;
  const estado = resultadoSemana.clave === claveSemana ? resultadoSemana : { datos: null, franjas: null, error: '' };
  const calendario = resultadoMes.clave === claveMes ? resultadoMes : { datos: null, error: '' };

  useEffect(() => {
    let activo = true;
    Promise.all([
      analiticaService.historial({ desde: semana, hasta: hastaSemana })
        .then((datos) => validarHistorialRango(datos, semana, hastaSemana)),
      reservasPersonalService.listarFranjasOperativas().then(validarFranjasPrediccion),
    ]).then(([datos, franjas]) => {
      if (activo) setResultadoSemana({ clave: claveSemana, datos, franjas, error: '' });
    }).catch((error) => {
      if (activo) setResultadoSemana({ clave: claveSemana, datos: null, franjas: null, error: mensajeErrorAnalitica(error, 'la afluencia real') });
    });
    return () => { activo = false; };
  }, [semana, hastaSemana, claveSemana]);

  useEffect(() => {
    let activo = true;
    analiticaService.historial({ desde: primerCalendario, hasta: hastaMes })
      .then((datos) => validarHistorialRango(datos, primerCalendario, hastaMes))
      .then((datos) => { if (activo) setResultadoMes({ clave: claveMes, datos, error: '' }); })
      .catch((error) => {
        if (activo) setResultadoMes({ clave: claveMes, datos: null, error: mensajeErrorAnalitica(error, 'las fechas del calendario') });
      });
    return () => { activo = false; };
  }, [primerCalendario, hastaMes, claveMes]);

  const resumen = useMemo(() => estado.datos ? resumirAfluenciaSemana(estado.datos, semana) : null, [estado.datos, semana]);
  const diasConDatos = useMemo(() => new Set((calendario.datos ?? []).map((r) => r.fecha)), [calendario.datos]);
  const franjas = useMemo(() => {
    if (!resumen) return [];
    const idsSemana = new Set(estado.datos.filter((r) => r.fecha >= semana && r.fecha <= finSemana).map((r) => r.franjaHorariaId));
    const conocidas = estado.franjas.filter((franja) => franja.activa || idsSemana.has(franja.id));
    for (const id of idsSemana) {
      if (!conocidas.some((franja) => franja.id === id)) conocidas.push({ id, nombre: `Turno no disponible (${id})` });
    }
    return conocidas;
  }, [estado.datos, estado.franjas, resumen, semana, finSemana]);
  const diasCalendario = Array.from({ length: 42 }, (_, indice) => sumarDias(primerCalendario, indice));
  const totalDia = resumen?.totales[resumen.dias.indexOf(seleccion)] ?? null;
  const desgloseDia = totalDia === null ? null : estado.datos.filter((registro) => registro.fecha === seleccion)
    .reduce((total, registro) => ({
      sinReserva: total.sinReserva + registro.comensalesSinReserva,
      asistidas: total.asistidas + registro.reservasCompletadas,
      noAsistidas: total.noAsistidas + registro.reservasNoAsistidas,
    }), { sinReserva: 0, asistidas: 0, noAsistidas: 0 });

  function elegir(fechaElegida) {
    setSeleccion(fechaElegida);
    setMes(primerDiaMes(fechaElegida));
  }

  return <section className="panel dashboard-afluencia" aria-labelledby="afluencia-titulo">
    <div className="dashboard-afluencia-cabecera">
      <div><h2 id="afluencia-titulo">Afluencia real</h2><p>Elige un día y mira su semana completa, con los comensales por franja.</p></div>
      <span className="count-badge">REAL</span>
    </div>
    <div className="dashboard-afluencia-distribucion">
      <div className="dashboard-afluencia-lateral">
        <label className="dashboard-afluencia-fecha">Elige un día
          <input type="date" min={fechaMinima} max={hoy} value={seleccion} onChange={(evento) => {
            const valor = evento.target.value;
            if (/^\d{4}-\d{2}-\d{2}$/.test(valor) && valor >= fechaMinima && valor <= hoy
              && !Number.isNaN(comoFecha(valor).valueOf()) && comoFecha(valor).toISOString().slice(0, 10) === valor) elegir(valor);
          }} />
        </label>
        <div className="dashboard-calendario" aria-label="Calendario de afluencia">
          <div className="dashboard-calendario-cabecera">
            <button type="button" aria-label="Mes anterior" disabled={mes <= primerDiaMes(fechaMinima)} onClick={() => setMes(cambiarMes(mes, -1))}>‹</button>
            <strong>{formatoMes.format(comoFecha(mes))}</strong>
            <button type="button" aria-label="Mes siguiente" disabled={mes >= primerDiaMes(hoy)}
              onClick={() => setMes(cambiarMes(mes, 1))}>›</button>
          </div>
          <div className="dashboard-calendario-dias">{diasCortos.map((dia) => <span key={dia}>{dia}</span>)}</div>
          <div className="dashboard-calendario-dias">
            {diasCalendario.map((dia) => <button type="button" key={dia} disabled={dia > hoy || dia < fechaMinima}
              className={[dia.slice(0, 7) !== mes.slice(0, 7) ? 'otro-mes' : '',
                dia >= semana && dia <= finSemana ? 'en-semana' : '', dia === seleccion ? 'seleccionado' : '',
                dia === hoy ? 'hoy' : '', diasConDatos.has(dia) ? 'con-datos' : ''].filter(Boolean).join(' ')}
              aria-label={`${formatoDia.format(comoFecha(dia))}${diasConDatos.has(dia) ? ', con registros' : ''}${dia === hoy ? ', hoy' : ''}`}
              aria-pressed={dia === seleccion} onClick={() => elegir(dia)}>{Number(dia.slice(-2))}</button>)}
          </div>
        </div>
        <p className="dashboard-afluencia-ayuda">• Fecha con registros · el aro marca hoy</p>
        {calendario.error ? <div role="alert" className="notice-error">{calendario.error}{' '}
          <button type="button" className="button button-secondary button-small" onClick={() => setRevisionMes((valor) => valor + 1)}>Reintentar calendario</button></div>
          : !calendario.datos ? <p role="status">Cargando calendario…</p>
            : !calendario.datos.some((registro) => registro.fecha.slice(0, 7) === mes.slice(0, 7))
              && <p>No hay registros en este mes.</p>}
        <div className="dashboard-afluencia-resumen" aria-live="polite">
          <div><small>Día elegido · {fecha(seleccion)}</small><strong>{!resumen ? estado.error ? 'No disponible' : 'Consultando…' : totalDia === null ? 'Sin datos' : `${numero(totalDia, 0)} comensales asistidos`}</strong>
            {totalDia !== null && resumen?.total > 0 && <small>{numero(totalDia * 100 / resumen.total, 1)} % del total registrado de la semana</small>}</div>
          <div className="dashboard-afluencia-desglose" aria-label={`Datos relevantes del día ${fecha(seleccion)}`}>
            <small>Datos relevantes · {fecha(seleccion)}</small>
            {!resumen ? <strong>{estado.error ? 'No disponible' : 'Consultando…'}</strong>
              : !desgloseDia ? <strong>Sin datos</strong> : <>
                <strong>{numero(desgloseDia.asistidas, 0)} {desgloseDia.asistidas === 1 ? 'reserva asistida' : 'reservas asistidas'}</strong>
                <strong>{numero(desgloseDia.noAsistidas, 0)} {desgloseDia.noAsistidas === 1 ? 'reserva no asistida' : 'reservas no asistidas'}</strong>
                <strong>{numero(desgloseDia.sinReserva, 0)} {desgloseDia.sinReserva === 1 ? 'comensal asistido' : 'comensales asistidos'} sin reserva</strong>
              </>}
          </div>
          <div><small>Total de la semana · {fecha(semana)} – {fecha(finSemana)}</small>
            <strong>{!resumen ? estado.error ? 'No disponible' : 'Consultando…' : resumen.total === null ? 'Sin datos' : `${numero(resumen.total, 0)} comensales`}</strong>
            {resumen && <small>{resumen.totales.filter((valor) => valor !== null).length} fecha(s) con registros</small>}</div>
        </div>
      </div>
      <div className="dashboard-afluencia-detalle">
        <div className="dashboard-afluencia-semana-cabecera">
          <div><h3>Semana del {formatoCorto.format(comoFecha(semana))} al {formatoCorto.format(comoFecha(finSemana))}</h3>
            <p>Día elegido: {formatoDia.format(comoFecha(seleccion))}</p></div>
          <div><button type="button" aria-label="Semana anterior" disabled={semana <= fechaMinima} onClick={() => elegir(sumarDias(seleccion, -7))}>‹</button>
            <button type="button" aria-label="Semana siguiente" disabled={sumarDias(semana, 7) > hoy}
              onClick={() => elegir(sumarDias(seleccion, 7) > hoy ? hoy : sumarDias(seleccion, 7))}>›</button></div>
        </div>
        {estado.error && <div role="alert" className="notice-error">{estado.error}{' '}
          <button type="button" className="button button-secondary button-small" onClick={() => setRevisionSemana((valor) => valor + 1)}>Reintentar afluencia</button></div>}
        {!resumen && !estado.error && <p role="status">Cargando afluencia…</p>}
        {resumen && <>
          <div className="dashboard-afluencia-tabla-contenedor">
            <table className="dashboard-afluencia-tabla">
              <caption className="dashboard-solo-lector">Comensales registrados por fecha y franja</caption>
              <thead><tr><th scope="col">Turno</th>{resumen.dias.map((dia, indice) => <th scope="col" key={dia}>
                <span>{diasCortos[indice]}</span><button type="button" disabled={dia > hoy} aria-pressed={dia === seleccion}
                  aria-label={`Elegir ${formatoDia.format(comoFecha(dia))}`} onClick={() => elegir(dia)}>{dia.slice(-2)}</button></th>)}<th scope="col">Total</th></tr></thead>
              <tbody>{franjas.map((franja) => {
                const valores = resumen.dias.map((dia) => resumen.registros.get(`${dia}|${franja.id}`) ?? null);
                const total = valores.some((valor) => valor !== null) ? valores.reduce((suma, valor) => suma + (valor ?? 0), 0) : null;
                return <tr key={franja.id}><th scope="row">{franja.nombre}</th>{valores.map((valor, indice) =>
                  <td key={resumen.dias[indice]}><span className={`dashboard-afluencia-celda ${claseValor(valor)}`}
                    aria-label={`${franja.nombre}, ${fecha(resumen.dias[indice])}: ${valor === null ? 'sin datos' : `${valor} comensales`}`}>{valor === null ? '—' : numero(valor, 0)}</span></td>)}
                  <td>{numero(total, 0)}</td></tr>;
              })}</tbody>
              <tfoot><tr><th scope="row">Total del día</th>{resumen.totales.map((total, indice) => <td key={resumen.dias[indice]}>{numero(total, 0)}</td>)}
                <td>{numero(resumen.total, 0)}</td></tr></tfoot>
            </table>
          </div>
          <div className="dashboard-afluencia-leyenda">{[['sin-datos', 'Sin datos'], ['cero', '0 comensales'], ['bajo', '1–3 comensales'], ['medio', '4–7 comensales'], ['alto', '8 o más comensales']].map(([clase, texto]) =>
            <span key={clase}><i className={clase} />{texto}</span>)}</div>
          <p>Consulta los datos de los comensales que asistieron al restaurante durante la semana seleccionada.</p>
          <GraficaPorFranja franjas={franjas} registros={resumen.registros} dia={seleccion} />
        </>}
      </div>
    </div>
  </section>;
}
