import { useEffect, useRef, useState } from 'react';
import { reservasService, esPeticionCancelada, extraerMensajeError, codigoDeError, CODIGOS_ERROR } from '../reservasService.js';
import {
  cantidadChipsPersonas,
  estadoFranjaCliente,
  franjaSigueDisponible,
  generarDiasChip,
  obtenerLimiteFechas,
  usaCampoNumericoPersonas,
  validarPersonasCliente,
  vistaFranjasPaso1,
} from '../reservasFormato.js';
import { usePoliticasReserva } from '../hooks/usePoliticasReserva.js';
import {
  AVISO_DIA_CERRADO,
  BADGE_FRANJA_DISPONIBLE,
  BADGE_FRANJA_NO_DISPONIBLE,
  ERROR_PERSONAS_FORMATO,
  ERROR_PERSONAS_MINIMO,
  ETIQUETA_PERSONAS_NUMERO,
  TEXTO_CARGANDO_DISPONIBILIDAD,
  MENSAJE_ERROR_GENERICO,
  textoAyudaPersonas,
  textoGrupoGrande,
  textoMasDePersonas,
  textoMensajeConTelefono,
  textoSinDisponibilidad,
  textoVentanaReserva,
} from '../reservasTextos.js';
import { zonaSigueDisponible } from '../zonasReserva.js';
import Aviso from './Aviso.jsx';
import SelectorZona from './SelectorZona.jsx';

// El tamaño máximo de grupo, la ventana de fechas y los textos salen de las políticas del servidor
// (usePoliticasReserva); el servidor sigue decidiendo cada reserva.
const DEMORA_DEBOUNCE_MS = 350;
const VIGENCIA_CACHE_MS = 30_000;
const DURACION_BLOQUEO_429_MS = 10_000;
// Códigos de error cuyo mensaje invita a llamar al restaurante: se les agrega el teléfono de
// contacto si está configurado. Por ahora solo CONTACTAR_RESTAURANTE (Fase 1); la Fase 4 agrega
// LIMITE_IP_DIARIO y TELEFONO_BLOQUEADO_NOSHOW a este mismo conjunto, sin tocar la lógica de abajo.
const CODIGOS_CON_TELEFONO_DE_CONTACTO = new Set([CODIGOS_ERROR.CONTACTAR_RESTAURANTE]);

/** Paso 1 del wizard de /reservar: fecha, personas y franja horaria. */
export default function PasoFecha({ valor, aviso, onCambiar, onContinuar }) {
  const { fecha, personas, franja, zonaId } = valor;
  const { politicas } = usePoliticasReserva();
  const dias = generarDiasChip(5, politicas);
  const limites = obtenerLimiteFechas(politicas);
  const campoNumerico = usaCampoNumericoPersonas(politicas);
  const [personasTexto, setPersonasTexto] = useState(String(personas));
  const validacionPersonas = validarPersonasCliente(personasTexto, politicas.maxPersonas);

  const [franjas, setFranjas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [bloqueadoHasta, setBloqueadoHasta] = useState(0);

  const cacheRef = useRef(new Map());
  const abortRef = useRef(null);
  const debounceRef = useRef(null);
  const bloqueoTimerRef = useRef(null);
  const peticionIdRef = useRef(0);

  useEffect(() => {
    // Se marca "cargando" de inmediato, antes de que corra el debounce: así
    // Continuar queda bloqueado desde el instante en que cambia fecha/personas,
    // no solo cuando arranca la petición 350ms después. Si ya está bloqueado
    // por un 429, no hay nada que cargar: se apaga el spinner.
    if (Date.now() < bloqueadoHasta) {
      setCargando(false);
    } else {
      setCargando(true);
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      if (Date.now() < bloqueadoHasta) return;
      consultar();
    }, DEMORA_DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha, personas, bloqueadoHasta]);

  useEffect(() => () => {
    if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
  }, []);

  // Si las políticas llegan con un grupo máximo menor que las personas elegidas, se baja al máximo.
  useEffect(() => {
    if (personas > politicas.maxPersonas) onCambiar({ personas: politicas.maxPersonas });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personas, politicas.maxPersonas]);

  // El campo numérico sigue a las personas cuando cambian por otro lado (por ejemplo, el ajuste de arriba).
  useEffect(() => {
    setPersonasTexto(String(personas));
  }, [personas]);

  function cambiarPersonasTexto(texto) {
    setPersonasTexto(texto);
    const validacion = validarPersonasCliente(texto, politicas.maxPersonas);
    if (validacion.valido) onCambiar({ personas: validacion.valor });
  }

  async function consultar() {
    const clave = `${fecha}|${personas}`;
    const cacheada = cacheRef.current.get(clave);
    if (cacheada && Date.now() - cacheada.momento < VIGENCIA_CACHE_MS) {
      aplicarFranjas(cacheada.franjas);
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const controlador = new AbortController();
    abortRef.current = controlador;

    // El abort() de arriba normalmente evita que una petición vieja resuelva
    // con éxito, pero si su respuesta ya había llegado en el mismo instante,
    // abortar no la revierte. El id de petición cubre esa ventana: si para
    // cuando la promesa resuelve ya hay una petición más nueva en curso, el
    // resultado se descarta aunque no haya sido técnicamente "cancelado".
    const idPeticion = ++peticionIdRef.current;

    setCargando(true);
    setError(null);

    try {
      const resultado = await reservasService.consultarDisponibilidad(
        { fecha, personas },
        { signal: controlador.signal },
      );
      if (idPeticion !== peticionIdRef.current) return;
      cacheRef.current.set(clave, { franjas: resultado, momento: Date.now() });
      aplicarFranjas(resultado);
    } catch (err) {
      if (esPeticionCancelada(err) || idPeticion !== peticionIdRef.current) return;
      setCargando(false);
      setFranjas([]);

      if (err.response?.status === 429) {
        setError({ tipo: '429', mensaje: extraerMensajeError(err, MENSAJE_ERROR_GENERICO) });
        setBloqueadoHasta(Date.now() + DURACION_BLOQUEO_429_MS);
        if (bloqueoTimerRef.current) clearTimeout(bloqueoTimerRef.current);
        bloqueoTimerRef.current = setTimeout(() => setBloqueadoHasta(0), DURACION_BLOQUEO_429_MS);
        return;
      }

      let mensaje = extraerMensajeError(err, MENSAJE_ERROR_GENERICO);
      if (CODIGOS_CON_TELEFONO_DE_CONTACTO.has(codigoDeError(err))) {
        // Solo se agrega el número si el restaurante lo configuró; si no, el mensaje del servidor va tal cual.
        mensaje = textoMensajeConTelefono(mensaje, politicas);
      }
      setError({ tipo: 'otro', mensaje });
    }
  }

  function aplicarFranjas(lista) {
    setFranjas(lista);
    setCargando(false);
    // La franja elegida debe seguir existiendo y poder elegirse en la lista nueva.
    if (franja && !franjaSigueDisponible(franja, lista)) {
      onCambiar({ franja: null, zonaId: null });
      return;
    }
    // Sigue disponible: se toma la versión nueva (sus zonas con mesa libre pudieron cambiar) y, si la zona
    // elegida ya no se ofrece en ella, se vuelve a "sin preferencia".
    const nueva = franja && lista.find((f) => f.id === franja.id);
    if (nueva) {
      onCambiar({ franja: nueva, ...(zonaSigueDisponible(zonaId, nueva) ? {} : { zonaId: null }) });
    }
  }

  // Con el día cerrado se muestra SOLO el aviso: la grilla con las franjas marcadas «No disponible» repetía
  // el mismo motivo cuatro veces y se contradecía con el aviso.
  const vista = vistaFranjasPaso1({ cargando, hayError: Boolean(error), franjas });
  // Con el campo numérico, un valor inválido no cambia `personas`: se bloquea Continuar para no avanzar con el anterior.
  const personasValidas = !campoNumerico || validacionPersonas.valido;

  const maximoStepper = cantidadChipsPersonas(politicas);

  return (
    <section>
      <div className="mrd-seccion">
        <div className="mrd-seccion-cabecera">
          <h2 id="reservas-h-dia" className="mrd-seccion-titulo">01 · Día</h2>
          <label className="mrd-otra-fecha" htmlFor="reservas-otra-fecha">
            Otra fecha
            <input
              id="reservas-otra-fecha"
              type="date"
              value={fecha}
              min={limites.min}
              max={limites.max}
              onChange={(evento) => {
                // El selector nativo dispara onChange con "" al borrar la fecha
                // (por ejemplo, con la tecla Supr sobre el input): se ignora en
                // vez de dejar fecha="" en el estado, que rompería generarDiasChip
                // y el min/max del propio input.
                if (!evento.target.value) return;
                onCambiar({ fecha: evento.target.value });
              }}
            />
          </label>
        </div>
        <div className="mrd-dias" role="group" aria-labelledby="reservas-h-dia">
          {dias.map((d) => (
            <button
              key={d.iso}
              type="button"
              aria-pressed={d.iso === fecha}
              className="mrd-opcion mrd-dia"
              onClick={() => onCambiar({ fecha: d.iso })}
            >
              <span className="mrd-dia-dow">{d.dow}</span>
              <span className="mrd-dia-num">{d.num}</span>
              <span className="mrd-dia-mes">{d.mes}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mrd-seccion">
        <h2 id="reservas-h-pers" className="mrd-seccion-titulo">02 · Personas</h2>
        {campoNumerico ? (
          <div className="mrd-personas-campo">
            <label className="mrd-etiqueta" htmlFor="reservas-personas-numero">{ETIQUETA_PERSONAS_NUMERO}</label>
            <input
              id="reservas-personas-numero"
              type="number"
              inputMode="numeric"
              min={1}
              max={politicas.maxPersonas}
              step={1}
              autoComplete="off"
              className="mrd-subrayado"
              value={personasTexto}
              onChange={(evento) => cambiarPersonasTexto(evento.target.value)}
              aria-invalid={validacionPersonas.valido ? undefined : 'true'}
              aria-describedby="reservas-personas-ayuda"
            />
            <span
              id="reservas-personas-ayuda"
              role={validacionPersonas.valido ? undefined : 'alert'}
              className={`mrd-ayuda${validacionPersonas.valido ? '' : ' mrd-ayuda--error'}`}
            >
              {validacionPersonas.error === 'maximo' && textoGrupoGrande(politicas)}
              {validacionPersonas.error === 'minimo' && ERROR_PERSONAS_MINIMO}
              {validacionPersonas.error === 'formato' && ERROR_PERSONAS_FORMATO}
              {validacionPersonas.valido && textoAyudaPersonas(politicas)}
            </span>
          </div>
        ) : (
          <div className="mrd-personas" role="group" aria-labelledby="reservas-h-pers">
            <button
              type="button"
              className="mrd-personas-boton"
              aria-label="Una persona menos"
              disabled={personas <= 1}
              onClick={() => onCambiar({ personas: Math.max(1, personas - 1) })}
            >−</button>
            <output aria-live="polite" className="mrd-personas-numero">
              {personas}
              <span className="sr-only"> {personas === 1 ? 'persona' : 'personas'}</span>
            </output>
            <button
              type="button"
              className="mrd-personas-boton"
              aria-label="Una persona más"
              disabled={personas >= maximoStepper}
              onClick={() => onCambiar({ personas: Math.min(maximoStepper, personas + 1) })}
            >+</button>
          </div>
        )}
        <p className="mrd-nota">
          {textoVentanaReserva(politicas)}
          {!campoNumerico && ` ${textoMasDePersonas(politicas)}`}
        </p>
      </div>

      <div className="mrd-seccion">
        <h2 id="reservas-h-franja" className="mrd-seccion-titulo">03 · Franja</h2>

        {vista === 'cargando' && (
          <div className="mrd-cargando" role="status" aria-live="polite">{TEXTO_CARGANDO_DISPONIBILIDAD}…</div>
        )}

        {vista === 'error' && (
          <Aviso tipo={error.tipo === '429' ? 'advertencia' : 'error'} rol={error.tipo === '429' ? 'alert' : undefined}>
            {error.mensaje}
          </Aviso>
        )}

        {vista === 'diaCerrado' && <Aviso tipo="neutro">{AVISO_DIA_CERRADO}</Aviso>}

        {vista !== 'diaCerrado' && aviso && <Aviso tipo="advertencia" rol="alert">{aviso}</Aviso>}

        {vista === 'sinResultados' && <Aviso tipo="neutro">{textoSinDisponibilidad(politicas)}</Aviso>}

        {vista === 'franjas' && (
          <div className="mrd-franjas" role="group" aria-labelledby="reservas-h-franja">
            {franjas.map((f) => {
              const { seleccionable, motivo } = estadoFranjaCliente(f);
              const activa = seleccionable && franja?.id === f.id;
              const idMotivo = `reservas-franja-motivo-${f.id}`;
              // No seleccionable: aria-disabled (no disabled) para que siga en el orden de tabulación y el lector
              // pueda leer el motivo; el clic se ignora.
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={activa}
                  aria-disabled={seleccionable ? undefined : 'true'}
                  aria-describedby={seleccionable ? undefined : idMotivo}
                  className="mrd-opcion mrd-franja"
                  onClick={() => {
                    // Al cambiar de franja la zona elegida se conserva solo si también tiene mesa libre en la nueva.
                    if (seleccionable) onCambiar({ franja: f, zonaId: zonaSigueDisponible(zonaId, f) ? zonaId : null });
                  }}
                >
                  <span className="mrd-franja-texto">
                    <strong className="mrd-franja-nombre">{f.nombre}</strong>
                    <span className="mrd-franja-badge">{seleccionable ? BADGE_FRANJA_DISPONIBLE : BADGE_FRANJA_NO_DISPONIBLE}</span>
                    {!seleccionable && <span id={idMotivo} className="mrd-franja-badge">{motivo}</span>}
                  </span>
                  <span className="mrd-franja-horario">{f.horaInicio.slice(0, 5)} – {f.horaFin.slice(0, 5)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {vista === 'franjas' && franja && (
        <SelectorZona franja={franja} zonaId={zonaId} onElegir={(id) => onCambiar({ zonaId: id })} />
      )}

      <div className="mrd-acciones">
        <button
          type="button"
          className="mrd-boton"
          disabled={cargando || !franja || !personasValidas}
          onClick={onContinuar}
        >
          Continuar
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
        <span className="mrd-contador">Paso 1 de 2</span>
      </div>
    </section>
  );
}
