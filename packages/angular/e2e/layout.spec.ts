import { expect, Locator, Page, Request, Route, test } from '@playwright/test';
import {
  ApiOverrides, CLAVE_ADMIN_CLIENTE, CLIENTE_DEMO, consentRecord, DEMO_ADMIN, DEMO_USER, fail, fulfillJson, LiquidacionMock,
  mockLiquidaciones, mockResumen,
  ok, RESUMEN_VACIO, setupPage,
} from './support';

// Sidebar y toolbar por rol (SPEC 06, Q1): menú por rol, rutas, layout de alto completo, rail, cajón, toolbar,
// usuario, movimiento y accesibilidad. Servidor: configuración "e2e". API mockeada con page.route.

type Usuario = Record<string, unknown>;

const sidebar = (page: Page) => page.locator('nav.cc-sidebar');
const items = (page: Page) => page.locator('.cc-sidebar .dx-treeview-item');
const item = (page: Page, texto: string) => items(page).filter({ hasText: texto });
const indicador = (page: Page) => page.locator('.cc-nav-indicador');
const toolbar = (page: Page) => page.locator('app-header.layout-header');
const botonMenu = (page: Page) => page.locator('.cc-toolbar-menu');

const ITEMS_ADMIN = [
  'Liquidaciones', 'Importar', 'Historial', 'Plan de cuentas',
  'Administración', 'Clientes', 'Roles', 'Usuarios', 'Registro de acciones',
];
const ITEMS_CLIENTE = ['Liquidaciones', 'Importar', 'Historial', 'Plan de cuentas'];

/** PNG de 1×1 px: avatar que carga bien. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** API de las pantallas reales con datos mínimos (más los overrides de cada test). */
function api(overrides: ApiOverrides = {}): ApiOverrides {
  return {
    // Contrato paginado del SPEC 07: { puedeBorrar, items, total } y el resumen de los KPIs.
    'GET /api/Liquidaciones': mockLiquidaciones(),
    'GET /api/Liquidaciones/resumen': mockResumen(RESUMEN_VACIO),
    'GET /api/PlanCuentas': (route) => fulfillJson(route, 200, ok({ puedeEditar: false, cuentas: [] })),
    ...overrides,
  };
}

interface Preparacion {
  usuario?: Usuario | null;
  tema?: 'light' | 'dark';
  sidebar?: 'expandido' | 'rail';
  /** Dónde está la sesión: localStorage ("Recordarme") o sessionStorage. */
  almacenamiento?: 'local' | 'session';
  /** Cliente elegido en el selector del administrador (SPEC 09): sin él, Importar pide elegir uno. */
  cliente?: { id: string; nombre: string };
}

/** Almacenamiento antes de que arranque la app: consentimiento decidido, sesión, tema y estado del sidebar. */
async function preparar(page: Page, {
  usuario = DEMO_USER, tema, sidebar: estado, almacenamiento = 'local', cliente,
}: Preparacion = {}): Promise<void> {
  await page.addInitScript(({ usuarioJson, temaApp, estadoSidebar, enSession, consentimiento, claveCliente, clienteJson }) => {
    // Solo la primera carga de la pestaña: las recargas del test conservan lo que haya cambiado la app.
    if (sessionStorage.getItem('__e2e-preparado')) {
      return;
    }
    sessionStorage.setItem('__e2e-preparado', '1');
    localStorage.setItem('cc-consent', consentimiento);
    if (usuarioJson) {
      (enSession ? sessionStorage : localStorage).setItem('currentUser', usuarioJson);
    }
    if (temaApp) {
      // Un navegador de antes del SPEC 12: sin cc-apariencia (otra pestaña del contexto ya pudo haber migrado).
      localStorage.removeItem('cc-apariencia');
      localStorage.setItem('app-theme', temaApp);
    }
    if (estadoSidebar) {
      localStorage.setItem('cc-sidebar', estadoSidebar);
    }
    if (clienteJson) {
      localStorage.setItem(claveCliente, clienteJson);
    }
  }, {
    usuarioJson: usuario ? JSON.stringify(usuario) : '',
    temaApp: tema ?? '',
    estadoSidebar: estado ?? '',
    enSession: almacenamiento === 'session',
    consentimiento: consentRecord('denied'),
    claveCliente: CLAVE_ADMIN_CLIENTE,
    clienteJson: cliente ? JSON.stringify(cliente) : '',
  });
}

/** Registra cuándo sale #cc-splash del DOM y cuándo empieza la cascada del sidebar (performance.now()). */
async function registrarEntrada(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const ventana = window as unknown as { __splashFuera?: number; __cascada?: number };
    new MutationObserver(() => {
      if (ventana.__splashFuera === undefined && document.body && !document.getElementById('cc-splash')) {
        ventana.__splashFuera = performance.now();
      }
      if (ventana.__cascada === undefined && document.querySelector('.cc-sidebar[data-entrada="animando"]')) {
        ventana.__cascada = performance.now();
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-entrada'] });
  });
}

async function abrir(page: Page, ruta: string, preparacion: Preparacion = {}, overrides: ApiOverrides = {}): Promise<void> {
  await setupPage(page, api(overrides));
  await preparar(page, preparacion);
  await page.goto(`/#/${ruta}`);
  await expect(sidebar(page)).toBeAttached();
}

/** Espera a que la app quede quieta: sin pantalla de carga y con la cascada del sidebar terminada. */
async function esperarQuieto(page: Page): Promise<void> {
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
  await expect(sidebar(page)).toHaveAttribute('data-entrada', 'lista', { timeout: 5_000 });
}

async function textosMenu(page: Page): Promise<string[]> {
  return (await items(page).allTextContents()).map((t) => t.trim());
}

interface Caja { x: number; y: number; width: number; height: number }

async function caja(locator: Locator): Promise<Caja> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box as Caja;
}

/** Animaciones (CSS animations y transitions) en curso del elemento y sus descendientes. */
function animacionesEnCurso(locator: Locator): Promise<{ nombre: string; propiedad: string; retardo: number; duracion: number }[]> {
  return locator.evaluate((el) => el.getAnimations({ subtree: true })
    .filter((a) => a.playState === 'running')
    .map((a) => {
      const timing = a.effect?.getTiming();
      return {
        nombre: (a as CSSAnimation).animationName ?? '',
        propiedad: (a as CSSTransition).transitionProperty ?? '',
        retardo: Number(timing?.delay ?? 0),
        duracion: Number(timing?.duration ?? 0),
      };
    }));
}

/** Contraste WCAG entre el color de texto del elemento y el fondo efectivo detrás (compone fondos translúcidos). */
function contraste(locator: Locator, fondoDe?: string): Promise<number> {
  return locator.evaluate((el, selectorFondo) => {
    const rgba = (texto: string): number[] => {
      // color-mix() se computa como color(srgb r g b / a), con canales de 0 a 1.
      const srgb = /color\(srgb ([^)]+)\)/.exec(texto);
      if (srgb) {
        const p = srgb[1].split(/[ /]+/).filter(Boolean).map(Number);
        return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
      }
      const m = /rgba?\(([^)]+)\)/.exec(texto);
      if (!m) {
        return [255, 255, 255, 1];
      }
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };
    const sobre = (arriba: number[], abajo: number[]): number[] => {
      const a = arriba[3];
      return [0, 1, 2].map((i) => arriba[i] * a + abajo[i] * (1 - a)).concat(1);
    };
    // Fondo efectivo: compone los fondos desde el elemento hacia arriba hasta uno opaco.
    let capas: number[][] = [];
    let nodo: Element | null = selectorFondo ? document.querySelector(selectorFondo) : el;
    while (nodo) {
      const c = rgba(getComputedStyle(nodo).backgroundColor);
      if (c[3] > 0) {
        capas.push(c);
        if (c[3] >= 1) {
          break;
        }
      }
      nodo = nodo.parentElement;
    }
    capas = capas.reverse();
    let fondo = [255, 255, 255, 1];
    for (const capa of capas) {
      fondo = sobre(capa, fondo);
    }
    const texto = sobre(rgba(getComputedStyle(el).color), fondo);
    const lum = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [l1, l2] = [lum(texto), lum(fondo)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  }, fondoDe);
}

test.describe('SPEC 06: menú y rutas por rol', () => {
  test('Admin ve las dos secciones, en orden', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await expect.poll(() => textosMenu(page)).toEqual(ITEMS_ADMIN);
  });

  for (const roles of [['Cliente'], []]) {
    test(`con roles ${JSON.stringify(roles)} solo se ve Liquidaciones`, async ({ page }) => {
      await abrir(page, 'liquidaciones/importar', { usuario: { ...DEMO_USER, roles } });
      await expect.poll(() => textosMenu(page)).toEqual(ITEMS_CLIENTE);
    });
  }

  test('después del login la app abre Importar', async ({ page }) => {
    await setupPage(page, api({ 'POST /api/Users/login': (route) => fulfillJson(route, 200, ok(DEMO_USER)) }));
    await preparar(page, { usuario: null });
    await page.goto('/#/auth/login');
    const inputs = page.locator('.login-form .dx-texteditor-input');
    await inputs.nth(0).fill('demo.user');
    await inputs.nth(1).fill('Clave-123');
    await page.locator('.login-form .btn-sign-in').click();
    await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
  });

  for (const ruta of ['crm-contact-list', 'analytics-dashboard', 'user-profile', 'no-existe']) {
    test(`#/${ruta} redirige a Importar`, async ({ page }) => {
      await abrir(page, ruta, { usuario: DEMO_ADMIN });
      await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
    });
  }

  test('un Cliente que abre Usuarios vuelve a Importar con el aviso y sin pedir /api/Users', async ({ page }) => {
    const pedidos: string[] = [];
    page.on('request', (r: Request) => pedidos.push(`${r.method()} ${new URL(r.url()).pathname}`));
    await abrir(page, 'admin-users-list');
    await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
    await expect(page.locator('.dx-toast-message')).toHaveText('No tenés permiso para ver esa pantalla.');
    expect(pedidos).not.toContain('GET /api/Users');
  });

  test('sin roles guardados, el guard espera a /me: con Admin, Usuarios se abre', async ({ page }) => {
    const { roles: _sinRoles, ...guardado } = DEMO_USER;
    await abrir(page, 'admin-users-list', { usuario: guardado }, {
      'GET /api/Users/me': (route) => fulfillJson(route, 200, ok(DEMO_ADMIN)),
    });
    await expect(page).toHaveURL(/#\/admin-users-list$/);
    await expect(page.locator('.dx-toast-message')).toHaveCount(0);
  });

  for (const almacenamiento of ['local', 'session'] as const) {
    test(`/me con Admin para un Cliente guardado (${almacenamiento}Storage): aparece Administración sin recargar`, async ({ page }) => {
      let responder: (() => void) | undefined;
      const pendiente = new Promise<void>((resolver) => { responder = resolver; });
      await abrir(page, 'liquidaciones/importar', { almacenamiento }, {
        'GET /api/Users/me': async (route: Route) => {
          await pendiente;
          await fulfillJson(route, 200, ok(DEMO_ADMIN));
        },
      });
      await expect.poll(() => textosMenu(page)).toEqual(ITEMS_CLIENTE);
      responder?.();
      await expect.poll(() => textosMenu(page)).toEqual(ITEMS_ADMIN);
      const guardado = await page.evaluate(() => ({
        local: localStorage.getItem('currentUser'),
        session: sessionStorage.getItem('currentUser'),
      }));
      const donde = almacenamiento === 'local' ? guardado.local : guardado.session;
      const otro = almacenamiento === 'local' ? guardado.session : guardado.local;
      expect(JSON.parse(donde ?? '{}').roles).toEqual(['Admin']);
      expect(otro).toBeNull();
    });
  }

  for (const caso of ['500', 'abortada'] as const) {
    test(`/me ${caso}: sigue con el usuario guardado y su menú`, async ({ page }) => {
      await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN }, {
        'GET /api/Users/me': (route) => (caso === '500'
          ? fulfillJson(route, 500, fail('Error interno'))
          : route.abort()),
      });
      await esperarQuieto(page);
      await expect(page).toHaveURL(/#\/liquidaciones\/historial$/);
      await expect.poll(() => textosMenu(page)).toEqual(ITEMS_ADMIN);
    });
  }

  test('/me 401: vuelve al login', async ({ page }) => {
    await setupPage(page, api({ 'GET /api/Users/me': (route) => fulfillJson(route, 401, fail('Sesión inválida')) }));
    await preparar(page);
    await page.goto('/#/liquidaciones/importar');
    await expect(page).toHaveURL(/#\/auth\/login/);
  });

  test('el ítem de la ruta actual queda seleccionado (al cargar y al navegar)', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN });
    const seleccionado = page.locator('.cc-sidebar .dx-treeview-node[aria-selected="true"]');
    await expect(seleccionado).toHaveCount(1);
    await expect(seleccionado).toHaveAttribute('data-item-id', 'liquidaciones-historial');
    await esperarQuieto(page);
    await item(page, 'Roles').click();
    await expect(page).toHaveURL(/#\/admin-role-list$/);
    await expect(seleccionado).toHaveAttribute('data-item-id', 'admin-roles');
  });
});

test.describe('SPEC 06: layout', () => {
  test('a 1440×900 el sidebar ocupa todo el alto y el toolbar empieza a su derecha', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await esperarQuieto(page);
    const s = await caja(sidebar(page));
    const t = await caja(page.locator('.cc-toolbar'));
    expect(s.y).toBe(0);
    expect(Math.round(s.height)).toBe(900);
    expect(Math.round(t.x)).toBe(Math.round(s.x + s.width));
    expect(t.y).toBe(0);
  });

  test('contraer: 248 → 68 px, el contenido se ensancha y se recuerda (recarga, logout y login)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupPage(page, api({ 'POST /api/Users/login': (route) => fulfillJson(route, 200, ok(DEMO_ADMIN)) }));
    await preparar(page, { usuario: DEMO_ADMIN });
    await page.goto('/#/liquidaciones/importar');
    await esperarQuieto(page);
    const rail = page.locator('.cc-sidebar-rail');
    expect(Math.round((await caja(sidebar(page))).width)).toBe(248);
    await expect(rail).toHaveAttribute('aria-expanded', 'true');
    const anchoContenido = (await caja(page.locator('.content'))).width;

    await page.getByRole('button', { name: 'Contraer menú' }).click();
    await expect.poll(async () => Math.round((await caja(sidebar(page))).width)).toBe(68);
    await expect.poll(async () => (await caja(page.locator('.content'))).width).toBeGreaterThan(anchoContenido + 150);
    await expect(rail).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => localStorage.getItem('cc-sidebar'))).toBe('rail');

    await page.reload();
    await esperarQuieto(page);
    expect(Math.round((await caja(sidebar(page))).width)).toBe(68);

    // Logout y login: el estado del sidebar sobrevive.
    await page.locator('.layout-header .user-button').click();
    await page.locator('.user-info-list .dx-list-item').filter({ hasText: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/#\/auth\/login/);
    const inputs = page.locator('.login-form .dx-texteditor-input');
    await inputs.nth(0).fill('demo.user');
    await inputs.nth(1).fill('Clave-123');
    await page.locator('.login-form .btn-sign-in').click();
    await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
    await esperarQuieto(page);
    expect(Math.round((await caja(sidebar(page))).width)).toBe(68);
  });

  test('en rail: sin nombres a la vista, tooltip con el nombre al pasar el mouse o con foco, y un clic navega', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN, sidebar: 'rail' });
    await esperarQuieto(page);
    const texto = page.locator('.cc-sidebar .cc-nav-texto').filter({ hasText: 'Historial' });
    await expect(texto).toHaveCSS('opacity', '0');
    await expect(texto).toBeAttached();

    await item(page, 'Historial').hover();
    const tooltip = page.locator('.cc-nav-tooltip .dx-overlay-content');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveText('Historial');

    await item(page, 'Historial').click();
    await expect(page).toHaveURL(/#\/liquidaciones\/historial$/);

    // Con el foco del teclado también.
    await page.mouse.move(900, 500);
    await page.locator('.cc-sidebar-logo').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowDown');
    await expect(tooltip).toBeVisible();
  });

  for (const [ancho, alto] of [[768, 1024], [390, 844]]) {
    test(`cajón a ${ancho}×${alto}: abre superpuesto, navega y cierra; Esc devuelve el foco`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: alto });
      await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
      await esperarQuieto(page);
      await expect(sidebar(page)).not.toBeInViewport();
      await expect(botonMenu(page)).toHaveAttribute('aria-label', 'Abrir menú');
      // Cerrado, el cajón no recibe el foco (inert): Tab desde el principio va al botón de menú.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press('Tab');
      await expect(botonMenu(page)).toBeFocused();

      await botonMenu(page).click();
      await expect(botonMenu(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('app-side-nav-outer-toolbar')).toHaveAttribute('data-sidebar', 'abierto');
      await expect(sidebar(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.dx-drawer-shader')).toBeVisible();
      // Abierto, el foco pasa al menú.
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.cc-sidebar .dx-treeview'))).toBe(true);
      const s = await caja(sidebar(page));
      expect(Math.round(s.width)).toBe(Math.min(280, Math.round(ancho * 0.85)));

      await item(page, 'Historial').click();
      await expect(page).toHaveURL(/#\/liquidaciones\/historial$/);
      await expect(page.locator('app-side-nav-outer-toolbar')).toHaveAttribute('data-sidebar', 'cerrado');
      await expect(sidebar(page)).not.toBeInViewport();

      await botonMenu(page).click();
      await expect(sidebar(page)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(page.locator('app-side-nav-outer-toolbar')).toHaveAttribute('data-sidebar', 'cerrado');
      await expect(botonMenu(page)).toBeFocused();
      await expect(botonMenu(page)).toHaveAttribute('aria-expanded', 'false');
    });
  }

  for (const [ancho, alto] of [[390, 844], [320, 568]]) {
    test(`sin scroll horizontal a ${ancho}×${alto}`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: alto });
      await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN });
      await esperarQuieto(page);
      const medida = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, ancho: innerWidth }));
      expect(medida.scroll).toBeLessThanOrEqual(medida.ancho);
    });
  }

  for (const caso of ['expandido', 'rail', 'celular'] as const) {
    test(`footer visible al pie del contenido (${caso})`, async ({ page }) => {
      if (caso === 'celular') {
        await page.setViewportSize({ width: 390, height: 844 });
      } else {
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN, sidebar: caso === 'rail' ? 'rail' : 'expandido' });
      await esperarQuieto(page);
      const footer = page.locator('.layout-contenido app-footer');
      await expect(footer).toBeInViewport({ ratio: 1 });
      await expect(footer).toContainText('© ');
      await expect(footer).toContainText('CuentaClara');
      await expect(footer.getByRole('link', { name: 'Política de cookies' })).toBeVisible();
      await expect(footer.getByRole('button', { name: 'Preferencias de cookies' })).toBeVisible();
      const f = await caja(footer);
      const viewport = page.viewportSize();
      expect(Math.round(f.y + f.height)).toBe(viewport?.height);
    });
  }

  test('Historial a 1440×900: una sola barra de scroll vertical', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const muchas = Array.from({ length: 80 }, (_, i) => ({
      id: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
      procesadora: 'MercadoPago',
      numeroLiquidacion: `2026-${i}`,
      fechaLiquidacion: '2026-11-30',
      numeroComercio: '123456',
      importeBruto: 1000,
      totalDeducciones: -100,
      importeNeto: 900,
      sinClasificar: 0,
      subidoPor: 'Demo User',
      fechaCarga: '2026-12-01T10:00:00Z',
    }));
    await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN }, {
      'GET /api/Liquidaciones': mockLiquidaciones({ items: muchas as LiquidacionMock[] }),
    });
    await esperarQuieto(page);
    await expect(page.locator('.dx-data-row').first()).toBeVisible();
    const desbordes = await page.evaluate(() => {
      const scrollea = (el: Element) => {
        const estilo = getComputedStyle(el);
        return /(auto|scroll)/.test(estilo.overflowY) && el.scrollHeight > el.clientHeight + 1;
      };
      return {
        documento: document.documentElement.scrollHeight > innerHeight,
        layout: scrollea(document.querySelector('.layout-contenido') as Element),
        contenido: scrollea(document.querySelector('.content') as Element),
      };
    });
    expect(desbordes).toEqual({ documento: false, layout: false, contenido: false });
  });

  // Desde el SPEC 12 (a pedido) el sidebar también sigue el tema: blanco en claro y azul marino en oscuro.
  test('el sidebar y el toolbar siguen el tema', async ({ page }) => {
    const fondos: Record<string, { sidebar: string; toolbar: string }> = {};
    for (const tema of ['light', 'dark'] as const) {
      const nueva = await page.context().newPage();
      await abrir(nueva, 'liquidaciones/importar', { usuario: DEMO_ADMIN, tema });
      await esperarQuieto(nueva);
      fondos[tema] = {
        sidebar: await sidebar(nueva).evaluate((el) => getComputedStyle(el).backgroundColor),
        toolbar: await nueva.locator('.cc-toolbar').evaluate((el) => getComputedStyle(el).backgroundColor),
      };
      await nueva.close();
    }
    expect(fondos.light.sidebar).toBe('rgb(255, 255, 255)');
    expect(fondos.dark.sidebar).toBe('rgb(15, 23, 42)');
    expect(fondos.dark.toolbar).not.toBe(fondos.light.toolbar);
  });
});

test.describe('SPEC 06: toolbar', () => {
  test('ubicación: sección y pantalla a 1440 px; solo la pantalla a 390 px', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN });
    const ubicacion = page.getByRole('navigation', { name: 'Ubicación' });
    await expect(ubicacion.locator('.cc-toolbar-seccion')).toHaveText('Liquidaciones');
    await expect(ubicacion.locator('.cc-toolbar-pantalla')).toHaveText('Historial');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(ubicacion.locator('.cc-toolbar-seccion')).toBeHidden();
    await expect(ubicacion.locator('.cc-toolbar-pantalla')).toBeVisible();
  });

  test('sin buscador ni la campana de la plantilla', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await expect(toolbar(page)).toBeVisible();
    await expect(page.locator('app-header .global-search-box')).toHaveCount(0);
    // La única campana es la del centro de notificaciones (SPEC 11), con su propia insignia (no .dx-badge).
    await expect(page.locator('app-header .dx-badge')).toHaveCount(0);
    await expect(page.locator('app-header .dx-icon-belloutline')).toHaveCount(1);
    await expect(page.locator('app-header cc-centro-notificaciones .dx-icon-belloutline')).toHaveCount(1);
  });

  for (const [caso, imageUrl] of [['vacía', ''], ['con 404', 'http://localhost:4300/no-existe-avatar.png']]) {
    test(`avatar con iniciales cuando la imagen está ${caso}`, async ({ page }) => {
      await page.route('**/no-existe-avatar.png', (route) => route.fulfill({ status: 404, body: '' }));
      await abrir(page, 'liquidaciones/importar', { usuario: { ...DEMO_USER, imageUrl } });
      const avatar = page.locator('.layout-header .user-button .cc-avatar');
      await expect(avatar.locator('.cc-avatar-iniciales')).toHaveText('DU');
      await expect(avatar.locator('img')).toHaveCount(0);
    });
  }

  test('avatar con la foto cuando la imagen carga', async ({ page }) => {
    await page.route('**/avatar-ok.png', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await abrir(page, 'liquidaciones/importar', { usuario: { ...DEMO_USER, imageUrl: 'http://localhost:4300/avatar-ok.png' } });
    const foto = page.locator('.layout-header .user-button .cc-avatar img');
    await expect(foto).toBeVisible();
    await expect(page.locator('.layout-header .user-button .cc-avatar-iniciales')).toHaveCount(0);
  });

  for (const [usuario, rol] of [[DEMO_ADMIN, 'Administrador'], [DEMO_USER, 'Cliente']] as const) {
    test(`menú de usuario: nombre, email y rol (${rol}); "Mi cuenta" primero y "Cerrar sesión" al final`, async ({ page }) => {
      const logout: string[] = [];
      await abrir(page, 'liquidaciones/importar', { usuario }, {
        'POST /api/Users/logout': async (route) => {
          logout.push('logout');
          await fulfillJson(route, 200, ok(null));
        },
      });
      await expect(page.locator('.layout-header .user-button').getByRole('button', { name: 'Menú de usuario' })).toBeVisible();
      await page.locator('.layout-header .user-button').click();
      const info = page.locator('.user-info');
      await expect(info.locator('.user-name')).toHaveText('Demo User');
      await expect(info.locator('.user-email')).toHaveText('demo@example.com');
      await expect(info.locator('.user-rol')).toHaveText(rol);
      // SPEC 11 (M1): "Mi cuenta" va primero; "Instalar app" solo aparece si el navegador ofrece instalarla.
      const items = page.locator('.user-info-list .dx-list-item');
      await expect(items).toHaveText(['Mi cuenta', 'Cambiar contraseña', 'Cerrar sesión']);
      await items.last().click();
      await expect(page).toHaveURL(/#\/auth\/login/);
      expect(logout).toEqual(['logout']);
    });
  }

  test('al desplazar el contenido el toolbar pasa a data-scroll="si" y vuelve a "no" arriba', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    // Operando como un cliente: en "Todos" Importar solo muestra "Elegí un cliente para importar" y no hay qué desplazar.
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN, cliente: CLIENTE_DEMO });
    await esperarQuieto(page);
    await expect(toolbar(page)).toHaveAttribute('data-scroll', 'no');
    const movido = await page.evaluate(() => {
      const candidatos = [...document.querySelectorAll('.content *')] as HTMLElement[];
      const el = candidatos.find((c) => /(auto|scroll)/.test(getComputedStyle(c).overflowY) && c.scrollHeight > c.clientHeight + 20);
      if (!el) {
        return false;
      }
      el.setAttribute('data-e2e-scroll', '');
      el.scrollTop = 200;
      return true;
    });
    expect(movido).toBe(true);
    await expect(toolbar(page)).toHaveAttribute('data-scroll', 'si');
    await page.locator('[data-e2e-scroll]').evaluate((el) => { el.scrollTop = 0; });
    await expect(toolbar(page)).toHaveAttribute('data-scroll', 'no');
  });
});

test.describe('SPEC 06: movimiento', () => {
  test('al cargar, el indicador ya está sobre el ítem activo y sin animar', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN });
    await expect(sidebar(page)).toHaveClass(/cc-indicador-listo/);
    const transiciones = (await animacionesEnCurso(indicador(page))).filter((a) => a.propiedad === 'transform');
    expect(transiciones).toEqual([]);
    // Los ítems entran en cascada desde 8 px más abajo: la posición se compara con la entrada terminada, y la píldora
    // tampoco se desliza al final (ya estaba en su lugar).
    await expect(sidebar(page)).toHaveAttribute('data-entrada', 'lista');
    expect((await animacionesEnCurso(indicador(page))).filter((a) => a.propiedad === 'transform')).toEqual([]);
    const i = await caja(indicador(page));
    const s = await caja(page.locator('.cc-sidebar .dx-treeview-node[aria-selected="true"] > .dx-treeview-item'));
    expect(Math.abs(i.y - s.y)).toBeLessThanOrEqual(1);
  });

  test('al navegar, el indicador se desliza (transform, ≤ 600 ms) y termina alineado', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await esperarQuieto(page);
    await item(page, 'Historial').click();
    await expect.poll(async () => (await animacionesEnCurso(indicador(page))).some((a) => a.propiedad === 'transform')).toBe(true);
    const transform = (await animacionesEnCurso(indicador(page))).find((a) => a.propiedad === 'transform');
    expect((transform?.retardo ?? 0) + (transform?.duracion ?? 0)).toBeLessThanOrEqual(600);
    await expect.poll(async () => (await animacionesEnCurso(indicador(page))).length).toBe(0);
    const i = await caja(indicador(page));
    const s = await caja(item(page, 'Historial'));
    expect(Math.abs(i.y - s.y)).toBeLessThanOrEqual(1);
  });

  test('cascada con cc-fade-up después de la pantalla de carga; 2 s después, el sidebar quieto', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await registrarEntrada(page);
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await expect(sidebar(page)).toHaveAttribute('data-entrada', 'animando', { timeout: 15_000 });
    const nodos = await page.locator('.cc-sidebar .dx-treeview-node').evaluateAll((lista) => lista.map((n) => {
      const a = n.getAnimations().find((x) => (x as CSSAnimation).animationName === 'cc-fade-up');
      return a ? Number(a.effect?.getTiming().delay ?? 0) : null;
    }));
    expect(nodos.every((d) => d !== null)).toBe(true);
    for (let k = 1; k < nodos.length; k += 1) {
      expect(nodos[k] as number).toBeGreaterThan(nodos[k - 1] as number);
    }
    const tiempos = await page.evaluate(() => {
      const v = window as unknown as { __splashFuera?: number; __cascada?: number };
      return { splash: v.__splashFuera, cascada: v.__cascada };
    });
    expect(tiempos.splash).toBeDefined();
    expect(tiempos.cascada as number).toBeGreaterThanOrEqual(tiempos.splash as number);

    await expect(page.locator('#cc-splash')).toHaveCount(0);
    await page.waitForTimeout(2000);
    expect(await animacionesEnCurso(sidebar(page))).toEqual([]);
  });

  test('spotlight: --cc-spot-x cambia al mover el mouse sobre el sidebar', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await esperarQuieto(page);
    const spot = () => sidebar(page).evaluate((el) => (el as HTMLElement).style.getPropertyValue('--cc-spot-x'));
    await page.mouse.move(40, 400);
    await page.mouse.move(60, 420);
    const antes = await spot();
    await page.mouse.move(200, 600, { steps: 4 });
    await expect.poll(spot).not.toBe(antes);
  });

  test('View Transitions: cc-sidebar, cc-toolbar y cc-page', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    const nombre = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).viewTransitionName);
    expect(await nombre('nav.cc-sidebar')).toBe('cc-sidebar');
    expect(await nombre('app-header.layout-header')).toBe('cc-toolbar');
    expect(await nombre('.content')).toBe('cc-page');
  });

  test('movimiento reducido: sin animaciones en el sidebar y sin spotlight', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await expect(sidebar(page)).toHaveAttribute('data-entrada', 'lista');
    expect(await animacionesEnCurso(sidebar(page))).toEqual([]);
    await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
    expect(await animacionesEnCurso(sidebar(page))).toEqual([]);

    const antes = await caja(indicador(page));
    await item(page, 'Historial').click();
    await expect(page).toHaveURL(/#\/liquidaciones\/historial$/);
    expect(await animacionesEnCurso(sidebar(page))).toEqual([]);
    await expect.poll(async () => (await caja(indicador(page))).y).not.toBe(antes.y);

    await page.mouse.move(40, 400);
    await page.mouse.move(200, 600, { steps: 4 });
    expect(await sidebar(page).evaluate((el) => (el as HTMLElement).style.getPropertyValue('--cc-spot-x'))).toBe('');
  });
});

test.describe('SPEC 06: accesibilidad', () => {
  test('el sidebar es "Navegación principal"', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  });

  test('teclado: del logo al menú, las flechas saltan las secciones, Enter navega y el foco es del acento', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_ADMIN });
    await esperarQuieto(page);
    await page.locator('.cc-sidebar-logo').focus();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.cc-sidebar .dx-treeview'))).toBe(true);

    const enfocado = page.locator('.cc-sidebar .dx-treeview-node.dx-state-focused');
    const vistos: string[] = [];
    for (let k = 0; k < 6; k += 1) {
      await page.keyboard.press('ArrowDown');
      vistos.push((await enfocado.getAttribute('data-item-id')) ?? '');
    }
    expect(vistos.some((id) => id.startsWith('seccion-'))).toBe(false);
    expect(vistos).toContain('admin-roles');

    const contorno = await enfocado.locator('> .dx-treeview-item').evaluate((el) => {
      const s = getComputedStyle(el);
      return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`;
    });
    // En claro (el tema del sistema en el e2e), el esmeralda de texto (SPEC 12: el sidebar sigue el tema).
    expect(contorno).toBe('solid 2px rgb(4, 120, 87)');

    for (let k = 0; k < 6 && (await enfocado.getAttribute('data-item-id')) !== 'admin-roles'; k += 1) {
      await page.keyboard.press('ArrowUp');
    }
    await expect(enfocado).toHaveAttribute('data-item-id', 'admin-roles');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/admin-role-list$/);
  });

  for (const tema of ['light', 'dark'] as const) {
    test(`contraste ≥ 4,5:1 en el sidebar, la ubicación y el menú de usuario (${tema})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN, tema });
      await esperarQuieto(page);
      const medidas: Record<string, number> = {
        item: await contraste(page.locator('.cc-nav-texto').filter({ hasText: 'Importar' }), 'nav.cc-sidebar'),
        activo: await contraste(page.locator('.dx-state-selected .cc-nav-texto'), 'nav.cc-sidebar'),
        seccion: await contraste(page.locator('.cc-nav-seccion-texto').first(), 'nav.cc-sidebar'),
        seccionToolbar: await contraste(page.locator('.cc-toolbar-seccion')),
        pantallaToolbar: await contraste(page.locator('.cc-toolbar-pantalla')),
      };
      await page.locator('.layout-header .user-button').click();
      medidas.nombreUsuario = await contraste(page.locator('.user-info .user-name'));
      medidas.rol = await contraste(page.locator('.user-info .user-rol'));
      for (const [clave, valor] of Object.entries(medidas)) {
        expect(valor, clave).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
