import { useEffect, useRef, useState } from 'react';
import Aviso from '../../components/Aviso.jsx';
import {
  MAXIMO_DIGITOS_TELEFONO,
  MAXIMO_NOMBRE_CLIENTE,
  limpiarNombreCliente,
  limpiarTelefonoCliente,
  validarNombreCliente,
  validarTelefonoCliente,
} from '../../camposCliente.js';
import { AYUDA_TELEFONO_FORMATO, textoAyudaPersonas } from '../../reservasTextos.js';
import { codigoDeError, CODIGOS_ERROR } from '../../reservasErrores.js';
import { zonaSigueDisponible } from '../../zonasReserva.js';
import SelectorZona from '../../components/SelectorZona.jsx';
import { useAhora } from '../hooks/useAhora.js';
import { useDisponibilidadCrear } from '../hooks/useDisponibilidadCrear.js';
import { useParametrosOperativos } from '../hooks/useParametrosOperativos.js';
import {
  PERSONAS_POR_DEFECTO,
  esBorradorCrear,
  fechaEnRango,
  franjasConEstado,
  hoyEnSantoDomingo,
  rangoFechasReserva,
  soloDigitos,
  sumarDias,
  validarPersonasPersonal,
} from '../reservasPersonalFormato.js';
import { mensajeDeError, reservasPersonalService } from '../reservasPersonalService.js';
import {
  AYUDA_LIMITE_VIGENTES_PERSONAL,
  AYUDA_ORIGEN_PRESENCIAL,
  AYUDA_ORIGEN_TELEFONO,
  AVISO_NOMBRE_SE_ACTUALIZA,
  mensajeFechaFueraDeRango,
  notaLimiteVigentesPersonal,
  MENSAJE_FRANJA_OBLIGATORIA,
  MENSAJE_ORIGEN_OBLIGATORIO,
  TEXTO_CANCELAR_FORMULARIO,
  TEXTO_CREANDO,
  TEXTO_CREAR_RESERVA,
  TEXTO_MESA_AUTOMATICA_CREAR,
  TEXTO_NUEVA_RESERVA,
  TEXTO_ORIGEN_LEYENDA,
  TEXTO_ORIGEN_PRESENCIAL,
  TEXTO_ORIGEN_TELEFONO,
  TITULO_RESERVA_CREADA,
} from '../reservasPersonalTextos.js';
import BuscadorCliente from './BuscadorCliente.jsx';
import ConfirmarDescartar from './ConfirmarDescartar.jsx';
import PanelPersonal from './PanelPersonal.jsx';
import ReservaCreada from './ReservaCreada.jsx';
import SelectorFranjas from './SelectorFranjas.jsx';

function formularioInicial(hoy, origen = '') {
  return { origen, nombre: '', telefono: '', fecha: hoy, personas: PERSONAS_POR_DEFECTO, franjaId: '', zonaId: null };
}

/**
 * Panel «Nueva reserva» del personal (origen Teléfono o Presencial). Todo lo escrito vive aquí, en
 * memoria: el teléfono nunca va a la URL, al storage ni a la consola, y solo sale en el cuerpo del
 * POST. La mesa no se elige (la asigna el servidor). Un solo botón envía; `envioEnCursoRef` y el
 * botón deshabilitado evitan el doble envío. Cerrar con borrador pide confirmación.
 * Nombre y teléfono usan el módulo compartido con el flujo público (../../camposCliente.js): la misma
 * limpieza, el mismo texto de ayuda y los mismos mensajes. El tope de personas y el límite de reservas
 * vigentes por teléfono salen de los parámetros configurados y se avisan antes de enviar; el servidor
 * sigue decidiendo, y su 409 por el límite se muestra tal cual con la indicación de buscar en la agenda.
 * La zona preferida (opcional) usa el mismo componente y la misma regla que /reservar (../../components/
 * SelectorZona.jsx y ../../zonasReserva.js): solo aparece con 2 o más zonas con mesa libre en la franja
 * elegida, se desmarca si la franja cambia o la zona se llena, y su 409 (ZONA_SIN_MESAS) se trata igual
 * que en el flujo público.
 */
export default function PanelNuevaReserva({
  franjas, franjasFallaron, origenRef, fallbackFocoRef, onCerrar, onCreada, onVerEnAgenda,
}) {
  const [hoy] = useState(() => hoyEnSantoDomingo());
  // Solo para el aviso «solo para el personal» (GI-403): el servidor decide; esto se refresca cada minuto.
  const { hoy: hoyAhora, hora } = useAhora();
  const [formulario, setFormulario] = useState(() => formularioInicial(hoy));
  const [cliente, setCliente] = useState(null);
  const [intentado, setIntentado] = useState(false);
  // { mensaje, limiteVigentes }: el mensaje del servidor tal cual y, si el 409 es por el límite de reservas
  // vigentes del teléfono, la indicación de buscarlo en la agenda.
  const [aviso, setAviso] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [creada, setCreada] = useState(null); // { reserva, origen }
  const [mesa, setMesa] = useState({ estado: 'cargando', datos: null });
  const [descartando, setDescartando] = useState(false);

  const envioEnCursoRef = useRef(false);
  const montadoRef = useRef(true);
  const origenInputRef = useRef(null);
  const nombreRef = useRef(null);
  const telefonoRef = useRef(null);
  const fechaRef = useRef(null);
  const personasRef = useRef(null);
  const franjaRef = useRef(null);

  useEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  const disponibilidad = useDisponibilidadCrear({ fecha: formulario.fecha, personas: formulario.personas, hoy });
  const franjasEstado = franjasConEstado(franjas, disponibilidad.disponibles);
  const franjaElegida = franjasEstado.find((franja) => franja.id === formulario.franjaId);
  // Mismos parámetros configurados que usa el flujo público, por el endpoint del personal.
  const { antelacionMaximaDias, maxPersonas, maxReservasVigentesPorTelefono } = useParametrosOperativos();
  const { min, max } = rangoFechasReserva(hoy, antelacionMaximaDias);

  // Si la franja elegida deja de tener disponibilidad al cambiar fecha o personas, se desmarca (y con ella
  // la zona). Si la franja sigue siendo válida pero la zona elegida ya no tiene mesa libre en ella (la
  // zona se llenó, o cambió la franja a mano), solo se desmarca la zona: zonaSigueDisponible es la misma
  // regla del selector de zona del flujo público (../../zonasReserva.js).
  useEffect(() => {
    if (!formulario.franjaId || disponibilidad.estado !== 'listo') return;
    const elegida = franjasEstado.find((franja) => franja.id === formulario.franjaId);
    if (!elegida || elegida.disponible === false) {
      setFormulario((actual) => ({ ...actual, franjaId: '', zonaId: null }));
      return;
    }
    if (!zonaSigueDisponible(formulario.zonaId, elegida)) {
      setFormulario((actual) => ({ ...actual, zonaId: null }));
    }
  });

  function cambiar(campo, valor) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }));
  }

  const validacionNombre = validarNombreCliente(formulario.nombre);
  const validacionTelefono = validarTelefonoCliente(formulario.telefono);
  const validacionPersonas = validarPersonasPersonal(formulario.personas, maxPersonas);
  const fechaValida = fechaEnRango(formulario.fecha, hoy, antelacionMaximaDias);
  const franjaValida = formulario.franjaId !== '';

  const errores = {
    origen: formulario.origen ? '' : MENSAJE_ORIGEN_OBLIGATORIO,
    nombre: validacionNombre.valido ? '' : validacionNombre.mensaje,
    telefono: validacionTelefono.valido ? '' : validacionTelefono.mensaje,
    fecha: fechaValida ? '' : mensajeFechaFueraDeRango(antelacionMaximaDias),
    personas: validacionPersonas.valido ? '' : validacionPersonas.mensaje,
    franja: franjaValida ? '' : MENSAJE_FRANJA_OBLIGATORIA,
  };
  const mostrar = (campo) => (intentado ? errores[campo] : '');

  const nombreCambiado = cliente && soloDigitos(formulario.telefono) === cliente.telefono
    && formulario.nombre.trim() !== cliente.nombre;

  const borrador = esBorradorCrear(formulario, hoy, cliente);

  function usarCliente(elegido) {
    setCliente(elegido);
    // El campo guarda solo dígitos (misma limpieza que el flujo público), así que el teléfono del cliente
    // entra sin formato; `formatearTelefono` se sigue usando para MOSTRARLO en la lista del buscador.
    setFormulario((actual) => ({
      ...actual, nombre: elegido.nombre, telefono: limpiarTelefonoCliente(elegido.telefono),
    }));
    nombreRef.current?.focus();
  }

  function enfocarPrimerInvalido() {
    const orden = [
      ['origen', origenInputRef], ['nombre', nombreRef], ['telefono', telefonoRef],
      ['fecha', fechaRef], ['personas', personasRef], ['franja', franjaRef],
    ];
    const primero = orden.find(([campo]) => errores[campo]);
    primero?.[1].current?.focus();
    return Boolean(primero);
  }

  async function cargarMesa(reserva, franjaId) {
    try {
      const pagina = await reservasPersonalService.listarReservas({
        fecha: reserva.fecha, franjaId, page: 1, pageSize: 100,
      });
      const fila = (pagina?.items ?? []).find((item) => item.codigo === reserva.codigo);
      if (montadoRef.current) setMesa(fila ? { estado: 'listo', datos: fila } : { estado: 'sin', datos: null });
    } catch {
      if (montadoRef.current) setMesa({ estado: 'sin', datos: null });
    }
  }

  async function enviar(evento) {
    evento.preventDefault();
    if (envioEnCursoRef.current) return;
    setIntentado(true);
    setAviso(null);
    if (enfocarPrimerInvalido()) return;

    envioEnCursoRef.current = true;
    setEnviando(true);
    try {
      const reserva = await reservasPersonalService.crearReserva({
        nombre: formulario.nombre,
        telefono: formulario.telefono,
        fecha: formulario.fecha,
        franjaHorariaId: formulario.franjaId,
        personas: formulario.personas,
        origen: formulario.origen,
        zonaId: formulario.zonaId,
      });
      setMesa({ estado: 'cargando', datos: null });
      setCreada({ reserva, origen: formulario.origen });
      onCreada();
      cargarMesa(reserva, formulario.franjaId);
    } catch (fallo) {
      // Se decide por el código estable, no por el texto: con un máximo de 1 o 3 el mensaje del servidor no
      // dice lo mismo. El mensaje del servidor se muestra tal cual y solo se le suma qué hacer desde la agenda.
      // La zona elegida se llenó mientras se completaba el formulario (ZONA_SIN_MESAS, igual que en /reservar):
      // se limpia para que se pueda elegir otra o "sin preferencia", sin perder el resto de lo escrito.
      if (codigoDeError(fallo) === CODIGOS_ERROR.ZONA_SIN_MESAS) {
        setFormulario((actual) => ({ ...actual, zonaId: null }));
      }
      setAviso({
        mensaje: mensajeDeError(fallo),
        limiteVigentes: codigoDeError(fallo) === CODIGOS_ERROR.LIMITE_VIGENTES,
      });
    } finally {
      envioEnCursoRef.current = false;
      setEnviando(false);
    }
  }

  function crearOtra() {
    setCreada(null);
    setCliente(null);
    setIntentado(false);
    setAviso(null);
    setFormulario(formularioInicial(hoy, formulario.origen));
  }

  function intentarCerrar() {
    if (descartando) {
      setDescartando(false);
      return;
    }
    if (!creada && borrador) setDescartando(true);
    else onCerrar();
  }

  const titulo = creada ? TITULO_RESERVA_CREADA : TEXTO_NUEVA_RESERVA;

  return (
    <PanelPersonal
      titulo={titulo}
      tituloId="panel-nueva-titulo"
      eyebrow="RESERVAS"
      onCerrar={intentarCerrar}
      bloqueado={enviando}
      origenRef={origenRef}
      fallbackFocoRef={fallbackFocoRef}
    >
      {descartando && <ConfirmarDescartar onSeguir={() => setDescartando(false)} onDescartar={onCerrar} />}

      {creada ? (
        <ReservaCreada
          reserva={creada.reserva}
          origen={creada.origen}
          mesa={mesa}
          onVerEnAgenda={() => onVerEnAgenda(creada.reserva.fecha, creada.reserva.codigo)}
          onCrearOtra={crearOtra}
        />
      ) : (
        <form className="reservas-personal-formulario" onSubmit={enviar} noValidate>
          <fieldset className="reservas-personal-grupo" aria-describedby={mostrar('origen') ? 'origen-error' : undefined}>
            <legend className="reservas-campo-etiqueta">{TEXTO_ORIGEN_LEYENDA} *</legend>
            <div className="reservas-personal-opciones reservas-personal-opciones--fila">
              {[
                ['Telefono', TEXTO_ORIGEN_TELEFONO, AYUDA_ORIGEN_TELEFONO],
                ['Presencial', TEXTO_ORIGEN_PRESENCIAL, AYUDA_ORIGEN_PRESENCIAL],
              ].map(([valor, etiqueta, ayuda], indice) => (
                <label key={valor} className="reservas-personal-opcion">
                  <input
                    type="radio"
                    name="origen-nueva-reserva"
                    value={valor}
                    ref={indice === 0 ? origenInputRef : undefined}
                    checked={formulario.origen === valor}
                    onChange={() => cambiar('origen', valor)}
                  />
                  <span>
                    <strong>{etiqueta}</strong>
                    <small>{ayuda}</small>
                  </span>
                </label>
              ))}
            </div>
            {mostrar('origen') && (
              <span id="origen-error" className="reservas-campo-ayuda reservas-campo-ayuda--error" role="alert">{errores.origen}</span>
            )}
          </fieldset>

          <BuscadorCliente onUsar={usarCliente} deshabilitado={enviando} />

          <div className="reservas-campo">
            <label className="reservas-campo-etiqueta" htmlFor="nueva-nombre">Nombre *</label>
            <input
              id="nueva-nombre"
              ref={nombreRef}
              type="text"
              autoComplete="off"
              maxLength={MAXIMO_NOMBRE_CLIENTE}
              className="reservas-input"
              value={formulario.nombre}
              onChange={(evento) => cambiar('nombre', limpiarNombreCliente(evento.target.value))}
              aria-invalid={mostrar('nombre') ? 'true' : undefined}
              aria-describedby={mostrar('nombre') ? 'nueva-nombre-error' : undefined}
            />
            {mostrar('nombre') && (
              <span id="nueva-nombre-error" className="reservas-campo-ayuda reservas-campo-ayuda--error" role="alert">{errores.nombre}</span>
            )}
            {nombreCambiado && <Aviso tipo="advertencia">{AVISO_NOMBRE_SE_ACTUALIZA}</Aviso>}
          </div>

          <div className="reservas-campo">
            <label className="reservas-campo-etiqueta" htmlFor="nueva-telefono">Teléfono *</label>
            <input
              id="nueva-telefono"
              ref={telefonoRef}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              className="reservas-input"
              placeholder="8095550199"
              maxLength={MAXIMO_DIGITOS_TELEFONO}
              value={formulario.telefono}
              onChange={(evento) => cambiar('telefono', limpiarTelefonoCliente(evento.target.value))}
              aria-invalid={mostrar('telefono') ? 'true' : undefined}
              aria-describedby={mostrar('telefono')
                ? 'nueva-telefono-ayuda nueva-telefono-error'
                : 'nueva-telefono-ayuda'}
            />
            <span id="nueva-telefono-ayuda" className="reservas-campo-ayuda">
              {AYUDA_TELEFONO_FORMATO} {notaLimiteVigentesPersonal(maxReservasVigentesPorTelefono)}
            </span>
            {mostrar('telefono') && (
              <span id="nueva-telefono-error" className="reservas-campo-ayuda reservas-campo-ayuda--error" role="alert">{errores.telefono}</span>
            )}
          </div>

          <div className="reservas-personal-fila-campos">
            <div className="reservas-campo">
              <label className="reservas-campo-etiqueta" htmlFor="nueva-fecha">Fecha *</label>
              <div className="reservas-personal-fecha">
                <button
                  type="button"
                  className="reservas-personal-icono-boton"
                  aria-label="Día anterior"
                  onClick={() => cambiar('fecha', sumarDias(formulario.fecha, -1))}
                  disabled={formulario.fecha <= min}
                >‹</button>
                <input
                  id="nueva-fecha"
                  ref={fechaRef}
                  type="date"
                  className="reservas-input"
                  min={min}
                  max={max}
                  value={formulario.fecha}
                  onChange={(evento) => cambiar('fecha', evento.target.value)}
                  aria-invalid={mostrar('fecha') ? 'true' : undefined}
                  aria-describedby={mostrar('fecha') ? 'nueva-fecha-error' : undefined}
                />
                <button
                  type="button"
                  className="reservas-personal-icono-boton"
                  aria-label="Día siguiente"
                  onClick={() => cambiar('fecha', sumarDias(formulario.fecha, 1))}
                  disabled={formulario.fecha >= max}
                >›</button>
              </div>
              {mostrar('fecha') && (
                <span id="nueva-fecha-error" className="reservas-campo-ayuda reservas-campo-ayuda--error" role="alert">{errores.fecha}</span>
              )}
            </div>

            <div className="reservas-campo">
              <label className="reservas-campo-etiqueta" htmlFor="nueva-personas">Personas *</label>
              <input
                id="nueva-personas"
                ref={personasRef}
                type="number"
                inputMode="numeric"
                min={1}
                max={maxPersonas}
                step={1}
                autoComplete="off"
                className="reservas-input"
                value={formulario.personas}
                onChange={(evento) => cambiar('personas', evento.target.value)}
                aria-invalid={mostrar('personas') ? 'true' : undefined}
                aria-describedby={mostrar('personas')
                  ? 'nueva-personas-ayuda nueva-personas-error'
                  : 'nueva-personas-ayuda'}
              />
              <span id="nueva-personas-ayuda" className="reservas-campo-ayuda">{textoAyudaPersonas({ maxPersonas })}</span>
              {mostrar('personas') && (
                <span id="nueva-personas-error" className="reservas-campo-ayuda reservas-campo-ayuda--error" role="alert">{errores.personas}</span>
              )}
            </div>
          </div>

          <SelectorFranjas
            franjas={franjasEstado}
            valor={formulario.franjaId}
            fecha={formulario.fecha}
            hoy={hoyAhora}
            hora={hora}
            onCambiar={(id) => cambiar('franjaId', id)}
            estado={franjasFallaron ? 'error' : disponibilidad.estado}
            error={franjasFallaron ? 'No pudimos cargar las franjas.' : disponibilidad.error}
            onReintentar={disponibilidad.reintentar}
            mensajeCampo={mostrar('franja')}
            legendRef={franjaRef}
          />

          {franjaElegida && (
            <SelectorZona
              franja={franjaElegida}
              zonaId={formulario.zonaId}
              onElegir={(id) => cambiar('zonaId', id)}
            />
          )}

          <p className="reservas-personal-confirmacion-texto">{TEXTO_MESA_AUTOMATICA_CREAR}</p>

          {aviso && (
            <Aviso tipo="error">
              {aviso.mensaje}{aviso.limiteVigentes ? ` ${AYUDA_LIMITE_VIGENTES_PERSONAL}` : ''}
            </Aviso>
          )}

          <div className="reservas-personal-confirmacion-botones">
            <button
              type="submit"
              className="reservas-boton reservas-boton--chico reservas-boton--primario reservas-personal-boton-auto"
              disabled={enviando}
            >{enviando ? TEXTO_CREANDO : TEXTO_CREAR_RESERVA}</button>
            <button
              type="button"
              className="reservas-boton reservas-boton--chico reservas-boton--secundario reservas-personal-boton-auto"
              onClick={intentarCerrar}
              disabled={enviando}
            >{TEXTO_CANCELAR_FORMULARIO}</button>
          </div>
        </form>
      )}
    </PanelPersonal>
  );
}
