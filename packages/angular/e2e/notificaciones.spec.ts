import { expect, Page, Route, test } from '@playwright/test';
import {
  API, ApiOverrides, CLAVE_ADMIN_CLIENTE, CLIENTE_DEMO, clientesDemo, consentRecord, DEMO_ADMIN, DEMO_USER, fail,
  fulfillJson, haceMinutos, LiquidacionMock, liquidacionSintetica, mockNotificaciones, NotificacionMock,
  notificacionSintetica, ok, setupPage,
} from './support';
import {
  INACTIVIDAD_MAXIMA_MS, INTERVALO_SONDEO_MS,
} from '../src/app/core/notificaciones/sondeo';

// Centro de notificaciones (SPEC 11, F1–F4): campana, panel, textos, anuncios y banda "Sin conexión". Servidor:
// configuración "e2e" (ng serve, sin service worker). API mockeada con page.route. Los textos en inglés y portugués
// se prueban sobre el build (pwa.spec.ts), que tiene los 3 idiomas.

type Usuario = Record<string, unknown>;

const KIOSCO = clientesDemo().find((c) => c.nombre === 'Kiosco Sur')!;

const campana = (page: Page) => page.locator('cc-centro-notificaciones .cc-campana-boton');
const insignia = (page: Page) => page.locator('cc-centro-notificaciones .cc-campana-insignia');
const panel = (page: Page) => page.locator('.cc-notificaciones-popover .cc-notificaciones');
const items = (page: Page) => panel(page).locator('.cc-notificacion');
const panelLiquidacion = (page: Page) => page.locator('liquidacion-panel .panel.open');
const toast = (page: Page) => page.locator('.dx-toast-message');

/** El número de liquidación va con guiones y espacio que no cortan (U+2011 y U+00A0): para comparar, los de siempre. */
const sinNoCortes = (texto: string) => texto.replace(/\u2011/g, '-').replace(/\u00a0/g, ' ');

/** Detalle de una liquidación (GET /api/Liquidaciones/{id}) para el panel de Historial. */
function detalle(l: LiquidacionMock) {
  return {
    id: l.id, procesadora: l.procesadora, formato: 'Pdf', numeroLiquidacion: l.numeroLiquidacion, fechaLiquidacion: '2026-11-30',
    periodoDesde: '2026-11-01', periodoHasta: '2026-11-30', numeroComercio: '123456', importeBruto: 10000, importeNeto: 8700,
    netoCalculado: 8700, diferencia: 0, totalDeducciones: -1300, nombreArchivo: 'liquidacion.pdf', subidoPor: l.subidoPor,
    fechaCarga: l.fechaCarga, conceptos: [],
  };
}

function apiDetalle(l: LiquidacionMock): ApiOverrides {
  return { [`GET /api/Liquidaciones/${l.id}`]: (route: Route) => fulfillJson(route, 200, ok(detalle(l))) };
}

interface Preparacion {
  usuario?: Usuario;
  /** Cliente elegido en el selector del administrador. */
  cliente?: { id: string; nombre: string };
}

/** Sesión, consentimiento y cliente antes de que arranque la app (solo en la primera carga de la pestaña). */
async function preparar(page: Page, { usuario = DEMO_USER, cliente }: Preparacion = {}): Promise<void> {
  await page.addInitScript(({ usuarioJson, consentimiento, claveCliente, clienteJson }) => {
    if (sessionStorage.getItem('__e2e-preparado')) {
      return;
    }
    sessionStorage.setItem('__e2e-preparado', '1');
    localStorage.setItem('cc-consent', consentimiento);
    localStorage.setItem('currentUser', usuarioJson);
    if (clienteJson) {
      localStorage.setItem(claveCliente, clienteJson);
    }
  }, {
    usuarioJson: JSON.stringify(usuario),
    consentimiento: consentRecord('denied'),
    claveCliente: CLAVE_ADMIN_CLIENTE,
    clienteJson: cliente ? JSON.stringify(cliente) : '',
  });
}

async function abrir(page: Page, ruta: string, preparacion: Preparacion = {}, overrides: ApiOverrides = {}): Promise<void> {
  await setupPage(page, overrides);
  await preparar(page, preparacion);
  await page.goto(`/#/${ruta}`);
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
  await expect(campana(page)).toBeVisible();
}

async function abrirPanel(page: Page): Promise<void> {
  await campana(page).click();
  await expect(panel(page)).toBeVisible();
}

/** Lista con una de cada tipo (y los dos casos de pendientes), de la más nueva a la más vieja. */
function unaDeCadaTipo(): NotificacionMock[] {
  const base = (id: number, tipo: NotificacionMock['tipo'], datos: Record<string, unknown>, enlace: string | null) => ({
    id, tipo, datos, enlace, fecha: haceMinutos(id), leida: false,
  });
  const liq = { procesadora: 'MercadoPago', numero: '0001-123' };
  return [
    base(1, 'LiquidacionNueva', { ...liq, autor: 'Ana Pérez' }, '/liquidaciones/historial?id=a'),
    base(2, 'LiquidacionNueva', { ...liq, autor: 'Ana Pérez', pendientes: 1 }, '/liquidaciones/historial?id=a'),
    base(3, 'LiquidacionNueva', { ...liq, autor: 'Ana Pérez', pendientes: 4 }, '/liquidaciones/historial?id=a'),
    base(4, 'ConceptosSinClasificar', { ...liq, cliente: 'Kiosco Sur', pendientes: 1 }, null),
    base(5, 'ConceptosSinClasificar', { ...liq, cliente: 'Kiosco Sur', pendientes: 3 }, null),
    base(6, 'LiquidacionBorrada', { procesadora: 'Payway', numero: '77' }, null),
    base(7, 'ClienteReactivado', { cliente: 'Kiosco Sur' }, null),
    base(8, 'ClaveCambiada', { porAdmin: false }, '/mi-cuenta'),
    base(9, 'Anuncio', { titulo: 'Mantenimiento', mensaje: 'El <b>sábado</b> no hay servicio.' }, null),
  ];
}

// ======================================================================================================
// F1 — Campana
// ======================================================================================================

test.describe('campana (F1)', () => {
  for (const [cantidad, texto] of [[3, '3'], [9, '9'], [12, '9+']] as const) {
    test(`con ${cantidad} sin leer la insignia dice "${texto}" y el aria-label la cantidad`, async ({ page }) => {
      await abrir(page, 'liquidaciones/importar', {}, {
        'GET /api/Notificaciones/no-leidas': (route) => fulfillJson(route, 200, ok({ cantidad })),
      });
      await expect(insignia(page)).toHaveText(texto);
      await expect(campana(page)).toHaveAttribute('aria-label', `Notificaciones: ${cantidad} sin leer`);
      await expect(campana(page)).toHaveAttribute('aria-haspopup', 'dialog');
      await expect(campana(page)).toHaveAttribute('aria-expanded', 'false');
    });
  }

  test('con 0 sin leer no hay insignia y el aria-label es "Notificaciones"', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar');
    await expect(campana(page)).toHaveAttribute('aria-label', 'Notificaciones');
    await expect(insignia(page)).toHaveCount(0);
    // El glifo es belloutline: el bell de Fluent trae un punto fijo que parece "hay novedades".
    await expect(campana(page).locator('.dx-icon-belloutline')).toHaveCount(1);
    await expect(campana(page).locator('.dx-icon-bell')).toHaveCount(0);
    // Va antes del selector de idioma, en las acciones del toolbar.
    const orden = await page.locator('.cc-toolbar-acciones > *').evaluateAll((hijos) => hijos.map((h) => h.tagName.toLowerCase()));
    expect(orden.indexOf('cc-centro-notificaciones')).toBeLessThan(orden.indexOf('language-switcher'));
    const caja = await campana(page).boundingBox();
    expect(Math.round(caja!.height)).toBe(32);
    expect(Math.round(caja!.width)).toBe(32);
  });

  test('consulta no-leidas cada 60 s con la pestaña visible y activa, y al volver a la pestaña', async ({ page }) => {
    const pedidos: string[] = [];
    let cantidad = 0;
    page.on('request', (request) => {
      if (request.method() === 'GET' && request.url().endsWith('/api/Notificaciones/no-leidas')) {
        pedidos.push(request.url());
      }
    });
    await page.clock.install();
    await abrir(page, 'liquidaciones/importar', {}, {
      'GET /api/Notificaciones/no-leidas': (route) => fulfillJson(route, 200, ok({ cantidad })),
    });
    await expect.poll(() => pedidos.length).toBe(1);
    // Cuando sube la cantidad la campana se mece una vez.
    await page.evaluate(() => {
      const ventana = window as unknown as { __sono?: boolean };
      new MutationObserver(() => {
        if (document.querySelector('.cc-campana[data-sonando="si"]')) {
          ventana.__sono = true;
        }
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-sonando'] });
    });

    cantidad = 2;
    await page.clock.fastForward(INTERVALO_SONDEO_MS);
    await expect.poll(() => pedidos.length).toBe(2);
    await expect(insignia(page)).toHaveText('2');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sono?: boolean }).__sono === true)).toBe(true);

    // Pestaña oculta: no consulta.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.fastForward('03:00');
    await page.waitForTimeout(300);
    expect(pedidos).toHaveLength(2);

    // Al volver a la pestaña consulta enseguida, y el intervalo sigue.
    await page.evaluate(() => {
      delete (document as unknown as { visibilityState?: string }).visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => pedidos.length).toBe(3);
    await page.clock.fastForward(INTERVALO_SONDEO_MS);
    await expect.poll(() => pedidos.length).toBe(4);
  });

  test('sin actividad durante más de 10 minutos deja de consultar; un clic vuelve a consultar enseguida', async ({ page }) => {
    const pedidos: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'GET' && request.url().endsWith('/api/Notificaciones/no-leidas')) {
        pedidos.push(request.url());
      }
    });
    await page.clock.install();
    await abrir(page, 'liquidaciones/importar');
    await expect.poll(() => pedidos.length).toBe(1);

    // Pestaña visible pero quieta más de 10 minutos: el intervalo sigue corriendo y no consulta (cuota de Azure SQL).
    await page.clock.fastForward(INACTIVIDAD_MAXIMA_MS + INTERVALO_SONDEO_MS);
    await page.clock.fastForward(INTERVALO_SONDEO_MS);
    await page.clock.fastForward(INTERVALO_SONDEO_MS);
    await page.waitForTimeout(300);
    expect(pedidos).toHaveLength(1);

    // Un clic es actividad: consulta enseguida, sin esperar al intervalo, y el intervalo vuelve a consultar.
    await page.locator('.cc-toolbar-ubicacion').click();
    await expect.poll(() => pedidos.length).toBe(2);
    await page.clock.fastForward(INTERVALO_SONDEO_MS);
    await expect.poll(() => pedidos.length).toBe(3);
  });

  test('con movimiento reducido la campana no se mece', async ({ page }) => {
    let cantidad = 0;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install();
    await abrir(page, 'liquidaciones/importar', {}, {
      'GET /api/Notificaciones/no-leidas': (route) => fulfillJson(route, 200, ok({ cantidad })),
    });
    await page.evaluate(() => {
      const ventana = window as unknown as { __sono?: boolean };
      new MutationObserver(() => {
        if (document.querySelector('.cc-campana[data-sonando]')) {
          ventana.__sono = true;
        }
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-sonando'] });
    });
    cantidad = 5;
    await page.clock.fastForward(INTERVALO_SONDEO_MS);
    await expect(insignia(page)).toHaveText('5');
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => (window as unknown as { __sono?: boolean }).__sono === true)).toBe(false);
    const animaciones = await page.locator('.cc-campana .dx-icon, .cc-campana-insignia').evaluateAll(
      (elementos) => elementos.flatMap((e) => e.getAnimations()).filter((a) => a.playState === 'running').length,
    );
    expect(animaciones).toBe(0);

    // El panel aparece sin escala (sin animación de entrada).
    await campana(page).click();
    const escala = await page.locator('.cc-notificaciones-popover .dx-overlay-content').evaluate((contenido) => {
      const matriz = new DOMMatrixReadOnly(getComputedStyle(contenido).transform);
      return { a: matriz.a, d: matriz.d, opacidad: getComputedStyle(contenido).opacity };
    });
    expect(escala).toEqual({ a: 1, d: 1, opacidad: '1' });
  });
});

// ======================================================================================================
// F2 — Panel
// ======================================================================================================

test.describe('panel (F2)', () => {
  test('lista 20, "Cargar más" trae las siguientes y "Marcar todas como leídas" deja la insignia en 0', async ({ page }) => {
    const { api, estado } = mockNotificaciones(Array.from({ length: 25 }, (_, i) => notificacionSintetica(i, { leida: i >= 12 })));
    await abrir(page, 'liquidaciones/importar', {}, api);
    await expect(insignia(page)).toHaveText('9+');

    await abrirPanel(page);
    await expect(campana(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(panel(page)).toHaveAttribute('role', 'dialog');
    await expect(panel(page).getByRole('heading', { name: 'Notificaciones' })).toBeVisible();
    await expect(items(page)).toHaveCount(20);
    await expect(panel(page).locator('.cc-notificacion.is-no-leida')).toHaveCount(12);
    expect(sinNoCortes((await items(page).first().locator('.cc-notificacion-texto').textContent()) ?? ''))
      .toContain('Ana Pérez importó la liquidación N.º E2E-000001');
    await expect(items(page).first().locator('time')).toHaveText('hace 5 minutos');
    // Sin leer: el punto esmeralda lleva el texto para lectores de pantalla.
    await expect(items(page).first().locator('.cc-notificacion-punto')).toHaveText('Sin leer');
    expect(estado.pedidos).toContain('GET /api/Notificaciones?skip=0&take=20');

    const mas = panel(page).getByRole('button', { name: 'Cargar más' });
    await mas.click();
    await expect(items(page)).toHaveCount(25);
    await expect(mas).toHaveCount(0);
    expect(estado.pedidos).toContain('GET /api/Notificaciones?skip=20&take=20');

    const todas = panel(page).getByRole('button', { name: 'Marcar todas como leídas' });
    await todas.click();
    await expect(insignia(page)).toHaveCount(0);
    await expect(campana(page)).toHaveAttribute('aria-label', 'Notificaciones');
    await expect(panel(page).locator('.cc-notificacion.is-no-leida')).toHaveCount(0);
    await expect(todas).toHaveAttribute('aria-disabled', 'true');
    expect(estado.pedidos).toContain('POST /api/Notificaciones/leidas');
  });

  test('al abrir el foco va al primer ítem; Esc cierra y devuelve el foco a la campana', async ({ page }) => {
    const { api } = mockNotificaciones([notificacionSintetica(0), notificacionSintetica(1)]);
    await abrir(page, 'liquidaciones/importar', {}, api);
    await abrirPanel(page);
    await expect(items(page).first()).toBeFocused();
    // Abierto con el puntero, el primer ítem tiene el foco pero no el anillo (si no, parece elegido).
    const anillo = (indice: number) => items(page).nth(indice).evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(await anillo(0)).toBe('none');
    await page.keyboard.press('Tab');
    await expect(items(page).nth(1)).toBeFocused();
    expect(await anillo(1)).toBe('solid');
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(campana(page)).toBeFocused();
    await expect(campana(page)).toHaveAttribute('aria-expanded', 'false');

    // Con el teclado: Enter sobre la campana lo abre otra vez, y el primer ítem muestra el anillo.
    await page.keyboard.press('Enter');
    await expect(panel(page)).toBeVisible();
    await expect(items(page).first()).toBeFocused();
    expect(await anillo(0)).toBe('solid');
    // Un clic fuera lo cierra.
    await page.locator('.cc-toolbar-ubicacion').click();
    await expect(panel(page)).toBeHidden();
  });

  for (const [ancho, alto] of [[1366, 860], [390, 844]] as const) {
    test(`la rueda desplaza solo el cuerpo del panel: la cabecera queda fija y "Cargar más" se alcanza (${ancho} px)`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: alto });
      const { api } = mockNotificaciones(Array.from({ length: 25 }, (_, i) => notificacionSintetica(i)));
      await abrir(page, 'liquidaciones/importar', {}, api);
      await abrirPanel(page);
      await expect(items(page)).toHaveCount(20);
      // El foco llega al primer ítem en onShown: la animación de entrada (escala y desplazamiento) ya terminó.
      await expect(items(page).first()).toBeFocused();
      const cuerpo = panel(page).locator('.cc-notificaciones-cuerpo');
      const cabecera = panel(page).locator('.cc-notificaciones-cabecera');
      const scrolls = () => page.evaluate(() => ({
        cuerpo: document.querySelector('.cc-notificaciones-cuerpo')!.scrollTop,
        contenido: document.querySelector('.cc-notificaciones-popover .dx-popup-content')!.scrollTop,
      }));
      // La columna es flex (antes la regla flow-root de DevExtreme le ganaba y scrolleaba .dx-popup-content).
      expect(await panel(page).evaluate((p) => getComputedStyle(p).display)).toBe('flex');
      const yCabecera = (await cabecera.boundingBox())!.y;

      const caja = (await cuerpo.boundingBox())!;
      await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
      await page.mouse.wheel(0, 400);
      await expect.poll(async () => (await scrolls()).cuerpo).toBeGreaterThan(300);
      expect((await scrolls()).contenido).toBe(0);
      expect((await cabecera.boundingBox())!.y).toBe(yCabecera);

      // Hasta el final: "Cargar más" queda dentro del panel y se toca con el puntero.
      await page.mouse.wheel(0, 5000);
      const mas = panel(page).getByRole('button', { name: 'Cargar más' });
      await expect(mas).toBeInViewport({ ratio: 1 });
      const popover = (await page.locator('.cc-notificaciones-popover .dx-overlay-content').boundingBox())!;
      const boton = (await mas.boundingBox())!;
      expect(boton.y + boton.height).toBeLessThanOrEqual(popover.y + popover.height);
      expect((await cabecera.boundingBox())!.y).toBe(yCabecera);
      await page.mouse.click(boton.x + boton.width / 2, boton.y + boton.height / 2);
      await expect(items(page)).toHaveCount(25);
    });
  }

  test('Tab desde el último control y Shift+Tab desde el primero cierran el panel y vuelven a la campana', async ({ page }) => {
    const { api } = mockNotificaciones(Array.from({ length: 25 }, (_, i) => notificacionSintetica(i)));
    await abrir(page, 'liquidaciones/importar', {}, api);
    await campana(page).focus();
    await page.keyboard.press('Enter');
    await expect(items(page).first()).toBeFocused();

    // Shift+Tab desde "Marcar todas como leídas" (el primer control).
    await page.keyboard.press('Shift+Tab');
    await expect(panel(page).getByRole('button', { name: 'Marcar todas como leídas' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(panel(page)).toBeHidden();
    await expect(campana(page)).toBeFocused();
    await expect(campana(page)).toHaveAttribute('aria-expanded', 'false');

    // Tab desde "Cargar más" (el último).
    await page.keyboard.press('Enter');
    await expect(items(page).first()).toBeFocused();
    await panel(page).getByRole('button', { name: 'Cargar más' }).focus();
    await page.keyboard.press('Tab');
    await expect(panel(page)).toBeHidden();
    await expect(campana(page)).toBeFocused();
    // Y el orden sigue desde el toolbar: el próximo Tab va al selector de idioma.
    await page.keyboard.press('Tab');
    await expect.poll(() => page.evaluate(() => {
      const activo = document.activeElement;
      return activo?.closest('language-switcher') ? 'idioma' : `${activo?.tagName}.${activo?.className}`;
    })).toBe('idioma');
  });

  test('si el foco pasa a otro control de la página, el panel se cierra sin moverlo', async ({ page }) => {
    const { api } = mockNotificaciones([notificacionSintetica(0), notificacionSintetica(1)]);
    await abrir(page, 'liquidaciones/importar', {}, api);
    await abrirPanel(page);
    await expect(items(page).first()).toBeFocused();
    const destino = page.locator('.cc-sidebar a').first();
    await destino.focus();
    await expect(panel(page)).toBeHidden();
    await expect(destino).toBeFocused();
    await expect(campana(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('abierta, la campana se distingue del toolbar en claro y en oscuro', async ({ page }) => {
    for (const tema of ['light', 'dark']) {
      await page.addInitScript((valor) => localStorage.setItem('app-theme', valor), tema);
      await abrir(page, 'liquidaciones/importar');
      await campana(page).click();
      await expect(panel(page)).toBeVisible();
      await page.mouse.move(5, 500);
      const fondo = await campana(page).evaluate((b) => getComputedStyle(b).backgroundColor);
      expect(fondo, tema).not.toBe('rgba(0, 0, 0, 0)');
      expect(fondo, tema).not.toBe(await page.locator('.cc-toolbar').evaluate((t) => getComputedStyle(t).backgroundColor));
      await page.keyboard.press('Escape');
    }
  });

  test('sin notificaciones muestra "No tenés notificaciones."', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar');
    await abrirPanel(page);
    await expect(panel(page).locator('cc-estado-vacio')).toContainText('No tenés notificaciones.');
    await expect(panel(page).locator('cc-estado-vacio')).toContainText('Acá vas a ver lo que pase en tu cuenta.');
    // Sin ítems no hay nada que marcar: la cabecera queda con el título solo (y el mismo alto).
    await expect(panel(page).getByRole('button', { name: 'Marcar todas como leídas' })).toHaveCount(0);
    // Con poll: mientras dura la animación de entrada el panel está escalado.
    await expect.poll(async () => Math.round((await panel(page).locator('.cc-notificaciones-cabecera').boundingBox())!.height))
      .toBe(53);
  });

  test('con un error de carga muestra el estado de error y "Reintentar" vuelve a pedir', async ({ page }) => {
    const { api } = mockNotificaciones([notificacionSintetica(0)]);
    let fallar = true;
    await abrir(page, 'liquidaciones/importar', {}, {
      ...api,
      'GET /api/Notificaciones': async (route) => {
        if (fallar) {
          await fulfillJson(route, 500, fail('Error inesperado.'));
          return;
        }
        await api['GET /api/Notificaciones'](route);
      },
    });
    await abrirPanel(page);
    const error = panel(page).locator('cc-estado-vacio');
    await expect(error).toContainText('No pudimos cargar las notificaciones.');
    const reintentar = panel(page).getByRole('button', { name: 'Reintentar' });
    await expect(reintentar).toBeFocused();
    await expect(panel(page).getByRole('button', { name: 'Marcar todas como leídas' })).toHaveCount(0);
    fallar = false;
    await reintentar.click();
    await expect(items(page)).toHaveCount(1);
    await expect(error).toHaveCount(0);
  });

  test('tocar una LiquidacionNueva la marca como leída y abre Historial con el panel de esa liquidación', async ({ page }) => {
    const liquidacion = liquidacionSintetica(0);
    const { api, estado } = mockNotificaciones([notificacionSintetica(0), notificacionSintetica(1)]);
    await abrir(page, 'liquidaciones/importar', {}, { ...api, ...apiDetalle(liquidacion) });
    await expect(insignia(page)).toHaveText('2');
    await abrirPanel(page);
    await items(page).first().click();
    await expect(panel(page)).toBeHidden();
    await expect(insignia(page)).toHaveText('1');
    await expect(page).toHaveURL(new RegExp(`#/liquidaciones/historial\\?id=${liquidacion.id}$`));
    await expect(panelLiquidacion(page)).toBeVisible();
    await expect(panelLiquidacion(page)).toContainText(liquidacion.numeroLiquidacion);
    expect(estado.pedidos).toContain('POST /api/Notificaciones/1000/leida');
  });

  test('un Admin que toca ConceptosSinClasificar de otro cliente queda operando en ese cliente, con el panel abierto', async ({ page }) => {
    const liquidacion = { ...liquidacionSintetica(7), clienteNombre: KIOSCO.nombre };
    const notificacion: NotificacionMock = {
      id: 55,
      tipo: 'ConceptosSinClasificar',
      datos: {
        liquidacionId: liquidacion.id, procesadora: 'Getnet', numero: liquidacion.numeroLiquidacion, pendientes: 2,
        clienteId: KIOSCO.id, cliente: KIOSCO.nombre,
      },
      enlace: `/liquidaciones/historial?id=${liquidacion.id}&cliente=${KIOSCO.id}`,
      fecha: haceMinutos(90),
      leida: false,
    };
    const { api, estado } = mockNotificaciones([notificacion]);
    const clientesDelDetalle: string[] = [];
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN, cliente: CLIENTE_DEMO }, {
      ...api,
      [`GET /api/Liquidaciones/${liquidacion.id}`]: async (route) => {
        clientesDelDetalle.push(route.request().headers()['x-cliente-id'] ?? '');
        await fulfillJson(route, 200, ok(detalle(liquidacion)));
      },
    });
    await abrirPanel(page);
    expect(sinNoCortes((await items(page).first().locator('.cc-notificacion-texto').textContent()) ?? '').trim()).toBe(
      `Kiosco Sur: la liquidación N.º ${liquidacion.numeroLiquidacion} de Getnet tiene 2 conceptos sin clasificar.`,
    );
    await expect(items(page).first().locator('time')).toHaveText('hace 1 hora');
    await items(page).first().click();

    await expect(page).toHaveURL(new RegExp(`#/liquidaciones/historial\\?id=${liquidacion.id}$`));
    await expect(toast(page).filter({ hasText: 'Operando como Kiosco Sur.' })).toBeVisible();
    await expect(panelLiquidacion(page)).toBeVisible();
    expect(JSON.parse((await page.evaluate((clave) => localStorage.getItem(clave), CLAVE_ADMIN_CLIENTE))!).id).toBe(KIOSCO.id);
    await expect(page.locator('selector-cliente.cc-toolbar-selector .dx-texteditor-input')).toHaveValue(KIOSCO.nombre);
    expect(clientesDelDetalle.at(-1)).toBe(KIOSCO.id);
    expect(estado.pedidos).toContain('POST /api/Notificaciones/55/leida');
  });

  test('abrir la ruta con ?notificacion= la marca como leída y quita el parámetro de la URL', async ({ page }) => {
    const liquidacion = liquidacionSintetica(3);
    const { api, estado } = mockNotificaciones([notificacionSintetica(3)]);
    // Largo del historial al cargar (about:blank y esta URL): replaceUrl no tiene que sumar una entrada.
    await page.addInitScript(() => {
      (window as unknown as { __largoInicial?: number }).__largoInicial ??= history.length;
    });
    await abrir(page, `liquidaciones/historial?id=${liquidacion.id}&notificacion=997`, {}, { ...api, ...apiDetalle(liquidacion) });
    await expect(page).toHaveURL(new RegExp(`#/liquidaciones/historial\\?id=${liquidacion.id}$`));
    await expect(panelLiquidacion(page)).toBeVisible();
    await expect.poll(() => estado.pedidos).toContain('POST /api/Notificaciones/997/leida');
    await expect(insignia(page)).toHaveCount(0);
    // replaceUrl: la URL con el parámetro no queda en el historial.
    expect(await page.evaluate(() => history.length - (window as unknown as { __largoInicial: number }).__largoInicial)).toBe(0);
    await page.goBack();
    expect(page.url()).not.toContain('notificacion=');
  });
});

// ======================================================================================================
// F3 — Textos
// ======================================================================================================

test('los textos de los 6 tipos (con singular y plural) y un anuncio con <b> como texto', async ({ page }) => {
  const { api } = mockNotificaciones(unaDeCadaTipo());
  await abrir(page, 'liquidaciones/importar', {}, api);
  await abrirPanel(page);
  const crudos = (await items(page).locator('.cc-notificacion-texto').allTextContents()).map((t) => t.trim());
  // El número no se corta: guiones U+2011 y un espacio U+00A0 antes ("N.º" no queda solo al final de un renglón).
  expect(crudos[0]).toContain('N.º\u00a00001\u2011123');
  expect(crudos[5]).toContain('N.º\u00a077 ');
  const textos = crudos.map(sinNoCortes);
  expect(textos).toEqual([
    'Ana Pérez importó la liquidación N.º 0001-123 de Mercado Pago.',
    'Ana Pérez importó la liquidación N.º 0001-123 de Mercado Pago. Tiene 1 concepto sin clasificar.',
    'Ana Pérez importó la liquidación N.º 0001-123 de Mercado Pago. Tiene 4 conceptos sin clasificar.',
    'Kiosco Sur: la liquidación N.º 0001-123 de Mercado Pago tiene 1 concepto sin clasificar.',
    'Kiosco Sur: la liquidación N.º 0001-123 de Mercado Pago tiene 3 conceptos sin clasificar.',
    'CuentaClara borró la liquidación N.º 77 de Payway.',
    'La cuenta de Kiosco Sur volvió a estar activa.',
    'Se cambió la contraseña de tu cuenta. Si no fuiste vos, avisá a CuentaClara.',
    'El <b>sábado</b> no hay servicio.',
  ]);
  const anuncio = items(page).last();
  await expect(anuncio.locator('.cc-notificacion-titulo')).toHaveText('Mantenimiento');
  await expect(anuncio.locator('b')).toHaveCount(0);
  await expect(items(page).first().locator('time')).toHaveText('hace 1 minuto');
});

// ======================================================================================================
// F4 — Anuncios (Admin)
// ======================================================================================================

test.describe('anuncios (F4)', () => {
  // El hijo directo: los mensajes de validación de los editores también son overlays.
  const popupAnuncio = (page: Page) => page.locator('.cc-anuncio-popup > .dx-overlay-content');
  const dialogo = (page: Page) => page.locator('.dx-dialog');

  async function abrirAnuncio(page: Page): Promise<void> {
    await page.locator('.cc-clientes-anuncio').click();
    await expect(popupAnuncio(page)).toBeVisible();
    await expect(popupAnuncio(page).locator('.cc-anuncio-titulo .dx-texteditor-input')).toBeFocused();
  }

  async function escribir(page: Page, titulo: string, mensaje: string): Promise<void> {
    await popupAnuncio(page).locator('.cc-anuncio-titulo .dx-texteditor-input').fill(titulo);
    await popupAnuncio(page).locator('.cc-anuncio-texto textarea').fill(mensaje);
  }

  test('"Para" arranca en el cliente elegido; enviar avisa a cuántos usuarios llegó', async ({ page }) => {
    const enviados: unknown[] = [];
    await abrir(page, 'admin-clientes', { usuario: DEMO_ADMIN, cliente: CLIENTE_DEMO }, {
      'POST /api/Notificaciones/anuncios': async (route) => {
        enviados.push(route.request().postDataJSON());
        await fulfillJson(route, 200, ok({ destinatarios: 3 }));
      },
    });
    const boton = page.locator('.cc-clientes-anuncio');
    await expect(boton).toHaveText('Enviar anuncio');
    await abrirAnuncio(page);
    await expect(popupAnuncio(page).locator('.cc-anuncio-para .dx-texteditor-input')).toHaveValue(CLIENTE_DEMO.nombre);

    // Cada campo lo describe su contador; con un error, primero el error y después el contador.
    const campoTitulo = popupAnuncio(page).locator('.cc-anuncio-titulo input');
    const campoMensaje = popupAnuncio(page).locator('.cc-anuncio-texto textarea');
    const idTitulo = (await popupAnuncio(page).locator('.cc-anuncio-contador-titulo').getAttribute('id'))!;
    const idMensaje = (await popupAnuncio(page).locator('.cc-anuncio-contador').getAttribute('id'))!;
    await expect(campoTitulo).toHaveAttribute('aria-describedby', idTitulo);
    await expect(campoMensaje).toHaveAttribute('aria-describedby', idMensaje);

    // Sin título ni mensaje no envía.
    await popupAnuncio(page).getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(popupAnuncio(page)).toContainText('Escribí el título del anuncio.');
    expect(enviados).toEqual([]);
    await expect(campoTitulo).toHaveAttribute('aria-describedby', new RegExp(`^dx-\\S+ ${idTitulo}$`));

    await escribir(page, 'Mantenimiento', 'El sábado no hay servicio.');
    await expect(popupAnuncio(page).locator('.cc-anuncio-contador')).toHaveText('26/500 caracteres');
    // El Título también lleva su contador (corta en 80).
    await expect(popupAnuncio(page).locator('.cc-anuncio-contador-titulo')).toHaveText('13/80 caracteres');
    // Al irse el error, DevExtreme borra el aria-describedby entero: el contador vuelve a quedar.
    await expect(campoTitulo).toHaveAttribute('aria-describedby', idTitulo);
    await expect(campoMensaje).toHaveAttribute('aria-describedby', idMensaje);
    await popupAnuncio(page).getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(toast(page).filter({ hasText: 'Anuncio enviado a 3 usuarios.' })).toBeVisible();
    expect(enviados).toEqual([{ titulo: 'Mantenimiento', mensaje: 'El sábado no hay servicio.', clienteId: CLIENTE_DEMO.id }]);
    await expect(popupAnuncio(page)).toBeHidden({ timeout: 5_000 });
    await expect(boton).toBeFocused();
  });

  test('"Todos los clientes activos" pide confirmar con "Enviar"; la lista solo ofrece clientes activos', async ({ page }) => {
    const enviados: unknown[] = [];
    const consultas: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/Clientes') {
        consultas.push(new URL(request.url()).search);
      }
    });
    await abrir(page, 'admin-clientes', { usuario: DEMO_ADMIN }, {
      'POST /api/Notificaciones/anuncios': async (route) => {
        enviados.push(route.request().postDataJSON());
        await fulfillJson(route, 200, ok({ destinatarios: 1 }));
      },
    });
    await abrirAnuncio(page);
    // Sin cliente elegido ("Todos los clientes"), arranca en todos.
    const para = popupAnuncio(page).locator('.cc-anuncio-para .dx-texteditor-input');
    await expect(para).toHaveValue('Todos los clientes activos');
    await para.click();
    const opciones = page.locator('.cc-anuncio-para-lista .cc-anuncio-para-opcion').filter({ visible: true });
    await expect(opciones.first()).toHaveText('Todos los clientes activos');
    await expect(opciones.filter({ hasText: 'Distribuidora Norte SRL' })).toHaveCount(0);
    expect(consultas.some((q) => q.includes('estado=activo'))).toBe(true);
    // Esc con la lista desplegada cierra solo la lista, no el popup.
    await page.keyboard.press('Escape');
    await expect(opciones.first()).toBeHidden();
    await expect(popupAnuncio(page)).toBeVisible();

    await escribir(page, 'Feriado', 'El lunes no se procesan liquidaciones.');
    await popupAnuncio(page).getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(dialogo(page)).toContainText('Enviar a todos los clientes');
    // Dice a cuántos clientes llega: los activos de la lista de "Para" (2 de los 3 de clientesDemo).
    await expect(dialogo(page)).toContainText('El anuncio les llega a todos los usuarios de los 2 clientes activos.');
    // Cancelar no envía.
    await dialogo(page).getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(dialogo(page)).toHaveCount(0);
    expect(enviados).toEqual([]);

    await popupAnuncio(page).getByRole('button', { name: 'Enviar', exact: true }).click();
    await dialogo(page).getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(toast(page).filter({ hasText: 'Anuncio enviado a 1 usuario.' })).toBeVisible();
    expect(enviados).toEqual([{ titulo: 'Feriado', mensaje: 'El lunes no se procesan liquidaciones.', clienteId: null }]);
  });

  test('Esc cierra el popup desde cualquier campo y desde el botón cerrar, que se llama "Cerrar"', async ({ page }) => {
    await abrir(page, 'admin-clientes', { usuario: DEMO_ADMIN, cliente: CLIENTE_DEMO });
    const boton = page.locator('.cc-clientes-anuncio');
    for (const campo of ['.cc-anuncio-titulo input', '.cc-anuncio-texto textarea', '.dx-closebutton']) {
      await abrirAnuncio(page);
      await expect(popupAnuncio(page).locator('.dx-closebutton')).toHaveAttribute('aria-label', 'Cerrar');
      await popupAnuncio(page).locator(campo).focus();
      await page.keyboard.press('Escape');
      await expect(popupAnuncio(page), campo).toBeHidden();
      await expect(boton).toBeFocused();
    }
  });

  test('mientras envía, Esc no cierra el popup', async ({ page }) => {
    let responder: () => void = () => undefined;
    await abrir(page, 'admin-clientes', { usuario: DEMO_ADMIN, cliente: CLIENTE_DEMO }, {
      'POST /api/Notificaciones/anuncios': (route) => new Promise<void>((listo) => {
        responder = () => {
          fulfillJson(route, 200, ok({ destinatarios: 2 })).then(listo);
        };
      }),
    });
    await abrirAnuncio(page);
    await escribir(page, 'Aviso', 'Texto');
    await popupAnuncio(page).getByRole('button', { name: 'Enviar', exact: true }).click();
    await popupAnuncio(page).locator('.cc-anuncio-titulo input').focus();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await expect(popupAnuncio(page)).toBeVisible();
    responder();
    await expect(toast(page).filter({ hasText: 'Anuncio enviado a 2 usuarios.' })).toBeVisible();
  });

  test('un error de la API queda en el popup', async ({ page }) => {
    await abrir(page, 'admin-clientes', { usuario: DEMO_ADMIN, cliente: { id: KIOSCO.id, nombre: KIOSCO.nombre } }, {
      'POST /api/Notificaciones/anuncios': (route) => fulfillJson(route, 409, fail('El cliente está suspendido.')),
    });
    await abrirAnuncio(page);
    await escribir(page, 'Aviso', 'Texto');
    await popupAnuncio(page).getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(popupAnuncio(page).getByRole('alert')).toHaveText('El cliente está suspendido.');
    await expect(popupAnuncio(page)).toBeVisible();
  });
});

// ======================================================================================================
// P5 — Banda "Sin conexión" y PWA con ng serve
// ======================================================================================================

test('con la red cortada aparece la banda "Sin conexión", y se va al volver', async ({ page, context }) => {
  await abrir(page, 'liquidaciones/importar');
  const banda = page.locator('cc-banda-app .cc-banda-app');
  await expect(banda).toHaveAttribute('role', 'status');
  await expect(banda.locator('.cc-banda')).toHaveCount(0);
  await context.setOffline(true);
  const sinConexion = banda.locator('.cc-banda[data-tipo="sin-conexion"]');
  await expect(sinConexion.locator('.cc-banda-largo')).toHaveText(
    'Sin conexión. Podés recorrer la app, pero nada se guarda hasta que vuelva.',
  );
  await expect(sinConexion.locator('.cc-banda-corto')).toBeHidden();
  // El borde de abajo va en el color del texto del aviso (pasa 3:1); el fondo lleva el 15 % del ámbar.
  expect(await sinConexion.evaluate((b) => getComputedStyle(b).borderBottomColor)).toBe('rgb(146, 64, 14)');

  // En un celular, el texto corto: un renglón a 390 px.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sinConexion.locator('.cc-banda-corto')).toHaveText('Sin conexión. Nada se guarda hasta que vuelva.');
  await expect(sinConexion.locator('.cc-banda-largo')).toBeHidden();
  expect(Math.round((await sinConexion.boundingBox())!.height)).toBe(44);
  await context.setOffline(false);
  await expect(banda.locator('.cc-banda')).toHaveCount(0);
});

test('con colores forzados el ícono de la banda va en el color del texto', async ({ page, context }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await abrir(page, 'liquidaciones/importar');
  await context.setOffline(true);
  const banda = page.locator('.cc-banda[data-tipo="sin-conexion"]');
  await expect(banda).toBeVisible();
  const colores = await banda.evaluate((b) => ({
    icono: getComputedStyle(b.querySelector('.cc-banda-icono')!).color, texto: getComputedStyle(b).color,
  }));
  expect(colores.icono).toBe(colores.texto);
  await context.setOffline(false);
});

test('a 320 px el idioma queda solo con el globo y la ubicación del toolbar tiene lugar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page, 'mi-cuenta');
  const idioma = page.locator('app-header language-switcher');
  const boton = idioma.locator('.dx-button');
  expect(Math.round((await boton.boundingBox())!.width)).toBe(32);
  // El código queda para los lectores de pantalla; el menú se sigue llamando "Idioma".
  await expect(idioma.locator('.dx-dropdownbutton')).toHaveAttribute('aria-label', 'Idioma');
  await expect(boton).toHaveAccessibleName('Español');
  const pantalla = page.locator('.cc-toolbar-pantalla');
  await expect(pantalla).toHaveText('Mi cuenta');
  expect(await pantalla.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // Desde 400 px vuelve el código.
  await page.setViewportSize({ width: 400, height: 640 });
  await expect.poll(async () => Math.round((await boton.boundingBox())!.width)).toBeGreaterThan(32);
});

test('con ng serve no hay service worker y los pedidos a la API no llevan ngsw-bypass', async ({ page }) => {
  const encabezados: (string | undefined)[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(`${API}/api/`) && request.method() !== 'OPTIONS') {
      encabezados.push(request.headers()['ngsw-bypass']);
    }
  });
  await abrir(page, 'liquidaciones/importar');
  await expect.poll(() => encabezados.length).toBeGreaterThan(0);
  expect(encabezados.filter((valor) => valor !== undefined)).toEqual([]);
  const registros = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  expect(registros).toBe(0);
});
