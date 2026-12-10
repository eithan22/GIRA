import { Fragment } from 'react';
import { formatearCodigoVisual, formatearFechaCorta, formatearHora } from '../../reservasFormato.js';
import { etiquetaOrigen, formatearTelefono } from '../reservasPersonalFormato.js';
import { ETIQUETA_NUEVA, TEXTO_RESERVA_RECIEN_CREADA } from '../reservasPersonalTextos.js';
import EstadoReservaPill from './EstadoReservaPill.jsx';

function horas(fila) {
  return `${formatearHora(fila.franjaHoraInicio)}–${formatearHora(fila.franjaHoraFin)}`;
}

function iniciales(nombre) {
  const partes = String(nombre ?? '').trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

// Agrupa las filas consecutivas por franja (y por fecha cuando la búsqueda mezcla varios días).
function gruposDe(items, mostrarFecha) {
  const grupos = [];
  for (const fila of items) {
    const clave = `${mostrarFecha ? fila.fecha : ''}|${fila.franjaNombre}|${fila.franjaHoraInicio}`;
    let grupo = grupos[grupos.length - 1];
    if (!grupo || grupo.clave !== clave) {
      grupo = {
        clave,
        nombre: mostrarFecha ? `${formatearFechaCorta(fila.fecha)} · ${fila.franjaNombre}` : fila.franjaNombre,
        horas: horas(fila),
        filas: [],
      };
      grupos.push(grupo);
    }
    grupo.filas.push(fila);
  }
  return grupos;
}

function textoResumenGrupo(filas) {
  const personas = filas.reduce((suma, fila) => suma + (fila.personasReales ?? fila.personas ?? 0), 0);
  return `${filas.length} ${filas.length === 1 ? 'reserva' : 'reservas'} · ${personas} ${personas === 1 ? 'persona' : 'personas'}`;
}

function textoPersonas(fila) {
  return fila.personasReales != null ? `${fila.personas} → ${fila.personasReales}` : String(fila.personas);
}

function descripcionPersonas(fila) {
  return fila.personasReales != null
    ? `${fila.personas} reservadas, ${fila.personasReales} llegaron`
    : `${fila.personas} personas`;
}

// Marca de la reserva recién creada: texto visible y para lectores, no solo color de fondo.
function Insignia() {
  return (
    <span className="reservas-personal-insignia">
      {ETIQUETA_NUEVA}
      <span className="reservas-solo-lectores"> — {TEXTO_RESERVA_RECIEN_CREADA}</span>
    </span>
  );
}

function BotonVer({ fila, onVer }) {
  return (
    <button
      type="button"
      className="reservas-boton reservas-boton--chico reservas-boton--secundario reservas-personal-boton-auto"
      onClick={(evento) => onVer(fila, evento.currentTarget)}
      aria-label={`Ver reserva ${formatearCodigoVisual(fila.codigo)} de ${fila.clienteNombre}`}
    >
      Ver
    </button>
  );
}

/**
 * Lista de reservas: tabla en escritorio y tablet, tarjetas en móvil (≤720 px), sin scroll
 * horizontal. En tablet las columnas Origen y Código pasan a una segunda línea de la primera
 * celda. `mostrarFecha` se activa en la búsqueda por teléfono, que mezcla varios días.
 */
export default function ListaReservas({ items, mostrarFecha, ocupada, resaltarCodigo, abiertaId, onVer }) {
  return (
    <div aria-busy={ocupada ? 'true' : 'false'} className={`reservas-personal-lista${ocupada ? ' reservas-personal-lista--ocupada' : ''}`}>
      <div className="reservas-personal-tabla-envoltura">
        <table className="reservas-personal-tabla reservas-agenda-tabla">
          <caption className="reservas-solo-lectores">Reservas</caption>
          <thead>
            <tr>
              <th scope="col"><span className="reservas-solo-lectores">Iniciales</span></th>
              <th scope="col">Cliente</th>
              <th scope="col">Mesa</th>
              <th scope="col">Personas</th>
              <th scope="col">Estado</th>
              <th scope="col">Código</th>
              <th scope="col"><span className="reservas-solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {gruposDe(items, mostrarFecha).map((grupo) => (
              <Fragment key={grupo.clave}>
                <tr className="reservas-agenda-grupo">
                  <td colSpan={7}>
                    <strong>{grupo.nombre}</strong>
                    <span className="reservas-personal-secundario">{grupo.horas}</span>
                    <span className="reservas-agenda-grupo-resumen">{textoResumenGrupo(grupo.filas)}</span>
                  </td>
                </tr>
                {grupo.filas.map((fila) => (
                  <tr
                    key={fila.id}
                    data-codigo={fila.codigo}
                    className={[fila.codigo === resaltarCodigo ? 'reservas-personal-resaltada' : '', fila.id === abiertaId ? 'reservas-agenda-fila-abierta' : ''].filter(Boolean).join(' ') || undefined}
                  >
                    <td className="reservas-agenda-iniciales"><span aria-hidden="true">{iniciales(fila.clienteNombre)}</span></td>
                    <td>
                      {fila.codigo === resaltarCodigo && <Insignia />}
                      <strong className="reservas-personal-ajustable">{fila.clienteNombre}</strong>
                      <span className="reservas-personal-secundario">{formatearTelefono(fila.clienteTelefono)} · {etiquetaOrigen(fila.origen)}</span>
                    </td>
                    <td>
                      <strong>Mesa {fila.mesaNumero}</strong>
                      <span className="reservas-personal-secundario"> · {fila.zonaNombre}</span>
                    </td>
                    <td className="reservas-agenda-personas">
                      <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /></svg>
                      <span aria-label={descripcionPersonas(fila)}>{textoPersonas(fila)}</span>
                    </td>
                    <td><EstadoReservaPill estado={fila.estado} /></td>
                    <td className="reservas-agenda-codigo">{formatearCodigoVisual(fila.codigo)}</td>
                    <td className="reservas-personal-celda-accion"><BotonVer fila={fila} onVer={onVer} /></td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="reservas-personal-tarjetas">
        {items.map((fila) => (
          <li
            key={fila.id}
            data-codigo={fila.codigo}
            className={`reservas-personal-tarjeta-reserva${fila.codigo === resaltarCodigo ? ' reservas-personal-resaltada' : ''}`}
          >
            <div className="reservas-personal-tarjeta-fila">
              <div>
                {fila.codigo === resaltarCodigo && <Insignia />}
                {mostrarFecha && <span className="reservas-personal-secundario">{formatearFechaCorta(fila.fecha)}</span>}
                <strong>{horas(fila)}</strong>
              </div>
              <EstadoReservaPill estado={fila.estado} />
            </div>
            <p className="reservas-personal-ajustable">
              <strong>{fila.clienteNombre}</strong>
              <span className="reservas-personal-secundario">{formatearTelefono(fila.clienteTelefono)}</span>
            </p>
            <p className="reservas-personal-secundario">
              Mesa {fila.mesaNumero} · {fila.zonaNombre} · <span aria-label={descripcionPersonas(fila)}>{textoPersonas(fila)} personas</span>
            </p>
            <div className="reservas-personal-tarjeta-fila">
              <span className="reservas-personal-secundario">
                {etiquetaOrigen(fila.origen)} · {formatearCodigoVisual(fila.codigo)}
              </span>
              <BotonVer fila={fila} onVer={onVer} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
