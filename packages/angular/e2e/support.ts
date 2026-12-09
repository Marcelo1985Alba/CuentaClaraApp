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
  roles: ['Cliente'],
};

/** Mismo usuario con el rol Admin (SPEC 06): ve la sección Administración. */
export const DEMO_ADMIN = { ...DEMO_USER, roles: ['Admin'] };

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
    if (key === 'GET /api/Users/me') {
      // Como la API real: devuelve el usuario de la sesión, que acá es el guardado en el navegador (401 si no hay).
      const guardado = await page.evaluate(() => sessionStorage.getItem('currentUser') ?? localStorage.getItem('currentUser'))
        .catch(() => null);
      if (guardado) {
        await fulfillJson(route, 200, ok(JSON.parse(guardado)));
      } else {
        await fulfillJson(route, 401, fail('Sesión inválida'));
      }
    } else if (key === 'GET /api/Users') {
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

export async function signedIn(page: Page, usuario: object = DEMO_USER): Promise<void> {
  await seedStorage(page, { currentUser: JSON.stringify(usuario) });
}

/** Estado de la pantalla de carga (#cc-splash) en un momento: los dos arcos de la C, el tilde y el desvío. */
export interface EstadoSplash {
  /** "login" si la puso mostrarSplash() después del login; vacío si es la de index.html. */
  origen: string;
  /** Largo de lo que cubren juntos los dos arcos, en grados (pathLength 360). */
  largo: number;
  /** Dónde empieza lo que cubren juntos, en grados de 0 a 359 (0 a la derecha, sentido horario). */
  giro: number;
  tildeOpacidad: number;
  tildeCorrimiento: number;
  /** `translate` del símbolo: el desvío que centra el anillo mientras gira (0 con el logo terminado). */
  desvio: string;
  /** Animaciones CSS de los arcos (los dos giros). */
  animaciones: string[];
  /** Propiedades que animan esas animaciones: solo `transform`, para que las componga la GPU y no se traben. */
  propiedades: string[];
}

/**
 * Registra la pantalla de carga ("la cuenta que cierra"): cada vez que aparece una (window.__splashes) y su
 * estado justo cuando empieza el fundido (window.__cierres; o sea, después del frenado y el tilde).
 * Llamar antes de page.goto.
 */
export async function registrarPantallaDeCarga(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const ventana = window as unknown as { __splashes: string[]; __cierres: unknown[]; __estadoSplash: (s: Element) => unknown };
    ventana.__splashes = [];
    ventana.__cierres = [];
    ventana.__estadoSplash = (splash: Element) => {
      const simbolo = splash.querySelector('.cc-splash-simbolo') as HTMLElement;
      const arcos = [...splash.querySelectorAll('.cc-splash-arco')] as HTMLElement[];
      const tilde = splash.querySelector('.cc-splash-tilde') as SVGPathElement;
      const angulo = (el: Element) => {
        const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(el).transform)?.[1].split(',').map(Number) ?? [1, 0];
        return (((Math.atan2(m[1], m[0]) * 180) / Math.PI) % 360 + 360) % 360;
      };
      const arco = parseFloat(getComputedStyle(simbolo).getPropertyValue('--cc-splash-arco'));
      const [a, b] = arcos.map(angulo);
      // Lo que cubren juntos: empieza en el arco de atrás (los dos se separan menos que un arco).
      const adelante = (b - a + 360) % 360;
      const inicio = adelante <= arco ? a : b;
      const largo = (adelante <= arco ? adelante : 360 - adelante) + arco;
      const animaciones = arcos.flatMap((el) => el.getAnimations());
      return {
        origen: (splash as HTMLElement).dataset['origen'] ?? '',
        largo: Math.round(largo),
        giro: Math.round(inicio) % 360,
        tildeOpacidad: Number(getComputedStyle(tilde).opacity),
        tildeCorrimiento: parseFloat(getComputedStyle(tilde).strokeDashoffset) || 0,
        desvio: getComputedStyle(simbolo).translate,
        animaciones: animaciones.map((x) => (x as CSSAnimation).animationName ?? '').filter(Boolean),
        propiedades: [...new Set(animaciones.flatMap((x) => (x.effect as KeyframeEffect).getKeyframes()
          .flatMap((k) => Object.keys(k).filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p)))))],
      };
    };
    new MutationObserver((cambios) => {
      for (const cambio of cambios) {
        cambio.addedNodes.forEach((nodo) => {
          if ((nodo as Element).id === 'cc-splash') {
            ventana.__splashes.push((nodo as HTMLElement).dataset['origen'] ?? '');
          }
        });
        const objetivo = cambio.target as Element;
        if (cambio.type === 'attributes' && objetivo.id === 'cc-splash' && objetivo.classList.contains('cc-splash-saliendo')) {
          ventana.__cierres.push(ventana.__estadoSplash(objetivo));
        }
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
}

export async function leerSplashes(page: Page): Promise<{ splashes: string[]; cierres: EstadoSplash[] }> {
  return page.evaluate(() => {
    const ventana = window as unknown as { __splashes: string[]; __cierres: EstadoSplash[] };
    return { splashes: ventana.__splashes, cierres: ventana.__cierres };
  });
}

/** Estado actual de la pantalla de carga visible (requiere registrarPantallaDeCarga). */
export async function estadoSplash(page: Page): Promise<EstadoSplash> {
  return page.locator('#cc-splash').evaluate((splash) => (window as unknown as { __estadoSplash: (s: Element) => EstadoSplash }).__estadoSplash(splash));
}
