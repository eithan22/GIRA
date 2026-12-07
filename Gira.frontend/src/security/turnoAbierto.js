import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './authService.js';
import './ponche.css';

// Regla de ponche: el personal no entra a sus pantallas hasta registrar la entrada en Mi turno.
// El Administrador queda exento. Si la consulta falla por otra causa, no se bloquea en pantalla;
// el backend sigue exigiendo el turno en cada endpoint.
const RUTA_TURNO_ACTUAL = '/api/personal/marcaciones/actual';
export const EVENTO_TURNO_ACTUALIZADO = 'gira:turno-actualizado';

/** Avisa a la sesión que cambió el turno (entrada o salida) para volver a consultarlo. */
export function avisarTurnoActualizado() {
  window.dispatchEvent(new Event(EVENTO_TURNO_ACTUALIZADO));
}

/**
 * Estado del turno del usuario: `abierto` es true/false, o null si no aplica (Administrador, sin sesión) o
 * no se pudo consultar. `bloqueado` es true cuando el personal no tiene turno abierto.
 */
export function useTurnoAbierto(user) {
  const esAdministrador = Boolean(user?.roles?.includes('Administrador'));
  const aplica = Boolean(user) && !esAdministrador;
  const [abierto, setAbierto] = useState(null);

  const cargar = useCallback(async () => {
    if (!aplica) {
      setAbierto(null);
      return;
    }
    try {
      await api.get(RUTA_TURNO_ACTUAL);
      setAbierto(true);
    } catch (fallo) {
      setAbierto(fallo.response?.status === 404 ? false : null);
    }
  }, [aplica]);

  useEffect(() => {
    cargar();
    window.addEventListener(EVENTO_TURNO_ACTUALIZADO, cargar);
    return () => window.removeEventListener(EVENTO_TURNO_ACTUALIZADO, cargar);
  }, [cargar]);

  return { abierto, bloqueado: aplica && abierto === false };
}

/** Estado del turno que comparten el menú, las pestañas y las pantallas (lo entrega AppLayout). */
export const TurnoContext = createContext({ abierto: null, bloqueado: false });

export function useTurno() {
  return useContext(TurnoContext);
}
