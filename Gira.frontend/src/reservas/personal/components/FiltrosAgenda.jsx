import { formatearHora } from '../../reservasFormato.js';
import { ESTADOS_FILTRO } from '../reservasPersonalFormato.js';
import {
  AYUDA_BUSQUEDA,
  ESTADOS_RESERVA_PERSONAL,
  ETIQUETA_BUSQUEDA,
  TEXTO_BUSQUEDA_TODAS_LAS_FECHAS,
  TEXTO_FILTRO_TODAS,
  TEXTO_FILTRO_TODOS,
  TEXTO_FRANJAS_NO_DISPONIBLES,
  TEXTO_FRANJA_INACTIVA,
} from '../reservasPersonalTextos.js';
import Aviso from '../../components/Aviso.jsx';

function etiquetaFranja(franja) {
  const horas = `${formatearHora(franja.horaInicio)}–${formatearHora(franja.horaFin)}`;
  const base = `${franja.nombre} · ${horas}`;
  return franja.activa ? base : `${base} (${TEXTO_FRANJA_INACTIVA})`;
}

/**
 * Filtros de la agenda: fecha, estado (uno), franja y el campo único «Código o teléfono» (GI-401). Con 8 dígitos
 * busca el código y con un teléfono válido (10 dígitos) busca por teléfono, solos 300 ms después de la última
 * tecla; Enter o «Buscar» buscan de inmediato. Los demás filtros se aplican al cambiar. El campo no lleva `name` y
 * usa autoComplete="off": lo escrito vive solo en el estado de la página (ni storage, ni URL, ni consola).
 * `campoBusquedaRef` deja a la página devolver el foco al campo (por ejemplo, al volver a la agenda).
 */
export default function FiltrosAgenda({ agenda, campoBusquedaRef, extra = null }) {
  const {
    aplicados, busqueda, clasificacion, franjas, franjasFallaron,
    cambiarEstado, cambiarFranja, escribirBusqueda, buscarAhora, limpiar,
  } = agenda;
  const porTelefono = aplicados.telefono !== '';
  const invalida = clasificacion.tipo === 'invalida';
  // La pista «sigue escribiendo» es neutra; solo lo inválido es un error.
  const hayMensaje = clasificacion.mensaje !== '';

  function alEnviar(evento) {
    evento.preventDefault();
    buscarAhora();
  }

  // Solo el campo de búsqueda y «Buscar» pertenecen al <form> (por el atributo `form`): pulsar Enter en un selector
  // no dispara la búsqueda. El resto de filtros se aplica al cambiar. La fecha se elige en el calendario lateral.
  return (
    <div className="reservas-agenda-filtros">
      <form id="agenda-form-busqueda" onSubmit={alEnviar} noValidate />
      <div className="reservas-agenda-filtros-fila">
        <div className="reservas-agenda-busqueda">
          <label className="reservas-solo-lectores" htmlFor="agenda-busqueda">{ETIQUETA_BUSQUEDA}</label>
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input
            id="agenda-busqueda"
            ref={campoBusquedaRef}
            form="agenda-form-busqueda"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            className="reservas-input"
            placeholder="Código o teléfono"
            maxLength={20}
            value={busqueda}
            onChange={(evento) => escribirBusqueda(evento.target.value)}
            aria-invalid={invalida ? 'true' : undefined}
            aria-describedby={hayMensaje ? 'agenda-busqueda-ayuda agenda-busqueda-mensaje' : 'agenda-busqueda-ayuda'}
          />
        </div>
        <label className="reservas-solo-lectores" htmlFor="agenda-franja">Franja</label>
        <select
          id="agenda-franja"
          className="reservas-input reservas-agenda-franja"
          value={aplicados.franjaId}
          onChange={(evento) => cambiarFranja(evento.target.value)}
          disabled={franjasFallaron}
        >
          <option value="">{TEXTO_FILTRO_TODAS}</option>
          {franjas.map((franja) => (
            <option key={franja.id} value={franja.id}>{etiquetaFranja(franja)}</option>
          ))}
        </select>
        <button
          type="submit"
          form="agenda-form-busqueda"
          className="reservas-boton reservas-boton--chico reservas-boton--primario reservas-personal-boton-auto"
        >Buscar</button>
        <button
          type="button"
          className="reservas-boton reservas-boton--chico reservas-boton--secundario reservas-personal-boton-auto"
          onClick={limpiar}
        >Limpiar</button>
        {extra}
      </div>

      <div role="group" aria-label="Filtrar por estado" className="reservas-filtro-estado reservas-filtro-estado--libre">
        <button type="button" aria-pressed={aplicados.estado === ''} onClick={() => cambiarEstado('')}>{TEXTO_FILTRO_TODOS}</button>
        {ESTADOS_FILTRO.map((estado) => (
          <button key={estado} type="button" aria-pressed={aplicados.estado === estado} onClick={() => cambiarEstado(estado)}>
            {ESTADOS_RESERVA_PERSONAL[estado].etiqueta}
          </button>
        ))}
      </div>

      <span id="agenda-busqueda-ayuda" className="reservas-agenda-ayuda">{AYUDA_BUSQUEDA}</span>
      {porTelefono && <span id="agenda-fecha-ayuda" className="reservas-agenda-ayuda">{TEXTO_BUSQUEDA_TODAS_LAS_FECHAS}</span>}
      {hayMensaje && (
        <span
          id="agenda-busqueda-mensaje"
          className={`reservas-agenda-ayuda${invalida ? ' reservas-campo-ayuda--error' : ''}`}
          role={invalida ? 'alert' : undefined}
        >
          {clasificacion.mensaje}
        </span>
      )}
      {franjasFallaron && <Aviso tipo="advertencia">{TEXTO_FRANJAS_NO_DISPONIBLES}</Aviso>}
    </div>
  );
}
