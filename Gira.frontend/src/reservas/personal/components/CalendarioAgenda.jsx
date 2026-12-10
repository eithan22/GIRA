import { useEffect, useState } from 'react';
import { esFechaIso, hoyEnSantoDomingo } from '../reservasPersonalFormato.js';

const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const NOMBRES_DIA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function aIso(anio, mes, dia) {
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function mesDe(fechaIso) {
  const [anio, mes] = fechaIso.split('-').map(Number);
  return { anio, mes: mes - 1 };
}

/**
 * Calendario mensual de la agenda: elegir un día equivale a cambiar la fecha del filtro. Solo es una forma
 * más cómoda de elegir la fecha; el selector de fecha y los botones de día anterior/siguiente siguen en los filtros.
 * Con una búsqueda por teléfono activa la fecha no aplica y el calendario queda deshabilitado.
 */
export default function CalendarioAgenda({ fecha, onElegir, deshabilitado = false }) {
  const hoy = hoyEnSantoDomingo();
  const [visible, setVisible] = useState(() => mesDe(esFechaIso(fecha) ? fecha : hoy));

  // Si la fecha cambia desde otro control (día anterior/siguiente, Hoy), el calendario muestra su mes.
  useEffect(() => {
    if (esFechaIso(fecha)) setVisible(mesDe(fecha));
  }, [fecha]);

  const { anio, mes } = visible;
  const primerDia = new Date(anio, mes, 1);
  const desfase = (primerDia.getDay() + 6) % 7; // semana desde el lunes
  const diasDelMes = new Date(anio, mes + 1, 0).getDate();
  const celdas = [
    ...Array.from({ length: desfase }, () => null),
    ...Array.from({ length: diasDelMes }, (_, i) => i + 1),
  ];

  function mover(delta) {
    const nuevo = new Date(anio, mes + delta, 1);
    setVisible({ anio: nuevo.getFullYear(), mes: nuevo.getMonth() });
  }

  return (
    <section className="reservas-cal" aria-label="Calendario de la agenda">
      <div className="reservas-cal-cabecera">
        <button type="button" className="reservas-cal-nav" onClick={() => mover(-1)} aria-label="Mes anterior">‹</button>
        <strong aria-live="polite">{MESES[mes][0].toUpperCase() + MESES[mes].slice(1)} {anio}</strong>
        <button type="button" className="reservas-cal-nav" onClick={() => mover(1)} aria-label="Mes siguiente">›</button>
      </div>
      <div className="reservas-cal-rejilla">
        {DIAS_SEMANA.map((letra, i) => (
          <span key={NOMBRES_DIA[i]} className="reservas-cal-dia-semana" aria-hidden="true">{letra}</span>
        ))}
        {celdas.map((dia, i) => {
          if (dia === null) return <span key={`v${i}`} />;
          const iso = aIso(anio, mes, dia);
          const elegido = iso === fecha;
          const esHoy = iso === hoy;
          const nombre = NOMBRES_DIA[(new Date(anio, mes, dia).getDay() + 6) % 7];
          return (
            <button
              key={iso}
              type="button"
              className={`reservas-cal-celda${elegido ? ' reservas-cal-celda--elegida' : ''}${esHoy ? ' reservas-cal-celda--hoy' : ''}`}
              onClick={() => onElegir(iso)}
              disabled={deshabilitado}
              aria-pressed={elegido}
              aria-label={`${nombre} ${dia} de ${MESES[mes]} de ${anio}${esHoy ? ', hoy' : ''}`}
            >{dia}</button>
          );
        })}
      </div>
      <button type="button" className="reservas-cal-hoy" onClick={() => onElegir(hoy)} disabled={deshabilitado}>Ir a hoy</button>
    </section>
  );
}
