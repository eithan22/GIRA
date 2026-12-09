import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

let server;
let browser;
let base;

before(async () => {
  process.env.VITE_API_BASE_URL = '';
  server = await createServer({ server: { host: '127.0.0.1', port: 0, proxy: {} }, logLevel: 'error' });
  await server.listen();
  base = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROME_EXECUTABLE_PATH || undefined });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function comprobarAccesibilidad(panel) {
  const resultado = await panel.evaluate((elemento) => {
    const color = (valor) => valor.match(/[\d.]+/g)?.map(Number);
    const luminancia = (rgb) => rgb.slice(0, 3).map((v) => {
      const canal = v / 255;
      return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
    }).reduce((suma, canal, i) => suma + canal * [0.2126, 0.7152, 0.0722][i], 0);
    const errores = [];
    for (const nodo of elemento.querySelectorAll('*')) {
      const texto = [...nodo.childNodes].some((hijo) => hijo.nodeType === Node.TEXT_NODE && hijo.textContent.trim());
      if ((!texto && !nodo.matches('input, select, button')) || !nodo.getClientRects().length) continue;
      const estilo = getComputedStyle(nodo);
      let fondo = nodo;
      let rgbFondo;
      while (fondo && !rgbFondo) {
        const valor = color(getComputedStyle(fondo).backgroundColor);
        if (valor && (valor.length < 4 || valor[3] === 1)) rgbFondo = valor;
        fondo = fondo.parentElement;
      }
      const rgbTexto = color(estilo.color);
      if (!rgbTexto || !rgbFondo) continue;
      const [claro, oscuro] = [luminancia(rgbTexto), luminancia(rgbFondo)].sort((a, b) => b - a);
      const contraste = (claro + 0.05) / (oscuro + 0.05);
      if (contraste < 4.5) errores.push(`${nodo.tagName} ${nodo.textContent.trim().slice(0, 35)}: ${contraste.toFixed(2)}`);
      if (nodo.matches('input, select, button') && nodo.getBoundingClientRect().height < 43.99)
        errores.push(`${nodo.tagName} ${nodo.textContent.trim()}: ${nodo.getBoundingClientRect().height}px`);
    }
    return errores;
  });
  assert.deepEqual(resultado, []);
}

async function pagina(role = 'Gerente') {
  const context = await browser.newContext();
  const page = await context.newPage();
  if (role) await page.addInitScript(() => localStorage.setItem('gira.accessToken', 'token-de-prueba'));
  let fallar = false;
  let fallarKpis = false;
  let fallarTotalReservas = false;
  let totalReservas = 18;
  let totalNoAsistidas = 12;
  let fallarNoAsistidas = false;
  let totalCanceladas = 1;
  let fallarCanceladas = false;
  let totalSinReserva = 6;
  let fallarSinReserva = false;
  let datosKpi = {};
  let demorarPrediccion = false;
  let vacio = false;
  let descartada = false;
  let primeraFecha = null;
  const modelos = [
    { id: 'modelo-vigente', franjaHorariaId: 'franja-prueba', franja: 'Almuerzo', version: 'ssa-vigente',
      entrenamientoDesde: '2026-09-01', entrenamientoHasta: '2026-10-26',
      validacionDesde: '2026-10-27', validacionHasta: '2026-11-09',
      mae: 2, rmse: 3, creadoEn: '2026-11-10T12:00:00Z', activo: true },
    { id: 'modelo-anterior', franjaHorariaId: 'franja-prueba', franja: 'Almuerzo', version: 'ssa-anterior',
      entrenamientoDesde: '2026-08-01', entrenamientoHasta: '2026-09-25',
      validacionDesde: '2026-09-26', validacionHasta: '2026-10-09',
      mae: 3, rmse: 4, creadoEn: '2026-10-10T12:00:00Z', activo: false },
  ];
  let historialAvance = [];
  let fallarAvance = false;
  let casoComparacion = null;
  let fallarHistorial = false;
  let fallarReservas = false;
  let reservasConfirmadas = [];
  let historialPrincipal = null;
  const consultas = [];
  const consultasPrediccion = [];
  let variasFranjas = false;
  await page.route('**/hubs/notificaciones/negotiate?**', (route) => route.fulfill({
    json: { negotiateVersion: 1, connectionId: 'prueba', connectionToken: 'prueba',
      availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text'] }] },
  }));
  await page.routeWebSocket('**/hubs/notificaciones?**', (socket) => {
    socket.onMessage((mensaje) => {
      if (typeof mensaje === 'string' && mensaje.includes('"protocol"')) socket.send('{}\u001e');
    });
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    consultas.push(url.pathname);
    const desde = url.searchParams.get('desde');
    const hasta = url.searchParams.get('hasta');
    let data;
    let status = 200;
    if (url.pathname === '/api/auth/me') {
      data = { id: 'usuario-prueba', nombre: 'Gerente', roles: [role], activo: true };
    } else if (url.pathname === '/api/notificaciones/mias') {
      data = { notificaciones: [], noLeidas: 0 };
    } else if (url.pathname === '/api/analitica/kpis/reservas') {
      status = fallarTotalReservas ? 503 : 200;
      data = { desde, hasta, total: totalReservas };
    } else if (url.pathname === '/api/analitica/kpis/reservas-no-asistidas') {
      status = fallarNoAsistidas ? 503 : 200;
      data = { desde, hasta, total: totalNoAsistidas };
    } else if (url.pathname === '/api/analitica/kpis/reservas-canceladas') {
      status = fallarCanceladas ? 503 : 200;
      data = { desde, hasta, total: totalCanceladas };
    } else if (url.pathname === '/api/analitica/kpis/personas-sin-reserva') {
      status = fallarSinReserva ? 503 : 200;
      data = { desde, hasta, total: totalSinReserva };
    } else if (url.pathname === '/api/analitica/kpis') {
      status = fallarKpis ? 503 : 200;
      data = { desde, hasta, comensalesAtendidos: 21, tasaOcupacion: null, tasaNoShow: 0,
        tasaCancelacion: null, proporcionWalkIns: null, precisionModelo: null,
        costoInsumosPorComensal: null, merma: null, alertasAbiertas: 0,
        horasPersonalPorComensal: null, afluenciaPromedio: [], ...datosKpi };
    } else if (url.pathname === '/api/analitica/prediccion') {
      if (demorarPrediccion) await new Promise((resolve) => setTimeout(resolve, 400));
      primeraFecha ??= desde;
      consultasPrediccion.push({ desde, hasta, franjaId: url.searchParams.get('franjaId') });
      status = fallar ? 500 : 200;
      const predicciones = [{
        fecha: desde, franjaHorariaId: 'franja-prueba', franja: 'Almuerzo',
        afluenciaEstimada: desde === primeraFecha ? 19 : 27, limiteInferior: null, limiteSuperior: null,
        bajaConfianza: true, generadaEn: '2026-11-20T12:00:00Z', versionModelo: 'base-prueba',
      }];
      if (variasFranjas) predicciones.push({
        fecha: desde, franjaHorariaId: 'franja-cena', franja: 'Cena',
        afluenciaEstimada: 8, limiteInferior: null, limiteSuperior: null,
        bajaConfianza: false, generadaEn: '2026-11-20T12:00:00Z', versionModelo: 'ssa-prueba',
      });
      if (casoComparacion) {
        predicciones.splice(0, predicciones.length, ...casoComparacion.predicciones.map((item) => ({
          fecha: desde, limiteInferior: null, limiteSuperior: null, bajaConfianza: false,
          generadaEn: '2026-11-20T12:00:00Z', versionModelo: 'ssa-prueba', ...item,
        })));
      }
      data = fallar ? { detail: 'detalle interno que no debe mostrarse' }
        : vacio ? []
          : predicciones.filter((prediccion) => !url.searchParams.get('franjaId')
            || prediccion.franjaHorariaId === url.searchParams.get('franjaId'));
    } else if (url.pathname === '/api/analitica/historial') {
      const inicioAvance = new Date(`${hasta}T00:00:00Z`);
      inicioAvance.setUTCDate(inicioAvance.getUTCDate() - 29);
      if (desde === inicioAvance.toISOString().slice(0, 10)) {
        status = fallarAvance ? 503 : 200;
        data = historialAvance.map((registro) => ({ ...registro, fecha: hasta }));
      } else {
        status = fallarHistorial ? 503 : 200;
        data = historialPrincipal ? historialPrincipal.filter((registro) => registro.fecha >= desde && registro.fecha <= hasta)
          : (desde === hasta ? (casoComparacion
          ? casoComparacion.reales.map((registro) => ({ comensalesConReserva: registro.totalComensales,
            comensalesSinReserva: 0, reservasCompletadas: 0, reservasNoAsistidas: 0, ...registro, fecha: desde }))
          : [{ fecha: desde, franjaHorariaId: 'franja-prueba', totalComensales: 7,
            comensalesConReserva: 7, comensalesSinReserva: 0, reservasCompletadas: 0, reservasNoAsistidas: 0 }]) : []);
      }
    } else if (url.pathname === '/api/reservas') {
      status = fallarReservas ? 503 : 200;
      const page = Number(url.searchParams.get('page'));
      const pageSize = Number(url.searchParams.get('pageSize'));
      const fecha = url.searchParams.get('fecha');
      data = { page, pageSize, total: reservasConfirmadas.length,
        items: reservasConfirmadas.slice((page - 1) * pageSize, page * pageSize).map((reserva) => ({ ...reserva, fecha })) };
    } else if (url.pathname === '/api/reservas/franjas') {
      data = [
        { id: 'franja-prueba', nombre: 'Almuerzo', activa: true },
        { id: 'franja-cena', nombre: 'Cena', activa: true },
        { id: 'franja-inactiva', nombre: 'Cerrada', activa: false },
      ];
    } else if (url.pathname === '/api/analitica/recomendaciones' && request.method() === 'GET') {
      data = descartada ? [] : [{ id: 'recomendacion-prueba', fecha: desde || '2026-11-20', tipo: 'Analítica',
        mensaje: 'Se necesitan más datos.', prioridad: 'Media', estado: 'Nueva', origen: 'Predicción',
        fechaGeneracion: '2026-11-20T12:00:00Z' }];
    } else if (url.pathname === '/api/analitica/recomendaciones/recomendacion-prueba' && request.method() === 'PATCH') {
      descartada = true;
      status = 204;
    } else if (url.pathname === '/api/analitica/modelos' && request.method() === 'GET') {
      data = modelos;
    } else if (url.pathname === '/api/inventario/alertas') {
      data = { items: [], total: 0, page: 1, pageSize: 5 };
    } else {
      status = 404;
      data = {};
    }
    await route.fulfill({ status, ...(status === 204 ? {} : { json: data }) });
  });
  return { context, page, consultas, consultasPrediccion,
    variasFranjas: (valor) => { variasFranjas = valor; },
    casoComparacion: (valor) => { casoComparacion = valor; },
    fallarHistorial: (valor) => { fallarHistorial = valor; },
    fallarReservas: (valor) => { fallarReservas = valor; },
    reservasConfirmadas: (valor) => { reservasConfirmadas = valor; },
    historialPrincipal: (valor) => { historialPrincipal = valor.map((registro) => ({
      comensalesConReserva: registro.totalComensales, comensalesSinReserva: 0,
      reservasCompletadas: 0, reservasNoAsistidas: 0, ...registro,
    })); },
    historialAvance: (valor) => { historialAvance = valor; },
    fallarAvance: (valor) => { fallarAvance = valor; },
    fallar: (valor) => { fallar = valor; }, vacio: (valor) => { vacio = valor; },
    fallarKpis: (valor) => { fallarKpis = valor; }, datosKpi: (valor) => { datosKpi = valor; },
    fallarTotalReservas: (valor) => { fallarTotalReservas = valor; },
    totalReservas: (valor) => { totalReservas = valor; },
    totalNoAsistidas: (valor) => { totalNoAsistidas = valor; },
    fallarNoAsistidas: (valor) => { fallarNoAsistidas = valor; },
    totalCanceladas: (valor) => { totalCanceladas = valor; },
    fallarCanceladas: (valor) => { fallarCanceladas = valor; },
    totalSinReserva: (valor) => { totalSinReserva = valor; },
    fallarSinReserva: (valor) => { fallarSinReserva = valor; },
    demorarPrediccion: (valor) => { demorarPrediccion = valor; } };
}

test('afluencia semanal distingue registros, ceros y fechas ausentes sin mostrar una lista de promedios', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  prueba.historialPrincipal([
    { fecha: '2020-12-28', franjaHorariaId: 'franja-prueba', totalComensales: 0 },
    { fecha: '2020-12-30', franjaHorariaId: 'franja-prueba', totalComensales: 8 },
    { fecha: '2020-12-30', franjaHorariaId: 'franja-cena', totalComensales: 2 },
    { fecha: '2021-01-03', franjaHorariaId: 'franja-inactiva', totalComensales: 1 },
  ]);
  prueba.datosKpi({ afluenciaPromedio: [{ diaSemana: 1, franjaHorariaId: 'franja-prueba',
    franja: 'Almuerzo', promedio: 5, fechasObservadas: 2 }] });
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const panel = page.locator('.dashboard-afluencia');
    await panel.getByLabel('Elige un día').fill('2020-12-30');
    await panel.locator('.dashboard-afluencia-tabla').waitFor();
    assert.match(await panel.locator('.dashboard-afluencia-semana-cabecera').innerText(), /28 dic.*3 ene/i);
    await panel.getByLabel('Almuerzo, 28/12/2020: 0 comensales').waitFor();
    await panel.getByLabel('Almuerzo, 29/12/2020: sin datos').waitFor();
    await panel.getByLabel('Cerrada, 03/01/2021: 1 comensales').waitFor();
    assert.deepEqual(await panel.locator('.dashboard-afluencia-leyenda span').allTextContents(),
      ['Sin datos', '0 comensales', '1–3 comensales', '4–7 comensales', '8 o más comensales']);
    assert.match(await panel.locator('.dashboard-afluencia-resumen').innerText(), /10 comensales[\s\S]*90[.,]9 %[\s\S]*11 comensales[\s\S]*3 fecha/);
    await panel.getByText('10 comensales asistidos', { exact: true }).waitFor();
    assert.equal(await panel.getByRole('heading', { name: 'Afluencia promedio por día y franja' }).count(), 0);
    await panel.getByRole('button', { name: 'Mes anterior' }).click();
    assert.equal(await panel.getByLabel('Elige un día').inputValue(), '2020-12-30');
    await panel.getByText('No hay registros en este mes.').waitFor();
    await page.getByRole('button', { name: 'Últimos 5 días' }).click();
    assert.equal(await panel.getByLabel('Elige un día').inputValue(), '2020-12-30');
    await panel.getByRole('button', { name: 'Semana anterior' }).click();
    assert.equal(await panel.getByLabel('Elige un día').inputValue(), '2020-12-23');
    await panel.getByText('Sin datos', { exact: true }).first().waitFor();
    await panel.getByRole('button', { name: 'Semana siguiente' }).click();
    await panel.getByLabel('Almuerzo, 28/12/2020: 0 comensales').waitFor();
    await comprobarAccesibilidad(panel);
    await page.setViewportSize({ width: 360, height: 800 });
    await comprobarAccesibilidad(panel);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    const ultimoDia = panel.getByRole('button', { name: 'Elegir domingo, 3 de enero de 2021' });
    await ultimoDia.focus();
    assert.equal(await ultimoDia.evaluate((elemento) => {
      const rect = elemento.getBoundingClientRect();
      const contenedor = elemento.closest('.dashboard-afluencia-tabla-contenedor').getBoundingClientRect();
      return rect.left >= contenedor.left && rect.right <= contenedor.right;
    }), true);
  } finally {
    await context.close();
  }
});

test('muestra datos relevantes del día seleccionado sin confundir reservas y personas', async () => {
  const prueba = await pagina();
  prueba.historialPrincipal([
    { fecha: '2020-12-28', franjaHorariaId: 'franja-prueba', totalComensales: 6,
      comensalesConReserva: 6, comensalesSinReserva: 0, reservasCompletadas: 2, reservasNoAsistidas: 1 },
    { fecha: '2020-12-28', franjaHorariaId: 'franja-cena', totalComensales: 4,
      comensalesConReserva: 2, comensalesSinReserva: 2, reservasCompletadas: 1, reservasNoAsistidas: 2 },
    { fecha: '2020-12-30', franjaHorariaId: 'franja-prueba', totalComensales: 0,
      comensalesConReserva: 0, comensalesSinReserva: 0, reservasNoAsistidas: 1 },
    { fecha: '2020-12-31', franjaHorariaId: 'franja-prueba', totalComensales: 2,
      comensalesConReserva: 2, comensalesSinReserva: 0, reservasCompletadas: 1, reservasNoAsistidas: 0 },
    { fecha: '2021-01-04', franjaHorariaId: 'franja-prueba', totalComensales: 2,
      comensalesConReserva: 0, comensalesSinReserva: 2, reservasNoAsistidas: 0 },
  ]);
  try {
    await prueba.page.goto(`${base}/gerencia/dashboard`);
    const panel = prueba.page.locator('.dashboard-afluencia');
    const desglose = panel.locator('.dashboard-afluencia-desglose');
    await panel.getByLabel('Elige un día').fill('2020-12-28');
    await desglose.getByText('Datos relevantes · 28/12/2020').waitFor();
    await desglose.getByText('3 reservas asistidas', { exact: true }).waitFor();
    await desglose.getByText('2 comensales asistidos sin reserva').waitFor();
    await desglose.getByText('3 reservas no asistidas').waitFor();
    assert.match(await desglose.innerText(), /3 reservas asistidas[\s\S]*3 reservas no asistidas[\s\S]*2 comensales asistidos sin reserva/);
    assert.doesNotMatch(await desglose.innerText(), /comensales asistidos con reserva|Desglose del día elegido/);
    await panel.getByText('10 comensales asistidos', { exact: true }).waitFor();
    await panel.getByLabel('Elige un día').fill('2020-12-30');
    await desglose.getByText('0 reservas asistidas', { exact: true }).waitFor();
    await desglose.getByText('0 comensales asistidos sin reserva').waitFor();
    await desglose.getByText('1 reserva no asistida').waitFor();
    await panel.getByLabel('Elige un día').fill('2020-12-29');
    await desglose.getByText('Sin datos', { exact: true }).waitFor();
    await panel.getByLabel('Elige un día').fill('2020-12-31');
    await desglose.getByText('1 reserva asistida', { exact: true }).waitFor();
    await panel.getByLabel('Elige un día').fill('2021-01-04');
    await desglose.getByText('2 comensales asistidos sin reserva').waitFor();
    await desglose.getByText('0 reservas no asistidas').waitFor();
  } finally {
    await prueba.context.close();
  }
});

test('una semana con cero registrado no inventa un porcentaje', async () => {
  const prueba = await pagina();
  prueba.historialPrincipal([{ fecha: '2020-12-28', franjaHorariaId: 'franja-prueba', totalComensales: 0 }]);
  try {
    await prueba.page.goto(`${base}/gerencia/dashboard`);
    const panel = prueba.page.locator('.dashboard-afluencia');
    await panel.getByLabel('Elige un día').fill('2020-12-28');
    await panel.getByLabel('Almuerzo, 28/12/2020: 0 comensales').waitFor();
    const texto = await panel.locator('.dashboard-afluencia-resumen').innerText();
    assert.match(texto, /0 comensales[\s\S]*0 comensales/);
    assert.doesNotMatch(texto, /%|NaN/);
    await panel.getByText('0 comensales asistidos', { exact: true }).waitFor();
    const grafica = panel.locator('.dashboard-afluencia-grafica');
    assert.match(await grafica.locator('li').filter({ hasText: 'Almuerzo' }).innerText(), /0 comensales.*Mayor valor registrado/s);
    assert.match(await grafica.locator('li').filter({ hasText: 'Cena' }).innerText(), /Sin datos/);
  } finally {
    await prueba.context.close();
  }
});

test('gráfica por turno destaca máximos y empates sin unir registros ausentes', async () => {
  const prueba = await pagina();
  prueba.historialPrincipal([
    { fecha: '2020-12-28', franjaHorariaId: 'franja-prueba', totalComensales: 0 },
    { fecha: '2020-12-28', franjaHorariaId: 'franja-inactiva', totalComensales: 4 },
    { fecha: '2020-12-30', franjaHorariaId: 'franja-prueba', totalComensales: 8 },
    { fecha: '2020-12-30', franjaHorariaId: 'franja-cena', totalComensales: 8 },
  ]);
  try {
    await prueba.page.goto(`${base}/gerencia/dashboard`);
    const panel = prueba.page.locator('.dashboard-afluencia');
    await panel.getByLabel('Elige un día').fill('2020-12-28');
    const grafica = panel.locator('.dashboard-afluencia-grafica');
    await grafica.getByRole('heading', { name: '28/12/2020 por franja' }).waitFor();
    await grafica.getByRole('img', { name: /Afluencia por turno del 28\/12\/2020/ }).waitFor();
    assert.match(await grafica.locator('li').filter({ hasText: 'Almuerzo' }).innerText(), /0 comensales/);
    assert.match(await grafica.locator('li').filter({ hasText: 'Cena' }).innerText(), /Sin datos/);
    assert.match(await grafica.locator('li').filter({ hasText: 'Cerrada' }).innerText(), /4 comensales.*Mayor valor registrado/s);
    assert.equal(await grafica.locator('.dashboard-afluencia-grafica-linea').count(), 0);
    assert.equal(await grafica.locator('.dashboard-afluencia-grafica-maximo').count(), 1);
    await panel.getByLabel('Elige un día').fill('2020-12-30');
    await grafica.getByRole('heading', { name: '30/12/2020 por franja' }).waitFor();
    assert.equal(await grafica.getByText('Mayor valor registrado').count(), 2);
    assert.equal(await grafica.locator('.dashboard-afluencia-grafica-maximo').count(), 2);
    assert.equal(await grafica.locator('.dashboard-afluencia-grafica-linea').count(), 1);
    await prueba.page.setViewportSize({ width: 360, height: 800 });
    const desplazamiento = grafica.locator('.dashboard-afluencia-grafica-desplazamiento');
    assert.equal(await desplazamiento.evaluate((elemento) => elemento.scrollWidth > elemento.clientWidth), true);
    assert.equal(await prueba.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await panel.getByLabel('Elige un día').fill('2020-12-29');
    await grafica.getByText('No hay registros de afluencia para el día elegido.').waitFor();
    assert.equal(await grafica.getByRole('img').count(), 0);
    assert.equal(await grafica.getByText('Mayor valor registrado').count(), 0);
  } finally {
    await prueba.context.close();
  }
});

test('afluencia semanal informa errores y permite reintentar sin afectar indicadores', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  try {
    prueba.fallarHistorial(true);
    await page.goto(`${base}/gerencia/dashboard`);
    const panel = page.locator('.dashboard-afluencia');
    await panel.getByText('No se pudo consultar la afluencia real. Intenta nuevamente.').waitFor();
    await panel.getByText('No se pudo consultar las fechas del calendario. Intenta nuevamente.').waitFor();
    assert.equal(await panel.locator('.dashboard-afluencia-tabla').count(), 0);
    await page.locator('.dashboard-stat').filter({ hasText: 'Reservas' }).getByText('18', { exact: true }).waitFor();
    prueba.fallarHistorial(false);
    await panel.getByRole('button', { name: 'Reintentar afluencia' }).click();
    await panel.locator('.dashboard-afluencia-tabla').waitFor();
    await panel.getByRole('button', { name: 'Reintentar calendario' }).click();
    await panel.getByRole('button', { name: 'Reintentar calendario' }).waitFor({ state: 'hidden' });
    assert.equal(await panel.getByRole('alert').count(), 0);
  } finally {
    await context.close();
  }
});

test('reservas muestra el total por servicio y sus errores no afectan los demás indicadores', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const tarjeta = page.locator('.dashboard-stat').filter({ has: page.getByText('Reservas', { exact: true }) });
    await tarjeta.getByText('18', { exact: true }).waitFor();
    assert.match(await tarjeta.innerText(), /Todas las reservas por fecha de servicio/);
    assert.match(await tarjeta.locator('[role="tooltip"]').innerText(), /todos los estados.*no personas.*sin reserva/s);
    const alertas = page.locator('.dashboard-stat').filter({ hasText: 'Alertas abiertas' });
    await alertas.getByText('0', { exact: true }).waitFor();
    prueba.fallarTotalReservas(true);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await tarjeta.getByText('No se pudo consultar las reservas. Intenta nuevamente.').waitFor();
    assert.equal(await tarjeta.locator('strong').innerText(), '—');
    assert.equal(await alertas.locator('strong').innerText(), '0');
    prueba.fallarTotalReservas(false);
    prueba.totalReservas(0);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await tarjeta.getByText('0', { exact: true }).waitFor();
  } finally {
    await context.close();
  }
});

test('sin reserva muestra personas y aísla los errores de los demás indicadores', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const tarjeta = page.locator('.dashboard-stat').filter({ has: page.locator('span').getByText('Sin reserva', { exact: true }) });
    await tarjeta.locator('strong').getByText('6', { exact: true }).waitFor();
    await tarjeta.getByRole('button', { name: 'Ver desglose' }).click();
    const ventana = tarjeta.getByRole('dialog', { name: 'Desglose de Sin reserva' });
    assert.match(await ventana.innerText(), /Total:\s*6/);
    assert.match(await ventana.innerText(), /personas registradas en las visitas sin reserva/);
    assert.doesNotMatch(await ventana.innerText(), /%|÷/);
    assert.equal(await ventana.locator('.dashboard-ocupacion-pastel').count(), 0);
    prueba.totalSinReserva(0);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('0', { exact: true }).waitFor();
    prueba.fallarSinReserva(true);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('No se pudo consultar las personas sin reserva. Intenta nuevamente.').waitFor();
    assert.equal(await tarjeta.locator('strong').first().innerText(), '—');
    const reservas = page.locator('.dashboard-stat').filter({ has: page.getByText('Reservas', { exact: true }) });
    assert.equal(await reservas.locator('strong').first().innerText(), '18');
    const canceladas = page.locator('.dashboard-stat').filter({ hasText: 'Cancelación' });
    assert.equal(await canceladas.locator('strong').first().innerText(), '1');
    prueba.fallarSinReserva(false);
    prueba.totalSinReserva(-1);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('No se pudo consultar las personas sin reserva. Intenta nuevamente.').waitFor();
    prueba.totalSinReserva(3);
    prueba.fallarHistorial(true);
    prueba.fallarKpis(true);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('3', { exact: true }).waitFor();
    await ventana.getByRole('button', { name: 'Cerrar desglose' }).click();
    assert.equal(await ventana.count(), 0);
  } finally {
    await context.close();
  }
});

test('cancelación muestra solo reservas canceladas y aísla sus errores', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const tarjeta = page.locator('.dashboard-stat').filter({ hasText: 'Cancelación' });
    await tarjeta.locator('strong').getByText('1', { exact: true }).waitFor();
    await tarjeta.getByRole('button', { name: 'Ver desglose' }).click();
    const ventana = tarjeta.getByRole('dialog', { name: 'Desglose de Cancelación' });
    assert.match(await ventana.innerText(), /Total:\s*1/);
    assert.doesNotMatch(await ventana.innerText(), /%|÷|no canceladas/);
    assert.equal(await ventana.locator('.dashboard-ocupacion-pastel').count(), 0);
    prueba.totalCanceladas(0);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('0', { exact: true }).waitFor();
    prueba.fallarCanceladas(true);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('No se pudo consultar las reservas canceladas. Intenta nuevamente.').waitFor();
    assert.equal(await tarjeta.locator('strong').first().innerText(), '—');
    const reservas = page.locator('.dashboard-stat').filter({ has: page.getByText('Reservas', { exact: true }) });
    assert.equal(await reservas.locator('strong').first().innerText(), '18');
    const noAsistidas = page.locator('.dashboard-stat').filter({ hasText: 'No asistieron' });
    assert.equal(await noAsistidas.locator('strong').first().innerText(), '12');
    prueba.fallarCanceladas(false);
    prueba.totalCanceladas(2);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('2', { exact: true }).waitFor();
    prueba.fallarKpis(true);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('2', { exact: true }).waitFor();
  } finally {
    await context.close();
  }
});

test('no asistencia muestra solo el conteo y aísla errores de los demás indicadores', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const tarjeta = page.locator('.dashboard-stat').filter({ hasText: 'No asistieron' });
    await tarjeta.locator('strong').getByText('12', { exact: true }).waitFor();
    await tarjeta.getByRole('button', { name: 'Ver desglose' }).click();
    const ventana = tarjeta.getByRole('dialog', { name: 'Desglose de No asistieron' });
    assert.match(await ventana.innerText(), /Total:\s*12/);
    assert.doesNotMatch(await ventana.innerText(), /completadas|%|÷/);
    assert.equal(await ventana.locator('.dashboard-ocupacion-pastel').count(), 0);
    prueba.totalNoAsistidas(0);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('0', { exact: true }).waitFor();
    prueba.fallarNoAsistidas(true);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('No se pudo consultar las reservas no asistidas. Intenta nuevamente.').waitFor();
    assert.equal(await tarjeta.locator('strong').first().innerText(), '—');
    const reservas = page.locator('.dashboard-stat').filter({ has: page.getByText('Reservas', { exact: true }) });
    assert.equal(await reservas.locator('strong').first().innerText(), '18');
    prueba.fallarNoAsistidas(false);
    prueba.totalNoAsistidas(3);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await ventana.getByText('3', { exact: true }).waitFor();
  } finally {
    await context.close();
  }
});

test('desglose de ocupación muestra cálculo real, ceros y estados no representables', async () => {
  const casos = [
    { datos: { comensalesAtendidos: 8, tasaOcupacion: 800 / 1248, capacidadEstimada: 1248 }, formula: /8 ÷ 1,248 × 100 = 0\.6 %/, pastel: true },
    { datos: { comensalesAtendidos: 0, tasaOcupacion: 0, capacidadEstimada: 100 }, formula: /0 ÷ 100 × 100 = 0 %/, pastel: true },
    { datos: { comensalesAtendidos: 12, tasaOcupacion: 120, capacidadEstimada: 10 }, formula: /12 ÷ 10 × 100 = 120 %/, pastel: false },
    { datos: { comensalesAtendidos: null, tasaOcupacion: null, capacidadEstimada: 0 }, mensaje: /No hay datos suficientes/, pastel: false },
    { datos: { comensalesAtendidos: 8, tasaOcupacion: 0.6 }, mensaje: /no está disponible en esta versión de la API/, pastel: false },
  ];
  for (const caso of casos) {
    const prueba = await pagina();
    const { page, context } = prueba;
    try {
      prueba.datosKpi(caso.datos);
      await page.goto(`${base}/gerencia/dashboard`);
      const tarjeta = page.locator('.dashboard-stat').filter({ hasText: 'Tasa de ocupación' });
      await tarjeta.getByRole('button', { name: 'Ver desglose' }).click();
      const ventana = tarjeta.getByRole('dialog', { name: 'Desglose de Tasa de ocupación' });
      await ventana.waitFor();
      await ventana.getByText(caso.formula ?? caso.mensaje).waitFor();
      assert.equal(await ventana.locator('.dashboard-ocupacion-pastel').count(), Number(caso.pastel));
      if (caso.pastel) {
        assert.match(await ventana.innerText(), /Comensales registrados/);
        assert.match(await ventana.innerText(), /Capacidad no cubierta por registros/);
      }
      await ventana.getByRole('button', { name: 'Cerrar desglose' }).click();
      assert.equal(await ventana.count(), 0);
    } finally {
      await context.close();
    }
  }
});

test('gerencia consulta KPI y predicciones, cambia fecha y maneja vacío, error y reintento', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    await page.getByRole('heading', { name: 'Dashboard gerencial' }).waitFor();
    await page.getByText('Se necesitan más datos.').waitFor();
    await page.locator('.dashboard-comparacion-totales > div').nth(1).getByText('7', { exact: true }).waitFor();
    await page.locator('.dashboard-stat').filter({ has: page.getByText('Reservas', { exact: true }) }).getByText('18', { exact: true }).waitFor();
    assert.equal(await page.locator('.dashboard-stat').count(), 7);
    assert.equal(await page.getByText('Horas de personal por comensal', { exact: true }).count(), 0);
    assert.equal(await page.locator('.dashboard-stat').getByText('Merma', { exact: true }).count(), 0);
    assert.match(await page.locator('.dashboard-stat').filter({ hasText: 'Tasa de ocupación' }).innerText(), /capacidad y horarios actuales/);
    assert.equal(await page.locator('.dashboard-predicciones').getByText('Baja confianza', { exact: false }).count(), 1);
    const campo = page.getByLabel('Día', { exact: true });
    const anterior = await campo.inputValue();
    const siguiente = new Date(`${anterior}T00:00:00Z`);
    siguiente.setUTCDate(siguiente.getUTCDate() + 1);
    const nueva = siguiente.toISOString().slice(0, 10);
    prueba.demorarPrediccion(true);
    await campo.fill(nueva);
    await page.getByRole('button', { name: 'Ver comparación' }).click();
    await page.getByText('Cargando predicción…').waitFor();
    assert.equal(await page.locator('.dashboard-prediccion-lista').count(), 0);
    await page.locator('.dashboard-prediccion-lista li').getByText('27', { exact: true }).waitFor();
    prueba.demorarPrediccion(false);

    prueba.fallar(true);
    await page.getByRole('button', { name: 'Ver comparación' }).click();
    await page.getByText('No se pudo consultar las predicciones. Intenta nuevamente.').waitFor();
    assert.equal(await page.locator('.dashboard-prediccion-lista').count(), 0);
    assert.equal(await page.getByText('detalle interno que no debe mostrarse').count(), 0);
    prueba.fallar(false);
    prueba.vacio(true);
    await page.getByRole('button', { name: 'Reintentar predicción' }).click();
    await page.getByText('No hay predicción guardada para el', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Descartar', exact: true }).click();
    await page.getByText('No hay recomendaciones vigentes.').waitFor();
  } finally {
    await context.close();
  }
});

test('el período principal sincroniza la fecha de predicción sin impedir consultar otra fecha', async () => {
  const { page, context, consultasPrediccion } = await pagina();
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    await page.locator('.dashboard-prediccion-lista li').getByText('19', { exact: true }).waitFor();
    const hasta = await page.getByLabel('Hasta', { exact: true }).inputValue();
    const anterior = new Date(`${hasta}T00:00:00Z`);
    anterior.setUTCDate(anterior.getUTCDate() - 3);
    const fecha = anterior.toISOString().slice(0, 10);
    await page.getByLabel('Desde', { exact: true }).fill(fecha);
    await page.getByLabel('Hasta', { exact: true }).fill(fecha);
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await page.waitForFunction((valor) =>
      document.querySelector('.dashboard-predicciones input[type="date"]')?.value === valor, fecha);
    await page.locator('.dashboard-prediccion-lista li').getByText('27', { exact: true }).waitFor();
    assert.equal(consultasPrediccion.at(-1).desde, fecha);
    assert.equal(consultasPrediccion.at(-1).hasta, fecha);
    assert.equal(await page.locator('.dashboard-comparacion-totales > div').nth(1).getByText('7', { exact: true }).count(), 1);
  } finally {
    await context.close();
  }
});

test('Hoy aplica la fecha actual a ambos filtros y limpia errores del período', async () => {
  const { page, context } = await pagina();
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const desde = page.getByLabel('Desde', { exact: true });
    const hasta = page.getByLabel('Hasta', { exact: true });
    const hoy = await hasta.inputValue();
    assert.equal(await page.locator('.dashboard-filtros').getByRole('button', { name: 'Hoy', exact: true }).count(), 0);
    const hoyMostrado = `${hoy.slice(8, 10)}/${hoy.slice(5, 7)}/${hoy.slice(0, 4)}`;
    assert.equal(await page.locator('.dashboard-hoy p').innerText(), `Fecha de hoy: ${hoyMostrado}`);
    const ayer = new Date(`${hoy}T00:00:00Z`);
    ayer.setUTCDate(ayer.getUTCDate() - 1);
    await desde.fill(hoy);
    await hasta.fill(ayer.toISOString().slice(0, 10));
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await page.getByText('Selecciona un intervalo válido que no incluya fechas futuras.').waitFor();

    const respuesta = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/analitica/kpis'
        && url.searchParams.get('desde') === hoy && url.searchParams.get('hasta') === hoy;
    });
    await page.getByRole('button', { name: 'Hoy', exact: true }).click();
    await respuesta;
    assert.equal(await desde.inputValue(), hoy);
    assert.equal(await hasta.inputValue(), hoy);
    assert.equal(await page.getByText('Selecciona un intervalo válido que no incluya fechas futuras.').count(), 0);
    await page.waitForFunction((fecha) => document.querySelector('.dashboard-predicciones input[type="date"]')?.value === fecha, hoy);
  } finally {
    await context.close();
  }
});

test('los períodos rápidos consultan 5, 7 y 30 días incluyendo hoy', async () => {
  const { page, context } = await pagina();
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const desde = page.getByLabel('Desde', { exact: true });
    const hasta = page.getByLabel('Hasta', { exact: true });
    const hoy = await hasta.inputValue();
    for (const dias of [5, 7, 30]) {
      const inicio = new Date(`${hoy}T00:00:00Z`);
      inicio.setUTCDate(inicio.getUTCDate() - dias + 1);
      const esperado = inicio.toISOString().slice(0, 10);
      const respuesta = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return url.pathname === '/api/analitica/kpis'
          && url.searchParams.get('desde') === esperado && url.searchParams.get('hasta') === hoy;
      });
      await page.getByRole('button', { name: `Últimos ${dias} días`, exact: true }).click();
      await respuesta;
      assert.equal(await desde.inputValue(), esperado);
      assert.equal(await hasta.inputValue(), hoy);
    }
  } finally {
    await context.close();
  }
});

test('permite comparar un pronóstico histórico con la afluencia real de la misma fecha', async () => {
  const { page, context } = await pagina();
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    await page.locator('.dashboard-prediccion-lista li').getByText('19', { exact: true }).waitFor();
    const campo = page.getByLabel('Día', { exact: true });
    const fechaAyer = new Date(`${await campo.inputValue()}T00:00:00Z`);
    fechaAyer.setUTCDate(fechaAyer.getUTCDate() - 2);
    await campo.fill(fechaAyer.toISOString().slice(0, 10));
    await page.getByRole('button', { name: 'Ver comparación' }).click();
    await page.locator('.dashboard-prediccion-lista li').getByText('27', { exact: true }).waitFor();
    await page.locator('.dashboard-comparacion-totales > div').nth(1).getByText('7', { exact: true }).waitFor();
  } finally {
    await context.close();
  }
});

test('filtra predicciones por franja usando el parámetro franjaId de la API', async () => {
  const prueba = await pagina();
  prueba.variasFranjas(true);
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    await page.locator('.dashboard-prediccion-lista li').filter({ hasText: 'Almuerzo' }).getByText('19', { exact: true }).waitFor();
    assert.equal(await page.locator('.dashboard-prediccion-lista > li').count(), 2);

    await page.getByRole('combobox', { name: 'Turno', exact: true }).selectOption('franja-cena');
    await page.locator('.dashboard-prediccion-lista li').getByText('8', { exact: true }).waitFor();
    assert.equal(await page.locator('.dashboard-prediccion-lista > li').count(), 1);
    assert.deepEqual(prueba.consultasPrediccion.slice(-1)[0], {
      desde: await page.getByLabel('Día', { exact: true }).inputValue(),
      hasta: await page.getByLabel('Día', { exact: true }).inputValue(),
      franjaId: 'franja-cena',
    });
  } finally {
    await context.close();
  }
});

test('compara solo turnos con asistencia y distingue más, menos, igual y pendiente', async () => {
  const prueba = await pagina();
  const caso = {
    predicciones: [
      { franjaHorariaId: 'almuerzo', franja: 'Almuerzo', afluenciaEstimada: 40 },
      { franjaHorariaId: 'cena', franja: 'Cena', afluenciaEstimada: 60 },
      { franjaHorariaId: 'tarde', franja: 'Tarde', afluenciaEstimada: 18 },
      { franjaHorariaId: 'noche', franja: 'Noche', afluenciaEstimada: 25 },
    ],
    reales: [
      { franjaHorariaId: 'almuerzo', totalComensales: 44 },
      { franjaHorariaId: 'cena', totalComensales: 55 },
      { franjaHorariaId: 'tarde', totalComensales: 18 },
    ],
  };
  prueba.casoComparacion(caso);
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const panel = page.locator('.dashboard-predicciones');
    await panel.getByText('4 más', { exact: true }).waitFor();
    assert.deepEqual(await panel.locator('.dashboard-comparacion-totales strong').allInnerTexts(), ['118', '117', '-1']);
    for (const [turno, etiqueta] of [['Almuerzo', '4 más'], ['Cena', '5 menos'], ['Tarde', 'Igual'], ['Noche', 'Pendiente']]) {
      await panel.locator('.dashboard-prediccion-lista li').filter({ hasText: turno }).getByText(etiqueta, { exact: true }).waitFor();
    }
    assert.equal(await panel.locator('.dashboard-prediccion-lista li').filter({ hasText: 'Noche' })
      .locator('.dashboard-comparacion-barras strong').nth(1).innerText(), '—');
    await panel.getByText('Los totales no incluyen los turnos sin afluencia real.').waitFor();
    await comprobarAccesibilidad(panel);
    await page.setViewportSize({ width: 360, height: 800 });
    await comprobarAccesibilidad(panel);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);

    if (process.env.GIRA_CAPTURAS_DIR) {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.addStyleTag({ content: '.topbar { position: static !important; }' });
      await panel.screenshot({ path: path.join(process.env.GIRA_CAPTURAS_DIR, 'comparacion-con-prediccion.png') });
    }

    prueba.casoComparacion({ ...caso, reales: [] });
    await panel.getByRole('button', { name: 'Ver comparación' }).click();
    await panel.getByText('Pendiente', { exact: true }).first().waitFor();
    assert.deepEqual(await panel.locator('.dashboard-comparacion-totales strong').allInnerTexts(), ['—', '—', '—']);

    prueba.casoComparacion({ ...caso, reales: [{ franjaHorariaId: 'almuerzo', totalComensales: 0 }] });
    await panel.getByRole('button', { name: 'Ver comparación' }).click();
    await panel.getByText('40 menos', { exact: true }).waitFor();
    assert.deepEqual(await panel.locator('.dashboard-comparacion-totales strong').allInnerTexts(), ['40', '0', '-40']);

    prueba.fallarHistorial(true);
    await panel.getByRole('button', { name: 'Ver comparación' }).click();
    await panel.getByText('No se pudo consultar la afluencia real. Intenta nuevamente.').waitFor();
    assert.deepEqual(await panel.locator('.dashboard-comparacion-totales strong').allInnerTexts(), ['—', '—', '—']);
    assert.equal(await panel.getByText('No disponible', { exact: true }).count(), 4);
    assert.equal(await panel.getByText('Pendiente', { exact: true }).count(), 0);
    await panel.getByRole('button', { name: 'Reintentar predicción' }).hover();
    await comprobarAccesibilidad(panel);
    await panel.getByRole('button', { name: 'Ver comparación' }).hover();
    await comprobarAccesibilidad(panel);
  } finally {
    await context.close();
  }
});

test('sin predicción permite seleccionar turno y muestra personas confirmadas y asistencia por separado', async () => {
  const prueba = await pagina();
  prueba.vacio(true);
  prueba.reservasConfirmadas([
    { id: '1', estado: 'Confirmada', franjaId: 'franja-cena', personas: 3 },
    { id: '2', estado: 'Confirmada', franjaId: 'franja-cena', personas: 2 },
    { id: '3', estado: 'Confirmada', franjaId: 'franja-prueba', personas: 4 },
  ]);
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const panel = page.locator('.dashboard-predicciones');
    const dia = await panel.getByLabel('Día', { exact: true }).inputValue();
    const completo = new Intl.DateTimeFormat('es-DO', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    }).format(new Date(`${dia}T00:00:00Z`));
    await panel.getByText(`No hay predicción guardada para el ${completo}. Prueba con otro día.`).waitFor();
    await panel.getByText('Personas con reserva confirmada: 9').waitFor();
    assert.equal(await panel.getByRole('combobox', { name: 'Turno', exact: true }).isDisabled(), false);
    await panel.getByRole('combobox', { name: 'Turno', exact: true }).selectOption('franja-cena');
    await panel.getByText('Personas con reserva confirmada: 5').waitFor();
    await panel.getByText('Asistencia registrada: Pendiente').waitFor();
    const siguiente = new Date(`${dia}T00:00:00Z`);
    siguiente.setUTCDate(siguiente.getUTCDate() + 1);
    await panel.getByLabel('Día', { exact: true }).fill(siguiente.toISOString().slice(0, 10));
    await panel.getByRole('button', { name: 'Ver comparación' }).click();
    await panel.getByText('Personas con reserva confirmada: 5').waitFor();
    assert.equal(await panel.getByRole('combobox', { name: 'Turno', exact: true }).inputValue(), 'franja-cena');
    prueba.fallarReservas(true);
    await panel.getByRole('button', { name: 'Ver comparación' }).click();
    await panel.getByText('No se pudo consultar las reservas confirmadas. Intenta nuevamente.').waitFor();
    await panel.getByText('Personas con reserva confirmada: —').waitFor();
    prueba.fallarReservas(false);
    await panel.getByRole('button', { name: 'Reintentar predicción' }).click();
    await panel.getByText('Personas con reserva confirmada: 5').waitFor();
    assert.equal(await panel.getByText('se generan solas', { exact: false }).count(), 0);
    await comprobarAccesibilidad(panel);
    if (process.env.GIRA_CAPTURAS_DIR) {
      await panel.screenshot({ path: path.join(process.env.GIRA_CAPTURAS_DIR, 'comparacion-sin-prediccion.png') });
    }
  } finally {
    await context.close();
  }
});

test('un fallo de indicadores no muestra valores anteriores y permite reintentar', async () => {
  const prueba = await pagina();
  const { page, context } = prueba;
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    const tarjeta = page.locator('.dashboard-stat').filter({ hasText: 'Alertas abiertas' }).locator('strong');
    await page.waitForFunction(() => [...document.querySelectorAll('.dashboard-stat')]
      .some((e) => e.textContent.includes('Alertas abiertas') && e.querySelector('strong')?.textContent === '0'));
    prueba.fallarKpis(true);
    const hasta = await page.getByLabel('Hasta', { exact: true }).inputValue();
    await page.getByLabel('Desde', { exact: true }).fill(hasta);
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await page.getByText('No se pudo consultar los indicadores. Intenta nuevamente.', { exact: false }).waitFor();
    assert.equal(await tarjeta.innerText(), '—');
    prueba.fallarKpis(false);
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.dashboard-stat')]
      .some((e) => e.textContent.includes('Alertas abiertas') && e.querySelector('strong')?.textContent === '0'));
  } finally {
    await context.close();
  }
});

test('sin sesión o con rol no autorizado no muestra el dashboard ni solicita sus datos', async () => {
  for (const role of [null, 'Supervisor']) {
    const { page, context, consultas } = await pagina(role);
    try {
      await page.goto(`${base}/gerencia/dashboard`);
      await page.waitForURL(role ? '**/acceso-denegado' : '**/login');
      assert.equal(await page.getByRole('heading', { name: 'Dashboard gerencial' }).count(), 0);
      assert.equal(consultas.some((url) => url.startsWith('/api/analitica/')), false);
    } finally {
      await context.close();
    }
  }
});

test('el dashboard no muestra ni consulta el calendario de feriados', async () => {
  const { page, context, consultas } = await pagina();
  try {
    await page.goto(`${base}/gerencia/dashboard`);
    await page.getByRole('heading', { name: 'Dashboard gerencial' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Calendario de feriados y cierres' }).count(), 0);
    assert.equal(consultas.includes('/api/feriados'), false);
  } finally {
    await context.close();
  }
});

test('el avance usa historial real por franja y actualizar no solicita entrenamiento', async () => {
  const prueba = await pagina();
  prueba.historialAvance([
    { franjaHorariaId: 'franja-prueba', totalComensales: 4 },
    { franjaHorariaId: 'franja-cena', totalComensales: 0 },
  ]);
  try {
    await prueba.page.goto(`${base}/gerencia/dashboard`);
    const panel = prueba.page.locator('.dashboard-modelos');
    await panel.getByText('1 de 30 días con comensales · faltan 29').waitFor();
    await panel.getByText('0 de 30 días con comensales · faltan 30').waitFor();
    assert.equal(await panel.locator('progress').count(), 2);
    await panel.getByText('Modelo activo').waitFor();
    assert.equal(await panel.getByText('Ver detalles técnicos').count(), 0);
    assert.equal(await panel.getByRole('button', { name: 'Solicitar entrenamiento' }).count(), 0);
    assert.equal(await panel.getByRole('button', { name: 'Reactivar versión' }).count(), 0);
    assert.equal(await panel.getByText('Cerrada', { exact: true }).count(), 0);
    assert.equal(await panel.getByLabel('Avance de Almuerzo').getAttribute('value'), '1');
    await panel.getByRole('button', { name: 'Actualizar ahora' }).click();
    await panel.getByText('1 de 30 días con comensales · faltan 29').waitFor();
    assert.equal(prueba.consultas.filter((ruta) => ruta === '/api/analitica/modelos/entrenamientos').length, 0);
  } finally {
    await prueba.context.close();
  }
});

test('el avance informa errores sin mostrarlos como cero y permite reintentar', async () => {
  const prueba = await pagina();
  prueba.fallarAvance(true);
  try {
    await prueba.page.goto(`${base}/gerencia/dashboard`);
    const panel = prueba.page.locator('.dashboard-modelos');
    await panel.getByText('No se pudo consultar el avance del entrenamiento. Intenta nuevamente.').waitFor();
    assert.equal(await panel.locator('progress').count(), 0);
    prueba.fallarAvance(false);
    await panel.getByRole('button', { name: 'Reintentar avance' }).click();
    await panel.locator('progress').first().waitFor();
    assert.equal(await panel.locator('progress').count(), 2);
  } finally {
    await prueba.context.close();
  }
});

test('el dashboard es responsive y sus acciones se operan por teclado', async () => {
  const { page, context } = await pagina();
  const erroresConsola = [];
  page.on('console', (mensaje) => {
    if (mensaje.type() === 'error' && !mensaje.text().includes('The connection was stopped during negotiation.'))
      erroresConsola.push(mensaje.text());
  });
  page.on('pageerror', (error) => erroresConsola.push(error.message));

  try {
    await page.goto(`${base}/gerencia/dashboard`);
    await page.getByRole('heading', { name: 'Dashboard gerencial' }).waitFor();
    await page.addStyleTag({ content: 'html { scrollbar-gutter: stable; }' });

    for (const viewport of [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(viewport);
      const resultado = await page.evaluate(() => {
        const rectangulos = [...document.querySelectorAll('.dashboard-stats .dashboard-stat')]
          .map((elemento) => elemento.getBoundingClientRect().toJSON());
        const controles = [...document.querySelectorAll('.dashboard input, .dashboard button, .dashboard a')]
          .filter((elemento) => elemento.getClientRects().length > 0)
          .filter((elemento) => !elemento.closest('.dashboard-afluencia-tabla-contenedor'))
          .map((elemento) => elemento.getBoundingClientRect().toJSON());
        return {
          anchoDocumento: document.documentElement.scrollWidth,
          anchoVentana: document.documentElement.clientWidth,
          fueraDePantalla: controles.some((rectangulo) =>
            rectangulo.left < 0 || rectangulo.right > document.documentElement.clientWidth),
          navegacionFuera: window.innerWidth <= 760 && [...document.querySelectorAll('.side-nav .nav-link')]
            .some((elemento) => {
              const rectangulo = elemento.getBoundingClientRect();
              return rectangulo.left < 0 || rectangulo.right > document.documentElement.clientWidth;
            }),
          seSuperponen: rectangulos.some((a, indice) => rectangulos.slice(indice + 1).some((b) =>
            Math.min(a.right, b.right) > Math.max(a.left, b.left)
            && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top))),
        };
      });

      assert.ok(resultado.anchoDocumento <= resultado.anchoVentana, `Desbordamiento horizontal en ${viewport.width}px`);
      assert.equal(resultado.fueraDePantalla, false, `Control fuera de pantalla en ${viewport.width}px`);
      assert.equal(resultado.navegacionFuera, false, `Navegación fuera de pantalla en ${viewport.width}px`);
      assert.equal(resultado.seSuperponen, false, `Tarjetas superpuestas en ${viewport.width}px`);
    }

    const fechaPrediccion = page.getByLabel('Día', { exact: true });
    await fechaPrediccion.focus();
    const accion = page.getByRole('button', { name: 'Ver comparación' });
    for (let intento = 0; intento < 5
      && !await accion.evaluate((elemento) => elemento === document.activeElement); intento++) {
      await page.keyboard.press('Tab');
    }
    assert.equal(await accion.evaluate((elemento) => elemento === document.activeElement), true,
      `El foco quedó en ${await page.evaluate(() => document.activeElement?.outerHTML)}`);
    assert.ok(Number.parseFloat(await accion.evaluate((elemento) => getComputedStyle(elemento).outlineWidth)) >= 2);
    await page.keyboard.press('Enter');
    await page.locator('.dashboard-comparacion h3').waitFor();
    assert.deepEqual(erroresConsola, []);
  } finally {
    await context.close();
  }
});
