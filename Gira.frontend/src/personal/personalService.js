import { api } from '../security/authService.js';

// Llamadas a /api/cargos (solo lista: los cargos son fijos), /api/empleados, ausencias y lo propio del empleado (/api/mi). Usa la instancia de security,
// que adjunta el token de sesión del personal.
export const personalService = {
  async listarCargos() {
    const response = await api.get('/api/cargos');
    return response.data;
  },

  // Agrega un cargo además de los sembrados (Administrador). Responde 409 si el nombre ya existe.
  async crearCargo(datos) {
    const response = await api.post('/api/cargos', datos);
    return response.data;
  },

  async listarEmpleados({ soloActivos = false } = {}) {
    const response = await api.get('/api/empleados', { params: { soloActivos } });
    return response.data;
  },

  // Cuántos hay y cuántos faltan por contratar en cada puesto (cargo, zona y turno).
  async listarFaltantes() {
    const response = await api.get('/api/empleados/faltantes');
    return response.data;
  },

  // Contratar: devuelve { empleado, passwordTemporal }; la contraseña solo viene en esta respuesta.
  async crearEmpleado(datos) {
    const response = await api.post('/api/empleados', datos);
    return response.data;
  },

  async actualizarEmpleado(id, datos) {
    const response = await api.put(`/api/empleados/${id}`, datos);
    return response.data;
  },

  async cambiarEstadoEmpleado(id, activo) {
    const response = await api.patch(`/api/empleados/${id}/estado`, { activo });
    return response.data;
  },

  // Ausencias (GI-305, GI-367). Los enums viajan como números: ver personalFormato.js.
  async listarAusencias({ empleadoId } = {}) {
    const response = await api.get('/api/ausencias', { params: { empleadoId: empleadoId || undefined } });
    return response.data;
  },

  async crearAusencia(datos) {
    const response = await api.post('/api/ausencias', datos);
    return response.data;
  },

  async resolverAusencia(id, estado) {
    const response = await api.patch(`/api/ausencias/${id}/estado`, { estado });
    return response.data;
  },

  // Horario fijo del empleado que inició sesión (v1.7). El API toma el empleado del usuario.
  async obtenerMiHorario() {
    const response = await api.get('/api/mi/horario');
    return response.data;
  },

  // Estado en vivo del equipo: empleados activos y si están trabajando (solo Administrador).
  async listarEquipoEnVivo() {
    const response = await api.get('/api/personal/marcaciones/equipo');
    return response.data;
  },

  // Calendario del empleado que inició sesión entre dos fechas (YYYY-MM-DD, máximo 62 días) (v1.7).
  async obtenerMiCalendario({ desde, hasta }) {
    const response = await api.get('/api/mi/calendario', { params: { desde, hasta } });
    return response.data;
  },

  // Ausencias propias del empleado que inició sesión (GI-367). El API toma el empleado del usuario.
  async listarMisAusencias() {
    const response = await api.get('/api/mi/ausencias');
    return response.data;
  },

  async solicitarMiAusencia(datos) {
    const response = await api.post('/api/mi/ausencias', datos);
    return response.data;
  },

};
