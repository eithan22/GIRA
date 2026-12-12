import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { reservasService, extraerMensajeError } from '../reservasService.js';
import { MENSAJE_ERROR_GENERICO } from '../reservasTextos.js';
import MiReservaMarco from '../components/MiReservaMarco.jsx';
import BuscarReserva from '../components/BuscarReserva.jsx';
import DetalleReserva from '../components/DetalleReserva.jsx';
import ListaReservas from '../components/ListaReservas.jsx';

/** Ruta pública /mi-reserva: buscar por teléfono (lista) o, llegando desde la confirmación, el detalle directo por código. */
export default function MiReserva() {
  const location = useLocation();
  const navigate = useNavigate();

  // Captura síncrona en el primer render (useState perezoso, no un efecto):
  // así el formulario puede prellenarse de inmediato con el código/teléfono
  // que llegó por location.state, sin esperar a un useEffect.
  const [estadoInicial] = useState(() => location.state);
  const credencialesIniciales = estadoInicial?.codigo && estadoInicial?.telefono
    ? { codigo: estadoInicial.codigo, telefono: estadoInicial.telefono }
    : null;

  const [fase, setFase] = useState('buscar');
  const [reserva, setReserva] = useState(null);
  const [reservas, setReservas] = useState([]);
  const [telefono, setTelefono] = useState('');
  const [credenciales, setCredenciales] = useState(credencialesIniciales);
  const [buscando, setBuscando] = useState(Boolean(credencialesIniciales));
  const [errorInicial, setErrorInicial] = useState('');
  const [bloqueadoInicial, setBloqueadoInicial] = useState(false);

  const tituloRef = useRef(null);
  const primerMontajeRef = useRef(true);
  const yaLeyoEstadoRef = useRef(false);

  useEffect(() => {
    document.title = 'Mi reserva · GIRA';
  }, []);

  // Solo enfoca el h1 en cambios de fase reales, no en el primer montaje.
  useEffect(() => {
    if (primerMontajeRef.current) {
      primerMontajeRef.current = false;
      return;
    }
    tituloRef.current?.focus();
  }, [fase]);

  // location.state llega desde ReservaConfirmada ("Ver mi reserva"): sigue abriendo el detalle
  // directo por código, sin pasar por la lista. Se limpia de inmediato con replace (las credenciales
  // no deben quedar en el historial del navegador) y luego se intenta la consulta automática, con su
  // propio try/catch: si falla, la pantalla se queda en 'buscar' con el mensaje de error visible, en
  // vez de una promesa sin manejar. yaLeyoEstadoRef evita que el doble montaje de StrictMode repita
  // la consulta.
  useEffect(() => {
    if (yaLeyoEstadoRef.current) return;
    yaLeyoEstadoRef.current = true;

    if (!credencialesIniciales) return;

    navigate(location.pathname, { replace: true, state: null });

    (async () => {
      try {
        const resultado = await reservasService.consultarPorCodigo(credencialesIniciales);
        setReserva(resultado);
        setFase('detalle');
      } catch (err) {
        if (err.response?.status === 429) {
          setBloqueadoInicial(true);
        }
        setErrorInicial(extraerMensajeError(err, MENSAJE_ERROR_GENERICO));
      } finally {
        setBuscando(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function buscar({ telefono: telefonoBuscado }) {
    setBuscando(true);
    try {
      const resultado = await reservasService.consultarPorTelefono({ telefono: telefonoBuscado });
      setReservas(resultado);
      setTelefono(telefonoBuscado);
      setFase('lista');
    } finally {
      setBuscando(false);
    }
  }

  async function volverAConsultarLista() {
    const resultado = await reservasService.consultarPorTelefono({ telefono });
    setReservas(resultado);
  }

  async function volverAConsultar() {
    const resultado = await reservasService.consultarPorCodigo(credenciales);
    setReserva(resultado);
  }

  function usarOtroTelefono() {
    setReservas([]);
    setTelefono('');
    setErrorInicial('');
    setBloqueadoInicial(false);
    setFase('buscar');
  }

  function buscarOtra() {
    setReserva(null);
    setCredenciales(null);
    // BuscarReserva se remonta al volver a 'buscar': sin esto, seguiría
    // viendo errorInicial/bloqueadoInicial con el valor de la consulta
    // automática original y los volvería a aplicar como si fueran nuevos.
    setErrorInicial('');
    setBloqueadoInicial(false);
    setFase('buscar');
  }

  return (
    <MiReservaMarco>
      {fase === 'buscar' && (
        <div className="mrd-subir">
          <p className="mrd-etiqueta">Mi reserva</p>
          <h1 ref={tituloRef} tabIndex={-1} className="mrd-titulo">
            Consulta o<br /><span>cancela tu reserva.</span>
          </h1>
          <p className="mrd-intro">Escribe el teléfono con el que reservaste y te mostramos tus reservas.</p>
          <BuscarReserva
            inicial={credenciales}
            errorInicial={errorInicial}
            bloqueadoInicial={bloqueadoInicial}
            onBuscar={buscar}
            buscando={buscando}
          />
        </div>
      )}

      {fase === 'lista' && (
        <ListaReservas
          reservas={reservas}
          telefono={telefono}
          onCancelada={volverAConsultarLista}
          onUsarOtroTelefono={usarOtroTelefono}
        />
      )}

      {fase === 'detalle' && (
        <DetalleReserva
          reserva={reserva}
          credenciales={credenciales}
          onCancelada={() => setReserva((actual) => ({ ...actual, estado: 'Cancelada' }))}
          onVolverAConsultar={volverAConsultar}
          onNueva={buscarOtra}
        />
      )}
    </MiReservaMarco>
  );
}
