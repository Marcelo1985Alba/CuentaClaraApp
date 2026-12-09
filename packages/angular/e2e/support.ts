import { Page, Request, Route } from '@playwright/test';

// Utilidades de los tests e2e (SPEC 02, Q1): API mockeada, gtag.js stubeado y lectura de dataLayer.

export const API = 'https://localhost:7062';
export const USER_ID = '3f2b8c1e-9a4d-4e6b-8f21-7c5d9e0a1b2c';
export const DEMO_USER = {
  id: USER_ID,
  userName: 'demo.user',
  email: 'demo@example.com',
  firstName: 'Demo',
  lastName: 'User',
  phoneNumber: '1155550000',
  imageUrl: '',
};

const GOOGLE = /googletagmanager\.com|google-analytics\.com|doubleclick\.net|googleapis\.com|gstatic\.com|google\.[a-z.]+\//;

export interface ApiOverrides {
  [pathAndMethod: string]: (route: Route) => Promise<void> | void;
}

export function isGoogle(url: string): boolean {
  return GOOGLE.test(url);
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  };
}

export async function fulfillJson(route: Route, status: number, body: unknown): Promise<void> {
  const origin = route.request().headers().origin ?? '*';
  await route.fulfill({
    status,
    headers: { ...corsHeaders(origin), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const ok = (data: unknown) => ({ success: true, message: '', errors: null, data });

/** Cuerpo de error de la API (ApiResult con success: false), como el de BadRequestResult o ConflictResult. */
export const fail = (message: string, data: unknown = null) => ({ success: false, message, errors: null, data });

/**
 * Archivo como lo devuelve `File(...)` de ASP.NET: Content-Disposition con filename y filename*, expuesto por CORS
 * igual que en la API real (WithExposedHeaders), para que el front pueda leer el nombre.
 */
export async function fulfillFile(
  route: Route,
  filename: string,
  contentType: string,
  body: string | Buffer = 'archivo de prueba (e2e)',
): Promise<void> {
  const origin = route.request().headers().origin ?? '*';
  await route.fulfill({
    status: 200,
    headers: {
      ...corsHeaders(origin),
      'access-control-expose-headers': 'Content-Disposition',
      'content-type': contentType,
      'content-disposition': `attachment; filename=${filename}; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
    body,
  });
}

/** Campos de un body multipart/form-data: el valor de texto, o el nombre del archivo si la parte es un archivo. */
export function multipartFields(request: Request): Record<string, string> {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(request.headers()['content-type'] ?? '');
  const body = request.postDataBuffer()?.toString('latin1');
  if (!boundary || !body) {
    return {};
  }
  const fields: Record<string, string> = {};
  for (const part of body.split(`--${boundary[1] ?? boundary[2]}`)) {
    const separator = part.indexOf('\r\n\r\n');
    if (separator < 0) {
      continue;
    }
    const headers = part.slice(0, separator);
    const name = /name="([^"]*)"/i.exec(headers)?.[1];
    if (!name) {
      continue;
    }
    const filename = /filename="([^"]*)"/i.exec(headers)?.[1];
    // Los textos viajan en UTF-8: se vuelven a decodificar desde latin1.
    fields[name] = filename ?? Buffer.from(part.slice(separator + 4).replace(/\r\n$/, ''), 'latin1').toString('utf8');
  }
  return fields;
}

/**
 * Prepara la página: stub de gtag.js, API mockeada (con overrides por "MÉTODO /ruta")
 * y registro de todas las requests. Devuelve las URLs pedidas a dominios de Google.
 */
export async function setupPage(page: Page, overrides: ApiOverrides = {}) {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.route('https://www.googletagmanager.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: '/* gtag.js stub (e2e) */',
  }));

  // Datos demo de DevExpress (páginas de la plantilla): vacíos y sin red.
  await page.route('https://js.devexpress.com/**', (route) => fulfillJson(route, 200, []));

  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    const origin = request.headers().origin ?? '*';
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders(origin) });
      return;
    }
    const path = new URL(request.url()).pathname;
    const key = `${request.method()} ${path}`;
    if (overrides[key]) {
      await overrides[key](route);
      return;
    }
    if (key === 'GET /api/Users') {
      await fulfillJson(route, 200, ok([DEMO_USER]));
    } else if (key === `GET /api/Users/${USER_ID}`) {
      await fulfillJson(route, 200, ok({ ...DEMO_USER, roles: ['Admin'] }));
    } else if (key === 'GET /api/Roles') {
      await fulfillJson(route, 200, ok([{ id: '1', name: 'Admin', description: 'Administradores' }]));
    } else {
      await fulfillJson(route, 200, ok(null));
    }
  });

  return {
    requests,
    googleRequests: () => requests.filter(isGoogle),
  };
}

/** dataLayer serializado: cada entrada es el array de argumentos de una llamada a gtag. */
export async function readDataLayer(page: Page): Promise<unknown[][] | null> {
  const json = await page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer;
    return layer ? JSON.stringify(layer.map((entry) => Array.from(entry))) : null;
  });
  return json ? JSON.parse(json) : null;
}

export function events(layer: unknown[][] | null, name: string): Record<string, unknown>[] {
  return (layer ?? [])
    .filter((entry) => entry[0] === 'event' && entry[1] === name)
    .map((entry) => (entry[2] ?? {}) as Record<string, unknown>);
}

export async function seedStorage(page: Page, values: Record<string, string>): Promise<void> {
  await page.evaluate((entries) => {
    for (const [key, value] of Object.entries(entries)) {
      localStorage.setItem(key, value);
    }
  }, values);
}

export function consentRecord(analytics: 'granted' | 'denied', daysAgo = 0, version = 1): string {
  const decidedAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  return JSON.stringify({ version, analytics, decidedAt });
}

export async function signedIn(page: Page): Promise<void> {
  await seedStorage(page, { currentUser: JSON.stringify(DEMO_USER) });
}
