import { Locator, Page, Request, Route } from '@playwright/test';

// Utilidades de los tests e2e (SPEC 02, Q1): API mockeada, gtag.js stubeado y lectura de dataLayer.

export const API = 'https://localhost:7062';
export const USER_ID = '3f2b8c1e-9a4d-4e6b-8f21-7c5d9e0a1b2c';

/** Cliente (empresa) del usuario demo (SPEC 09). */
export const CLIENTE_DEMO = { id: 'c0000000-0000-4000-8000-000000000001', nombre: 'Comercio Demo SA' };

export const DEMO_USER = {
  id: USER_ID,
  userName: 'demo.user',
  email: 'demo@example.com',
  firstName: 'Demo',
  lastName: 'User',
  phoneNumber: '1155550000',
  imageUrl: '',
  roles: ['Cliente'],
  clienteId: CLIENTE_DEMO.id as string | null,
  clienteNombre: CLIENTE_DEMO.nombre as string | null,
};

/** Mismo usuario con el rol Admin (SPEC 06): ve la sección Administración. Un administrador no tiene cliente (SPEC 09). */
export const DEMO_ADMIN = { ...DEMO_USER, roles: ['Admin'], clienteId: null, clienteNombre: null };

/** Cliente elegido en el selector del administrador (`localStorage['cc-admin-cliente']`, SPEC 09 F2). */
export const CLAVE_ADMIN_CLIENTE = 'cc-admin-cliente';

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
    'access-control-allow-headers': 'content-type, authorization, x-cliente-id',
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

/** Respuesta sin cuerpo (204 No Content, como `NoContent()` de ASP.NET), con los headers de CORS. */
export async function fulfillVacio(route: Route, status = 204): Promise<void> {
  const origin = route.request().headers().origin ?? '*';
  await route.fulfill({ status, headers: corsHeaders(origin), body: '' });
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

// ---------- Mocks del SPEC 07: listas paginadas, resumen y roles con resumen ----------

/** Ítem de `GET /api/Liquidaciones` (LiquidacionResumenDto). */
export interface LiquidacionMock {
  id: string;
  procesadora: 'MercadoPago' | 'Payway' | 'Getnet';
  numeroLiquidacion: string;
  fechaLiquidacion: string;
  numeroComercio: string | null;
  importeBruto: number;
  totalDeducciones: number;
  importeNeto: number;
  sinClasificar: number;
  subidoPor: string;
  fechaCarga: string;
  /** Cliente de la liquidación (SPEC 09): la grilla lo muestra con el administrador en "Todos". */
  clienteNombre?: string;
}

/** Usuario de `GET /api/Users` (UserDto). */
export interface UsuarioMock {
  id: string;
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  imageUrl: string | null;
  roles: string[];
  clienteId?: string | null;
  clienteNombre?: string | null;
}

const PROCESADORAS_MOCK = ['MercadoPago', 'Payway', 'Getnet'] as const;

/** `skip` y `take` de la query; `null` si están fuera de rango (la API responde 400, SPEC 07 B1). */
function paginado(consulta: URLSearchParams): { skip: number; take: number } | null {
  const skip = Number(consulta.get('skip') ?? 0);
  const take = Number(consulta.get('take') ?? 50);
  if (!Number.isInteger(skip) || skip < 0 || !Number.isInteger(take) || take < 1 || take > 200) {
    return null;
  }
  return { skip, take };
}

/** Liquidación sintética número `i` (id y número únicos): completa las páginas de un `total` grande. */
export function liquidacionSintetica(i: number): LiquidacionMock {
  return {
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    procesadora: PROCESADORAS_MOCK[i % 3],
    numeroLiquidacion: `E2E-${String(i + 1).padStart(6, '0')}`,
    fechaLiquidacion: '2026-11-30',
    numeroComercio: '123456',
    importeBruto: 1000 + i,
    totalDeducciones: -100,
    importeNeto: 900 + i,
    sinClasificar: i % 20 === 0 ? 1 : 0,
    subidoPor: 'Demo User',
    fechaCarga: '2026-12-01T10:00:00Z',
    clienteNombre: CLIENTE_DEMO.nombre,
  };
}

export interface OpcionesListaLiquidaciones {
  puedeBorrar?: boolean;
  /** Las primeras filas; si `total` es mayor, el resto se genera al vuelo con `liquidacionSintetica`. */
  items?: LiquidacionMock[];
  /** Total informado: un número (por defecto, `items.length`) o una función de la query (para simular filtros). */
  total?: number | ((consulta: URLSearchParams) => number);
}

/**
 * `GET /api/Liquidaciones` como la API paginada (SPEC 07, B1 y B2): `{ puedeBorrar, items, total }`, con la página
 * de `skip` / `take` y 400 si están fuera de rango. Los filtros no se aplican: los simula `total` como función.
 */
export function mockLiquidaciones(opciones: OpcionesListaLiquidaciones = {}): (route: Route) => Promise<void> {
  return async (route) => {
    const consulta = new URL(route.request().url()).searchParams;
    const pagina = paginado(consulta);
    if (!pagina) {
      await fulfillJson(route, 400, fail('El paginado no es válido.'));
      return;
    }
    const fijas = opciones.items ?? [];
    const total = typeof opciones.total === 'function' ? opciones.total(consulta) : opciones.total ?? fijas.length;
    const items: LiquidacionMock[] = [];
    for (let i = pagina.skip; i < Math.min(total, pagina.skip + pagina.take); i += 1) {
      items.push(fijas[i] ?? liquidacionSintetica(i));
    }
    await fulfillJson(route, 200, ok({ puedeBorrar: !!opciones.puedeBorrar, items, total }));
  };
}

/** `GET /api/Liquidaciones/resumen` (SPEC 07, B3): siempre las 3 procesadoras y hasta 12 meses. */
export const RESUMEN_LIQUIDACIONES = {
  cantidad: 1234,
  importeNeto: 1234567.89,
  conPendientes: 7,
  porProcesadora: [
    { procesadora: 'MercadoPago', cantidad: 700, importeNeto: 700000 },
    { procesadora: 'Payway', cantidad: 334, importeNeto: 334567.89 },
    { procesadora: 'Getnet', cantidad: 200, importeNeto: 200000 },
  ],
  porMes: [
    { mes: '2026-10', importeNeto: 400000 },
    { mes: '2026-11', importeNeto: 434567.89 },
    { mes: '2026-12', importeNeto: 400000 },
  ],
};

export const RESUMEN_VACIO = {
  cantidad: 0,
  importeNeto: 0,
  conPendientes: 0,
  porProcesadora: PROCESADORAS_MOCK.map((procesadora) => ({ procesadora, cantidad: 0, importeNeto: 0 })),
  porMes: [],
};

export function mockResumen(resumen: unknown = RESUMEN_LIQUIDACIONES): (route: Route) => Promise<void> {
  return (route) => fulfillJson(route, 200, ok(resumen));
}

/** Usuario sintético número `i`: completa las páginas de un `total` grande. */
export function usuarioSintetico(i: number): UsuarioMock {
  const n = i + 1;
  return {
    id: `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    userName: `usuario.${n}`,
    email: `usuario${n}@example.com`,
    firstName: `Nombre${n}`,
    lastName: 'Sintético',
    phoneNumber: '',
    imageUrl: '',
    roles: i % 3 === 0 ? [] : ['Cliente'],
    clienteId: CLIENTE_DEMO.id,
    clienteNombre: CLIENTE_DEMO.nombre,
  };
}

export interface OpcionesListaUsuarios {
  /** Usuarios fijos. Sin `total`, se filtran por `rol` y `busqueda` como la API. */
  usuarios?: UsuarioMock[];
  /** Total fijo (sin filtrar): el resto de las páginas se genera con `usuarioSintetico`. */
  total?: number;
}

/**
 * `GET /api/Users` como la API paginada (SPEC 07, B1 y B5): `{ items, total }`, con la página de `skip` / `take`,
 * 400 si están fuera de rango y, con una lista fija, el filtro de `rol` (`Admin`, `Cliente`, `sin-rol`), el de
 * `cliente` (`<id>` o `sin-cliente`, SPEC 09) y `busqueda`.
 */
export function mockUsuarios(opciones: OpcionesListaUsuarios = {}): (route: Route) => Promise<void> {
  return async (route) => {
    const consulta = new URL(route.request().url()).searchParams;
    const pagina = paginado(consulta);
    if (!pagina) {
      await fulfillJson(route, 400, fail('El paginado no es válido.'));
      return;
    }
    const fijos = opciones.usuarios ?? [DEMO_USER];
    if (opciones.total !== undefined) {
      const items: UsuarioMock[] = [];
      for (let i = pagina.skip; i < Math.min(opciones.total, pagina.skip + pagina.take); i += 1) {
        items.push(fijos[i] ?? usuarioSintetico(i));
      }
      await fulfillJson(route, 200, ok({ items, total: opciones.total }));
      return;
    }
    const rol = consulta.get('rol');
    const cliente = consulta.get('cliente');
    const busqueda = (consulta.get('busqueda') ?? '').toLowerCase();
    const filtrados = fijos
      .filter((u) => !rol || (rol === 'sin-rol' ? !u.roles.length : u.roles.includes(rol)))
      .filter((u) => !cliente || (cliente === 'sin-cliente' ? !u.clienteId : u.clienteId === cliente))
      .filter((u) => !busqueda || [u.userName, u.firstName, u.lastName, u.email].some((c) => c.toLowerCase().includes(busqueda)));
    await fulfillJson(route, 200, ok({
      items: filtrados.slice(pagina.skip, pagina.skip + pagina.take),
      total: filtrados.length,
    }));
  };
}

// ---------- Mocks del SPEC 09: clientes y registro de acciones ----------

/** Cliente de `GET /api/Clientes` (ClienteResumen) y del detalle (`notas`, `fechaSuspensionUtc`). */
export interface ClienteMock {
  id: string;
  nombre: string;
  cuit: string | null;
  emailContacto: string | null;
  activo: boolean;
  fechaAltaUtc: string;
  cantidadUsuarios: number;
  cantidadLiquidaciones: number;
  ultimaCargaUtc: string | null;
  notas?: string | null;
  fechaSuspensionUtc?: string | null;
  /** Color del cliente (SPEC 12, I3). */
  acento?: string | null;
}

/** Tres clientes: el del usuario demo, uno suspendido y uno sin usuarios ni liquidaciones (se puede borrar). */
export function clientesDemo(): ClienteMock[] {
  return [
    {
      id: CLIENTE_DEMO.id,
      nombre: CLIENTE_DEMO.nombre,
      cuit: '30712345671',
      emailContacto: 'administracion@comerciodemo.com.ar',
      activo: true,
      fechaAltaUtc: '2026-10-01T12:00:00Z',
      cantidadUsuarios: 3,
      cantidadLiquidaciones: 42,
      ultimaCargaUtc: '2026-12-01T10:00:00Z',
      notas: 'Paga por transferencia.',
      fechaSuspensionUtc: null,
    },
    {
      id: 'c0000000-0000-4000-8000-000000000002',
      nombre: 'Distribuidora Norte SRL',
      cuit: '30698765433',
      emailContacto: null,
      activo: false,
      fechaAltaUtc: '2026-09-15T12:00:00Z',
      cantidadUsuarios: 1,
      cantidadLiquidaciones: 5,
      ultimaCargaUtc: '2026-11-10T09:30:00Z',
      notas: null,
      fechaSuspensionUtc: '2026-11-20T15:00:00Z',
    },
    {
      id: 'c0000000-0000-4000-8000-000000000003',
      nombre: 'Kiosco Sur',
      cuit: null,
      emailContacto: 'kiosco.sur@example.com',
      activo: true,
      fechaAltaUtc: '2026-12-05T12:00:00Z',
      cantidadUsuarios: 0,
      cantidadLiquidaciones: 0,
      ultimaCargaUtc: null,
      notas: null,
      fechaSuspensionUtc: null,
    },
  ];
}

/** Sin `notas` ni `fechaSuspensionUtc`: así responde el listado. */
function resumenCliente(cliente: ClienteMock): ClienteMock {
  const { notas: _notas, fechaSuspensionUtc: _suspension, ...resumen } = cliente;
  return resumen;
}

/**
 * `GET /api/Clientes` como la API (SPEC 09, A5): `{ items, total }` con `skip` / `take`, `busqueda` (nombre, CUIT y
 * email), `estado` y `orden` (`nombre`, `-nombre`, `alta`, `-alta`).
 */
export function mockClientes(lista: ClienteMock[] = clientesDemo()): (route: Route) => Promise<void> {
  return async (route) => {
    const consulta = new URL(route.request().url()).searchParams;
    const pagina = paginado(consulta);
    if (!pagina) {
      await fulfillJson(route, 400, fail('El paginado no es válido.'));
      return;
    }
    const busqueda = (consulta.get('busqueda') ?? '').toLowerCase();
    const estado = consulta.get('estado');
    const orden = consulta.get('orden') ?? 'nombre';
    const campo = orden.replace(/^-/, '') === 'alta' ? 'fechaAltaUtc' : 'nombre';
    const filtrados = lista
      .filter((c) => !busqueda || [c.nombre, c.cuit ?? '', c.emailContacto ?? ''].some((v) => v.toLowerCase().includes(busqueda)))
      .filter((c) => !estado || (estado === 'activo') === c.activo)
      .sort((a, b) => a[campo].localeCompare(b[campo]) * (orden.startsWith('-') ? -1 : 1));
    await fulfillJson(route, 200, ok({
      items: filtrados.slice(pagina.skip, pagina.skip + pagina.take).map(resumenCliente),
      total: filtrados.length,
    }));
  };
}

/** GET, PUT, suspender, reactivar y DELETE de cada cliente de la lista, como la API: modifican la lista. */
export function clientesApi(lista: ClienteMock[]): ApiOverrides {
  const overrides: ApiOverrides = { 'GET /api/Clientes': mockClientes(lista) };
  for (const cliente of lista) {
    const base = `/api/Clientes/${cliente.id}`;
    overrides[`GET ${base}`] = (route) => fulfillJson(route, 200, ok(cliente));
    overrides[`PUT ${base}`] = async (route) => {
      const { cuit, ...datos } = route.request().postDataJSON();
      Object.assign(cliente, datos, { cuit: cuit ? String(cuit).replace(/\D/g, '') : null });
      await fulfillJson(route, 200, ok(cliente));
    };
    overrides[`PUT ${base}/suspender`] = async (route) => {
      Object.assign(cliente, { activo: false, fechaSuspensionUtc: '2026-12-11T12:00:00Z' });
      await fulfillJson(route, 200, ok(cliente));
    };
    overrides[`PUT ${base}/reactivar`] = async (route) => {
      Object.assign(cliente, { activo: true, fechaSuspensionUtc: null });
      await fulfillJson(route, 200, ok(cliente));
    };
    overrides[`DELETE ${base}`] = async (route) => {
      lista.splice(lista.indexOf(cliente), 1);
      await fulfillJson(route, 200, ok(null));
    };
  }
  return overrides;
}

/** Fila de `GET /api/Registro` (SPEC 09, R2). */
export interface RegistroMock {
  id: number;
  fechaUtc: string;
  usuarioNombre: string;
  porAdmin: boolean;
  clienteId: string | null;
  clienteNombre: string | null;
  accion: string;
  entidadId: string | null;
  detalle: string;
}

export function registroDemo(): RegistroMock[] {
  return [
    {
      id: 3,
      fechaUtc: '2026-12-10T18:30:00Z',
      usuarioNombre: 'Demo User (demo.user)',
      porAdmin: false,
      clienteId: CLIENTE_DEMO.id,
      clienteNombre: CLIENTE_DEMO.nombre,
      accion: 'LiquidacionGuardada',
      entidadId: '00000000-0000-4000-8000-000000000000',
      detalle: 'Mercado Pago 12345678',
    },
    {
      id: 2,
      fechaUtc: '2026-12-09T14:00:00Z',
      usuarioNombre: 'Demo User (demo.user)',
      porAdmin: true,
      clienteId: 'c0000000-0000-4000-8000-000000000002',
      clienteNombre: 'Distribuidora Norte SRL',
      accion: 'ClienteSuspendido',
      entidadId: 'c0000000-0000-4000-8000-000000000002',
      detalle: 'Distribuidora Norte SRL',
    },
    {
      id: 1,
      fechaUtc: '2026-12-08T11:15:00Z',
      usuarioNombre: 'Demo User (demo.user)',
      porAdmin: true,
      clienteId: null,
      clienteNombre: null,
      accion: 'ClienteCreado',
      entidadId: CLIENTE_DEMO.id,
      detalle: CLIENTE_DEMO.nombre,
    },
  ];
}

/** `GET /api/Registro` (SPEC 09, R2): `{ items, total }`, con los filtros `cliente`, `accion` y `busqueda`. */
export function mockRegistro(lista: RegistroMock[] = registroDemo()): (route: Route) => Promise<void> {
  return async (route) => {
    const consulta = new URL(route.request().url()).searchParams;
    const pagina = paginado(consulta);
    if (!pagina) {
      await fulfillJson(route, 400, fail('El paginado no es válido.'));
      return;
    }
    const cliente = consulta.get('cliente');
    const accion = consulta.get('accion');
    const busqueda = (consulta.get('busqueda') ?? '').toLowerCase();
    const filtrados = lista
      .filter((r) => !cliente || r.clienteId === cliente)
      .filter((r) => !accion || r.accion === accion)
      .filter((r) => !busqueda || [r.usuarioNombre, r.detalle].some((v) => v.toLowerCase().includes(busqueda)));
    await fulfillJson(route, 200, ok({ items: filtrados.slice(pagina.skip, pagina.skip + pagina.take), total: filtrados.length }));
  };
}

const miniatura = (id: string, nombre: string) => ({ id, nombre, imageUrl: null });

/** `GET /api/Roles` con resumen (SPEC 07, B8): cantidad de usuarios, hasta 5 usuarios y `delSistema`. */
export const ROLES_MOCK = [
  {
    id: 'a1b2c3d4-0000-4000-8000-000000000001',
    name: 'Admin',
    description: 'Administra usuarios, roles y el plan de cuentas.',
    cantidadUsuarios: 1,
    usuarios: [miniatura(USER_ID, 'Demo User')],
    delSistema: true,
  },
  {
    id: 'a1b2c3d4-0000-4000-8000-000000000002',
    name: 'Cliente',
    description: 'Importa y consulta liquidaciones.',
    cantidadUsuarios: 8,
    usuarios: ['Ana Pérez', 'Bruno Díaz', 'Carla Gómez', 'Diego Ruiz', 'Elena Sosa'].map((nombre, i) => miniatura(`c-${i}`, nombre)),
    delSistema: true,
  },
  {
    id: 'a1b2c3d4-0000-4000-8000-000000000003',
    name: 'Auditor',
    description: 'Revisa el historial sin modificarlo.',
    cantidadUsuarios: 0,
    usuarios: [],
    delSistema: false,
  },
  {
    id: 'a1b2c3d4-0000-4000-8000-000000000004',
    name: 'Soporte',
    description: 'Atiende consultas de los clientes.',
    cantidadUsuarios: 2,
    usuarios: [miniatura('s-0', 'Fabián Torres'), miniatura('s-1', 'Gisela Vera')],
    delSistema: false,
  },
];

/**
 * Prepara la página: stub de gtag.js, API mockeada (con overrides por "MÉTODO /ruta")
 * y registro de todas las requests. Devuelve las URLs pedidas a dominios de Google.
 * Sin override, las listas responden con el contrato paginado del SPEC 07 (`{ items, total }`), el resumen de
 * liquidaciones viene vacío y los roles traen su resumen.
 */
/** Preferencias de notificaciones con el push apagado en el servidor (sin claves VAPID): el valor por defecto. */
export const PREFERENCIAS_SIN_PUSH = { pushHabilitado: false, clavePublica: null, silenciadas: [] as string[] };

/**
 * API mockeada, gtag.js stubeado y los datos demo de DevExpress. `api`: el origen de la API (el de ng serve por
 * defecto; el build usa el mismo origen que la app, SPEC 08).
 */
export async function setupPage(page: Page, overrides: ApiOverrides = {}, api: string = API) {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.route('https://www.googletagmanager.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: '/* gtag.js stub (e2e) */',
  }));

  // Datos demo de DevExpress (páginas de la plantilla): vacíos y sin red.
  await page.route('https://js.devexpress.com/**', (route) => fulfillJson(route, 200, []));

  // La API de ng serve tiene su propio origen (todo lo que vaya ahí se mockea); en el build, solo /api.
  await page.route(api === API ? `${API}/**` : `${api}/api/**`, async (route) => {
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
    } else if (key === 'PUT /api/Users/me/apariencia') {
      // SPEC 12, P6: como la API real, devuelve la apariencia guardada (el body).
      await fulfillJson(route, 200, { ...ok(request.postDataJSON()), message: 'Apariencia guardada.' });
    } else if (key === 'GET /api/Users') {
      await mockUsuarios({ usuarios: [DEMO_USER] })(route);
    } else if (key === `GET /api/Users/${USER_ID}`) {
      await fulfillJson(route, 200, ok(DEMO_ADMIN));
    } else if (key === 'GET /api/Clientes') {
      await mockClientes()(route);
    } else if (key.startsWith('GET /api/Clientes/')) {
      const cliente = clientesDemo().find((c) => key.endsWith(`/${c.id}`));
      await (cliente
        ? fulfillJson(route, 200, ok(cliente))
        : fulfillJson(route, 404, { success: false, message: 'El cliente no existe.', errors: null, data: null }));
    } else if (key === 'GET /api/Registro') {
      await mockRegistro()(route);
    } else if (key === 'GET /api/Roles') {
      await fulfillJson(route, 200, ok(ROLES_MOCK));
    } else if (key === 'GET /api/Liquidaciones') {
      await mockLiquidaciones()(route);
    } else if (key === 'GET /api/Liquidaciones/resumen') {
      await mockResumen(RESUMEN_VACIO)(route);
    } else if (key === 'GET /api/Notificaciones/no-leidas') {
      // SPEC 11: la campana consulta al entrar y cada 60 s. Por defecto, sin notificaciones.
      await fulfillJson(route, 200, ok({ cantidad: 0 }));
    } else if (key === 'GET /api/Notificaciones') {
      await fulfillJson(route, 200, ok({ items: [], total: 0, noLeidas: 0 }));
    } else if (key === 'GET /api/Notificaciones/preferencias') {
      await fulfillJson(route, 200, ok(PREFERENCIAS_SIN_PUSH));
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

/**
 * Contraste WCAG entre el color de texto del elemento y el fondo efectivo detrás (compone los fondos translúcidos
 * desde el elemento, o desde `fondoDe`, hacia arriba hasta uno opaco). Mismo cálculo que layout.spec.ts.
 */
export function contraste(locator: Locator, fondoDe?: string): Promise<number> {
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
    let capas: number[][] = [];
    let nodo: Element | null = selectorFondo ? el.closest(selectorFondo) ?? document.querySelector(selectorFondo) : el;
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

/** Estado actual de la pantalla de carga visible (requiere registrarPantallaDeCarga). */
export async function estadoSplash(page: Page): Promise<EstadoSplash> {
  return page.locator('#cc-splash').evaluate((splash) => (window as unknown as { __estadoSplash: (s: Element) => EstadoSplash }).__estadoSplash(splash));
}

// ---------- Notificaciones (SPEC 11) ----------

export type TipoNotificacionMock =
  'LiquidacionNueva' | 'ConceptosSinClasificar' | 'LiquidacionBorrada' | 'ClienteReactivado' | 'ClaveCambiada' | 'Anuncio';

/** Ítem de `GET /api/Notificaciones` (NotificacionDto). */
export interface NotificacionMock {
  id: number;
  tipo: TipoNotificacionMock;
  datos: Record<string, unknown>;
  enlace: string | null;
  fecha: string;
  leida: boolean;
}

/** Hace `minutos` minutos, en UTC (ISO 8601). */
export function haceMinutos(minutos: number): string {
  return new Date(Date.now() - minutos * 60_000).toISOString();
}

/** `LiquidacionNueva` sintética número `i` (la más nueva es la 0), sobre `liquidacionSintetica(i)`. */
export function notificacionSintetica(i: number, extra: Partial<NotificacionMock> = {}): NotificacionMock {
  const liquidacion = liquidacionSintetica(i);
  return {
    id: 1000 - i,
    tipo: 'LiquidacionNueva',
    datos: {
      liquidacionId: liquidacion.id,
      procesadora: liquidacion.procesadora,
      numero: liquidacion.numeroLiquidacion,
      autor: 'Ana Pérez',
    },
    enlace: `/liquidaciones/historial?id=${liquidacion.id}`,
    fecha: haceMinutos(5 + i),
    leida: false,
    ...extra,
  };
}

/** Lista en memoria de la API de notificaciones y los pedidos que recibió (`MÉTODO /ruta?query`). */
export interface EstadoNotificaciones {
  lista: NotificacionMock[];
  pedidos: string[];
}

/**
 * API de notificaciones sobre una lista en memoria (SPEC 11, N3): listado paginado (`skip`/`take`, 1 a 50),
 * `no-leidas`, marcar una (`/{id}/leida`, 404 si no existe) y marcar todas. Las claves son rutas sin origen: sirven
 * con `setupPage` (API de ng serve) y con la API del build (mismo origen).
 */
export function mockNotificaciones(lista: NotificacionMock[]): { api: ApiOverrides; estado: EstadoNotificaciones } {
  const estado: EstadoNotificaciones = { lista, pedidos: [] };
  const registrar = (route: Route) => {
    const url = new URL(route.request().url());
    estado.pedidos.push(`${route.request().method()} ${url.pathname}${url.search}`);
  };
  const noLeidas = () => estado.lista.filter((n) => !n.leida).length;
  const api: ApiOverrides = {
    'GET /api/Notificaciones/no-leidas': async (route) => {
      registrar(route);
      await fulfillJson(route, 200, ok({ cantidad: noLeidas() }));
    },
    'GET /api/Notificaciones': async (route) => {
      registrar(route);
      const consulta = new URL(route.request().url()).searchParams;
      const skip = Number(consulta.get('skip') ?? 0);
      const take = Number(consulta.get('take') ?? 20);
      if (!Number.isInteger(skip) || skip < 0 || !Number.isInteger(take) || take < 1 || take > 50) {
        await fulfillJson(route, 400, fail('El paginado no es válido.'));
        return;
      }
      const items = estado.lista.slice(skip, skip + take);
      await fulfillJson(route, 200, ok({ items, total: estado.lista.length, noLeidas: noLeidas() }));
    },
    'POST /api/Notificaciones/leidas': async (route) => {
      registrar(route);
      const marcadas = noLeidas();
      estado.lista = estado.lista.map((n) => ({ ...n, leida: true }));
      await fulfillJson(route, 200, ok({ marcadas }));
    },
  };
  for (const n of lista) {
    api[`POST /api/Notificaciones/${n.id}/leida`] = async (route) => {
      registrar(route);
      estado.lista = estado.lista.map((item) => (item.id === n.id ? { ...item, leida: true } : item));
      await fulfillJson(route, 200, ok(null));
    };
  }
  return { api, estado };
}
