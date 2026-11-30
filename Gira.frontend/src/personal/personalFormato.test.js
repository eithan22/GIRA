import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatearHoras,
  aEnvioAusencia,
  aEnvioCargo,
  aEnvioEmpleado,
  aEnvioRequerimiento,
  etiquetaEstado,
  etiquetaEstadoAusencia,
  mensajeDeError,
  validarAusencia,
  validarCargo,
  validarEmpleado,
  validarRequerimiento,
  validarPasoEmpleado,
  soloLetras,
  soloDigitos,
  textoDescanso,
} from './personalFormato.js';


const empleadoValido = {
  nombre: 'Ana',
  apellido: 'Pérez',
  cedula: '00100000011',
  telefono: '8095550101',
  email: 'ana@gira.do',
  contactos: [{ nombre: 'Rosa Pérez', parentesco: 'Madre', telefono: '8295550000' }],
  cargoId: 'c-1',
  fechaIngreso: '2026-01-15',
  sueldo: '25000',
};

test('un cargo sin nombre no es válido y uno con nombre sí', () => {
  assert.equal(validarCargo({ nombre: '   ' }).nombre, 'El nombre del cargo es obligatorio.');
  assert.deepEqual(validarCargo({ nombre: 'Mesero', descripcion: '' }), {});
});

test('un cargo con nombre de más de 100 caracteres o con números se rechaza', () => {
  assert.ok(validarCargo({ nombre: 'a'.repeat(101) }).nombre);
  assert.ok(validarCargo({ nombre: 'Mesero2' }).nombre);
});

test('el cargo pide cantidades con números según cómo se calcula el personal', () => {
  assert.ok(validarCargo({ nombre: 'Mesero', modo: 1, mesasPorEmpleado: '0' }).mesasPorEmpleado);
  assert.ok(validarCargo({ nombre: 'Gerente', modo: 0, cantidadPorTurno: 'uno' }).cantidadPorTurno);
  assert.ok(validarCargo({ nombre: 'Gerente', rolCuenta: 'Administrador' }).rolCuenta);
  assert.deepEqual(validarCargo({ nombre: 'Gerente', rolCuenta: 'Gerente', modo: 0, cantidadPorTurno: '1' }), {});
});

test('el envío de un cargo manda null en lo vacío y números en las cantidades', () => {
  assert.deepEqual(aEnvioCargo({ nombre: ' Mesero ', descripcion: ' ', rolCuenta: 'Mesero', modo: '1', mesasPorEmpleado: '2' }),
    { nombre: 'Mesero', descripcion: null, rolCuenta: 'Mesero', modo: 1, cantidadPorTurno: 0, mesasPorEmpleado: 2 });
});

test('un empleado válido no tiene errores', () => {
  assert.deepEqual(validarEmpleado(empleadoValido), {});
});

test('los campos de texto no aceptan números y los numéricos no aceptan letras', () => {
  assert.equal(soloLetras('Ana2 María-José'), 'Ana María-José');
  assert.equal(soloDigitos('809-abc-555'), '809555');
  assert.ok(validarPasoEmpleado(1, { ...empleadoValido, nombre: 'Ana1' }).nombre);
  assert.ok(validarPasoEmpleado(1, { ...empleadoValido, cedula: '001-0000001-1' }).cedula);
  assert.ok(validarPasoEmpleado(1, { ...empleadoValido, telefono: '5550101' }).telefono);
  assert.ok(validarPasoEmpleado(3, { ...empleadoValido, sueldo: '25e3' }).sueldo);
});

test('el correo es obligatorio y debe tener formato válido', () => {
  assert.ok(validarPasoEmpleado(1, { ...empleadoValido, email: '' }).email);
  assert.ok(validarPasoEmpleado(1, { ...empleadoValido, email: 'ana@mal' }).email);
});

test('cada contacto de emergencia se valida por separado', () => {
  const errores = validarPasoEmpleado(2, { contactos: [empleadoValido.contactos[0], { nombre: 'Luis2', parentesco: 'Tío', telefono: '123' }] });
  assert.deepEqual(Object.keys(errores).sort(), ['1nombre', '1telefono']);
  assert.ok(validarPasoEmpleado(2, { contactos: [] }).contactos);
});

test('sin cargo o sin fecha de ingreso se marcan los campos', () => {
  const errores = validarEmpleado({ ...empleadoValido, cargoId: '', fechaIngreso: '' });
  assert.ok(errores.cargoId);
  assert.ok(errores.fechaIngreso);
});

test('el envío limpia espacios, manda el sueldo como número y el horario vacío como null', () => {
  const envio = aEnvioEmpleado({ ...empleadoValido, nombre: '  Ana  ', turno: '', diaLibre: '2', grupo: 0 });
  assert.equal(envio.nombre, 'Ana');
  assert.equal(envio.sueldo, 25000);
  assert.equal(envio.contactos.length, 1);
  assert.equal(envio.turno, null);
  assert.equal(envio.diaLibre, 2);
  assert.equal(envio.grupo, 0);
  assert.equal(envio.zonaId, null);
});

test('el descanso se muestra con el día libre y el grupo del sábado', () => {
  assert.equal(textoDescanso({ diaLibre: 2, grupo: 1 }), 'Martes y un sábado sí y otro no (grupo B)');
  assert.equal(textoDescanso({ diaLibre: null }), 'Sin horario');
});

test('el mensaje de error usa el detalle del servidor cuando existe', () => {
  const conDetalle = { response: { data: { detail: 'Ya existe un empleado con esa cédula.' } } };
  assert.equal(mensajeDeError(conDetalle, 'No se pudo guardar.'), 'Ya existe un empleado con esa cédula.');
  assert.equal(mensajeDeError({ response: { data: {} } }, 'No se pudo guardar.'), 'No se pudo guardar.');
  assert.equal(mensajeDeError(new Error('red'), 'No se pudo guardar.'), 'No se pudo guardar.');
});

test('la etiqueta de estado muestra Activo o Inactivo', () => {
  assert.equal(etiquetaEstado(true), 'Activo');
  assert.equal(etiquetaEstado(false), 'Inactivo');
});

test('una ausencia con fechas invertidas o sin empleado no es válida', () => {
  const base = { empleadoId: 'e-1', fechaDesde: '2026-12-07', fechaHasta: '2026-12-08', tipo: '1', motivo: '' };
  assert.deepEqual(validarAusencia(base), {});
  assert.ok(validarAusencia({ ...base, fechaHasta: '2026-12-01' }).fechaHasta);
  assert.ok(validarAusencia({ ...base, empleadoId: '' }).empleadoId);
});

test('el envío de una ausencia convierte el tipo a número y manda null sin motivo', () => {
  const envio = aEnvioAusencia({ empleadoId: 'e-1', fechaDesde: '2026-12-07', fechaHasta: '2026-12-07', tipo: '2', motivo: ' ' });
  assert.equal(envio.tipo, 2);
  assert.equal(envio.motivo, null);
});

test('las etiquetas de estado de ausencia usan los números de la API', () => {
  assert.equal(etiquetaEstadoAusencia(0), 'Solicitada');
  assert.equal(etiquetaEstadoAusencia(1), 'Aprobada');
  assert.equal(etiquetaEstadoAusencia(2), 'Rechazada');
  assert.equal(etiquetaEstadoAusencia(9), 'Desconocido');
});

test('un requerimiento necesita cargo y valores mayores que cero', () => {
  assert.deepEqual(validarRequerimiento({ cargoId: 'c-1', comensalesPorEmpleado: '20', minimoPorFranja: '2' }), {});
  assert.ok(validarRequerimiento({ cargoId: 'c-1', comensalesPorEmpleado: '0', minimoPorFranja: '2' }).comensalesPorEmpleado);
  assert.ok(validarRequerimiento({ cargoId: '', comensalesPorEmpleado: '20', minimoPorFranja: '2' }).cargoId);
});

test('el envío de un requerimiento convierte los valores a número', () => {
  assert.deepEqual(
    aEnvioRequerimiento({ cargoId: 'c-1', comensalesPorEmpleado: '20', minimoPorFranja: '2' }),
    { cargoId: 'c-1', comensalesPorEmpleado: 20, minimoPorFranja: 2 },
  );
});

test('formatearHoras muestra horas decimales en texto legible', () => {
  assert.equal(formatearHoras(0.0900312825555555), '5 min');
  assert.equal(formatearHoras(1.5), '1 h 30 min');
  assert.equal(formatearHoras(2), '2 h');
  assert.equal(formatearHoras(null), '—');
});
