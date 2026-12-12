import test from 'node:test';
import assert from 'node:assert/strict';
import { POLITICAS_POR_DEFECTO } from './reservasFormato.js';
import * as textos from './reservasTextos.js';

// GI-226/GI-404: el cliente ya no debe leer la palabra "franja" en ningún texto visible. Esta prueba escanea
// todas las constantes de texto exportadas y, de las funciones nuevas o cambiadas en esta tarea, su salida con
// y sin teléfono configurado. No cubre cada función existente (muchas ya tienen su propia prueba de contenido
// en reservasFormato.test.js / antelacionMinimaTexto.test.js / limiteVigentesTexto.test.js).
const conTelefono = { ...POLITICAS_POR_DEFECTO, telefonoContacto: '809 555 0199' };
const sinTelefono = POLITICAS_POR_DEFECTO;

test('ninguna constante de texto exportada contiene la palabra "franja"', () => {
  for (const [nombre, valor] of Object.entries(textos)) {
    if (typeof valor === 'string') {
      assert.doesNotMatch(valor, /franja/i, `${nombre} contiene "franja"`);
    }
  }
});

test('los textos de esta tarea (hora de llegada, cancelación, buscar/lista por teléfono) no dicen "franja"', () => {
  const salidas = [
    textos.textoHastaPersonas(conTelefono),
    textos.textoHastaPersonas(sinTelefono),
    textos.textoLimiteCancelacion(conTelefono),
    textos.textoLimiteCancelacion(sinTelefono),
    textos.textoLimiteCancelacion({ ...sinTelefono, limiteCancelacionMinutos: 0 }),
    textos.textoDudasLlamaAlRestaurante(conTelefono),
    textos.textoDudasLlamaAlRestaurante(sinTelefono),
    textos.textoLlamaAlRestaurante(conTelefono),
    textos.textoLlamaAlRestaurante(sinTelefono),
    textos.textoReservasDelTelefono(1, '8095551234'),
    textos.textoReservasDelTelefono(2, '8095551234'),
  ];

  for (const texto of salidas) {
    assert.doesNotMatch(texto, /franja/i);
  }
});
