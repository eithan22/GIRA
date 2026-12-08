import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rangoDelMes,
  semanasDelMes,
  duracionDesde,
  formatearHoras,
  aEnvioAusencia,
  aEnvioEmpleado,
  coincideBusqueda,
  resaltarCoincidencias,
  etiquetaEstado,
  etiquetaEstadoAusencia,
  mensajeDeError,
  validarAusencia,
  validarEmpleado,
  validarPasoEmpleado,
  soloLetras,
  soloDigitos,
  textoDescanso,
  textoDia,
  textoGrupo,
  validarCargo,
  aEnvioCargo,
  ordenarPorRolPrincipal,
  textoModoCargo,
  resumenPorCargo,
  etiquetaCuenta,
  puedeDarAcceso,
  equipoDeVista,
  VISTA_EQUIPO,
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

test('el equipo por defecto muestra a quien le toca hoy y no ha terminado su turno; «todos» muestra a todos', () => {
  const equipo = [
    { nombre: 'Ana', leTocaHoy: true, turnoTerminado: false },
    { nombre: 'Luis', leTocaHoy: true, turnoTerminado: true },
    { nombre: 'Rosa', leTocaHoy: false, turnoTerminado: false },
  ];
  assert.deepEqual(equipoDeVista(equipo, VISTA_EQUIPO.HOY).map((e) => e.nombre), ['Ana']);
  assert.deepEqual(equipoDeVista(equipo, VISTA_EQUIPO.TODOS).map((e) => e.nombre), ['Ana', 'Luis', 'Rosa']);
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
  const envio = aEnvioEmpleado({ ...empleadoValido, nombre: '  Ana  ', turno: '' });
  assert.equal(envio.nombre, 'Ana');
  assert.equal(envio.sueldo, 25000);
  assert.equal(envio.contactos.length, 1);
  assert.equal(envio.turno, null);
  assert.equal(envio.grupo, null);
  assert.equal(envio.zonaId, null);
  assert.equal('diaLibre' in envio, false);
});

test('el descanso se muestra con el día libre y el grupo del sábado', () => {
  assert.equal(textoDescanso({ diaLibre: 2, grupo: 1 }), 'Martes y un sábado sí y otro no (grupo B)');
  assert.equal(textoDescanso({ diaLibre: null }), 'Sin horario');
});

test('el correo es obligatorio y debe ser válido: todo empleado tiene cuenta de GIRA', () => {
  assert.equal(validarPasoEmpleado(1, { ...empleadoValido, email: '' }).email, 'El correo es obligatorio: con él entra a GIRA.');
  assert.equal(validarPasoEmpleado(1, { ...empleadoValido, email: 'no-es-correo' }).email, 'Escribe un correo válido: con él entra a GIRA.');
  assert.equal(validarPasoEmpleado(1, empleadoValido).email, undefined);
  assert.equal(Object.hasOwn(aEnvioEmpleado(empleadoValido), 'conCuenta'), false);
});

test('validarCargo pide nombre, un rol válido si se elige, y una cantidad de 1 a 50', () => {
  assert.deepEqual(Object.keys(validarCargo({ nombre: '  ', rolCuenta: 'Administrador', modo: 0, cantidad: 0 })).sort(), ['cantidad', 'nombre', 'rolCuenta']);
  assert.deepEqual(validarCargo({ nombre: 'Bartender', rolCuenta: '', modo: 0, cantidad: 1 }), {});
  assert.deepEqual(validarCargo({ nombre: 'Bartender', rolCuenta: 'Mesero', modo: 0, cantidad: 2 }), {});
  assert.equal(validarCargo({ nombre: 'Bartender', rolCuenta: 'Mesero', modo: 1, cantidad: 60 }).cantidad, 'Indica entre 1 y 50 mesas por persona.');
});

test('aEnvioCargo manda la cantidad en el campo de su modo', () => {
  const porTurno = aEnvioCargo({ nombre: ' Anfitrión ', descripcion: '', rolCuenta: 'Mesero', modo: 0, cantidad: '3' });
  assert.deepEqual(porTurno, { nombre: 'Anfitrión', descripcion: null, rolCuenta: 'Mesero', modo: 0, cantidadPorTurno: 3, mesasPorEmpleado: 1 });
  const porMesas = aEnvioCargo({ nombre: 'Bartender', descripcion: 'Bebidas', rolCuenta: 'Mesero', modo: 1, cantidad: '2' });
  assert.deepEqual(porMesas, { nombre: 'Bartender', descripcion: 'Bebidas', rolCuenta: 'Mesero', modo: 1, cantidadPorTurno: 0, mesasPorEmpleado: 2 });
});

test('ordenarPorRolPrincipal pone Gerente, Supervisor, Mesero y Cocina primero, y Empleado al final', () => {
  const lista = [
    { nombre: 'Bartender', rolCuenta: 'Empleado' },
    { nombre: 'Cocinero', rolCuenta: 'Cocina' },
    { nombre: 'Gerente', rolCuenta: 'Gerente' },
    { nombre: 'Mesero', rolCuenta: 'Mesero' },
    { nombre: 'Supervisor', rolCuenta: 'Supervisor' },
    { nombre: 'Empleado', rolCuenta: 'Empleado' },
    { nombre: 'Sin rol', rolCuenta: null },
  ];
  assert.deepEqual(ordenarPorRolPrincipal(lista).map((c) => c.nombre), ['Gerente', 'Supervisor', 'Mesero', 'Cocinero', 'Bartender', 'Empleado', 'Sin rol']);
  assert.equal(lista[0].nombre, 'Bartender', 'no modifica la lista original');
});

test('un cargo sin rol elegido se envía sin rol: la API le da el rol Empleado', () => {
  const sinRol = { nombre: 'Bartender', rolCuenta: '', modo: 0, cantidad: '2' };
  assert.deepEqual(validarCargo(sinRol), {});
  assert.deepEqual(aEnvioCargo(sinRol), { nombre: 'Bartender', descripcion: null, rolCuenta: null, modo: 0, cantidadPorTurno: 2, mesasPorEmpleado: 1 });
});

test('textoModoCargo y resumenPorCargo suman los puestos de cada cargo', () => {
  const mesero = { id: 'a', nombre: 'Mesero', rolCuenta: 'Mesero', modo: 1, cantidadPorTurno: 0, mesasPorEmpleado: 1 };
  const cocinero = { id: 'b', nombre: 'Cocinero', rolCuenta: 'Cocina', modo: 0, cantidadPorTurno: 2, mesasPorEmpleado: 1 };
  const nuevo = { id: 'c', nombre: 'Bartender', rolCuenta: 'Mesero', modo: 0, cantidadPorTurno: 1, mesasPorEmpleado: 1 };
  assert.equal(textoModoCargo(mesero), 'Por mesas: 1 mesa por persona');
  assert.equal(textoModoCargo(cocinero), 'Por turno: 2 personas a la vez');
  const faltantes = [
    { cargoId: 'a', zonaId: 'z1', turno: 0, hay: 2, necesarios: 3, faltan: 1 },
    { cargoId: 'a', zonaId: 'z1', turno: 1, hay: 1, necesarios: 3, faltan: 2 },
    { cargoId: 'b', zonaId: null, turno: 0, hay: 2, necesarios: 2, faltan: 0 },
  ];
  const resumen = resumenPorCargo([mesero, cocinero, nuevo], faltantes);
  assert.deepEqual(resumen[0], { id: 'a', nombre: 'Mesero', descripcion: null, rolCuenta: 'Mesero', modo: 'Por mesas: 1 mesa por persona', hay: 3, necesarios: 6, faltan: 3, sinPuestos: false });
  assert.equal(resumen[1].faltan, 0);
  assert.equal(resumen[2].sinPuestos, true);
  assert.equal(resumen[2].faltan, 0);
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

test('formatearHoras muestra horas decimales en texto legible', () => {
  assert.equal(formatearHoras(0.0900312825555555), '5 min');
  assert.equal(formatearHoras(1.5), '1 h 30 min');
  assert.equal(formatearHoras(2), '2 h');
  assert.equal(formatearHoras(null), '—');
});

test('rangoDelMes: primer y último día del mes, incluido febrero bisiesto', () => {
  assert.deepEqual(rangoDelMes(2027, 1), { desde: '2027-01-01', hasta: '2027-01-31' });
  assert.deepEqual(rangoDelMes(2028, 2), { desde: '2028-02-01', hasta: '2028-02-29' });
});

test('semanasDelMes: enero de 2027 empieza en viernes, tiene 31 días y filas de 7', () => {
  const semanas = semanasDelMes(2027, 1);
  assert.ok(semanas.every((s) => s.length === 7));
  assert.equal(semanas[0][0], null);
  assert.equal(semanas[0][5], '2027-01-01');
  assert.equal(semanas.flat().filter(Boolean).length, 31);
  assert.equal(semanas[0][6], '2027-01-02');
});

test('duracionDesde muestra horas y minutos sin segundos', () => {
  const inicio = '2027-01-04T12:00:00Z';
  assert.equal(duracionDesde(inicio, new Date('2027-01-04T12:47:30Z')), '47 min');
  assert.equal(duracionDesde(inicio, new Date('2027-01-04T14:05:00Z')), '2 h 05 min');
  assert.equal(duracionDesde(inicio, new Date('2027-01-04T12:00:00Z')), '0 min');
});

test('duracionDesde no muestra tiempo negativo ni fechas inválidas', () => {
  assert.equal(duracionDesde('2027-01-04T12:00:00Z', new Date('2027-01-04T11:00:00Z')), '0 min');
  assert.equal(duracionDesde('no es fecha', new Date()), '—');
});

test('aEnvioEmpleado envía el grupo del sábado como número o null', () => {
  assert.equal(aEnvioEmpleado({ ...empleadoValido, grupo: 1 }).grupo, 1);
  assert.equal(aEnvioEmpleado({ ...empleadoValido, grupo: '' }).grupo, null);
  assert.equal(aEnvioEmpleado(empleadoValido).grupo, null);
});

test('duracionDesde se detiene a medianoche del día del ponche', () => {
  const entrada = new Date(2027, 0, 4, 20, 0).toISOString();
  assert.equal(duracionDesde(entrada, new Date(2027, 0, 4, 22, 30)), '2 h 30 min');
  assert.equal(duracionDesde(entrada, new Date(2027, 0, 5, 9, 0)), '4 h 00 min');
  assert.equal(duracionDesde(entrada, new Date(2027, 0, 9, 9, 0)), '4 h 00 min');
});

test('etiquetaCuenta: con usuario o sin usuario según tenga cuenta de GIRA', () => {
  assert.equal(etiquetaCuenta(true), 'Con usuario');
  assert.equal(etiquetaCuenta(false), 'Sin usuario');
  assert.equal(etiquetaCuenta(undefined), 'Sin usuario');
});

test('puedeDarAcceso: solo a un empleado activo, con correo y sin cuenta todavía', () => {
  const sinCuenta = { activo: true, tieneCuenta: false, email: 'ana@gira.test' };
  assert.equal(puedeDarAcceso(sinCuenta), true);
  assert.equal(puedeDarAcceso({ ...sinCuenta, tieneCuenta: true }), false);
  assert.equal(puedeDarAcceso({ ...sinCuenta, activo: false }), false);
  assert.equal(puedeDarAcceso({ ...sinCuenta, email: null }), false);
  assert.equal(puedeDarAcceso(undefined), false);
});

test('coincideBusqueda: sin texto muestra todo', () => {
  assert.equal(coincideBusqueda(['Ana Pérez', 'Mesero'], ''), true);
  assert.equal(coincideBusqueda(['Ana Pérez', 'Mesero'], '   '), true);
});

test('coincideBusqueda: ignora mayúsculas y acentos', () => {
  assert.equal(coincideBusqueda(['José Féliz', 'Mesero'], 'jose'), true);
  assert.equal(coincideBusqueda(['José Féliz', 'Mesero'], 'FÉLIZ'), true);
  assert.equal(coincideBusqueda(['José Féliz', 'Mesero'], 'mesero'), true);
});

test('coincideBusqueda: cada palabra debe aparecer, en cualquier campo', () => {
  const fila = ['Ana Pérez', 'Mesero', 'Terraza', 'Mañana (8:00 a 16:00)', 'Activo'];
  assert.equal(coincideBusqueda(fila, 'mesero terraza'), true);
  assert.equal(coincideBusqueda(fila, 'ana manana'), true);
  assert.equal(coincideBusqueda(fila, 'mesero cocina'), false);
  assert.equal(coincideBusqueda(fila, 'zzz'), false);
});

test('coincideBusqueda: no se rompe con campos vacíos o nulos', () => {
  assert.equal(coincideBusqueda(['Ana', null, undefined, ''], 'ana'), true);
  assert.equal(coincideBusqueda([null], 'algo'), false);
});

test('resaltarCoincidencias: marca solo lo que coincide, sin acentos ni mayúsculas', () => {
  assert.deepEqual(resaltarCoincidencias('José Féliz', 'jose'), [
    { texto: 'José', resaltado: true },
    { texto: ' Féliz', resaltado: false },
  ]);
  assert.deepEqual(resaltarCoincidencias('José Féliz', 'FÉLIZ'), [
    { texto: 'José ', resaltado: false },
    { texto: 'Féliz', resaltado: true },
  ]);
});

test('resaltarCoincidencias: varias palabras marcan cada una y sin búsqueda no marca nada', () => {
  assert.deepEqual(resaltarCoincidencias('Mesero en Terraza', 'mesero terraza'), [
    { texto: 'Mesero', resaltado: true },
    { texto: ' en ', resaltado: false },
    { texto: 'Terraza', resaltado: true },
  ]);
  assert.deepEqual(resaltarCoincidencias('Mesero', ''), [{ texto: 'Mesero', resaltado: false }]);
  assert.deepEqual(resaltarCoincidencias('Mesero', 'cocina'), [{ texto: 'Mesero', resaltado: false }]);
});

test('resaltarCoincidencias: texto vacío o nulo no se rompe', () => {
  assert.deepEqual(resaltarCoincidencias(null, 'ana'), [{ texto: '', resaltado: false }]);
});

test('textoDia y textoGrupo separan el día libre del grupo del sábado', () => {
  assert.equal(textoDia({ diaLibre: 0, grupo: 1 }), 'Domingo');
  assert.equal(textoDia({ diaLibre: null }), 'Sin horario');
  assert.equal(textoGrupo({ diaLibre: 0, grupo: 0 }), 'Grupo A');
  assert.equal(textoGrupo({ diaLibre: 0, grupo: 1 }), 'Grupo B');
  assert.equal(textoGrupo({ grupo: null }), 'Sin grupo');
});
