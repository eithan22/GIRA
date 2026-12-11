import { api } from '../security/authService.js';

// Mi atención (/api/atencion): mesas y platos, registro de platos por mesa, confirmación de la entrega e historial.
// Usa la instancia de security, que adjunta el token de sesión.
export const atencionService = {
  async listarMesas() {
    return (await api.get('/api/atencion/mesas')).data;
  },

  async listarPlatos() {
    return (await api.get('/api/atencion/platos')).data;
  },

  // Uno o varios platos a la mesa; quedan pendientes hasta confirmar la entrega.
  async registrar(registro) {
    return (await api.post('/api/atencion/pedidos', registro)).data;
  },

  async pendientes(mesaId) {
    const params = mesaId ? { mesaId } : {};
    return (await api.get('/api/atencion/pedidos/pendientes', { params })).data;
  },

  async servir(pedidoId) {
    return (await api.post(`/api/atencion/pedidos/${pedidoId}/servir`)).data;
  },

  async servirTodos(mesaId) {
    return (await api.post(`/api/atencion/mesas/${mesaId}/servir-todos`)).data;
  },

  async anular(pedidoId) {
    return (await api.post(`/api/atencion/pedidos/${pedidoId}/anular`)).data;
  },

  async historial(filtros = {}) {
    return (await api.get('/api/atencion/historial', { params: filtros })).data;
  },

  // Cocina (/api/cocina): platos de hoy que aún no están listos, de todos los meseros.
  async listarCocina() {
    return (await api.get('/api/cocina/platos')).data;
  },

  // Cocina marca el plato como listo; sale de su pantalla y avisa al mesero que lo registró.
  async marcarListo(pedidoId) {
    return (await api.post(`/api/cocina/pedidos/${pedidoId}/listo`)).data;
  },

  // Cocina cancela un plato que todavía no está listo; queda en el historial con quién lo canceló.
  async cancelarCocina(pedidoId) {
    return (await api.post(`/api/cocina/pedidos/${pedidoId}/cancelar`)).data;
  },
};
