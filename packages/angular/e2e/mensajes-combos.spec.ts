import { expect, Locator, Page, Route, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  API, ApiOverrides, CLAVE_ADMIN_CLIENTE, CLIENTE_DEMO, ClienteMock, clientesApi, clientesDemo, consentRecord, DEMO_ADMIN,
  DEMO_USER, fail, fulfillFile, fulfillJson, fulfillVacio, liquidacionSintetica, LiquidacionMock, mockLiquidaciones,
  mockRegistro, mockResumen, mockUsuarios, ok, RESUMEN_LIQUIDACIONES, ROLES_MOCK, setupPage, UsuarioMock,
} from './support';

/**
 * SPEC 13: mensajes, botones y combos modernos, y la versión de la app.
 * Versión (V1–V4), avisos (M1–M2), diálogos (M3), validación (M4), alertas en línea (M5), botones internos, con estado y
 * tooltips (B1–B3), combos (C1–C7) y temas (K2–K4). Servidor: configuración "e2e" (ng serve), con la API mockeada.
 * El login no cambia (lo cubre login.spec.ts) y el commit y la fecha del build real, pwa.spec.ts (npm run e2e:pwa).
 */

type Usuario = Record<string, unknown>;
type TipoAviso = 'exito' | 'info' | 'aviso' | 'error';
type Tono = 'peligro' | 'atencion' | 'neutro';

const APP = resolve(__dirname, '..');
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// ---------- Datos ----------

const LIQUIDACIONES: LiquidacionMock[] = [
  { ...liquidacionSintetica(0), procesadora: 'MercadoPago', numeroLiquidacion: 'MP-2026-0001', sinClasificar: 1 },
  { ...liquidacionSintetica(1), procesadora: 'Payway', numeroLiquidacion: 'PW-2026-0002', sinClasificar: 0 },
];
const LIQ = LIQUIDACIONES[0];

const CATEGORIAS = [
  ['VentasBrutas', 'Ventas brutas', 'Venta'],
  ['DevolucionesContracargos', 'Devoluciones y contracargos', 'Ajuste'],
  ['Arancel', 'Arancel / comisión', 'Gasto'],
  ['CostoFinanciero', 'Costo financiero', 'Gasto'],
  ['IvaCreditoFiscal', 'IVA crédito fiscal', 'Impuesto'],
] as const;
const PLAN_CUENTAS = CATEGORIAS.map(([categoria, nombre, tipo]) => ({ categoria, tipo, codigo: '', nombre }));

function concepto(id: string | null, orden: number, conceptoOriginal: string, importe: number, categoria: string, tipo: string) {
  return {
    id, orden, fecha: '2026-11-28', conceptoOriginal, referencia: `OP-${orden}`, importe, categoria, tipo,
    clasificadoManual: false, cuentaCodigo: null, cuentaNombre: null,
  };
}

/** Vista previa de `leer`: Mercado Pago, cuadra y tiene un concepto sin regla. */
const PREVIEW = {
  procesadora: 'MercadoPago', formato: 'Pdf', numeroLiquidacion: 'MP-E2E-0001', fechaLiquidacion: '2026-11-30',
  periodoDesde: '2026-11-01', periodoHasta: '2026-11-30', numeroComercio: '123456', importeBruto: 10000, importeNeto: 8700,
  netoCalculado: 8700, diferencia: 0, totalDeducciones: -1300,
  conceptos: [
    concepto(null, 1, 'Venta con tarjeta de crédito', 10000, 'VentasBrutas', 'Venta'),
    concepto(null, 2, 'Comisión por venta', -1000, 'Arancel', 'Gasto'),
    concepto(null, 3, 'Concepto de ejemplo sin regla', -300, 'SinClasificar', 'SinClasificar'),
  ],
};

function detalle(l: LiquidacionMock) {
  return {
    ...PREVIEW, id: l.id, procesadora: l.procesadora, numeroLiquidacion: l.numeroLiquidacion, nombreArchivo: 'liquidacion.pdf',
    subidoPor: l.subidoPor, fechaCarga: l.fechaCarga,
    conceptos: PREVIEW.conceptos.map((c, i) => ({ ...c, id: `${l.id.slice(0, -1)}${i + 1}` })),
  };
}

const PDF_DE_PRUEBA = {
  name: 'liquidacion-mp.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n% liquidación de prueba (e2e)\n%%EOF\n'),
};

const ANA: UsuarioMock = {
  id: '20000000-0000-4000-8000-000000000001', userName: 'ana.perez', email: 'ana.perez@example.com', firstName: 'Ana',
  lastName: 'Pérez', phoneNumber: '1155551111', imageUrl: '', roles: ['Cliente'], clienteId: CLIENTE_DEMO.id,
  clienteNombre: CLIENTE_DEMO.nombre,
};

function usuariosDemo(): UsuarioMock[] {
  return [{ ...DEMO_ADMIN, roles: ['Admin'] } as UsuarioMock, { ...ANA, roles: [...ANA.roles] }];
}

function rolesDemo(): typeof ROLES_MOCK {
  return ROLES_MOCK.map((r) => ({ ...r, usuarios: [...r.usuarios] }));
}

const [COMERCIO, DISTRIBUIDORA, KIOSCO] = clientesDemo();

/** Íconos de core/avisos/iconos.ts: un trazo propio de cada uno. */
const TRAZO: Record<TipoAviso | 'peligro', string> = {
  exito: 'M6.75 10.25',
  info: 'M10 9.25',
  aviso: 'M8.6 3.6',
  error: 'M7.5 7.5',
  peligro: 'M3.75 5.75',
};

/** Color de cada tipo (SPEC 12, A3: éxito, aviso y error fijos; info y neutro, del acento). */
const COLOR_TIPO: Record<TipoAviso, string> = {
  exito: 'var(--cc-success-text)',
  info: 'var(--accent-color)',
  aviso: 'var(--cc-alerta-text)',
  error: 'var(--cc-danger-text)',
};

const ICONO_TONO: Record<Tono, TipoAviso | 'peligro'> = { peligro: 'peligro', atencion: 'aviso', neutro: 'info' };
const COLOR_TONO: Record<Tono, string> = { peligro: COLOR_TIPO.error, atencion: COLOR_TIPO.aviso, neutro: COLOR_TIPO.info };

// ---------- API ----------

interface DatosApi {
  clientes?: ClienteMock[];
  usuarios?: UsuarioMock[];
  roles?: typeof ROLES_MOCK;
  puedeEditar?: boolean;
}

function api(overrides: ApiOverrides = {}, datos: DatosApi = {}): ApiOverrides {
  const usuarios = datos.usuarios ?? usuariosDemo();
  const roles = datos.roles ?? rolesDemo();
  const propios: ApiOverrides = {};
  for (const usuario of usuarios) {
    propios[`PUT /api/Users/${usuario.id}`] = async (route) => {
      Object.assign(usuario, route.request().postDataJSON());
      await fulfillJson(route, 200, ok(usuario));
    };
    propios[`DELETE /api/Users/${usuario.id}`] = async (route) => {
      usuarios.splice(usuarios.indexOf(usuario), 1);
      await fulfillVacio(route);
    };
  }
  for (const rol of roles) {
    propios[`DELETE /api/Roles/${rol.id}`] = async (route) => {
      roles.splice(roles.indexOf(rol), 1);
      await fulfillVacio(route);
    };
  }
  return {
    'GET /api/Liquidaciones': mockLiquidaciones({ items: LIQUIDACIONES, puedeBorrar: true }),
    'GET /api/Liquidaciones/resumen': mockResumen(RESUMEN_LIQUIDACIONES),
    ...Object.fromEntries(LIQUIDACIONES.map((l) => [`GET /api/Liquidaciones/${l.id}`, (route: Route) => fulfillJson(route, 200, ok(detalle(l)))])),
    'POST /api/Liquidaciones/leer': (route) => fulfillJson(route, 200, ok(PREVIEW)),
    'GET /api/PlanCuentas': (route) => fulfillJson(route, 200, ok({ puedeEditar: datos.puedeEditar ?? true, esModelo: false, cuentas: PLAN_CUENTAS })),
    'GET /api/Users': mockUsuarios({ usuarios }),
    'GET /api/Roles': (route) => fulfillJson(route, 200, ok(roles)),
    ...clientesApi(datos.clientes ?? clientesDemo()),
    'GET /api/Registro': mockRegistro(),
    ...propios,
    ...overrides,
  };
}

// ---------- Preparación ----------

interface Apertura extends DatosApi {
  usuario?: Usuario;
  /** Cliente elegido por el administrador (`null`: "Todos los clientes"). Por defecto, el del usuario demo. */
  cliente?: { id: string; nombre: string } | null;
  ancho?: number;
  alto?: number;
  almacenamiento?: Record<string, string>;
  overrides?: ApiOverrides;
}

/** Abre la ruta con la sesión, la API mockeada y el almacenamiento (solo en la primera carga de la pestaña). */
async function abrir(page: Page, ruta: string, o: Apertura = {}): Promise<void> {
  await page.setViewportSize({ width: o.ancho ?? 1440, height: o.alto ?? 900 });
  await setupPage(page, api(o.overrides, o));
  const usuario = o.usuario ?? DEMO_ADMIN;
  const admin = Array.isArray(usuario['roles']) && (usuario['roles'] as string[]).includes('Admin');
  const cliente = o.cliente === undefined ? CLIENTE_DEMO : o.cliente;
  const valores: Record<string, string> = {
    'cc-consent': consentRecord('denied'),
    currentUser: JSON.stringify(usuario),
    'cc-usuarios-vista': 'grilla',
    ...(admin && cliente ? { [CLAVE_ADMIN_CLIENTE]: JSON.stringify(cliente) } : {}),
    ...o.almacenamiento,
  };
  await page.addInitScript((v) => {
    if (sessionStorage.getItem('__e2e-preparado')) {
      return;
    }
    sessionStorage.setItem('__e2e-preparado', '1');
    for (const [clave, valor] of Object.entries(v)) {
      localStorage.setItem(clave, valor);
    }
  }, valores);
  await page.goto(`/#/${ruta}`);
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 20_000 });
}

/** Usuario con la apariencia guardada en la cuenta (SPEC 12, P6): gana sobre la caché sin `pendiente`. */
function conApariencia(usuario: Usuario, modo: 'Claro' | 'Oscuro', acento: string | null = null, altoContraste = false): Usuario {
  return { ...usuario, apariencia: { modo, acento, altoContraste } };
}

function cacheApariencia(modo: 'Claro' | 'Oscuro', acento: string | null = null, altoContraste = false): Record<string, string> {
  return { 'cc-apariencia': JSON.stringify({ v: 1, modo, acento, altoContraste }) };
}

/** Promesa que el test resuelve a mano: deja una respuesta de la API en espera. */
function pausa(): { esperar: Promise<void>; soltar: () => void } {
  let soltar = () => undefined as void;
  const esperar = new Promise<void>((resolver) => { soltar = resolver; });
  return { esperar, soltar };
}

/** Registra cada `data-estado` que toman los botones con estado (por la clase de su host). Llamar antes de abrir. */
async function registrarEstados(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __estados: { host: string; estado: string }[] };
    w.__estados = [];
    const anotar = (el: Element) => {
      if (el.matches('.cc-boton-estado-boton')) {
        const host = el.closest('cc-boton-estado')?.getAttribute('class') ?? '';
        w.__estados.push({ host, estado: el.getAttribute('data-estado') ?? '' });
      }
    };
    new MutationObserver((cambios) => {
      for (const cambio of cambios) {
        if (cambio.type === 'attributes') {
          anotar(cambio.target as Element);
        } else {
          cambio.addedNodes.forEach((n) => n instanceof Element && [n, ...Array.from(n.querySelectorAll('.cc-boton-estado-boton'))].forEach(anotar));
        }
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-estado'] });
  });
}

async function estadosDe(page: Page, clase: string): Promise<string[]> {
  const todos = await page.evaluate(() => (window as unknown as { __estados: { host: string; estado: string }[] }).__estados);
  return todos.filter((e) => e.host.split(/\s+/).includes(clase)).map((e) => e.estado)
    .filter((e, i, lista) => i === 0 || lista[i - 1] !== e);
}

// ---------- Locators ----------

const filasHistorial = (page: Page) => page.locator('.cc-historial .cc-grilla-zona .dx-data-row');
const panelLiquidacion = (page: Page) => page.locator('liquidacion-panel .panel.open');
const filtro = (page: Page, nombre: string) => page.locator(`.cc-historial-filtros [data-filtro="${nombre}"]`);
const filaUsuario = (page: Page, nombre: string) => page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: nombre });
const panelUsuario = (page: Page) => page.locator('usuario-panel .cc-usuario-panel.is-abierto');
const filaCliente = (page: Page, nombre: string) => page.locator('.cc-clientes-grilla .dx-data-row').filter({ hasText: nombre });
const panelCliente = (page: Page) => page.locator('cliente-panel .cc-usuario-panel.is-abierto');
const tarjetaRol = (page: Page, nombre: string) => page.locator(`article.cc-rol-tarjeta[data-rol="${nombre}"]`);
const popupRol = (page: Page) => page.locator('.cc-rol-popup > .dx-overlay-content');
const popupClave = (page: Page) => page.locator('.cc-clave-popup > .dx-overlay-content');
const popupAnuncio = (page: Page) => page.locator('.cc-anuncio-popup > .dx-overlay-content');
const selectorToolbar = (page: Page) => page.locator('selector-cliente.cc-toolbar-selector');
const tooltip = (page: Page) => page.locator('.cc-tooltip');
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const regionViva = (page: Page, nivel: 'polite' | 'assertive') => page.locator(`#cc-avisos-vivos [aria-live="${nivel}"]`);
/** La lista abierta de un combo (la que se ve). */
const listaAbierta = (page: Page) => page.locator('.dx-dropdownlist-popup-wrapper > .dx-overlay-content').filter({ visible: true });
const hoja = (page: Page) => page.locator('.dx-dropdownlist-popup-wrapper.cc-combo-hoja > .dx-overlay-content').filter({ visible: true });

/** El aviso (toast) con ese título y ese tipo. */
function aviso(page: Page, titulo: string, tipo: TipoAviso): Locator {
  return page.locator(`.cc-aviso.cc-aviso-${tipo} .dx-toast-content`)
    .filter({ has: page.locator('.cc-aviso-titulo', { hasText: titulo }) }).last();
}

/** El diálogo de `confirmar()` de ese tono. */
const dialogo = (page: Page, tono: Tono) => page.locator(`.cc-dialogo.cc-dialogo-${tono} > .dx-overlay-content`);

/** El editor (dx-text-box, dx-select-box, …) que tiene el input con ese `name`. */
const editor = (raiz: Locator, nombre: string) => raiz.locator(`.dx-texteditor:has(:is(input, textarea)[name="${nombre}"])`).first();

async function abrirFila(page: Page, numero: string): Promise<void> {
  await expect(page.locator('.cc-historial grid-skeleton')).toHaveCount(0);
  await filasHistorial(page).filter({ hasText: numero }).locator('td').first().click();
  await expect(panelLiquidacion(page).getByRole('heading', { name: `Liquidación ${numero}` })).toBeVisible();
}

async function esperarUsuarios(page: Page): Promise<void> {
  await expect(page.locator('.cc-usuarios grid-skeleton, .cc-usuarios-skeleton')).toHaveCount(0);
  await expect(page.locator('.cc-usuarios-grilla .dx-data-row').first()).toBeVisible();
}

async function esperarClientes(page: Page): Promise<void> {
  await expect(page.locator('.cc-clientes grid-skeleton')).toHaveCount(0);
  await expect(page.locator('.cc-clientes-grilla .dx-data-row').first()).toBeVisible();
}

async function esperarRoles(page: Page): Promise<void> {
  await expect(page.locator('.cc-roles-skeleton')).toHaveCount(0);
  await expect(page.locator('.cc-rol-tarjeta[data-rol-id]').first()).toBeVisible();
}

/** Elige una opción de un dx-select-box con el mouse. */
async function elegir(page: Page, caja: Locator, opcion: string): Promise<void> {
  await caja.locator('input.dx-texteditor-input').click();
  await listaAbierta(page).locator('.dx-list-item').filter({ hasText: new RegExp(`^\\s*${opcion}\\s*$`) }).click();
}

async function menuUsuario(page: Page, item: string): Promise<void> {
  await page.locator('.layout-header .user-button').click();
  await page.locator('.user-info-list .dx-list-item').filter({ hasText: item }).click();
}

/** Importar: Mercado Pago, archivo leído y paso de revisión. */
async function hastaRevision(page: Page): Promise<void> {
  await expect(page.locator('.cc-procesadora-card')).toHaveCount(3);
  await boton(page, 'Mercado Pago').click();
  await boton(page, 'Siguiente').click();
  const leer = page.waitForRequest((r) => r.url() === `${API}/api/Liquidaciones/leer`);
  await page.locator('dx-file-uploader input[type=file]').setInputFiles(PDF_DE_PRUEBA);
  await leer;
  await expect(page.locator('.cc-ficha-archivo')).toBeVisible();
  await boton(page, 'Siguiente').click();
  await expect(page.locator('wizard-steps [aria-current="step"]')).toContainText('Revisión');
}

// ---------- Medición ----------

type Caja = { x: number; y: number; width: number; height: number };

async function caja(locator: Locator): Promise<Caja> {
  const box = await locator.boundingBox();
  expect(box, 'el elemento tiene caja').not.toBeNull();
  return box as Caja;
}

/** El color computado de un valor CSS (por ejemplo, `var(--accent-color)`), con la zona interna aplicada. */
async function colorDe(page: Page, valor: string): Promise<string> {
  return page.evaluate((v) => {
    const sonda = document.createElement('span');
    sonda.style.color = v;
    document.body.appendChild(sonda);
    const color = getComputedStyle(sonda).color;
    sonda.remove();
    return color;
  }, valor);
}

const colorDeEl = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).color);

/**
 * Contraste WCAG de un color del elemento contra el fondo que tiene detrás (compone los fondos translúcidos hacia
 * arriba hasta uno opaco): `texto` (color), `borde` (borde de arriba, contra lo que hay detrás del elemento) o
 * `after` (el fondo del ::after, como el check de la opción elegida, que es una máscara).
 */
function contrasteDe(locator: Locator, que: 'texto' | 'borde' | 'after' = 'texto'): Promise<number> {
  return locator.evaluate((el, cual) => {
    const rgba = (texto: string): number[] => {
      const srgb = /color\(srgb ([^)]+)\)/.exec(texto);
      if (srgb) {
        const p = srgb[1].split(/[ /]+/).filter(Boolean).map(Number);
        return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
      }
      const m = /rgba?\(([^)]+)\)/.exec(texto);
      if (!m) {
        return [0, 0, 0, 0];
      }
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };
    const sobre = (arriba: number[], abajo: number[]): number[] => {
      const a = arriba[3];
      return [0, 1, 2].map((i) => arriba[i] * a + abajo[i] * (1 - a)).concat(1);
    };
    const fondoDesde = (desde: Element | null): number[] => {
      const capas: number[][] = [];
      for (let nodo = desde; nodo; nodo = nodo.parentElement) {
        const c = rgba(getComputedStyle(nodo).backgroundColor);
        if (c[3] > 0) {
          capas.push(c);
          if (c[3] >= 1) {
            break;
          }
        }
      }
      return capas.reverse().reduce((fondo, capa) => sobre(capa, fondo), [255, 255, 255, 1]);
    };
    const estilo = getComputedStyle(el);
    const [color, desde] = cual === 'borde'
      ? [estilo.borderTopColor, el.parentElement]
      : cual === 'after' ? [getComputedStyle(el, '::after').backgroundColor, el] : [estilo.color, el];
    const fondo = fondoDesde(desde);
    const frente = sobre(rgba(color), fondo);
    const lum = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [l1, l2] = [lum(frente), lum(fondo)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  }, que);
}

/** Espera a que el elemento mida ese ancho (los avisos y los diálogos entran con escala). */
async function esperarAncho(locator: Locator, px: number): Promise<void> {
  await expect.poll(async () => Math.round((await caja(locator)).width)).toBe(px);
}

/** El trazo del ícono SVG (el `d` de su primer path). */
const trazoIcono = (icono: Locator) => icono.locator('svg path').first().getAttribute('d');

/** Botones internos (B1): 28 px de ancho, el alto del campo menos 4 px y 6 px de radio. */
async function verificarBotonInterno(boton: Locator, campo: Locator, nombre: string): Promise<void> {
  const b = await caja(boton);
  const c = await caja(campo);
  expect(Math.round(b.width), `${nombre}: ancho`).toBe(28);
  expect(Math.abs(b.height - (c.height - 4)), `${nombre}: alto ${b.height} con un campo de ${c.height}`).toBeLessThanOrEqual(0.6);
  expect(await boton.evaluate((el) => getComputedStyle(el).borderTopLeftRadius), `${nombre}: radio`).toBe('6px');
}

/**
 * Validación (M4): el mensaje es el hermano siguiente del editor, `p.cc-campo-error`, debajo del campo y en el flujo;
 * el campo que sigue empieza debajo del mensaje y ningún otro campo se le superpone; queda en el aria-describedby; el
 * globo de DevExtreme no se ve.
 */
async function verificarError(page: Page, campo: Locator, texto: string, siguiente: Locator | null): Promise<void> {
  const mensaje = campo.locator('xpath=following-sibling::*[1]');
  await expect(mensaje).toHaveClass(/(^|\s)cc-campo-error(\s|$)/);
  await expect(mensaje).toHaveText(texto);
  await expect(mensaje).toBeVisible();
  const c = await caja(campo);
  const m = await caja(mensaje);
  expect(m.y, `"${texto}" debajo del campo`).toBeGreaterThanOrEqual(c.y + c.height - 0.5);
  expect(m.y - (c.y + c.height), `"${texto}" pegado al campo`).toBeLessThanOrEqual(12);
  expect(Math.abs(m.x - c.x), `"${texto}" alineado con el campo`).toBeLessThanOrEqual(2);
  if (siguiente) {
    const s = await caja(siguiente);
    expect(s.y, `el campo siguiente empieza debajo de "${texto}"`).toBeGreaterThanOrEqual(m.y + m.height - 0.5);
  }
  const estilo = await mensaje.evaluate((el) => {
    const cs = getComputedStyle(el);
    const icono = getComputedStyle(el, '::before');
    return { posicion: cs.position, tamano: cs.fontSize, color: cs.color, icono: icono.width };
  });
  expect(estilo).toEqual({ posicion: 'static', tamano: '13px', color: await colorDe(page, 'var(--cc-danger-text)'), icono: '14px' });
  // Ningún otro campo de la misma zona se le superpone.
  const superpuestos = await mensaje.evaluate((el, propio) => {
    const r = el.getBoundingClientRect();
    const zona = el.closest('.dx-overlay-content, .cc-usuario-panel, .cc-cuenta-tarjeta') ?? document.body;
    return Array.from(zona.querySelectorAll('.dx-texteditor'))
      .filter((otro) => otro !== propio && !otro.contains(el) && (otro as HTMLElement).offsetParent !== null)
      .map((otro) => otro.getBoundingClientRect())
      .filter((o) => o.width > 0 && o.left < r.right && o.right > r.left && o.top < r.bottom - 0.5 && o.bottom > r.top + 0.5).length;
  }, await campo.elementHandle());
  expect(superpuestos, `ningún campo tapa "${texto}"`).toBe(0);
  // En el aria-describedby del campo (el mensaje de DevExtreme, oculto, con el mismo texto).
  const descripcion = await campo.locator('input.dx-texteditor-input, textarea').first().evaluate((input) => (input.getAttribute('aria-describedby') ?? '')
    .split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent?.trim() ?? ''));
  expect(descripcion, `"${texto}" en el aria-describedby`).toContain(texto);
  await expect(campo.locator('.dx-invalid-message > .dx-overlay-content')).toBeHidden();
}

/** Un diálogo de `confirmar()` (M3): ícono y tono, pregunta, consecuencia en su párrafo, botones y foco inicial. */
async function verificarDialogo(page: Page, o: {
  tono: Tono; titulo: string; pregunta: string; consecuencia: string; accion: string; foco: 'cancelar' | 'accion' | 'campo';
}): Promise<Locator> {
  const d = dialogo(page, o.tono);
  await expect(d).toBeVisible();
  await expect(d.locator('.dx-popup-title')).toHaveText(o.titulo);
  // S13-D1: el título no se corta (DevExtreme medía su ancho antes de que se sumara el ícono).
  expect(await d.locator('.dx-popup-title .dx-toolbar-label').evaluate((el) => [el, ...el.querySelectorAll('*')]
    .filter((nodo) => getComputedStyle(nodo).overflowX !== 'visible')
    .every((nodo) => nodo.scrollWidth <= nodo.clientWidth + 1)), 'el título se ve entero').toBe(true);
  const icono = d.locator('.dx-popup-title .cc-dialogo-icono');
  await expect(icono).toHaveAttribute('aria-hidden', 'true');
  expect(await trazoIcono(icono)).toContain(TRAZO[ICONO_TONO[o.tono]]);
  await esperarAncho(icono, 40);
  expect(Math.round((await caja(icono)).height)).toBe(40);
  await esperarAncho(icono.locator('svg'), 20);
  expect(await colorDeEl(icono), `color del ícono (${o.tono})`).toBe(await colorDe(page, COLOR_TONO[o.tono]));
  await expect(d.locator('.cc-dialogo-pregunta')).toHaveText(o.pregunta);
  const consecuencia = d.locator('p.cc-dialogo-consecuencia');
  await expect(consecuencia).toHaveText(o.consecuencia);
  const pregunta = await caja(d.locator('.cc-dialogo-pregunta'));
  expect((await caja(consecuencia)).y, 'la consecuencia va en su párrafo, debajo').toBeGreaterThanOrEqual(pregunta.y + pregunta.height - 0.5);
  expect(await consecuencia.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('500');
  const botones = d.locator('.dx-dialog-buttons .dx-button');
  await expect(botones).toHaveText(['Cancelar', o.accion]);
  await expect(botones.nth(1)).toHaveClass(o.tono === 'peligro' ? /dx-button-danger/ : /dx-button-default/);
  await expect(botones.nth(1)).toHaveClass(/dx-button-mode-contained/);
  const enfocado = { cancelar: botones.nth(0), accion: botones.nth(1), campo: d.locator('.cc-dialogo-escribir-campo') }[o.foco];
  await expect(enfocado, `foco inicial en ${o.foco}`).toBeFocused();
  return d;
}

/** Esc cancela: el diálogo se cierra y el foco vuelve a quien lo abrió. */
async function cancelarConEsc(page: Page, d: Locator, abridor: Locator): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  await expect(abridor).toBeFocused();
}

// ======================================================================================================
// Versión (V1–V4)
// ======================================================================================================

test.describe('Versión (V1–V4)', () => {
  test('package.json es 1.13.0; el sidebar expandido muestra v1.13.0 debajo del rail, con tooltip "compilación local" y sin foco', async ({ page }) => {
    const paquete = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')) as { version: string };
    expect(paquete.version).toBe('1.13.0');
    await abrir(page, 'liquidaciones/importar');
    const version = page.locator('.cc-sidebar .cc-sidebar-version');
    await expect(version).toBeVisible();
    await expect(version.locator('[aria-hidden="true"]')).toHaveText('v1.13.0');
    await expect(version.locator('.cc-sr-only')).toHaveText('Versión 1.13.0');
    const rail = await caja(page.locator('.cc-sidebar-rail'));
    expect((await caja(version)).y, 'debajo del botón de rail').toBeGreaterThanOrEqual(rail.y + rail.height - 0.5);
    expect(await version.evaluate((el) => ({
      tamano: getComputedStyle(el).fontSize,
      enfocable: el.closest('a') !== null || el.tabIndex >= 0 || !!el.querySelector('a, button, [tabindex]'),
    }))).toEqual({ tamano: '12px', enfocable: false });

    await version.hover();
    await expect(tooltip(page)).toHaveAttribute('data-visible', 'si');
    await expect(tooltip(page)).toHaveText('Versión 1.13.0 · compilación local');
    // S13-D2: el tooltip va a la derecha, sin tapar "Contraer menú", que colapsa el sidebar con el primer clic.
    await expect(tooltip(page)).toHaveAttribute('data-lado', 'derecha');
    const globo = await caja(tooltip(page));
    expect(globo.x, 'a la derecha de la versión').toBeGreaterThanOrEqual((await caja(version)).x + (await caja(version)).width);
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.cc-sidebar-rail'),
      [rail.x + rail.width / 2, rail.y + rail.height / 2]), 'el centro del botón de rail queda libre').toBe(true);
    await page.locator('.cc-sidebar-rail').click();
    await expect(page.locator('.cc-sidebar-version')).toHaveCount(0);
  });

  test('con el commit y la fecha del build, el tooltip y Mi cuenta › App dicen "Versión 1.13.0 · <commit> · compilada el 13/12/2026"', async ({ page }) => {
    // Como lo deja tools/postbuild.mjs: los marcadores de index.html reemplazados.
    await page.route((url) => url.port === '4300' && (url.pathname === '/' || url.pathname === '/index.html'), async (route) => {
      const respuesta = await route.fetch();
      const html = (await respuesta.text()).replace('__CC_COMMIT__', 'abc1234').replace('__CC_COMPILADA__', '2026-12-13');
      await route.fulfill({ response: respuesta, body: html });
    });
    await abrir(page, 'mi-cuenta', { usuario: DEMO_USER });
    const esperado = 'Versión 1.13.0 · abc1234 · compilada el 13/12/2026';
    const app = page.locator('.cc-cuenta-tarjeta').filter({ has: page.getByRole('heading', { name: 'App', exact: true }) });
    await expect(app.locator('p.cc-nota.cc-cuenta-version')).toHaveText(esperado);
    await page.locator('.cc-sidebar .cc-sidebar-version').hover();
    await expect(tooltip(page)).toHaveAttribute('data-visible', 'si');
    await expect(tooltip(page)).toHaveText(esperado);
  });

  test('con ng serve, Mi cuenta › App dice "compilación local" (también para un usuario de un cliente)', async ({ page }) => {
    await abrir(page, 'mi-cuenta', { usuario: DEMO_USER });
    const app = page.locator('.cc-cuenta-tarjeta').filter({ has: page.getByRole('heading', { name: 'App', exact: true }) });
    await expect(app.locator('p.cc-nota.cc-cuenta-version')).toHaveText('Versión 1.13.0 · compilación local');
  });

  test('en rail la versión no se ve y el tooltip del botón de rail la suma', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { almacenamiento: { 'cc-sidebar': 'rail' } });
    await expect(page.locator('.cc-sidebar-version')).toHaveCount(0);
    await page.locator('.cc-sidebar-rail').hover();
    const globo = page.locator('.cc-nav-tooltip .dx-overlay-content');
    await expect(globo).toBeVisible();
    await expect(globo).toContainText('Expandir menú');
    await expect(globo.locator('.cc-nav-tooltip-detalle')).toHaveText('v1.13.0');
  });

  test('en el cajón (390 px) la versión está al final del menú', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { ancho: 390, alto: 844 });
    await page.locator('.cc-toolbar-menu').click();
    const version = page.locator('.cc-sidebar .cc-sidebar-version');
    await expect(version).toBeInViewport();
    await expect(version.locator('[aria-hidden="true"]')).toHaveText('v1.13.0');
    await expect(page.locator('.cc-sidebar-rail')).toHaveCount(0);
    const ultimo = await caja(page.locator('.cc-sidebar .dx-treeview-item').last());
    expect((await caja(version)).y).toBeGreaterThanOrEqual(ultimo.y + ultimo.height - 0.5);
  });
});

// ======================================================================================================
// Avisos (M1, M2)
// ======================================================================================================

test.describe('Avisos (M1, M2)', () => {
  test('una descarga que falla con mensaje de la API: ícono, título, detalle en otra línea, la cruz y "Reintentar", que la repite', async ({ page }) => {
    let intentos = 0;
    await registrarEstados(page);
    await abrir(page, 'liquidaciones/historial', {
      overrides: {
        [`GET /api/Liquidaciones/${LIQ.id}/excel`]: async (route) => {
          intentos += 1;
          await (intentos === 1
            ? fulfillJson(route, 409, fail('La liquidación todavía tiene conceptos sin clasificar.'))
            : fulfillFile(route, 'Liquidacion.xlsx', XLSX));
        },
      },
    });
    await abrirFila(page, LIQ.numeroLiquidacion);
    const descargar = panelLiquidacion(page).locator('.cc-liq-descargar-excel .dx-button');
    await descargar.click();
    const toast = aviso(page, 'No se pudo descargar el Excel.', 'error');
    await expect(toast).toBeVisible();

    // Contenido (M1): ícono del tipo en su color, título, detalle en la línea de abajo, la acción y la cruz.
    const icono = toast.locator('.cc-aviso-icono');
    expect(await trazoIcono(icono)).toContain(TRAZO.error);
    await esperarAncho(icono.locator('svg'), 20);
    expect(await colorDeEl(icono)).toBe(await colorDe(page, COLOR_TIPO.error));
    const titulo = toast.locator('.cc-aviso-titulo');
    const detalleAviso = toast.locator('.cc-aviso-detalle');
    await expect(titulo).toHaveText('No se pudo descargar el Excel.');
    await expect(detalleAviso).toHaveText('La liquidación todavía tiene conceptos sin clasificar.');
    const t = await caja(titulo);
    expect((await caja(detalleAviso)).y, 'el detalle va en una segunda línea').toBeGreaterThanOrEqual(t.y + t.height - 0.5);
    expect(await titulo.evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight])).toEqual(['14px', '600']);
    expect(await detalleAviso.evaluate((el) => getComputedStyle(el).fontSize)).toBe('13px');
    const cruz = toast.getByRole('button', { name: 'Cerrar aviso', exact: true });
    await expect(cruz).toBeVisible();
    const c = await caja(cruz);
    expect([Math.round(c.width), Math.round(c.height)]).toEqual([28, 28]);
    // Superficie: abajo, a la izquierda del panel abierto (sin tapar su pie ni el sidebar), con radio de 12 px y sin
    // fondo tintado.
    const superficie = await caja(toast);
    const vista = page.viewportSize()!;
    const panel = await caja(panelLiquidacion(page));
    expect(superficie.x + superficie.width, 'a la izquierda del panel').toBeLessThanOrEqual(panel.x + 0.5);
    expect(superficie.x, 'sin pasar sobre el sidebar').toBeGreaterThanOrEqual((await caja(page.locator('.cc-sidebar'))).width - 0.5);
    expect(superficie.y + superficie.height).toBeGreaterThan(vista.height - 120);
    expect(superficie.width).toBeLessThanOrEqual(400.5);
    expect(await toast.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('12px');
    expect(await toast.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await page.evaluate(() => {
      const sonda = document.createElement('span');
      sonda.style.backgroundColor = 'var(--base-bg)';
      document.body.appendChild(sonda);
      const color = getComputedStyle(sonda).backgroundColor;
      sonda.remove();
      return color;
    }));

    // La región viva: "título. detalle.", en el nivel assertive (error).
    await expect(regionViva(page, 'assertive')).toHaveText('No se pudo descargar el Excel. La liquidación todavía tiene conceptos sin clasificar.');
    // El botón volvió a inicial sin pasar por el éxito (B2).
    await expect(descargar).toHaveAttribute('data-estado', 'inicial');
    expect(await estadosDe(page, 'cc-liq-descargar-excel')).toEqual(['inicial', 'cargando', 'inicial']);

    // "Reintentar" repite la descarga (y la acción también está en la pantalla: el mismo botón).
    const descarga = page.waitForEvent('download');
    await toast.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await descarga;
    expect(intentos).toBe(2);
    await expect(toast).toBeHidden();
  });

  test('sin conexión: el genérico como título y el texto de sin conexión como detalle; con una acción dura 8 s', async ({ page }) => {
    let intentos = 0;
    await abrir(page, 'liquidaciones/historial', {
      overrides: {
        [`GET /api/Liquidaciones/${LIQ.id}/original`]: async (route) => {
          intentos += 1;
          await route.abort('internetdisconnected');
        },
      },
    });
    await abrirFila(page, LIQ.numeroLiquidacion);
    await panelLiquidacion(page).locator('.cc-liq-descargar-original .dx-button').click();
    // El mouse lejos del aviso: el tiempo corre.
    await page.mouse.move(600, 300);
    const toast = aviso(page, 'No se pudo descargar el archivo original.', 'error');
    await expect(toast).toBeVisible();
    const inicio = Date.now();
    await expect(toast.locator('.cc-aviso-detalle')).toHaveText('No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.');
    await expect(toast.getByRole('button', { name: 'Reintentar', exact: true })).toBeVisible();
    await expect(regionViva(page, 'assertive'))
      .toHaveText('No se pudo descargar el archivo original. No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.');
    // Con acción: 8 s (y no los 6 s de un error).
    await page.waitForTimeout(7_200 - (Date.now() - inicio));
    await expect(toast, 'sigue a los 7,2 s').toBeVisible();
    await expect(toast).toBeHidden({ timeout: 2_500 });
    expect(Date.now() - inicio, 'se fue a los 8 s').toBeLessThan(9_800);
    expect(intentos).toBe(1);
  });

  test('con el mouse encima o el foco adentro, un error sigue después de 6 s; se va 6 s después de salir', async ({ page }) => {
    test.setTimeout(90_000);
    await abrir(page, 'liquidaciones/historial', {
      overrides: { [`DELETE /api/Liquidaciones/${LIQ.id}`]: (route) => fulfillJson(route, 500, fail('NullReferenceException')) },
    });
    await abrirFila(page, LIQ.numeroLiquidacion);
    await panelLiquidacion(page).locator('.cc-boton-borrar .dx-button').click();
    await dialogo(page, 'peligro').getByRole('button', { name: 'Borrar', exact: true }).click();
    const toast = aviso(page, 'No se pudo borrar la liquidación.', 'error');
    await expect(toast).toBeVisible();
    // Un 5xx no muestra lo que mande la respuesta: el texto propio del servidor.
    await expect(toast.locator('.cc-aviso-detalle')).toHaveText('El servidor tuvo un problema. Intentá de nuevo en unos minutos.');
    await expect(toast.locator('.cc-aviso-accion')).toHaveCount(0);

    // Mouse encima: más de 6 s y sigue.
    await toast.hover();
    await page.waitForTimeout(7_000);
    await expect(toast, 'con el mouse encima, sigue a los 7 s').toBeVisible();
    // Foco adentro (la cruz) y el mouse afuera: sigue.
    await toast.locator('.cc-aviso-cerrar').focus();
    await page.mouse.move(600, 300);
    await page.waitForTimeout(7_000);
    await expect(toast, 'con el foco adentro, sigue a los 7 s').toBeVisible();
    // Sale el foco: el tiempo vuelve a correr entero (6 s).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const salida = Date.now();
    await page.waitForTimeout(5_000);
    await expect(toast, 'a los 5 s de salir, sigue').toBeVisible();
    await expect(toast).toBeHidden({ timeout: 2_500 });
    expect(Date.now() - salida).toBeLessThan(7_800);
  });

  test('los 4 tipos con su ícono y su color; la cruz cierra al instante; éxito e info en polite, aviso en assertive', async ({ page }) => {
    const lista = clientesDemo();
    await abrir(page, 'admin-clientes', { clientes: lista });
    await esperarClientes(page);
    await filaCliente(page, COMERCIO.nombre).locator('td').first().click();
    const panel = panelCliente(page);

    // Aviso, con detalle.
    await panel.locator('.cc-cliente-suspender .dx-button').click();
    await dialogo(page, 'atencion').getByRole('button', { name: 'Suspender', exact: true }).click();
    const suspendido = aviso(page, 'Cliente suspendido.', 'aviso');
    await expect(suspendido).toBeVisible();
    await expect(suspendido.locator('.cc-aviso-detalle')).toHaveText('Sus usuarios ya no pueden entrar.');
    expect(await trazoIcono(suspendido.locator('.cc-aviso-icono'))).toContain(TRAZO.aviso);
    expect(await colorDeEl(suspendido.locator('.cc-aviso-icono'))).toBe(await colorDe(page, COLOR_TIPO.aviso));
    await expect(regionViva(page, 'assertive')).toHaveText('Cliente suspendido. Sus usuarios ya no pueden entrar.');
    // La cruz lo cierra al instante (solo el fundido de salida).
    await suspendido.getByRole('button', { name: 'Cerrar aviso', exact: true }).click();
    await expect(suspendido).toBeHidden({ timeout: 400 });

    // Éxito, un solo título.
    await panel.locator('.cc-cliente-reactivar .dx-button').click();
    await dialogo(page, 'neutro').getByRole('button', { name: 'Reactivar', exact: true }).click();
    const reactivado = aviso(page, 'Cliente reactivado.', 'exito');
    await expect(reactivado).toBeVisible();
    await expect(reactivado.locator('.cc-aviso-detalle')).toHaveCount(0);
    expect(await trazoIcono(reactivado.locator('.cc-aviso-icono'))).toContain(TRAZO.exito);
    expect(await colorDeEl(reactivado.locator('.cc-aviso-icono'))).toBe(await colorDe(page, COLOR_TIPO.exito));
    await expect(regionViva(page, 'polite')).toHaveText('Cliente reactivado.');

    // Info.
    await panel.locator('.cc-cliente-operar').click();
    const operando = aviso(page, `Operando como ${COMERCIO.nombre}.`, 'info');
    await expect(operando).toBeVisible();
    expect(await trazoIcono(operando.locator('.cc-aviso-icono'))).toContain(TRAZO.info);
    expect(await colorDeEl(operando.locator('.cc-aviso-icono'))).toBe(await colorDe(page, COLOR_TIPO.info));
    await expect(regionViva(page, 'polite')).toHaveText(`Operando como ${COMERCIO.nombre}.`);
    // Todos tienen la cruz "Cerrar aviso".
    await expect(operando.getByRole('button', { name: 'Cerrar aviso', exact: true })).toBeVisible();
  });

  test('si no se guarda la apariencia: aviso con título, detalle y "Reintentar", que vuelve a enviar el PUT', async ({ page }) => {
    const puts: unknown[] = [];
    await abrir(page, 'liquidaciones/historial', {
      overrides: {
        'PUT /api/Users/me/apariencia': async (route) => {
          puts.push(route.request().postDataJSON());
          await (puts.length === 1
            ? fulfillJson(route, 500, fail('Error'))
            : fulfillJson(route, 200, ok(route.request().postDataJSON())));
        },
      },
    });
    await page.locator('app-header .cc-apariencia-boton').click();
    await page.getByRole('menuitemradio', { name: 'Oscuro' }).click();
    const toast = aviso(page, 'No se pudo guardar la apariencia en tu cuenta.', 'aviso');
    await expect(toast).toBeVisible();
    await expect(toast.locator('.cc-aviso-detalle')).toHaveText('Quedó en este dispositivo.');
    await expect(regionViva(page, 'assertive')).toHaveText('No se pudo guardar la apariencia en tu cuenta. Quedó en este dispositivo.');
    await toast.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect.poll(() => puts.length).toBe(2);
    await expect(toast).toBeHidden();
  });
});

// ======================================================================================================
// Diálogos (M3)
// ======================================================================================================

test.describe('Diálogos (M3)', () => {
  test('borrar liquidación: papelera roja, consecuencia con los conceptos; Esc cancela y el foco vuelve a "Borrar"', async ({ page }) => {
    const borrados: string[] = [];
    page.on('request', (r) => r.method() === 'DELETE' && borrados.push(r.url()));
    await abrir(page, 'liquidaciones/historial');
    await abrirFila(page, LIQ.numeroLiquidacion);
    const abridor = panelLiquidacion(page).locator('.cc-boton-borrar .dx-button');
    await abridor.click();
    const d = await verificarDialogo(page, {
      tono: 'peligro', titulo: 'Borrar liquidación', pregunta: `¿Borrar la liquidación ${LIQ.numeroLiquidacion}?`,
      consecuencia: 'Se borran sus 3 conceptos y el archivo original. Esta acción no se puede deshacer.', accion: 'Borrar', foco: 'cancelar',
    });
    // El botón de acción en peligro relleno.
    expect(await d.locator('.dx-dialog-buttons .dx-button').nth(1).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(185, 28, 28)');
    await cancelarConEsc(page, d, abridor);
    expect(borrados).toEqual([]);
  });

  test('borrar usuario: peligro con "Ya no va a poder entrar…"; Esc cancela y el foco vuelve', async ({ page }) => {
    const borrados: string[] = [];
    page.on('request', (r) => r.method() === 'DELETE' && borrados.push(r.url()));
    await abrir(page, 'admin-users-list');
    await esperarUsuarios(page);
    await filaUsuario(page, 'Ana Pérez').locator('td').first().click();
    const abridor = panelUsuario(page).locator('.cc-usuario-borrar-boton .dx-button');
    await abridor.click();
    const d = await verificarDialogo(page, {
      tono: 'peligro', titulo: 'Borrar usuario', pregunta: '¿Borrar a Ana Pérez?',
      consecuencia: 'Ya no va a poder entrar a CuentaClara. Esta acción no se puede deshacer.', accion: 'Borrar', foco: 'cancelar',
    });
    await cancelarConEsc(page, d, abridor);
    expect(borrados).toEqual([]);
  });

  test('borrar rol: peligro con "Esta acción no se puede deshacer."; Esc cancela y el foco vuelve', async ({ page }) => {
    const borrados: string[] = [];
    page.on('request', (r) => r.method() === 'DELETE' && borrados.push(r.url()));
    await abrir(page, 'admin-role-list');
    await esperarRoles(page);
    const abridor = tarjetaRol(page, 'Auditor').locator('.cc-rol-borrar .dx-button');
    await abridor.click();
    const d = await verificarDialogo(page, {
      tono: 'peligro', titulo: 'Borrar rol', pregunta: '¿Borrar el rol Auditor?', consecuencia: 'Esta acción no se puede deshacer.',
      accion: 'Borrar', foco: 'cancelar',
    });
    await cancelarConEsc(page, d, abridor);
    expect(borrados).toEqual([]);
  });

  test('suspender cliente: atención (triángulo ámbar); reactivar: neutro ("i" del acento, foco en la acción); Esc cancela', async ({ page }) => {
    const cambios: string[] = [];
    page.on('request', (r) => r.method() === 'PUT' && cambios.push(r.url()));
    await abrir(page, 'admin-clientes');
    await esperarClientes(page);
    await filaCliente(page, COMERCIO.nombre).locator('td').first().click();
    let abridor = panelCliente(page).locator('.cc-cliente-suspender .dx-button');
    await abridor.click();
    let d = await verificarDialogo(page, {
      tono: 'atencion', titulo: 'Suspender cliente', pregunta: `¿Suspender a ${COMERCIO.nombre}?`,
      consecuencia: 'Sus usuarios no van a poder entrar hasta que lo reactives. Sus datos no se tocan.', accion: 'Suspender', foco: 'cancelar',
    });
    await cancelarConEsc(page, d, abridor);

    await filaCliente(page, DISTRIBUIDORA.nombre).locator('td').first().click();
    await expect(panelCliente(page).locator('.cc-cliente-ficha-nombre')).toHaveText(DISTRIBUIDORA.nombre);
    abridor = panelCliente(page).locator('.cc-cliente-reactivar .dx-button');
    await abridor.click();
    d = await verificarDialogo(page, {
      tono: 'neutro', titulo: 'Reactivar cliente', pregunta: `¿Reactivar a ${DISTRIBUIDORA.nombre}?`,
      consecuencia: 'Sus usuarios van a poder volver a entrar.', accion: 'Reactivar', foco: 'accion',
    });
    await cancelarConEsc(page, d, abridor);
    expect(cambios).toEqual([]);
  });

  test('borrar cliente: escribir el nombre (sin mayúsculas ni espacios de los extremos, con tildes); Esc cancela; Enter borra', async ({ page }) => {
    const borrados: string[] = [];
    page.on('request', (r) => r.method() === 'DELETE' && borrados.push(r.url()));
    await abrir(page, 'admin-clientes');
    await esperarClientes(page);
    await filaCliente(page, KIOSCO.nombre).locator('td').first().click();
    await expect(panelCliente(page).locator('.cc-cliente-ficha-nombre')).toHaveText(KIOSCO.nombre);
    const abridor = panelCliente(page).locator('.cc-cliente-borrar .dx-button');
    await abridor.click();
    let d = await verificarDialogo(page, {
      tono: 'peligro', titulo: 'Borrar cliente', pregunta: `¿Borrar a ${KIOSCO.nombre}?`,
      consecuencia: 'También se borra su plan de cuentas. Esta acción no se puede deshacer.', accion: 'Borrar', foco: 'campo',
    });
    await expect(d.locator('.cc-dialogo-escribir-etiqueta')).toHaveText(`Para confirmar, escribí «${KIOSCO.nombre}».`);
    await cancelarConEsc(page, d, abridor);

    await abridor.click();
    d = dialogo(page, 'peligro');
    const campo = d.locator('.cc-dialogo-escribir-campo');
    const verbo = d.getByRole('button', { name: 'Borrar', exact: true });
    await expect(campo).toBeFocused();
    await expect(verbo).toHaveAttribute('aria-disabled', 'true');
    for (const texto of ['Kiosco', 'Kiósco Sur', 'Kiosco Sur.']) {
      await campo.fill(texto);
      await expect(verbo, `"${texto}" no habilita`).toHaveAttribute('aria-disabled', 'true');
      await campo.press('Enter');
      await expect(d, `Enter con "${texto}" no borra`).toBeVisible();
    }
    await campo.fill('  KIOSCO sur  ');
    await expect(verbo).not.toHaveAttribute('aria-disabled', 'true');
    expect(borrados).toEqual([]);
    const borrado = page.waitForRequest((r) => r.method() === 'DELETE');
    await campo.press('Enter');
    expect((await borrado).url()).toBe(`${API}/api/Clientes/${KIOSCO.id}`);
    await expect(d).toBeHidden();
  });

  test('cambiar de cliente con una liquidación leída: atención con "Vas a perder la liquidación leída."; Esc la conserva', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar');
    await hastaRevision(page);
    const campo = selectorToolbar(page).locator('input.dx-texteditor-input');
    await campo.click();
    await page.locator(`.cc-selector-cliente-lista .cc-selector-cliente-opcion[data-cliente-id="${KIOSCO.id}"]`).filter({ visible: true }).click();
    const d = await verificarDialogo(page, {
      tono: 'atencion', titulo: 'Cambiar de cliente', pregunta: '¿Cambiar de cliente?', consecuencia: 'Vas a perder la liquidación leída.',
      accion: 'Cambiar de cliente', foco: 'cancelar',
    });
    await cancelarConEsc(page, d, campo);
    await expect(campo).toHaveValue(CLIENTE_DEMO.nombre);
    await expect(page.locator('wizard-steps [aria-current="step"]')).toContainText('Revisión');
  });

  test('anuncio a todos los clientes: atención con los clientes activos; Esc cancela y el foco vuelve a "Enviar"', async ({ page }) => {
    const enviados: unknown[] = [];
    await abrir(page, 'admin-clientes', {
      cliente: null,
      overrides: { 'POST /api/Notificaciones/anuncios': async (route) => { enviados.push(1); await fulfillJson(route, 200, ok({ destinatarios: 1 })); } },
    });
    await esperarClientes(page);
    await page.locator('.cc-clientes-anuncio').click();
    const popup = popupAnuncio(page);
    await expect(popup.locator('.cc-anuncio-titulo .dx-texteditor-input')).toBeFocused();
    await popup.locator('.cc-anuncio-titulo .dx-texteditor-input').fill('Feriado');
    await popup.locator('.cc-anuncio-texto textarea').fill('El lunes no se procesan liquidaciones.');
    const abridor = popup.locator('.cc-anuncio-enviar .dx-button');
    await abridor.click();
    const d = await verificarDialogo(page, {
      tono: 'atencion', titulo: 'Enviar a todos los clientes', pregunta: '¿Enviar el anuncio a todos los clientes?',
      consecuencia: 'El anuncio les llega a todos los usuarios de los 2 clientes activos.', accion: 'Enviar', foco: 'cancelar',
    });
    await cancelarConEsc(page, d, abridor);
    await expect(popup).toBeVisible();
    expect(enviados).toEqual([]);
  });
});

// ======================================================================================================
// Validación (M4)
// ======================================================================================================

test.describe('Validación (M4)', () => {
  test('usuario-panel, alta vacía: los mensajes van debajo de cada campo, en el flujo, sin foco; el foco va al primero', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await esperarUsuarios(page);
    await page.locator('.cc-usuarios-agregar').click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await panel.getByRole('button', { name: 'Crear usuario', exact: true }).click();
    await expect(panel.locator('input[name="userName"]')).toBeFocused();
    await verificarError(page, editor(panel, 'userName'), 'Escribí el nombre de usuario.', editor(panel, 'firstName'));
    // Sin el foco en el campo, también se ven.
    await verificarError(page, editor(panel, 'firstName'), 'Escribí el nombre.', editor(panel, 'email'));
    await verificarError(page, editor(panel, 'lastName'), 'Escribí el apellido.', editor(panel, 'email'));
    await verificarError(page, editor(panel, 'email'), 'Escribí el email.', editor(panel, 'phoneNumber'));
    // Al salir del campo con un valor inválido, el mensaje cambia y sigue a la vista.
    await panel.locator('input[name="userName"]').fill('con espacio');
    await panel.locator('input[name="email"]').focus();
    await verificarError(page, editor(panel, 'userName'), 'Usá letras sin tilde, números o los signos . _ - @ +, sin espacios.', editor(panel, 'firstName'));
    // Con un valor válido, el mensaje se va.
    await panel.locator('input[name="userName"]').fill('ana.gomez');
    await expect(panel.locator('.cc-campo-error').filter({ hasText: 'Usá letras sin tilde' })).toHaveCount(0);
  });

  test('cliente-panel: Nombre vacío y un CUIT inválido, debajo de sus campos; el foco va al Nombre', async ({ page }) => {
    await abrir(page, 'admin-clientes');
    await esperarClientes(page);
    await page.locator('.cc-clientes-agregar').click();
    const panel = panelCliente(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await panel.locator('input[name="cuit"]').fill('123');
    await panel.getByRole('button', { name: 'Crear cliente', exact: true }).click();
    await expect(panel.locator('input[name="nombre"]')).toBeFocused();
    await verificarError(page, editor(panel, 'nombre'), 'Escribí el nombre del cliente.', editor(panel, 'cuit'));
    await verificarError(page, editor(panel, 'cuit'), 'El CUIT no es válido: revisá los 11 dígitos.', editor(panel, 'emailContacto'));
  });

  test('rol-popup: Nombre vacío debajo del campo; el foco va al Nombre', async ({ page }) => {
    await abrir(page, 'admin-role-list');
    await esperarRoles(page);
    await page.locator('.cc-roles-agregar').click();
    const popup = popupRol(page);
    await expect(popup).toBeVisible();
    await popup.getByRole('button', { name: 'Crear rol', exact: true }).click();
    await expect(popup.locator('input[name="name"]')).toBeFocused();
    await verificarError(page, editor(popup, 'name'), 'Escribí el nombre del rol.', editor(popup, 'description'));
  });

  test('cambiar-clave-popup: la contraseña actual vacía debajo del campo; el foco va al primero', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_USER });
    await menuUsuario(page, 'Cambiar contraseña');
    const popup = popupClave(page);
    await expect(popup).toBeVisible();
    await popup.getByRole('button', { name: 'Cambiar contraseña', exact: true }).click();
    await expect(popup.locator('input[name="claveActual"]')).toBeFocused();
    await verificarError(page, editor(popup, 'claveActual'), 'Escribí tu contraseña actual.', editor(popup, 'claveNueva'));
    await verificarError(page, editor(popup, 'claveRepetida'), 'Repetí la contraseña nueva.', popup.locator('.cc-clave-form-acciones'));
  });

  test('anuncio-popup: el Título vacío debajo del campo; el foco va al Título', async ({ page }) => {
    await abrir(page, 'admin-clientes');
    await esperarClientes(page);
    await page.locator('.cc-clientes-anuncio').click();
    const popup = popupAnuncio(page);
    await expect(popup).toBeVisible();
    await popup.locator('.cc-anuncio-texto textarea').focus();
    await popup.getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(popup.locator('input[name="titulo"]')).toBeFocused();
    await verificarError(page, editor(popup, 'titulo'), 'Escribí el título del anuncio.', editor(popup, 'mensaje'));
  });

  test('Mi cuenta: el Nombre vacío debajo del campo, sin taparse con los otros; el foco va al Nombre', async ({ page }) => {
    await abrir(page, 'mi-cuenta', { usuario: DEMO_USER });
    const perfil = page.locator('.cc-cuenta-tarjeta').filter({ has: page.getByRole('heading', { name: 'Perfil', exact: true }) });
    await perfil.locator('input[name="firstName"]').fill('');
    await perfil.locator('input[name="phoneNumber"]').fill('abc');
    await perfil.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(perfil.locator('input[name="firstName"]')).toBeFocused();
    await verificarError(page, editor(perfil, 'firstName'), 'Escribí el nombre.', null);
    await verificarError(page, editor(perfil, 'phoneNumber'), 'Usá solo números, espacios, +, - y paréntesis.', null);
  });

  test('Plan de cuentas: el error de una celda queda en el globo, con el color de error, el radio y el ícono nuevos', async ({ page }) => {
    await abrir(page, 'liquidaciones/plan-cuentas');
    await expect(page.locator('.cc-plan-cuentas grid-skeleton')).toHaveCount(0);
    const fila = page.locator('.cc-plan-cuentas .dx-data-row').filter({ hasText: 'Arancel / comisión' });
    await fila.locator('td.cc-col-editable').last().click();
    const input = page.locator('.cc-plan-cuentas .dx-editor-cell input.dx-texteditor-input');
    await expect(input).toBeFocused();
    await input.fill('');
    await input.press('Enter');
    const globo = page.locator('.cc-plan-cuentas .dx-invalid-message > .dx-overlay-content, .dx-datagrid-invalid-message > .dx-overlay-content')
      .filter({ visible: true }).first();
    await expect(globo).toHaveText('El nombre de la cuenta es obligatorio');
    expect(await globo.evaluate((el) => ({
      fondo: getComputedStyle(el).backgroundColor,
      radio: getComputedStyle(el).borderTopLeftRadius,
      icono: getComputedStyle(el, '::before').width,
    }))).toEqual({ fondo: await colorDe(page, 'var(--cc-danger-text)'), radio: '6px', icono: '14px' });
    await expect(page.locator('.cc-plan-cuentas .cc-campo-error')).toHaveCount(0);
  });
});

// ======================================================================================================
// Alertas en línea (M5)
// ======================================================================================================

/** Todos los archivos de una carpeta, recursivo. */
function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
  });
}

const CLASES_VIEJAS = [
  'cc-admin-alerta', 'cc-alerta-error', 'cc-alerta-aviso', 'cc-alerta-ok', 'cc-usuarios-mas-error', 'cc-kpis-error',
  'cc-notificaciones-error', 'cc-cuenta-error', 'cc-banda-lectura', 'cc-admin-nota', 'cc-ap-nota', 'cc-cuenta-nota',
  'cc-cuenta-tipo-nota',
];

test.describe('Alertas en línea (M5)', () => {
  test('ningún template usa las clases viejas de alertas y notas, y sus estilos no existen', () => {
    const fuentes = archivos(join(APP, 'src', 'app')).filter((f) => !f.includes(`${join('theme', 'generado')}`));
    const hallazgos: string[] = [];
    for (const archivo of fuentes) {
      const texto = readFileSync(archivo, 'utf8');
      // En los .ts solo cuentan los templates en línea (los comentarios pueden nombrar las clases que se reemplazaron).
      const partes = archivo.endsWith('.html') ? [texto]
        : archivo.endsWith('.ts') ? Array.from(texto.matchAll(/template:\s*`([^`]*)`/g), (m) => m[1])
          : /\.s?css$/.test(archivo) ? [texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')] : [];
      for (const parte of partes) {
        for (const clase of CLASES_VIEJAS) {
          const patron = /\.s?css$/.test(archivo)
            ? new RegExp(`\\.${clase}(?![\\w-])`)
            : new RegExp(`(?<![\\w-])${clase}(?![\\w-])`);
          if (patron.test(parte)) {
            hallazgos.push(`${archivo.slice(APP.length + 1)}: ${clase}`);
          }
        }
      }
    }
    expect(hallazgos).toEqual([]);
  });

  test('cc-alerta de error tiene role="alert", ícono y radio de 10 px', async ({ page }) => {
    await abrir(page, 'admin-role-list', {
      overrides: { 'POST /api/Roles': (route) => fulfillJson(route, 409, fail('Ya existe un rol con ese nombre.')) },
    });
    await esperarRoles(page);
    await page.locator('.cc-roles-agregar').click();
    const popup = popupRol(page);
    await popup.locator('input[name="name"]').fill('Soporte');
    await popup.getByRole('button', { name: 'Crear rol', exact: true }).click();
    const alerta = popup.locator('.cc-alerta[data-tipo="error"]');
    await expect(alerta).toHaveAttribute('role', 'alert');
    await expect(alerta).toContainText('Ya existe un rol con ese nombre.');
    expect(await trazoIcono(alerta.locator('.cc-alerta-icono'))).toContain(TRAZO.error);
    expect(await alerta.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('10px');
  });

  test('la nota del Plan de cuentas de solo lectura es un cc-alerta info con role="note" y el candado', async ({ page }) => {
    await abrir(page, 'liquidaciones/plan-cuentas', { usuario: DEMO_USER, puedeEditar: false });
    const nota = page.locator('.cc-plan-lectura .cc-alerta');
    await expect(nota).toHaveAttribute('role', 'note');
    await expect(nota).toHaveAttribute('data-tipo', 'info');
    await expect(nota.locator('.cc-alerta-icono .dx-icon-lock')).toBeVisible();
  });
});

// ======================================================================================================
// Botones (B1–B3)
// ======================================================================================================

test.describe('Botones con estado (B2)', () => {
  test('Descargar Excel del panel: anillo, aria-busy y "Descargando…" mientras espera; check al terminar; sin perder el foco', async ({ page }) => {
    const espera = pausa();
    let pedidos = 0;
    await abrir(page, 'liquidaciones/historial', {
      overrides: {
        [`GET /api/Liquidaciones/${LIQ.id}/excel`]: async (route) => {
          pedidos += 1;
          await espera.esperar;
          await fulfillFile(route, 'Liquidacion.xlsx', XLSX);
        },
      },
    });
    await abrirFila(page, LIQ.numeroLiquidacion);
    const descargar = panelLiquidacion(page).locator('.cc-liq-descargar-excel .dx-button');
    await expect(descargar.locator('.dx-icon-exportxlsx')).toBeVisible();
    await descargar.focus();
    await page.keyboard.press('Enter');
    await expect(descargar).toHaveAttribute('data-estado', 'cargando');
    await expect(descargar).toHaveAttribute('aria-busy', 'true');
    await expect(descargar.locator('cc-anillo')).toHaveAttribute('data-estado', 'girando');
    await expect(descargar.locator('.cc-sr-only')).toHaveText('Descargando…');
    await expect(descargar).toHaveAccessibleName('Descargar Excel Descargando…');
    await expect(descargar).toBeFocused();
    await expect(descargar).not.toHaveAttribute('aria-disabled', 'true');
    // Mientras trabaja, ignora otro clic.
    await descargar.click();
    const descarga = page.waitForEvent('download');
    espera.soltar();
    await descarga;
    await expect(descargar).toHaveAttribute('data-estado', 'exito');
    await expect(descargar.locator('cc-anillo')).toHaveAttribute('data-estado', 'cerrado');
    await expect(descargar).not.toHaveAttribute('aria-busy', 'true');
    await expect(descargar).toBeFocused();
    await expect(descargar).toHaveAttribute('data-estado', 'inicial', { timeout: 3_000 });
    await expect(descargar).toBeFocused();
    expect(pedidos).toBe(1);
  });

  test('Borrar rol: "Borrando…" con el anillo; si la API falla vuelve a inicial con el aviso; el éxito se ve antes de quitar la tarjeta', async ({ page }) => {
    let intentos = 0;
    const espera = pausa();
    await registrarEstados(page);
    const roles = rolesDemo();
    const auditor = roles.find((r) => r.name === 'Auditor')!;
    await abrir(page, 'admin-role-list', {
      roles,
      overrides: {
        [`DELETE /api/Roles/${auditor.id}`]: async (route) => {
          intentos += 1;
          await espera.esperar;
          if (intentos === 1) {
            await fulfillJson(route, 500, fail('Error'));
            return;
          }
          roles.splice(roles.indexOf(auditor), 1);
          await fulfillVacio(route);
        },
      },
    });
    await esperarRoles(page);
    const tarjeta = tarjetaRol(page, 'Auditor');
    const borrar = tarjeta.locator('.cc-rol-borrar .dx-button');
    await expect(borrar.locator('.dx-icon-trash')).toBeVisible();
    await borrar.click();
    await dialogo(page, 'peligro').getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(borrar).toHaveAttribute('data-estado', 'cargando');
    await expect(borrar).toHaveAttribute('aria-busy', 'true');
    await expect(borrar.locator('.cc-sr-only')).toHaveText('Borrando…');
    await expect(borrar.locator('cc-anillo')).toBeVisible();
    await expect(borrar).toBeFocused();
    espera.soltar();
    await expect(aviso(page, 'No se pudo borrar el rol.', 'error')).toBeVisible();
    await expect(borrar).toHaveAttribute('data-estado', 'inicial');
    expect(await estadosDe(page, 'cc-rol-borrar')).toEqual(['inicial', 'cargando', 'inicial']);

    await borrar.click();
    // El diálogo nuevo es el último (en una corrida el del primer intento seguía en el DOM; ver el informe).
    await dialogo(page, 'peligro').last().getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(borrar).toHaveAttribute('data-estado', 'exito');
    const exito = Date.now();
    await expect(borrar.locator('cc-anillo')).toHaveAttribute('data-estado', 'cerrado');
    await expect(borrar).toBeFocused();
    const rolBorrado = aviso(page, 'Rol borrado.', 'exito');
    await expect(rolBorrado).toBeVisible();
    await expect(tarjeta, 'la tarjeta sigue mientras se ve el check').toBeVisible();
    await expect(tarjeta).toHaveCount(0, { timeout: 5_000 });
    expect(Date.now() - exito, 'la tarjeta sale después del éxito (1,2 s)').toBeGreaterThanOrEqual(1_000);
    expect(intentos).toBe(2);
  });
});

test.describe('Botones internos (B1) y tooltips (B3)', () => {
  test('filtros: el desplegable, la cruz de limpiar y la lupa miden 28 px × (alto del campo − 4) con 6 px de radio', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    const periodo = filtro(page, 'periodo');
    await verificarBotonInterno(periodo.locator('.cc-filtro-limpiar'), periodo, 'cruz del período');
    await verificarBotonInterno(periodo.locator('.dx-dropdowneditor-button'), periodo, 'desplegable del período');
    const procesadora = filtro(page, 'procesadora');
    await verificarBotonInterno(procesadora.locator('.dx-dropdowneditor-button'), procesadora, 'desplegable de la procesadora');
    const busqueda = filtro(page, 'busqueda');
    await verificarBotonInterno(busqueda.locator('.dx-icon-search'), busqueda, 'lupa');
    await busqueda.locator('input.dx-texteditor-input').fill('MP');
    await verificarBotonInterno(busqueda.locator('.dx-clear-button-area'), busqueda, 'cruz de limpiar');
    // El ícono de 16 px en el color de etiqueta.
    expect(await periodo.locator('.cc-filtro-limpiar').evaluate((el) => getComputedStyle(el).color))
      .toBe(await colorDe(page, 'var(--texteditor-label-color)'));
  });

  test('paneles: el desplegable del Cliente y el ojo de la contraseña miden igual', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await esperarUsuarios(page);
    await page.locator('.cc-usuarios-agregar').click();
    const panel = panelUsuario(page);
    const cliente = editor(panel, 'clienteId');
    await verificarBotonInterno(cliente.locator('.dx-dropdowneditor-button'), cliente, 'desplegable del Cliente');
    const clave = editor(panel, 'password');
    await verificarBotonInterno(clave.locator('.cc-clave-ojo'), clave, 'ojo de la contraseña');
  });

  test('el chevron del desplegable gira 180° al abrir', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    const icono = filtro(page, 'procesadora').locator('.dx-dropdowneditor-icon');
    expect(await icono.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    await filtro(page, 'procesadora').locator('input.dx-texteditor-input').click();
    await expect(listaAbierta(page)).toBeVisible();
    await expect.poll(() => icono.evaluate((el) => getComputedStyle(el).transform)).toBe('matrix(-1, 0, 0, -1, 0, 0)');
    expect(await icono.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration))).toBeGreaterThan(0);
  });

  test('tooltips: a los 500 ms con el mouse, enseguida con Tab, Esc los oculta, uno solo a la vez y aria-hidden', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    await abrirFila(page, LIQ.numeroLiquidacion);
    const globo = tooltip(page);
    await expect(globo).toHaveCount(1);
    await expect(globo).toHaveAttribute('aria-hidden', 'true');
    const cerrar = panelLiquidacion(page).locator('.cc-panel-cerrar');
    await expect(cerrar).toHaveAttribute('aria-label', 'Cerrar el detalle');

    // Mouse: no antes de los 500 ms; después, con el aria-label.
    await cerrar.hover();
    await page.waitForTimeout(250);
    await expect(globo).toHaveAttribute('data-visible', 'no');
    await expect(globo).toHaveAttribute('data-visible', 'si', { timeout: 1_000 });
    await expect(globo).toHaveText('Cerrar el detalle');
    // El tooltip queda arriba o abajo del botón, sin taparlo.
    const b = await caja(cerrar);
    const g = await caja(globo);
    expect(g.y + g.height <= b.y + 0.5 || g.y >= b.y + b.height - 0.5).toBe(true);
    // Otro botón: el mismo elemento cambia de texto (nunca dos a la vez).
    await page.locator('app-header .cc-apariencia-boton').hover();
    await expect(globo).toHaveText(/^Apariencia: /);
    await expect(page.locator('.cc-tooltip')).toHaveCount(1);
    await expect(page.locator('.cc-tooltip[data-visible="si"], .cc-nav-tooltip .dx-overlay-content:visible')).toHaveCount(1);
    // Esc lo oculta.
    await page.keyboard.press('Escape');
    await expect(globo).toHaveAttribute('data-visible', 'no');

    // Teclado: con Tab aparece enseguida.
    await page.mouse.move(700, 500);
    await page.locator('language-switcher [tabindex="0"]').first().focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('app-header .cc-apariencia-boton')).toBeFocused();
    await expect(globo).toHaveAttribute('data-visible', 'si', { timeout: 200 });
    await page.keyboard.press('Escape');
    await expect(globo).toHaveAttribute('data-visible', 'no');
    await page.keyboard.press('Tab');
    await expect(globo).toHaveAttribute('data-visible', 'no');
  });

  test('el .dx-closebutton de los popups también tiene tooltip ("Cerrar")', async ({ page }) => {
    await abrir(page, 'admin-role-list');
    await esperarRoles(page);
    await page.locator('.cc-roles-agregar').click();
    const cerrar = page.locator('.cc-rol-popup .dx-closebutton');
    await expect(cerrar).toBeVisible();
    await cerrar.hover();
    await expect(tooltip(page)).toHaveAttribute('data-visible', 'si', { timeout: 1_500 });
    await expect(tooltip(page)).toHaveText('Cerrar');
  });

  test('todo botón de solo ícono de las pantallas internas tiene el texto de su tooltip', async ({ page }) => {
    const sinTexto: string[] = [];
    const revisar = async (donde: string) => {
      const lista = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.dx-button.dx-button-has-icon:not(.dx-button-has-text), .dx-closebutton'))
        .filter((el) => el.offsetParent !== null)
        .filter((el) => !(el.getAttribute('data-cc-tooltip') || el.getAttribute('aria-label') || el.getAttribute('title')))
        .map((el) => el.outerHTML.slice(0, 120)));
      sinTexto.push(...lista.map((l) => `${donde}: ${l}`));
    };
    await abrir(page, 'liquidaciones/historial');
    await abrirFila(page, LIQ.numeroLiquidacion);
    await revisar('Historial');
    for (const ruta of ['liquidaciones/importar', 'liquidaciones/plan-cuentas', 'admin-users-list', 'admin-role-list', 'admin-clientes', 'admin-registro', 'mi-cuenta']) {
      await page.goto(`/#/${ruta}`);
      await expect(page.locator('cc-encabezado-pagina h1, .cc-cuenta h1, h1').first()).toBeVisible();
      await page.waitForTimeout(600);
      await revisar(ruta);
    }
    expect(sinTexto).toEqual([]);
  });
});

// ======================================================================================================
// Combos (C1–C7)
// ======================================================================================================

test.describe('Combos (C1–C7)', () => {
  test('lista: 4 px debajo del campo, opciones de 36 px, la elegida con check en el acento y tinte; hover neutro', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    const campo = filtro(page, 'periodo');
    await campo.locator('input.dx-texteditor-input').click();
    const lista = listaAbierta(page);
    await expect(lista).toBeVisible();
    await expect(page.locator('.cc-combo-hoja')).toHaveCount(0);
    const c = await caja(campo);
    const l = await caja(lista);
    expect(Math.round(l.y - (c.y + c.height)), 'pegada al campo, 4 px debajo').toBe(4);
    expect(Math.abs(l.x - c.x)).toBeLessThanOrEqual(1);
    expect(l.width).toBeGreaterThanOrEqual(c.width - 0.5);
    expect(await lista.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('10px');

    const items = lista.locator('.dx-list-item');
    for (const alto of await items.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
      expect(Math.round(alto)).toBe(36);
    }
    const elegida = lista.locator('.dx-list-item-selected');
    await expect(elegida).toHaveCount(1);
    await expect(elegida).toHaveText('Últimos 3 meses');
    const marca = await elegida.locator('.dx-list-item-content').evaluate((el) => {
      const a = getComputedStyle(el, '::after');
      return { ancho: a.width, color: a.backgroundColor, peso: getComputedStyle(el.closest('.dx-list-item')!).fontWeight };
    });
    expect(marca).toEqual({ ancho: '16px', color: await colorDe(page, 'var(--accent-color)'), peso: '500' });
    const tinte = (porcentaje: number) => page.evaluate((p) => {
      const sonda = document.createElement('span');
      sonda.style.backgroundColor = `color-mix(in srgb, var(--base-text-color) ${p}%, transparent)`;
      document.body.appendChild(sonda);
      const color = getComputedStyle(sonda).backgroundColor;
      sonda.remove();
      return color;
    }, porcentaje);
    expect(await elegida.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await tinte(7));

    // Hover: el tinte neutro (el texto al 4 %), ni esmeralda ni el acento.
    const otra = items.filter({ hasText: 'Todo' });
    await otra.hover();
    await expect.poll(() => otra.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await tinte(4));
    const acento = await colorDe(page, 'var(--accent-color)');
    expect(await otra.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toContain(acento.replace(/\)$/, ''));
  });

  test('selector de cliente: "cli" se resalta con mark.cc-coincidencia, sin resultados lo dice y un nombre con <b> es texto', async ({ page }) => {
    const lista: ClienteMock[] = [
      ...clientesDemo(),
      { ...KIOSCO, id: 'c0000000-0000-4000-8000-000000000004', nombre: 'Clientes del Sur SRL' },
      { ...KIOSCO, id: 'c0000000-0000-4000-8000-000000000005', nombre: 'Panadería La Clienta' },
      { ...KIOSCO, id: 'c0000000-0000-4000-8000-000000000006', nombre: '<b>Negrita</b> SA' },
    ];
    await abrir(page, 'liquidaciones/historial', { clientes: lista });
    const campo = selectorToolbar(page).locator('input.dx-texteditor-input');
    await campo.click();
    const opciones = page.locator('.cc-selector-cliente-lista .cc-selector-cliente-opcion').filter({ visible: true });
    const negrita = opciones.filter({ hasText: 'Negrita' });
    await expect(negrita).toHaveText('<b>Negrita</b> SA');
    await expect(negrita.locator('b')).toHaveCount(0);

    await campo.fill('cli');
    await expect(opciones.filter({ hasText: 'Clientes del Sur SRL' })).toBeVisible();
    await expect(opciones.filter({ hasText: COMERCIO.nombre })).toHaveCount(0);
    const textos = await opciones.evaluateAll((els) => els.map((el) => ({
      texto: el.textContent?.trim(),
      marcas: Array.from(el.querySelectorAll('mark.cc-coincidencia')).map((m) => m.textContent),
    })));
    expect(textos.length).toBeGreaterThanOrEqual(2);
    for (const { texto, marcas } of textos) {
      expect(marcas.length, `"${texto}" tiene su coincidencia marcada`).toBeGreaterThan(0);
      for (const marca of marcas) {
        expect(marca?.toLowerCase()).toBe('cli');
      }
    }
    // Sin fondo, en negrita.
    expect(await opciones.locator('mark.cc-coincidencia').first().evaluate((el) => [getComputedStyle(el).fontWeight, getComputedStyle(el).backgroundColor]))
      .toEqual(['700', 'rgba(0, 0, 0, 0)']);

    await campo.fill('zzz');
    await expect(page.locator('.cc-selector-cliente-lista .dx-empty-message').filter({ visible: true })).toHaveText('Sin resultados para «zzz».');

    await campo.fill('negr');
    await expect(negrita).toHaveText('<b>Negrita</b> SA');
    await expect(negrita.locator('b')).toHaveCount(0);
    await expect(negrita.locator('mark.cc-coincidencia')).toHaveText('Negr');
  });

  test('la categoría de liquidacion-panel y de Revisión se puede buscar, con la coincidencia marcada', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    await abrirFila(page, LIQ.numeroLiquidacion);
    const buscarCategoria = async (grilla: Locator) => {
      await grilla.locator('.dx-data-row').filter({ hasText: 'Concepto de ejemplo sin regla' }).locator('td.cc-col-categoria').click();
      const input = grilla.locator('.dx-editor-cell .dx-selectbox input.dx-texteditor-input');
      await expect(input).toBeVisible();
      await expect(input).not.toHaveAttribute('readonly', /.*/);
      await input.click();
      await input.press('Control+a');
      await input.pressSequentially('aran');
      const opcion = listaAbierta(page).locator('.dx-list-item').filter({ hasText: 'Arancel / comisión' });
      await expect(opcion).toBeVisible();
      await expect(opcion.locator('mark.cc-coincidencia')).toHaveText('Aran');
      await expect(listaAbierta(page).locator('.dx-list-item').filter({ hasText: 'Ventas brutas' })).toHaveCount(0);
      await page.keyboard.press('Escape');
    };
    await buscarCategoria(panelLiquidacion(page).locator('.cc-conceptos-grid'));

    await page.goto('/#/liquidaciones/importar');
    await hastaRevision(page);
    await buscarCategoria(page.locator('.cc-conceptos-grid'));
  });

  test('selector de cliente: al enfocarlo (clic o Tab) el texto queda elegido y lo escrito busca desde cero', async ({ page }) => {
    // Lo escrito se sumaba al valor: "Todos los clieclintes" y "Sin resultados" (prueba real del paso 15).
    await abrir(page, 'liquidaciones/historial');
    const campo = selectorToolbar(page).locator('input.dx-texteditor-input');
    const elegido = () => campo.evaluate((el: HTMLInputElement) => el.value.length > 0 && el.selectionStart === 0 && el.selectionEnd === el.value.length);
    await campo.click();
    await expect.poll(elegido, { message: 'con el clic' }).toBe(true);
    await page.keyboard.type('demo');
    await expect(campo).toHaveValue('demo');
    await expect(page.locator('.cc-selector-cliente-lista .cc-selector-cliente-opcion').filter({ visible: true }).filter({ hasText: CLIENTE_DEMO.nombre }))
      .toBeVisible();
    await page.keyboard.press('Escape');

    // Con el teclado: Tab desde el control anterior (al salir, DevExtreme repone el valor).
    await page.keyboard.press('Shift+Tab');
    await expect(campo).toHaveValue(CLIENTE_DEMO.nombre);
    await page.keyboard.press('Tab');
    await expect(campo).toBeFocused();
    await expect.poll(elegido, { message: 'con Tab' }).toBe(true);
    // Un segundo clic con el campo enfocado deja el cursor donde cae.
    await campo.click({ position: { x: 20, y: 10 } });
    await expect.poll(() => campo.evaluate((el: HTMLInputElement) => el.selectionStart === el.selectionEnd)).toBe(true);
    await page.keyboard.press('Escape');
  });

  test('categoría (Revisión y panel): sin clasificar arranca vacía con "Elegí una categoría"; clasificada, con el texto elegido; lo escrito busca desde cero', async ({ page }) => {
    // S13-D5: SinClasificar no está entre las asignables; el editor mostraba el código crudo y lo escrito se le sumaba.
    const probar = async (grilla: Locator) => {
      const input = grilla.locator('.dx-editor-cell .dx-selectbox input.dx-texteditor-input');
      // Esc cierra primero la lista y después la edición.
      const salir = async () => {
        await page.keyboard.press('Escape');
        await expect(listaAbierta(page)).toHaveCount(0);
        if (await grilla.locator('.dx-editor-cell').count()) {
          await page.keyboard.press('Escape');
        }
        await expect(grilla.locator('.dx-editor-cell')).toHaveCount(0);
      };
      const sinClasificar = grilla.locator('.dx-data-row').filter({ hasText: 'Concepto de ejemplo sin regla' }).locator('td.cc-col-categoria');
      await sinClasificar.click();
      await expect(input).toBeFocused();
      await expect(input).toHaveValue('');
      await expect(input).toHaveAttribute('placeholder', 'Elegí una categoría');
      await page.keyboard.type('aran');
      await expect(input).toHaveValue('aran');
      await expect(listaAbierta(page).locator('.dx-list-item').filter({ hasText: 'Arancel / comisión' })).toBeVisible();
      await salir();
      await expect(sinClasificar, 'arrancar vacío no cambia el valor').toHaveText('Sin clasificar');

      await grilla.locator('.dx-data-row').filter({ hasText: 'Comisión por venta' }).locator('td.cc-col-categoria').click();
      await expect(input).toBeFocused();
      await expect(input).toHaveValue('Arancel / comisión');
      await expect.poll(() => input.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd]), { message: 'el texto queda elegido' })
        .toEqual([0, 'Arancel / comisión'.length]);
      await page.keyboard.type('iva');
      await expect(input).toHaveValue('iva');
      await expect(listaAbierta(page).locator('.dx-list-item').filter({ hasText: 'IVA crédito fiscal' })).toBeVisible();
      await salir();
      await expect(grilla.locator('.dx-data-row').filter({ hasText: 'Comisión por venta' }).locator('td.cc-col-categoria')).toHaveText('Arancel / comisión');
    };
    await abrir(page, 'liquidaciones/importar');
    await hastaRevision(page);
    await probar(page.locator('.cc-conceptos-grid'));

    await page.goto('/#/liquidaciones/historial');
    await abrirFila(page, LIQ.numeroLiquidacion);
    await probar(panelLiquidacion(page).locator('.cc-conceptos-grid'));
  });

  test('Historial: la cruz del filtro de procesadora aparece con Payway, vuelve a "Todas" y deja el foco en el campo', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    const caja = filtro(page, 'procesadora');
    const cruz = caja.locator('.cc-filtro-limpiar');
    await expect(cruz).toBeHidden();
    await elegir(page, caja, 'Payway');
    await expect(cruz).toBeVisible();
    await expect(cruz).toHaveAttribute('aria-label', 'Quitar el filtro Procesadora');
    const pedido = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/Liquidaciones' && r.method() === 'GET');
    await cruz.click();
    const input = caja.locator('input.dx-texteditor-input');
    await expect(input).toHaveValue('Todas');
    await expect(cruz).toBeHidden();
    await expect(input).toBeFocused();
    expect(new URL((await pedido).url()).searchParams.get('procesadora')).toBeNull();
  });

  test('chips de Roles: 24 px y radio de 6; el Admin propio conserva el candado y no tiene cruz', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await esperarUsuarios(page);
    await filaUsuario(page, 'Demo User').locator('td').first().click();
    const panel = panelUsuario(page);
    await panel.locator('.cc-usuario-editar').click();
    const roles = panel.locator('.cc-usuario-roles .dx-tagbox');
    const chips = roles.locator('.dx-tag-content');
    await expect(chips).toHaveCount(1);
    expect(await chips.evaluateAll((els) => els.map((el) => [Math.round(el.getBoundingClientRect().height), getComputedStyle(el).borderTopLeftRadius, getComputedStyle(el).fontSize])))
      .toEqual([[24, '6px', '12px']]);
    const fijo = roles.locator('.dx-tag-content.cc-tag-fijo');
    await expect(fijo).toContainText('Administrador');
    await expect(fijo.locator('.cc-tag-candado.dx-icon-lock')).toBeVisible();
    await expect(fijo.locator('.dx-tag-remove-button')).toHaveCount(0);
  });

  test('a 390 px: select box, selector de cliente y categoría se abren como hoja; Esc la cierra y el foco vuelve al campo', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { ancho: 390, alto: 844 });
    const verificarHoja = async (campo: Locator, titulo: string, conBusqueda: boolean) => {
      await campo.click();
      const h = hoja(page);
      await expect(h).toBeVisible();
      await expect.poll(async () => Math.round((await caja(h)).y + (await caja(h)).height)).toBe(844);
      const c = await caja(h);
      expect(Math.round(c.x)).toBe(0);
      expect(Math.round(c.width)).toBe(390);
      expect(c.height).toBeLessThanOrEqual(844 * 0.7 + 1);
      expect(await h.evaluate((el) => [getComputedStyle(el).borderTopLeftRadius, getComputedStyle(el).borderBottomLeftRadius])).toEqual(['16px', '0px']);
      expect(await h.evaluate((el) => getComputedStyle(el, '::before').width)).toBe('32px');
      await expect(h.locator('.dx-popup-title')).toContainText(titulo);
      // El velo sobre la página.
      expect(await h.evaluate((el) => getComputedStyle(el.parentElement!).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
      for (const alto of await h.locator('.dx-list-item').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
        expect(alto).toBeGreaterThanOrEqual(44);
      }
      if (conBusqueda) {
        await expect(h.locator('.cc-combo-hoja-campo')).toBeFocused();
      } else {
        await expect.poll(() => h.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(h).toBeHidden();
      await expect(campo).toBeFocused();
    };

    await verificarHoja(filtro(page, 'periodo').locator('input.dx-texteditor-input'), 'Período', false);

    await page.locator('.cc-toolbar-menu').click();
    // El título es el nombre accesible del selector ("Operando como <cliente>").
    await verificarHoja(page.locator('selector-cliente.cc-sidebar-selector input.dx-texteditor-input'), 'Operando como', true);
    await page.keyboard.press('Escape');

    await abrirFila(page, LIQ.numeroLiquidacion);
    const grilla = panelLiquidacion(page).locator('.cc-conceptos-grid');
    await grilla.locator('.dx-data-row').filter({ hasText: 'Concepto de ejemplo sin regla' }).locator('td.cc-col-categoria').click();
    await verificarHoja(grilla.locator('.dx-editor-cell .dx-selectbox input.dx-texteditor-input'), 'Categoría', true);
  });

  test('a 390 px el tag box de Roles se abre como hoja y "Listo" la cierra', async ({ page }) => {
    await abrir(page, 'admin-users-list', { ancho: 390, alto: 844, almacenamiento: { 'cc-usuarios-vista': 'grilla' } });
    await page.locator('.cc-usuarios-agregar').click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    const roles = panel.locator('.cc-usuario-roles .dx-tagbox');
    const campo = roles.locator('input.dx-texteditor-input');
    await campo.click();
    const h = hoja(page);
    await expect(h).toBeVisible();
    await expect(h.locator('.dx-popup-title')).toContainText('Roles');
    // El alta trae "Cliente" elegido: se suma "Auditor".
    await h.locator('.dx-list-item').filter({ hasText: 'Auditor' }).click();
    await expect(h, 'el tag box queda abierto al elegir').toBeVisible();
    await h.getByRole('button', { name: 'Listo', exact: true }).click();
    await expect(h).toBeHidden();
    await expect(campo).toBeFocused();
    await expect(roles.locator('.dx-tag-content')).toContainText(['Cliente', 'Auditor']);
  });
});

// ======================================================================================================
// Temas y accesibilidad (K2–K4)
// ======================================================================================================

test.describe('Temas y accesibilidad (K2–K4)', () => {
  const TEMAS = [
    { nombre: 'claro', modo: 'Claro', contraste: false },
    { nombre: 'oscuro', modo: 'Oscuro', contraste: false },
    { nombre: 'claro con alto contraste', modo: 'Claro', contraste: true },
    { nombre: 'oscuro con alto contraste', modo: 'Oscuro', contraste: true },
  ] as const;

  for (const tema of TEMAS) {
    test(`contraste en ${tema.nombre}: avisos, diálogos, alertas, validación y lista`, async ({ page }) => {
      const texto = tema.contraste ? 7 : 4.5;
      const grafico = tema.contraste ? 4.5 : 3;
      const bajos: string[] = [];
      const medir = async (nombre: string, locator: Locator, minimo: number, que: 'texto' | 'borde' | 'after' = 'texto') => {
        const valor = await contrasteDe(locator, que);
        if (valor < minimo) {
          bajos.push(`${nombre}: ${valor.toFixed(2)} (mínimo ${minimo})`);
        }
      };
      const roles = rolesDemo();
      const auditor = roles.find((r) => r.name === 'Auditor')!;
      await abrir(page, 'admin-role-list', {
        roles,
        usuario: conApariencia(DEMO_ADMIN, tema.modo, null, tema.contraste),
        almacenamiento: cacheApariencia(tema.modo, null, tema.contraste),
        overrides: {
          'POST /api/Roles': (route) => fulfillJson(route, 409, fail('Ya existe un rol con ese nombre.')),
          [`DELETE /api/Roles/${auditor.id}`]: (route) => fulfillJson(route, 500, fail('Error')),
        },
      });
      await expect(page.locator('html')).toHaveAttribute('data-tema', tema.modo === 'Oscuro' ? 'oscuro' : 'claro');
      if (tema.contraste) {
        await expect(page.locator('html')).toHaveAttribute('data-contraste', 'alto');
      }
      await esperarRoles(page);

      // Lista (selector de cliente): texto de las opciones, check de la elegida y borde.
      await selectorToolbar(page).locator('input.dx-texteditor-input').click();
      const lista = listaAbierta(page);
      await expect(lista.locator('.dx-list-item').first()).toBeVisible();
      await page.waitForTimeout(300);
      for (const [i, opcion] of (await lista.locator('.cc-selector-cliente-opcion-texto').all()).entries()) {
        await medir(`opción ${i + 1}`, opcion, texto);
      }
      await medir('check de la elegida', lista.locator('.dx-list-item-selected .dx-list-item-content'), grafico, 'after');
      if (tema.contraste) {
        await medir('borde de la lista', lista, grafico, 'borde');
      }
      await page.keyboard.press('Escape');

      // Validación y alerta (rol-popup).
      await page.locator('.cc-roles-agregar').click();
      const popup = popupRol(page);
      await popup.getByRole('button', { name: 'Crear rol', exact: true }).click();
      await medir('mensaje de validación', popup.locator('.cc-campo-error'), texto);
      await popup.locator('input[name="name"]').fill('Soporte');
      await popup.getByRole('button', { name: 'Crear rol', exact: true }).click();
      const alerta = popup.locator('.cc-alerta[data-tipo="error"]');
      await expect(alerta).toBeVisible();
      await page.waitForTimeout(400);
      await medir('texto de la alerta', alerta.locator('.cc-alerta-texto p'), texto);
      await medir('ícono de la alerta', alerta.locator('.cc-alerta-icono'), grafico);
      await popup.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(popup).toBeHidden();

      // Diálogo.
      await tarjetaRol(page, 'Auditor').locator('.cc-rol-borrar .dx-button').click();
      const d = dialogo(page, 'peligro');
      await expect(d).toBeVisible();
      await page.waitForTimeout(400);
      await medir('título del diálogo', d.locator('.dx-popup-title .dx-toolbar-label'), texto);
      await medir('pregunta', d.locator('.cc-dialogo-pregunta'), texto);
      await medir('consecuencia', d.locator('.cc-dialogo-consecuencia'), texto);
      await medir('ícono del diálogo', d.locator('.cc-dialogo-icono'), grafico);
      await d.getByRole('button', { name: 'Borrar', exact: true }).click();

      // Aviso (error con detalle).
      const toast = aviso(page, 'No se pudo borrar el rol.', 'error');
      await expect(toast).toBeVisible();
      await toast.hover();
      await page.waitForTimeout(400);
      await medir('título del aviso', toast.locator('.cc-aviso-titulo'), texto);
      await medir('detalle del aviso', toast.locator('.cc-aviso-detalle'), texto);
      await medir('ícono del aviso', toast.locator('.cc-aviso-icono'), grafico);
      if (tema.contraste) {
        await medir('borde del aviso', toast, grafico, 'borde');
      }
      expect(bajos).toEqual([]);
    });
  }

  test('con violeta, el check de la elegida y el ícono neutro son violetas; éxito, aviso y error no cambian', async ({ page }) => {
    test.setTimeout(120_000);
    const medirColores = async () => {
      await esperarClientes(page);
      // Check de la opción elegida (filtro de estado).
      await page.locator('.cc-clientes-estado input.dx-texteditor-input').click();
      const check = await listaAbierta(page).locator('.dx-list-item-selected .dx-list-item-content')
        .evaluate((el) => getComputedStyle(el, '::after').backgroundColor);
      await page.keyboard.press('Escape');
      // Diálogo neutro (reactivar) y peligro (borrar).
      await filaCliente(page, DISTRIBUIDORA.nombre).locator('td').first().click();
      await panelCliente(page).locator('.cc-cliente-reactivar .dx-button').click();
      const neutro = await colorDeEl(dialogo(page, 'neutro').locator('.cc-dialogo-icono'));
      await page.keyboard.press('Escape');
      await filaCliente(page, KIOSCO.nombre).locator('td').first().click();
      await expect(panelCliente(page).locator('.cc-cliente-ficha-nombre')).toHaveText(KIOSCO.nombre);
      await panelCliente(page).locator('.cc-cliente-borrar .dx-button').click();
      const peligro = await colorDeEl(dialogo(page, 'peligro').locator('.cc-dialogo-icono'));
      await page.keyboard.press('Escape');
      // Avisos de aviso (suspender) y de éxito (reactivar).
      await filaCliente(page, COMERCIO.nombre).locator('td').first().click();
      await expect(panelCliente(page).locator('.cc-cliente-ficha-nombre')).toHaveText(COMERCIO.nombre);
      await panelCliente(page).locator('.cc-cliente-suspender .dx-button').click();
      await dialogo(page, 'atencion').getByRole('button', { name: 'Suspender', exact: true }).click();
      const avisoColor = await colorDeEl(aviso(page, 'Cliente suspendido.', 'aviso').locator('.cc-aviso-icono'));
      await panelCliente(page).locator('.cc-cliente-reactivar .dx-button').click();
      await dialogo(page, 'neutro').getByRole('button', { name: 'Reactivar', exact: true }).click();
      const exito = await colorDeEl(aviso(page, 'Cliente reactivado.', 'exito').locator('.cc-aviso-icono'));
      return { check, neutro, peligro, aviso: avisoColor, exito, acento: await colorDe(page, 'var(--accent-color)') };
    };

    await abrir(page, 'admin-clientes', { usuario: conApariencia(DEMO_ADMIN, 'Claro'), almacenamiento: cacheApariencia('Claro'), cliente: null });
    const esmeralda = await medirColores();
    expect(esmeralda.check).toBe(esmeralda.acento);

    const violeta = conApariencia(DEMO_ADMIN, 'Claro', 'Violeta');
    await page.evaluate(([u, c]) => {
      localStorage.setItem('currentUser', u);
      localStorage.setItem('cc-apariencia', c);
    }, [JSON.stringify(violeta), cacheApariencia('Claro', 'Violeta')['cc-apariencia']]);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-acento', 'violeta');
    const conVioleta = await medirColores();
    expect(conVioleta.acento).not.toBe(esmeralda.acento);
    expect(conVioleta.check, 'check en violeta').toBe(conVioleta.acento);
    expect(conVioleta.neutro, 'ícono neutro en violeta').toBe(conVioleta.acento);
    expect({ peligro: conVioleta.peligro, aviso: conVioleta.aviso, exito: conVioleta.exito })
      .toEqual({ peligro: esmeralda.peligro, aviso: esmeralda.aviso, exito: esmeralda.exito });
  });

  test('con colores forzados, avisos, diálogos, alertas, la lista y la hoja tienen borde visible', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    const roles = rolesDemo();
    const auditor = roles.find((r) => r.name === 'Auditor')!;
    await abrir(page, 'admin-role-list', {
      roles,
      overrides: {
        'POST /api/Roles': (route) => fulfillJson(route, 409, fail('Ya existe un rol con ese nombre.')),
        [`DELETE /api/Roles/${auditor.id}`]: (route) => fulfillJson(route, 500, fail('Error')),
      },
    });
    await esperarRoles(page);
    const borde = (locator: Locator) => locator.evaluate((el) => {
      const cs = getComputedStyle(el);
      return cs.borderTopStyle !== 'none' && parseFloat(cs.borderTopWidth) >= 1;
    });

    await selectorToolbar(page).locator('input.dx-texteditor-input').click();
    expect(await borde(listaAbierta(page)), 'lista').toBe(true);
    await page.keyboard.press('Escape');

    await page.locator('.cc-roles-agregar').click();
    await popupRol(page).locator('input[name="name"]').fill('Soporte');
    await popupRol(page).getByRole('button', { name: 'Crear rol', exact: true }).click();
    const alerta = popupRol(page).locator('.cc-alerta[data-tipo="error"]');
    await expect(alerta).toBeVisible();
    expect(await borde(alerta), 'alerta').toBe(true);
    // Esc cierra el popup también con el foco en "Crear rol" (cerrarConEscape escucha en todo el contenido).
    await expect(popupRol(page).getByRole('button', { name: 'Crear rol', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(popupRol(page)).toBeHidden();

    await tarjetaRol(page, 'Auditor').locator('.cc-rol-borrar .dx-button').click();
    expect(await borde(dialogo(page, 'peligro')), 'diálogo').toBe(true);
    await dialogo(page, 'peligro').getByRole('button', { name: 'Borrar', exact: true }).click();
    const toast = aviso(page, 'No se pudo borrar el rol.', 'error');
    await expect(toast).toBeVisible();
    expect(await borde(toast), 'aviso').toBe(true);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.cc-toolbar-menu').click();
    await page.locator('selector-cliente.cc-sidebar-selector input.dx-texteditor-input').click();
    await expect(hoja(page)).toBeVisible();
    expect(await borde(hoja(page)), 'hoja').toBe(true);
  });

  test('con movimiento reducido, ni el aviso, ni la lista, ni la hoja, ni el chevron se animan', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page, 'liquidaciones/historial', {
      overrides: { [`GET /api/Liquidaciones/${LIQ.id}/excel`]: (route) => fulfillJson(route, 500, fail('Error')) },
    });
    const procesadora = filtro(page, 'procesadora');
    await procesadora.locator('input.dx-texteditor-input').click();
    const lista = listaAbierta(page);
    await expect(lista).toBeVisible();
    expect(await lista.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    const icono = procesadora.locator('.dx-dropdowneditor-icon');
    // Sin giro: la regla global de movimiento reducido deja las transiciones en 0,01 ms.
    expect(await icono.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    expect(await icono.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration))).toBeLessThanOrEqual(0.001);
    await page.keyboard.press('Escape');

    await abrirFila(page, LIQ.numeroLiquidacion);
    await panelLiquidacion(page).locator('.cc-liq-descargar-excel .dx-button').click();
    const toast = aviso(page, 'No se pudo descargar el Excel.', 'error');
    await expect(toast).toBeVisible();
    expect(await toast.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    // La cruz lo quita sin fundido.
    await toast.getByRole('button', { name: 'Cerrar aviso', exact: true }).click();
    await expect(toast).toBeHidden({ timeout: 200 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.cc-panel-cerrar').first().click();
    await filtro(page, 'periodo').locator('input.dx-texteditor-input').click();
    await expect(hoja(page)).toBeVisible();
    expect(await hoja(page).evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });
});

// Arreglo de la prueba del SPEC 13: con el Morph, `onShown` de rol-popup llegaba antes de que Angular actualizara el
// formulario (primera apertura) o mientras lo volvía a crear (las siguientes): ni foco en "Nombre" ni Esc.
test('rol-popup: en cada apertura el foco va a "Nombre" y Esc lo cierra', async ({ page }) => {
  await abrir(page, 'admin-role-list', { roles: rolesDemo() });
  await esperarRoles(page);
  for (const vez of [1, 2, 3]) {
    await page.locator('.cc-roles-agregar').click();
    await expect(popupRol(page)).toBeVisible();
    await expect(popupRol(page).locator('input[name="name"]'), `apertura ${vez}`).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(popupRol(page), `apertura ${vez}`).toBeHidden();
    await expect(page.locator('.cc-roles-agregar')).toBeFocused();
  }
});

// S13-F1 (del "antes"): con el desplazamiento a mitad de camino, el encabezado que se compacta y el scroll anchoring
// del navegador disparaban un evento `scroll` por cuadro, y la lista de la categoría se cerraba al abrirse.
test('Revisión con la página desplazada a mitad de camino: quieta, sin eventos de scroll, y la categoría se abre', async ({ page }) => {
  await abrir(page, 'liquidaciones/importar');
  await page.setViewportSize({ width: 1440, height: 640 });
  await hastaRevision(page);
  const pagina = page.locator('.cc-liq-page');
  const grilla = page.locator('.cc-conceptos-grid');
  const celda = grilla.locator('.dx-data-row').filter({ hasText: 'Concepto de ejemplo sin regla' }).locator('td.cc-col-categoria');
  await celda.scrollIntoViewIfNeeded();
  // A un tercio del recorrido: dentro de los 96 px en que se compacta el encabezado.
  const posicion = await pagina.evaluate((el) => {
    el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) / 3);
    return el.scrollTop;
  });
  expect(posicion).toBeGreaterThan(0);
  expect(posicion).toBeLessThan(96);
  await page.waitForTimeout(300);
  const eventos = await pagina.evaluate((el) => new Promise<number>((listo) => {
    let cantidad = 0;
    const contar = () => { cantidad += 1; };
    el.addEventListener('scroll', contar);
    setTimeout(() => { el.removeEventListener('scroll', contar); listo(cantidad); }, 500);
  }));
  expect(eventos).toBe(0);
  await celda.click();
  await grilla.locator('.dx-editor-cell .dx-selectbox input.dx-texteditor-input').click();
  await expect(listaAbierta(page)).toBeVisible();
  await page.waitForTimeout(300);
  await expect(listaAbierta(page)).toBeVisible();
});


