import { chromium, expect, Page, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ApiOverrides, consentRecord, DEMO_USER, fulfillJson, haceMinutos, mockNotificaciones, NotificacionMock, ok, setupPage,
} from './support';
import { ESPACIO_MINIMO_CONSULTAS_MS } from '../src/app/core/notificaciones/sondeo';

// PWA (SPEC 11, P1–P6, M4 y F3): service worker, manifest, sin conexión, instalabilidad, push con un PushManager
// simulado y los textos de las notificaciones en inglés y portugués. Corren sobre el build de producción servido con
// http-server en el puerto 8080 (npm run e2e:pwa). La API va mockeada con page.route en el mismo origen.

const ORIGEN = 'http://localhost:8080';
const APP_DIR = resolve(__dirname, '..');
const BUILD = join(APP_DIR, 'build');
const LOCALES = ['es', 'en', 'pt'] as const;

const ATAJOS: Record<(typeof LOCALES)[number], string[]> = {
  es: ['Importar liquidación', 'Historial de liquidaciones'],
  en: ['Import settlement', 'Settlement history'],
  pt: ['Importar liquidação', 'Histórico de liquidações'],
};

/** Clave pública VAPID de prueba: 65 bytes en base64url (como la que da la API). */
const CLAVE_PUBLICA = Buffer.from(Uint8Array.from({ length: 65 }, (_, i) => (i === 0 ? 4 : i))).toString('base64url');

const SUSCRIPCION = {
  endpoint: 'https://push.example.test/suscripcion/e2e',
  keys: { p256dh: 'BPclaveP256dhDePrueba', auth: 'claveAuthDePrueba' },
};

/** Consentimiento decidido (sin cartel) y, si se pide, la sesión guardada. Solo en la primera carga de la pestaña. */
async function preparar(page: Page, usuario: object | null = null): Promise<void> {
  await page.addInitScript(({ consentimiento, usuarioJson }) => {
    if (sessionStorage.getItem('__e2e-preparado')) {
      return;
    }
    sessionStorage.setItem('__e2e-preparado', '1');
    localStorage.setItem('cc-consent', consentimiento);
    if (usuarioJson) {
      localStorage.setItem('currentUser', usuarioJson);
    }
  }, { consentimiento: consentRecord('denied'), usuarioJson: usuario ? JSON.stringify(usuario) : '' });
}

/** API del build (mismo origen) con los mocks de siempre más los del test. */
async function api(page: Page, overrides: ApiOverrides = {}): Promise<void> {
  await setupPage(page, overrides, ORIGEN);
}

/**
 * Espera a que el service worker de la carpeta controle la página y tenga la app en caché (grupo `app`, prefetch).
 * La primera carga registra el service worker; una recarga hace que controle la página.
 */
async function esperarServiceWorker(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.includes(':assets:app:cache')) {
        const urls = (await (await caches.open(nombre)).keys()).map((r) => new URL(r.url).pathname);
        return urls.some((u) => u.endsWith('/index.html')) && urls.some((u) => /\/main[-.][\w]+\.js$/.test(u));
      }
    }
    return false;
  }), { timeout: 30_000 }).toBe(true);
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

/** PushManager simulado (Chromium headless no tiene servicio push): la suscripción queda en localStorage. */
async function pushSimulado(page: Page): Promise<void> {
  await page.addInitScript((datos) => {
    const CLAVE = '__e2e-push';
    const ventana = window as unknown as { __bajasPush?: number };
    const crear = (d: typeof datos) => ({
      endpoint: d.endpoint,
      expirationTime: null,
      options: { userVisibleOnly: true, applicationServerKey: null },
      getKey: () => null,
      toJSON: () => ({ endpoint: d.endpoint, expirationTime: null, keys: d.keys }),
      unsubscribe: () => {
        localStorage.removeItem(CLAVE);
        ventana.__bajasPush = (ventana.__bajasPush ?? 0) + 1;
        return Promise.resolve(true);
      },
    });
    const prototipo = PushManager.prototype as unknown as Record<string, unknown>;
    prototipo['getSubscription'] = function getSubscription() {
      const guardada = localStorage.getItem(CLAVE);
      return Promise.resolve(guardada ? crear(JSON.parse(guardada)) : null);
    };
    prototipo['subscribe'] = function subscribe() {
      localStorage.setItem(CLAVE, JSON.stringify(datos));
      return Promise.resolve(crear(datos));
    };
    prototipo['permissionState'] = function permissionState() {
      return Promise.resolve('granted');
    };
  }, SUSCRIPCION);
}

// ======================================================================================================
// Build: service worker y manifest (P1–P3)
// ======================================================================================================

test('el build deja ngsw.json y ngsw-worker.js en los 3 idiomas, sin dataGroups ni URLs de /api o /uploads, y el alto contraste lazy', () => {
  for (const locale of LOCALES) {
    expect(existsSync(join(BUILD, locale, 'ngsw-worker.js')), `${locale}/ngsw-worker.js`).toBe(true);
    const crudo = readFileSync(join(BUILD, locale, 'ngsw.json'), 'utf8');
    const ngsw = JSON.parse(crudo) as {
      dataGroups?: unknown[];
      assetGroups: { name: string; installMode: string; updateMode: string; urls: string[] }[];
    };
    expect(ngsw.dataGroups ?? []).toEqual([]);
    expect(crudo).not.toMatch(/\/api\b|\/uploads\b/);
    expect(ngsw.assetGroups.map((g) => g.name)).toEqual(['temas-contraste', 'app', 'activos']);
    // SPEC 12 (T6): los bundles de alto contraste van en un grupo lazy (instalar la app no los descarga) y no en "app".
    const contraste = ngsw.assetGroups.find((g) => g.name === 'temas-contraste')!;
    expect([contraste.installMode, contraste.updateMode]).toEqual(['lazy', 'lazy']);
    expect(contraste.urls.map((u) => u.replace(/^.*\//, '')).sort()).toEqual(['theme-dark-contrast.css', 'theme-light-contrast.css']);
    const app = ngsw.assetGroups.find((g) => g.name === 'app')!;
    expect(app.urls.filter((u) => /contrast/.test(u))).toEqual([]);
    // postbuild reescribe index.html y el manifest: sus hashes tienen que seguir coincidiendo (si no, el service
    // worker no guarda la versión en caché y la app no abre sin red).
    const hashes = (ngsw as unknown as { hashTable: Record<string, string> }).hashTable;
    for (const nombre of ['index.html', 'manifest.webmanifest', 'favicon.ico']) {
      const sha1 = createHash('sha1').update(readFileSync(join(BUILD, locale, nombre))).digest('hex');
      expect(hashes[`./${nombre}`], `${locale}/${nombre}`).toBe(sha1);
    }
  }
});

test('el manifest de cada idioma: id y scope en la raíz, start_url en el idioma, 2 atajos e íconos que existen', async ({ request }) => {
  for (const locale of LOCALES) {
    const url = `${ORIGEN}/${locale}/manifest.webmanifest`;
    const respuesta = await request.get(url);
    expect(respuesta.ok()).toBe(true);
    const manifest = await respuesta.json() as {
      id: string; scope: string; start_url: string; lang: string;
      icons: { src: string; purpose?: string }[]; shortcuts: { name: string; url: string; icons?: { src: string }[] }[];
    };
    const inicio = new URL(manifest.start_url, url);
    expect(new URL(manifest.scope, url).href).toBe(`${ORIGEN}/`);
    expect(new URL(manifest.id, inicio).href).toBe(`${ORIGEN}/`);
    expect(inicio.href).toBe(`${ORIGEN}/${locale}/`);
    expect(manifest.shortcuts.map((s) => s.name)).toEqual(ATAJOS[locale]);
    expect(manifest.shortcuts.map((s) => new URL(s.url, url).href)).toEqual([
      `${ORIGEN}/${locale}/#/liquidaciones/importar`, `${ORIGEN}/${locale}/#/liquidaciones/historial`,
    ]);
    const iconos = [...manifest.icons.map((i) => i.src), ...manifest.shortcuts.flatMap((s) => (s.icons ?? []).map((i) => i.src))];
    expect(iconos).toContain('assets/icons/badge-96.png');
    expect(manifest.icons.find((i) => i.src.endsWith('badge-96.png'))?.purpose).toBe('monochrome');
    for (const icono of new Set(iconos)) {
      const imagen = await request.get(new URL(icono, url).href);
      expect(imagen.status(), icono).toBe(200);
      expect(imagen.headers()['content-type'], icono).toContain('image/png');
    }
  }
});

test('postbuild falla si a meta.json le falta atajoImportar o atajoHistorial', () => {
  const meta = JSON.parse(readFileSync(join(APP_DIR, 'tools', 'seo', 'meta.json'), 'utf8')) as Record<string, Record<string, string>>;
  for (const [locale, clave] of [['en', 'atajoImportar'], ['pt', 'atajoHistorial']] as const) {
    const dir = mkdtempSync(join(tmpdir(), 'cc-postbuild-'));
    try {
      mkdirSync(join(dir, 'tools', 'seo'), { recursive: true });
      copyFileSync(join(APP_DIR, 'tools', 'postbuild.mjs'), join(dir, 'tools', 'postbuild.mjs'));
      const incompleto = structuredClone(meta);
      delete incompleto[locale][clave];
      writeFileSync(join(dir, 'tools', 'seo', 'meta.json'), JSON.stringify(incompleto));
      const resultado = spawnSync(process.execPath, [join(dir, 'tools', 'postbuild.mjs')], {
        env: { ...process.env, SITE_URL: ORIGEN }, encoding: 'utf8',
      });
      expect(resultado.status).toBe(1);
      expect(resultado.stderr).toContain(`falta "${clave}" en "${locale}"`);
      // Falla antes de tocar nada: no hay build en la carpeta temporal.
      expect(existsSync(join(dir, 'build'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

// ======================================================================================================
// Service worker, sin conexión e instalación (P4–P6)
// ======================================================================================================

test('el service worker controla /es/ y, sin red, el login vuelve a abrir', async ({ page, context }) => {
  await api(page);
  await preparar(page);
  await page.goto('/es/#/auth/login');
  await expect(page.locator('.login-form')).toBeVisible();
  await esperarServiceWorker(page);
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(`${ORIGEN}/es/ngsw-worker.js`);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.login-form')).toBeVisible();
  await expect(page.locator('.login-form .dx-texteditor-input')).toHaveCount(2);
  await context.setOffline(false);
});

test('sin red y con sesión, la app abre el layout con la banda "Sin conexión", que se va al volver la red', async ({ page, context }) => {
  await api(page);
  await preparar(page, DEMO_USER);
  await page.goto('/es/#/liquidaciones/importar');
  await expect(page.locator('app-header.layout-header')).toBeVisible();
  await esperarServiceWorker(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('app-header.layout-header')).toBeVisible();
  const banda = page.locator('cc-banda-app .cc-banda-app');
  await expect(banda).toHaveAttribute('role', 'status');
  await expect(banda.locator('.cc-banda[data-tipo="sin-conexion"]')).toBeVisible();
  await context.setOffline(false);
  await expect(banda.locator('.cc-banda')).toHaveCount(0);
});

test('en el build, los pedidos a /api/ llevan el encabezado ngsw-bypass', async ({ page }) => {
  const pedidos: { url: string; bypass: string | undefined }[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(`${ORIGEN}/api/`)) {
      pedidos.push({ url: request.url(), bypass: request.headers()['ngsw-bypass'] });
    }
  });
  await api(page);
  await preparar(page, DEMO_USER);
  await page.goto('/es/#/liquidaciones/historial');
  await expect(page.locator('app-header.layout-header')).toBeVisible();
  await expect.poll(() => pedidos.length).toBeGreaterThan(2);
  expect(pedidos.filter((p) => p.bypass !== 'true')).toEqual([]);
});

test('un push con la app abierta consulta no-leidas enseguida; si llega antes de 15 s de la anterior, cuando se cumplen', async ({ page }) => {
  const consultas: number[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(`${ORIGEN}/api/Notificaciones/no-leidas`)) {
      consultas.push(Date.now());
    }
  });
  await page.clock.install();
  await api(page);
  await preparar(page, DEMO_USER);
  await page.goto('/es/#/liquidaciones/importar');
  await expect(page.locator('app-header.layout-header')).toBeVisible();
  await expect.poll(() => consultas.length).toBe(1);

  // SwPush.messages sale de los mensajes 'PUSH' que el service worker manda a la página.
  const push = () => page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
    data: { type: 'PUSH', data: { notification: { title: 'CuentaClara' } } },
  })));
  await push();
  await page.waitForTimeout(500);
  expect(consultas).toHaveLength(1);
  await page.clock.fastForward(ESPACIO_MINIMO_CONSULTAS_MS);
  await expect.poll(() => consultas.length).toBe(2);

  await page.clock.fastForward(ESPACIO_MINIMO_CONSULTAS_MS + 1_000);
  await push();
  await expect.poll(() => consultas.length).toBe(3);
});

test('Chrome no encuentra errores de instalabilidad en /es/', async () => {
  // Con un perfil persistente: los contextos comunes de Playwright son de incógnito y Chrome responde "in-incognito".
  const perfil = mkdtempSync(join(tmpdir(), 'cc-perfil-'));
  const contexto = await chromium.launchPersistentContext(perfil, {
    channel: process.env.PW_CHANNEL || undefined, viewport: { width: 1366, height: 860 }, locale: 'es-AR',
  });
  try {
    const page = contexto.pages()[0] ?? await contexto.newPage();
    await api(page);
    await preparar(page);
    await page.goto(`${ORIGEN}/es/#/auth/login`);
    await expect(page.locator('.login-form')).toBeVisible();
    await esperarServiceWorker(page);
    const cdp = await contexto.newCDPSession(page);
    let errores: unknown[] | null = null;
    try {
      errores = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors;
    } catch {
      test.skip(true, 'Este Chrome no tiene Page.getInstallabilityErrors: se comprueba en la prueba local (Z1).');
    }
    expect(errores).toEqual([]);
  } finally {
    await contexto.close();
    rmSync(perfil, { recursive: true, force: true });
  }
});

// ======================================================================================================
// Push en el front (M4)
// ======================================================================================================

test('Mi cuenta activa el push, envía una de prueba y al cerrar sesión da de baja la suscripción antes del logout', async ({ page, context }) => {
  await context.grantPermissions(['notifications'], { origin: ORIGEN });
  await pushSimulado(page);
  const orden: string[] = [];
  const cuerpos: Record<string, unknown[]> = {};
  const registrar = (clave: string) => async (route: Parameters<ApiOverrides[string]>[0]) => {
    orden.push(clave);
    (cuerpos[clave] ??= []).push(route.request().postDataJSON());
    await fulfillJson(route, 200, ok(null));
  };
  await api(page, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: CLAVE_PUBLICA, silenciadas: [],
    })),
    'PUT /api/Notificaciones/suscripciones': registrar('PUT suscripciones'),
    'POST /api/Notificaciones/suscripciones/prueba': registrar('POST prueba'),
    'POST /api/Notificaciones/suscripciones/baja': registrar('POST baja'),
    'POST /api/Users/logout': registrar('POST logout'),
  });
  await preparar(page, DEMO_USER);
  await page.goto('/es/#/mi-cuenta');
  await esperarServiceWorker(page);

  const tarjeta = page.locator('.cc-cuenta-notificaciones');
  const interruptor = tarjeta.locator('.cc-cuenta-push-switch');
  await expect(tarjeta.getByText('Notificaciones en este dispositivo')).toBeVisible();
  await expect(interruptor).toHaveAttribute('aria-checked', 'false');
  await expect(tarjeta.locator('[data-push="sin-switch"]')).toHaveCount(0);

  await interruptor.click();
  await expect(page.locator('.dx-toast-message').filter({ hasText: 'Las notificaciones quedaron activadas en este dispositivo.' })).toBeVisible();
  await expect(interruptor).toHaveAttribute('aria-checked', 'true');
  expect(cuerpos['PUT suscripciones']).toEqual([{ ...SUSCRIPCION.keys, endpoint: SUSCRIPCION.endpoint, idioma: 'es' }]);
  expect(await page.evaluate(() => localStorage.getItem('cc-push'))).toBe('1');

  await tarjeta.getByRole('button', { name: 'Enviar una de prueba' }).click();
  await expect(page.locator('.dx-toast-message').filter({ hasText: 'Te enviamos una notificación de prueba.' })).toBeVisible();
  expect(cuerpos['POST prueba']).toEqual([{ endpoint: SUSCRIPCION.endpoint }]);

  // Al volver a cargar, la suscripción se renueva una vez.
  await page.reload();
  await expect(interruptor).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => cuerpos['PUT suscripciones']?.length).toBe(2);

  orden.length = 0;
  await page.locator('.layout-header .user-button').click();
  await page.locator('.user-info-list .dx-list-item').filter({ hasText: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/#\/auth\/login/);
  await expect.poll(() => orden).toEqual(['POST baja', 'POST logout']);
  expect(cuerpos['POST baja']).toEqual([{ endpoint: SUSCRIPCION.endpoint }]);
  expect(await page.evaluate(() => localStorage.getItem('cc-push'))).toBeNull();
  expect(await page.evaluate(() => (window as unknown as { __bajasPush?: number }).__bajasPush)).toBe(1);
});

test('apagar el switch da de baja la suscripción en el navegador y en la API', async ({ page, context }) => {
  await context.grantPermissions(['notifications'], { origin: ORIGEN });
  await pushSimulado(page);
  const bajas: unknown[] = [];
  await api(page, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: CLAVE_PUBLICA, silenciadas: [],
    })),
    'POST /api/Notificaciones/suscripciones/baja': async (route) => {
      bajas.push(route.request().postDataJSON());
      await fulfillJson(route, 200, ok(null));
    },
  });
  await preparar(page, DEMO_USER);
  await page.goto('/es/#/mi-cuenta');
  await esperarServiceWorker(page);
  const interruptor = page.locator('.cc-cuenta-push-switch');
  // La etiqueta funciona como un <label>: lo prende y le pasa el foco. El switch queda al lado de ella.
  const etiqueta = page.locator('.cc-cuenta-push-etiqueta');
  await etiqueta.click();
  await expect(interruptor).toHaveAttribute('aria-checked', 'true');
  await expect(interruptor).toBeFocused();
  const [cajaEtiqueta, cajaSwitch] = [(await etiqueta.boundingBox())!, (await interruptor.boundingBox())!];
  expect(cajaSwitch.x - (cajaEtiqueta.x + cajaEtiqueta.width)).toBeLessThanOrEqual(16);
  await interruptor.click();
  await expect(page.locator('.dx-toast-message').filter({ hasText: 'Las notificaciones de este dispositivo quedaron desactivadas.' })).toBeVisible();
  await expect(interruptor).toHaveAttribute('aria-checked', 'false');
  expect(bajas).toEqual([{ endpoint: SUSCRIPCION.endpoint }]);
  expect(await page.evaluate(() => localStorage.getItem('cc-push'))).toBeNull();
});

// ======================================================================================================
// Textos de las notificaciones en inglés y portugués (F3)
// ======================================================================================================

function unaDeCadaTipo(): NotificacionMock[] {
  const base = (id: number, tipo: NotificacionMock['tipo'], datos: Record<string, unknown>) => ({
    id, tipo, datos, enlace: null, fecha: haceMinutos(id), leida: false,
  });
  const liq = { procesadora: 'MercadoPago', numero: '0001-123' };
  return [
    base(1, 'LiquidacionNueva', { ...liq, autor: 'Ana Pérez' }),
    base(2, 'LiquidacionNueva', { ...liq, autor: 'Ana Pérez', pendientes: 1 }),
    base(3, 'LiquidacionNueva', { ...liq, autor: 'Ana Pérez', pendientes: 4 }),
    base(4, 'ConceptosSinClasificar', { ...liq, cliente: 'Kiosco Sur', pendientes: 1 }),
    base(5, 'ConceptosSinClasificar', { ...liq, cliente: 'Kiosco Sur', pendientes: 3 }),
    base(6, 'LiquidacionBorrada', { procesadora: 'Payway', numero: '77' }),
    base(7, 'ClienteReactivado', { cliente: 'Kiosco Sur' }),
    base(8, 'ClaveCambiada', {}),
    base(9, 'Anuncio', { titulo: 'Mantenimiento', mensaje: 'El <b>sábado</b> no hay servicio.' }),
  ];
}

const TEXTOS = {
  en: {
    etiqueta: 'Notifications: 9 unread',
    relativo: '1 minute ago',
    textos: [
      'Ana Pérez imported settlement No. 0001-123 from Mercado Pago.',
      'Ana Pérez imported settlement No. 0001-123 from Mercado Pago. It has 1 unclassified line item.',
      'Ana Pérez imported settlement No. 0001-123 from Mercado Pago. It has 4 unclassified line items.',
      'Kiosco Sur: settlement No. 0001-123 from Mercado Pago has 1 unclassified line item.',
      'Kiosco Sur: settlement No. 0001-123 from Mercado Pago has 3 unclassified line items.',
      'CuentaClara deleted settlement No. 77 from Payway.',
      'The Kiosco Sur account is active again.',
      'Your account password was changed. If it wasn\'t you, let CuentaClara know.',
      'El <b>sábado</b> no hay servicio.',
    ],
  },
  pt: {
    etiqueta: 'Notificações: 9 não lidas',
    relativo: 'há 1 minuto',
    textos: [
      'Ana Pérez importou a liquidação nº 0001-123 de Mercado Pago.',
      'Ana Pérez importou a liquidação nº 0001-123 de Mercado Pago. Tem 1 lançamento sem classificação.',
      'Ana Pérez importou a liquidação nº 0001-123 de Mercado Pago. Tem 4 lançamentos sem classificação.',
      'Kiosco Sur: a liquidação nº 0001-123 de Mercado Pago tem 1 lançamento sem classificação.',
      'Kiosco Sur: a liquidação nº 0001-123 de Mercado Pago tem 3 lançamentos sem classificação.',
      'O CuentaClara excluiu a liquidação nº 77 de Payway.',
      'A conta de Kiosco Sur voltou a ficar ativa.',
      'A senha da sua conta foi alterada. Se não foi você, avise o CuentaClara.',
      'El <b>sábado</b> no hay servicio.',
    ],
  },
} as const;

for (const locale of ['en', 'pt'] as const) {
  test(`los textos de los 6 tipos en ${locale}, con singular y plural`, async ({ page }) => {
    const { api: notificaciones } = mockNotificaciones(unaDeCadaTipo());
    await api(page, notificaciones);
    await preparar(page, DEMO_USER);
    await page.goto(`/${locale}/#/liquidaciones/importar`);
    const campana = page.locator('cc-centro-notificaciones .cc-campana-boton');
    await expect(campana).toHaveAttribute('aria-label', TEXTOS[locale].etiqueta);
    await campana.click();
    const items = page.locator('.cc-notificaciones-popover .cc-notificacion');
    await expect(items).toHaveCount(9);
    // El número de liquidación lleva guiones y un espacio que no cortan (U+2011 y U+00A0): se comparan los de siempre.
    const textos = (await items.locator('.cc-notificacion-texto').allTextContents())
      .map((t) => t.trim().replace(/\u2011/g, '-').replace(/\u00a0/g, ' '));
    expect(textos).toEqual(TEXTOS[locale].textos);
    await expect(items.first().locator('time')).toHaveText(TEXTOS[locale].relativo);
    await expect(items.last().locator('.cc-notificacion-titulo')).toHaveText('Mantenimiento');
  });
}
