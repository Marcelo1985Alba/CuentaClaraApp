import { expect, Locator, Page, Route, test } from '@playwright/test';
import {
  API, ApiOverrides, CLAVE_ADMIN_CLIENTE, CLIENTE_DEMO, consentRecord, contraste, DEMO_ADMIN, DEMO_USER, fail, fulfillJson, fulfillVacio,
  liquidacionSintetica, LiquidacionMock, mockLiquidaciones, mockResumen, mockUsuarios, ok, OpcionesListaLiquidaciones,
  RESUMEN_LIQUIDACIONES, ROLES_MOCK, setupPage, UsuarioMock,
} from './support';

// Pantallas modernas por rol (SPEC 07, Q2): capa compartida (encabezado, avisos, estados, botón con estado, anillo,
// transiciones, popups y superficies), Importar, Historial, Plan de cuentas, Usuarios y Roles, por rol, movimiento
// reducido y accesibilidad. Servidor: configuración "e2e". API mockeada con page.route y gtag.js stubeado.
// Los criterios de Importar que ya cubre liquidaciones.spec.ts (selectores del asistente) siguen ahí.

type Usuario = Record<string, unknown>;
type Ruta = 'liquidaciones/importar' | 'liquidaciones/historial' | 'liquidaciones/plan-cuentas' | 'admin-users-list' | 'admin-role-list';

const PANTALLAS: readonly { ruta: Ruta; titulo: string }[] = [
  { ruta: 'liquidaciones/importar', titulo: 'Importar liquidación' },
  { ruta: 'liquidaciones/historial', titulo: 'Historial' },
  { ruta: 'liquidaciones/plan-cuentas', titulo: 'Plan de cuentas' },
  { ruta: 'admin-users-list', titulo: 'Usuarios' },
  { ruta: 'admin-role-list', titulo: 'Roles' },
];

// ---------- Datos ----------

const LIQUIDACIONES: LiquidacionMock[] = [
  { ...liquidacionSintetica(0), procesadora: 'MercadoPago', numeroLiquidacion: 'MP-2026-0001', sinClasificar: 1 },
  { ...liquidacionSintetica(1), procesadora: 'Payway', numeroLiquidacion: 'PW-2026-0002', sinClasificar: 0 },
  { ...liquidacionSintetica(2), procesadora: 'Getnet', numeroLiquidacion: 'GN-2026-0003', sinClasificar: 0 },
];

// Las 13 cuentas del seed (todas las categorías salvo SinClasificar), con el código vacío.
const CATEGORIAS = [
  ['VentasBrutas', 'Ventas brutas', 'Venta'],
  ['DevolucionesContracargos', 'Devoluciones y contracargos', 'Ajuste'],
  ['Arancel', 'Arancel / comisión', 'Gasto'],
  ['CostoFinanciero', 'Costo financiero', 'Gasto'],
  ['OtrosCargos', 'Otros cargos', 'Gasto'],
  ['IvaCreditoFiscal', 'IVA crédito fiscal', 'Impuesto'],
  ['PercepcionIva', 'Percepción de IVA', 'Impuesto'],
  ['RetencionIva', 'Retención de IVA', 'Impuesto'],
  ['RetencionGanancias', 'Retención de Ganancias', 'Impuesto'],
  ['RetencionIibb', 'Retención de Ingresos Brutos', 'Impuesto'],
  ['PercepcionIibb', 'Percepción de Ingresos Brutos', 'Impuesto'],
  ['ImpuestoDebitosCreditos', 'Impuesto a los débitos y créditos', 'Impuesto'],
  ['ImpuestoSellos', 'Impuesto de sellos', 'Impuesto'],
] as const;

const PLAN_CUENTAS = CATEGORIAS.map(([categoria, nombre, tipo]) => ({ categoria, tipo, codigo: '', nombre }));

const TIPOS: Record<string, string> = Object.fromEntries(CATEGORIAS.map(([categoria, , tipo]) => [categoria, tipo]));

function concepto(id: string | null, orden: number, conceptoOriginal: string, importe: number, categoria: string) {
  const cuenta = PLAN_CUENTAS.find((c) => c.categoria === categoria);
  return {
    id,
    orden,
    fecha: '2026-11-28',
    conceptoOriginal,
    referencia: `OP-${orden}`,
    importe,
    categoria,
    tipo: TIPOS[categoria] ?? 'SinClasificar',
    clasificadoManual: false,
    cuentaCodigo: cuenta ? cuenta.codigo : null,
    cuentaNombre: cuenta ? cuenta.nombre : null,
  };
}

/** Vista previa de `leer`: Mercado Pago, cuadra y tiene un concepto sin regla. */
const PREVIEW = {
  procesadora: 'MercadoPago',
  formato: 'Pdf',
  numeroLiquidacion: 'MP-E2E-0001',
  fechaLiquidacion: '2026-11-30',
  periodoDesde: '2026-11-01',
  periodoHasta: '2026-11-30',
  numeroComercio: '123456',
  importeBruto: 10000,
  importeNeto: 8700,
  netoCalculado: 8700,
  diferencia: 0,
  totalDeducciones: -1300,
  conceptos: [
    concepto(null, 1, 'Venta con tarjeta de crédito', 10000, 'VentasBrutas'),
    concepto(null, 2, 'Comisión por venta', -1000, 'Arancel'),
    concepto(null, 3, 'Concepto de ejemplo sin regla', -300, 'SinClasificar'),
  ],
};

/** Totales que muestra el panel para cualquier detalle (bruto, deducciones, neto, neto calculado y diferencia). */
const TOTALES_PANEL = ['10.000,00', '-1.300,00', '8.700,00', '8.700,00', '0,00'];

function detalle(l: LiquidacionMock) {
  return {
    ...PREVIEW,
    id: l.id,
    procesadora: l.procesadora,
    numeroLiquidacion: l.numeroLiquidacion,
    nombreArchivo: 'liquidacion.pdf',
    subidoPor: l.subidoPor,
    fechaCarga: l.fechaCarga,
    conceptos: PREVIEW.conceptos.map((c, i) => ({ ...c, id: `${l.id.slice(0, -1)}${i + 1}` })),
  };
}

const PDF_DE_PRUEBA = {
  name: 'liquidacion-mp.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n% liquidación de prueba (e2e)\n%%EOF\n'),
};

const YO: UsuarioMock = { ...DEMO_ADMIN };
const ANA: UsuarioMock = {
  id: '20000000-0000-4000-8000-000000000001',
  userName: 'ana.perez',
  email: 'ana.perez@example.com',
  firstName: 'Ana',
  lastName: 'Pérez',
  phoneNumber: '1155551111',
  imageUrl: '',
  roles: ['Cliente'],
  clienteId: CLIENTE_DEMO.id,
  clienteNombre: CLIENTE_DEMO.nombre,
};
const BRUNO: UsuarioMock = {
  id: '20000000-0000-4000-8000-000000000002',
  userName: 'bruno.diaz',
  email: 'bruno.diaz@example.com',
  firstName: 'Bruno',
  lastName: 'Díaz',
  phoneNumber: '',
  imageUrl: null,
  roles: [],
  clienteId: CLIENTE_DEMO.id,
  clienteNombre: CLIENTE_DEMO.nombre,
};
const CARLA: UsuarioMock = {
  id: '20000000-0000-4000-8000-000000000003',
  userName: 'carla.gomez',
  email: 'carla.gomez@example.com',
  firstName: 'Carla',
  lastName: 'Gómez',
  phoneNumber: '1155553333',
  imageUrl: '',
  roles: ['Admin', 'Cliente'],
  clienteId: null,
  clienteNombre: null,
};

/** Copia nueva de los usuarios (los mocks de PUT y DELETE la modifican). */
function usuariosDemo(): UsuarioMock[] {
  return [YO, ANA, BRUNO, CARLA].map((u) => ({ ...u, roles: [...u.roles] }));
}

/** Copia nueva de los roles (los mocks de PUT y DELETE la modifican). */
function rolesDemo(): typeof ROLES_MOCK {
  return ROLES_MOCK.map((r) => ({ ...r, usuarios: [...r.usuarios] }));
}

const rolDemo = (nombre: string) => ROLES_MOCK.find((r) => r.name === nombre) as (typeof ROLES_MOCK)[number];

// ---------- API ----------

interface OpcionesApi {
  liquidaciones?: OpcionesListaLiquidaciones;
  resumen?: unknown;
  puedeEditar?: boolean;
  usuarios?: UsuarioMock[];
  totalUsuarios?: number;
  roles?: unknown[];
}

/** API de las 5 pantallas con datos de ejemplo (más los overrides de cada test). */
function api(o: OpcionesApi = {}, overrides: ApiOverrides = {}): ApiOverrides {
  const liquidaciones = o.liquidaciones ?? { items: LIQUIDACIONES, puedeBorrar: true };
  const detalles: ApiOverrides = Object.fromEntries((liquidaciones.items ?? []).map((l) => [
    `GET /api/Liquidaciones/${l.id}`, (route: Route) => fulfillJson(route, 200, ok(detalle(l))),
  ]));
  return {
    'GET /api/Liquidaciones': mockLiquidaciones(liquidaciones),
    'GET /api/Liquidaciones/resumen': mockResumen(o.resumen ?? RESUMEN_LIQUIDACIONES),
    ...detalles,
    'POST /api/Liquidaciones/leer': (route) => fulfillJson(route, 200, ok(PREVIEW)),
    'POST /api/Liquidaciones': (route) => fulfillJson(route, 200, ok({ id: LIQUIDACIONES[0].id })),
    'GET /api/PlanCuentas': (route) => fulfillJson(route, 200, ok({ puedeEditar: o.puedeEditar ?? false, cuentas: PLAN_CUENTAS })),
    'PUT /api/PlanCuentas/Arancel': (route) => fulfillJson(route, 200, ok({ categoria: 'Arancel', tipo: 'Gasto', ...route.request().postDataJSON() })),
    'GET /api/Users': mockUsuarios({ usuarios: o.usuarios ?? usuariosDemo(), total: o.totalUsuarios }),
    'GET /api/Roles': (route) => fulfillJson(route, 200, ok(o.roles ?? ROLES_MOCK)),
    ...overrides,
  };
}

/** PUT y DELETE de cada usuario de la lista, como la API: modifican la lista que lee el mock de GET /api/Users. */
function usuariosApi(lista: UsuarioMock[]): ApiOverrides {
  const overrides: ApiOverrides = {};
  for (const usuario of lista) {
    overrides[`PUT /api/Users/${usuario.id}`] = async (route) => {
      Object.assign(usuario, route.request().postDataJSON());
      await fulfillJson(route, 200, ok(usuario));
    };
    overrides[`DELETE /api/Users/${usuario.id}`] = async (route) => {
      lista.splice(lista.indexOf(usuario), 1);
      await fulfillVacio(route);
    };
  }
  return overrides;
}

/** PUT y DELETE de cada rol de la lista (PUT responde el RoleDto envuelto; DELETE, 204). */
function rolesApi(lista: typeof ROLES_MOCK): ApiOverrides {
  const overrides: ApiOverrides = {};
  for (const rol of lista) {
    overrides[`PUT /api/Roles/${rol.id}`] = async (route) => {
      const { name, description } = route.request().postDataJSON();
      Object.assign(rol, { name, description });
      await fulfillJson(route, 200, ok({ id: rol.id, name, description }));
    };
    overrides[`DELETE /api/Roles/${rol.id}`] = async (route) => {
      lista.splice(lista.indexOf(rol), 1);
      await fulfillVacio(route);
    };
  }
  return overrides;
}

// ---------- Preparación ----------

interface Preparacion {
  usuario?: Usuario | null;
  tema?: 'light' | 'dark';
  /** Más claves de localStorage (por ejemplo, cc-historial-periodo o cc-usuarios-vista). */
  almacenamiento?: Record<string, string>;
}

/**
 * Almacenamiento antes de que arranque la app, solo en la primera carga de la pestaña (las recargas lo conservan).
 * Con un administrador, las pantallas del SPEC 07 se prueban operando como un cliente (SPEC 09, F2): en "Todos" Importar
 * pide elegir uno antes del asistente, y esa vista la cubre clientes.spec.ts.
 */
async function preparar(page: Page, { usuario = DEMO_ADMIN, tema, almacenamiento = {} }: Preparacion = {}): Promise<void> {
  const admin = Array.isArray(usuario?.['roles']) && (usuario?.['roles'] as string[]).includes('Admin');
  const valores: Record<string, string> = {
    'cc-consent': consentRecord('denied'),
    ...(admin ? { [CLAVE_ADMIN_CLIENTE]: JSON.stringify(CLIENTE_DEMO) } : {}),
    ...almacenamiento,
  };
  if (usuario) {
    valores.currentUser = JSON.stringify(usuario);
  }
  if (tema) {
    valores['app-theme'] = tema;
  }
  await page.addInitScript((v) => {
    if (sessionStorage.getItem('__e2e-preparado')) {
      return;
    }
    sessionStorage.setItem('__e2e-preparado', '1');
    for (const [clave, valor] of Object.entries(v)) {
      localStorage.setItem(clave, valor);
    }
  }, valores);
}

interface AnimacionRegistrada {
  nombre: string;
  /** performance.now() del animationstart. */
  t: number;
  clases: string;
  tag: string;
  paso: string | null;
  duracion: string;
  demora: string;
  /** delay + duration, en ms. */
  total: number;
  pseudo: string;
  /** --cc-cascada-i del elemento (heredado en las celdas). */
  indice: string;
  enFila: boolean;
  /** Texto de la fila o tarjeta (para saber cuál animó). */
  texto: string;
  /**
   * Si el estilo calculado todavía tiene esa animación al despachar el evento. Con 0 s, animationstart y animationend
   * llegan juntos y la cascada quita su clase en animationend: en las celdas siguientes la duración leída ya no es la
   * de la animación (esas se miden con `clases`, en el momento en que se agrega la clase).
   */
  vigente: boolean;
}

/**
 * Animación calculada en el momento en que el elemento recibe una clase de movimiento (sin esperar al
 * animationstart): con movimiento reducido, lo que sale (cc-paso-sale, cc-skeleton-sale, cc-sale) dura 0 s y deja el
 * DOM antes de que el navegador despache los eventos de animación.
 */
interface ClaseRegistrada {
  clase: string;
  t: number;
  tag: string;
  /** animation-name, animation-duration y animation-delay calculados (del elemento y, en una fila, de su celda). */
  nombre: string;
  duracion: string;
  demora: string;
  total: number;
  texto: string;
}

/** Clases que disparan una animación de las del SPEC 07. */
const CLASES_MOVIMIENTO = [
  'cc-paso-sale', 'cc-paso-sale-atras', 'cc-skeleton-sale', 'cc-sale', 'cc-liq-panel-fundido', 'cc-cascada', 'cc-fila-guardada',
];

interface Registro {
  animaciones: AnimacionRegistrada[];
  clases: ClaseRegistrada[];
  estados: { que: 'boton' | 'anillo'; estado: string | null; t: number }[];
  pedidos: { metodo: string; url: string; t: number }[];
  quitados: { tag: string; t: number }[];
  kpis: Record<string, string[]>;
}

/**
 * Registra en la página (con el reloj de performance.now()): cada animationstart con su duración y demora calculadas,
 * los cambios de `data-estado` de los botones con estado y de los anillos, cada XHR abierto, cuándo sale
 * `grid-skeleton` del DOM y cada valor que pintan los contadores de los KPIs. Llamar antes de page.goto.
 */
async function registrar(page: Page): Promise<void> {
  await page.addInitScript((vigiladas) => {
    const w = window as unknown as Registro & { __registro: Registro };
    const registro: Registro = { animaciones: [], clases: [], estados: [], pedidos: [], quitados: [], kpis: {} };
    w.__registro = registro;
    const ms = (valor: string) => (valor.trim().endsWith('ms') ? parseFloat(valor) : parseFloat(valor) * 1000) || 0;
    const lista = (valor: string) => valor.split(',').map((parte) => parte.trim());

    document.addEventListener('animationstart', (evento) => {
      const el = evento.target as Element;
      if (!(el instanceof Element)) {
        return;
      }
      const estilo = getComputedStyle(el, evento.pseudoElement || null);
      const nombres = lista(estilo.animationName);
      const vigente = nombres.includes(evento.animationName);
      const i = Math.max(0, nombres.indexOf(evento.animationName));
      const duraciones = lista(estilo.animationDuration);
      const demoras = lista(estilo.animationDelay);
      const duracion = duraciones[i % duraciones.length] ?? '';
      const demora = demoras[i % demoras.length] ?? '';
      const contenedor = el.closest('tr, .cc-usuario-tarjeta, .cc-rol-tarjeta') ?? el;
      registro.animaciones.push({
        nombre: evento.animationName,
        t: performance.now(),
        clases: el.getAttribute('class') ?? '',
        tag: el.tagName.toLowerCase(),
        paso: el.getAttribute('data-paso'),
        duracion,
        demora,
        total: ms(duracion) + ms(demora),
        pseudo: evento.pseudoElement,
        indice: estilo.getPropertyValue('--cc-cascada-i').trim(),
        enFila: !!el.closest('.dx-data-row'),
        texto: (contenedor.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
        vigente,
      });
    }, true);

    const abrir = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function open(this: XMLHttpRequest, metodo: string, url: string | URL, ...resto: unknown[]) {
      registro.pedidos.push({ metodo, url: String(url), t: performance.now() });
      return (abrir as (...args: unknown[]) => void).call(this, metodo, url, ...resto);
    } as typeof XMLHttpRequest.prototype.open;

    const estado = (el: Element, t: number) => {
      if (el.matches('.cc-boton-estado-boton')) {
        registro.estados.push({ que: 'boton', estado: el.getAttribute('data-estado'), t });
      } else if (el.matches('cc-anillo')) {
        registro.estados.push({ que: 'anillo', estado: el.getAttribute('data-estado'), t });
      }
    };
    const kpis = () => {
      document.querySelectorAll('.cc-kpi[data-kpi]').forEach((kpi) => {
        const valor = kpi.querySelector('.cc-kpi-valor > span > span[aria-hidden="true"]')?.textContent ?? null;
        const clave = kpi.getAttribute('data-kpi') ?? '';
        const valores = (registro.kpis[clave] ??= []);
        if (valor !== null && valores[valores.length - 1] !== valor) {
          valores.push(valor);
        }
      });
    };
    const clase = (el: Element, anterior: string | null, t: number) => {
      const antes = new Set((anterior ?? '').split(/\s+/));
      for (const nueva of vigiladas) {
        if (!el.classList.contains(nueva) || antes.has(nueva)) {
          continue;
        }
        // En las filas de las grillas, la cascada y el destello animan las celdas (cc-sale anima la fila).
        let estilo = getComputedStyle(el);
        if (estilo.animationName === 'none' && el.tagName === 'TR' && el.firstElementChild) {
          estilo = getComputedStyle(el.firstElementChild);
        }
        const duracion = lista(estilo.animationDuration)[0] ?? '';
        const demora = lista(estilo.animationDelay)[0] ?? '';
        const contenedor = el.closest('tr, .cc-usuario-tarjeta, .cc-rol-tarjeta') ?? el;
        registro.clases.push({
          clase: nueva,
          t,
          tag: el.tagName.toLowerCase(),
          nombre: lista(estilo.animationName)[0] ?? '',
          duracion,
          demora,
          total: ms(duracion) + ms(demora),
          texto: (contenedor.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
        });
      }
    };
    new MutationObserver((cambios) => {
      const t = performance.now();
      for (const cambio of cambios) {
        if (cambio.type === 'attributes') {
          if (cambio.attributeName === 'class') {
            clase(cambio.target as Element, cambio.oldValue, t);
          } else {
            estado(cambio.target as Element, t);
          }
          continue;
        }
        cambio.addedNodes.forEach((nodo) => {
          if (nodo instanceof Element) {
            [nodo, ...Array.from(nodo.querySelectorAll('.cc-boton-estado-boton, cc-anillo'))].forEach((el) => estado(el, t));
            // Un elemento que entra ya con la clase (por ejemplo, el contenido del panel con cc-liq-panel-fundido).
            const selector = vigiladas.map((c) => `.${c}`).join(', ');
            [nodo, ...Array.from(nodo.querySelectorAll(selector))].forEach((el) => clase(el, '', t));
          }
        });
        cambio.removedNodes.forEach((nodo) => {
          if (nodo instanceof Element && nodo.tagName === 'GRID-SKELETON') {
            registro.quitados.push({ tag: 'grid-skeleton', t });
          }
        });
      }
      kpis();
    }).observe(document, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true,
      attributeFilter: ['data-estado', 'class'],
    });
  }, CLASES_MOVIMIENTO);
}

function leerRegistro(page: Page): Promise<Registro> {
  return page.evaluate(() => (window as unknown as { __registro: Registro }).__registro);
}

/** Abre la ruta con la sesión, la API mockeada y el registro de movimiento. */
async function abrir(
  page: Page,
  ruta: string,
  preparacion: Preparacion = {},
  opciones: OpcionesApi = {},
  overrides: ApiOverrides = {},
): Promise<void> {
  await setupPage(page, api(opciones, overrides));
  await preparar(page, preparacion);
  await registrar(page);
  await page.goto(`/#/${ruta}`);
  await expect(page.locator('cc-encabezado-pagina h1')).toBeVisible({ timeout: 20_000 });
}

/** Espera a que la pantalla de carga se haya ido. */
async function sinSplash(page: Page): Promise<void> {
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
}

/** Espera a que la pantalla termine de cargar sus datos (sin skeletons). */
async function listo(page: Page, ruta: Ruta): Promise<void> {
  await sinSplash(page);
  switch (ruta) {
    case 'liquidaciones/importar':
      await expect(page.locator('.cc-procesadora-card')).toHaveCount(3);
      break;
    case 'liquidaciones/historial':
      await expect(page.locator('.cc-historial grid-skeleton')).toHaveCount(0);
      await expect(page.locator('.cc-kpi-skeleton')).toHaveCount(0);
      break;
    case 'liquidaciones/plan-cuentas':
      await expect(page.locator('.cc-plan-cuentas grid-skeleton')).toHaveCount(0);
      await expect(page.locator('.cc-plan-cuentas .dx-data-row')).toHaveCount(13);
      break;
    case 'admin-users-list':
      await expect(page.locator('.cc-usuarios grid-skeleton, .cc-usuarios-skeleton')).toHaveCount(0);
      await expect(page.locator('.cc-usuarios-grilla .dx-data-row, .cc-usuario-tarjeta[data-usuario-id]').first()).toBeVisible();
      break;
    default:
      await expect(page.locator('.cc-roles-skeleton')).toHaveCount(0);
      await expect(page.locator('.cc-rol-tarjeta[data-rol-id]').first()).toBeVisible();
  }
}

/** Requests a la API mockeada con ese método y esa ruta (desde que se llama). */
function pedidos(page: Page, metodo: string, ruta: string): URL[] {
  const lista: URL[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (request.method() === metodo && url.origin === API && url.pathname === ruta) {
      lista.push(url);
    }
  });
  return lista;
}

function iso(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

/** `desde` / `hasta` de la tabla de períodos del spec, con la fecha local (la misma zona que el navegador). */
function rangoEsperado(periodo: 'ultimos-3-meses' | 'este-anio'): { desde: string; hasta: string } {
  const hoy = new Date();
  const desde = periodo === 'este-anio'
    ? new Date(hoy.getFullYear(), 0, 1)
    : new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1);
  return { desde: iso(desde), hasta: iso(hoy) };
}

/** Elige una opción de un dx-select-box con el mouse. */
async function elegir(page: Page, caja: Locator, opcion: string): Promise<void> {
  await caja.locator('input.dx-texteditor-input').click();
  await page.locator('.dx-overlay-wrapper .dx-list-item')
    .filter({ hasText: new RegExp(`^\\s*${opcion}\\s*$`) })
    .filter({ visible: true })
    .click();
}

/**
 * Con teclado, en un dx-select-box: foco, Alt+↓ abre la lista, ↓ pasa a la opción siguiente y Enter la elige. Espera a
 * que la lista termine de abrirse (como una persona, que ve la lista antes de moverse) y a que se cierre.
 */
async function elegirConTeclado(page: Page, caja: Locator): Promise<void> {
  const input = caja.locator('input.dx-texteditor-input');
  await input.focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  const lista = page.locator('.dx-overlay-wrapper .dx-overlay-content').filter({ has: page.getByRole('listbox') }).filter({ visible: true });
  await expect(lista).toHaveCount(1);
  await expect.poll(() => lista.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBe(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
}

/**
 * Comprueba un aviso de `avisar()`: toast abajo a la derecha con el estilo del tipo y el texto en la región viva. Con un
 * panel lateral abierto (usuario o cliente desde 1024 px, liquidación desde 1280 px) la pila va a la izquierda del
 * panel, sin tapar su pie (SPEC 13).
 */
async function verificarAviso(page: Page, mensaje: string, tipo: 'exito' | 'info' | 'aviso' | 'error'): Promise<void> {
  const toast = page.locator(`.cc-aviso-${tipo} .dx-toast-content`).filter({ hasText: mensaje }).last();
  await expect(toast).toBeVisible();
  const caja = await toast.boundingBox();
  const vista = page.viewportSize();
  expect(caja && vista).toBeTruthy();
  const panel = vista && vista.width >= 1024
    ? page.locator(vista.width >= 1280 ? '.cc-usuario-panel.is-abierto, .cc-liq-panel.open' : '.cc-usuario-panel.is-abierto')
      .filter({ visible: true }).first()
    : null;
  const cajaPanel = panel && (await panel.count()) ? await panel.boundingBox() : null;
  if (caja && vista && cajaPanel) {
    expect(caja.x + caja.width, 'el aviso está a la izquierda del panel').toBeLessThanOrEqual(cajaPanel.x + 0.5);
    expect(vista.height - (caja.y + caja.height), 'pegado al borde de abajo').toBeLessThan(120);
  } else if (caja && vista) {
    expect(caja.x + caja.width / 2, 'el aviso está a la derecha').toBeGreaterThan(vista.width / 2);
    expect(caja.y + caja.height / 2, 'el aviso está abajo').toBeGreaterThan(vista.height / 2);
    expect(vista.width - (caja.x + caja.width), 'pegado al borde derecho').toBeLessThan(80);
    expect(vista.height - (caja.y + caja.height), 'pegado al borde de abajo').toBeLessThan(120);
  }
  const nivel = tipo === 'aviso' || tipo === 'error' ? 'assertive' : 'polite';
  await expect(page.locator(`#cc-avisos-vivos [aria-live="${nivel}"]`)).toHaveText(mensaje);
}

/** Animaciones registradas con ese nombre (opcionalmente, solo las que cumplen `filtro`). */
async function animacionesDe(page: Page, nombre: string, filtro: (a: AnimacionRegistrada) => boolean = () => true) {
  return (await leerRegistro(page)).animaciones.filter((a) => a.nombre === nombre && filtro(a));
}

/** Animaciones CSS en curso del elemento y sus descendientes (también las de sus pseudoelementos). */
function enCurso(locator: Locator): Promise<{ nombre: string; infinita: boolean }[]> {
  return locator.evaluate((el) => el.getAnimations({ subtree: true })
    .filter((a) => a.playState === 'running')
    .map((a) => ({
      nombre: (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? a.constructor.name,
      infinita: a.effect?.getTiming().iterations === Infinity,
    })));
}

function spotX(locator: Locator): Promise<string> {
  return locator.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--cc-spot-x'));
}

/** Mueve el mouse dentro del elemento, de un costado al otro. */
async function recorrer(page: Page, locator: Locator): Promise<void> {
  const caja = await locator.boundingBox();
  expect(caja).not.toBeNull();
  if (!caja) {
    return;
  }
  await page.mouse.move(caja.x + 8, caja.y + caja.height / 2);
  await page.mouse.move(caja.x + caja.width - 10, caja.y + caja.height / 2, { steps: 5 });
}

interface Muestras {
  /** Escala (y opacidad) de cada elemento que coincide con el selector, cuadro a cuadro. */
  escalas: { escala: number; opacidad: number }[];
  /** Tamaño de partida de cada animación del grupo `cc-morph` (View Transitions) vista mientras tanto. */
  morph: { ancho: number; alto: number }[];
}

/** Durante `ms`, en cada cuadro: la escala calculada de `selector` y las animaciones del Morph. Llamar antes de abrir. */
async function muestrear(page: Page, selector: string, ms = 1200): Promise<void> {
  await page.evaluate(({ sel, duracion }) => {
    const w = window as unknown as { __muestras: Muestras };
    const muestras: Muestras = { escalas: [], morph: [] };
    w.__muestras = muestras;
    const fin = performance.now() + duracion;
    const paso = () => {
      document.querySelectorAll(sel).forEach((el) => {
        const estilo = getComputedStyle(el);
        const m = /matrix\(([^)]+)\)/.exec(estilo.transform)?.[1].split(',').map(Number);
        const escala = (m ? Math.hypot(m[0], m[1]) : 1) * (estilo.scale === 'none' ? 1 : parseFloat(estilo.scale));
        if (el.getBoundingClientRect().width > 0) {
          muestras.escalas.push({ escala, opacidad: Number(estilo.opacity) });
        }
      });
      document.getAnimations()
        .filter((a) => String((a.effect as KeyframeEffect | null)?.pseudoElement ?? '').includes('view-transition-group(cc-morph)'))
        .forEach((a) => {
          const desde = (a.effect as KeyframeEffect).getKeyframes()[0] ?? {};
          muestras.morph.push({ ancho: parseFloat(String(desde['width'])), alto: parseFloat(String(desde['height'])) });
        });
      if (performance.now() < fin) {
        requestAnimationFrame(paso);
      }
    };
    requestAnimationFrame(paso);
  }, { sel: selector, duracion: ms });
}

async function leerMuestras(page: Page, ms = 1200): Promise<Muestras> {
  await page.waitForTimeout(ms + 100);
  return page.evaluate(() => (window as unknown as { __muestras: Muestras }).__muestras);
}

/**
 * Entrada con escala: el popup crece desde el elemento que lo abrió (Morph, View Transitions: el grupo cc-morph
 * parte de otro tamaño) o con la animación de Popup.defaultOptions (escala 0,96 → 1).
 */
function entraConEscala(muestras: Muestras, final: { width: number; height: number }): boolean {
  const morph = muestras.morph.some((m) => Math.abs(m.ancho - final.width) > 4 || Math.abs(m.alto - final.height) > 4);
  const pop = muestras.escalas.some((m) => m.escala >= 0.95 && m.escala < 0.995);
  return morph || pop;
}

const filasHistorial = (page: Page) => page.locator('.cc-historial .cc-grilla-zona .dx-data-row');
const scrollHistorial = (page: Page) => page.locator('.cc-historial .cc-grilla-zona .dx-datagrid-rowsview .dx-scrollable-container');
const panelLiquidacion = (page: Page) => page.locator('liquidacion-panel .panel.open');
const filtro = (page: Page, nombre: string) => page.locator(`.cc-historial-filtros [data-filtro="${nombre}"]`);
const kpi = (page: Page, nombre: string) => page.locator(`.cc-kpi[data-kpi="${nombre}"]`);
const valorKpi = (page: Page, nombre: string) => kpi(page, nombre).locator('.cc-kpi-valor > span > span[aria-hidden="true"]');
const lectorKpi = (page: Page, nombre: string) => kpi(page, nombre).locator('.cc-kpi-valor > span > .cc-sr-only');
const barra = (page: Page, procesadora: string) => page.locator(`button.cc-kpi-barra[data-procesadora="${procesadora}"]`);
const filaUsuario = (page: Page, nombre: string) => page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: nombre });
const panelUsuario = (page: Page) => page.locator('usuario-panel .cc-usuario-panel.is-abierto');
const tarjetaRol = (page: Page, nombre: string) => page.locator(`article.cc-rol-tarjeta[data-rol="${nombre}"]`);
const popupRol = (page: Page) => page.locator('.cc-rol-popup .dx-overlay-content');
const dialogo = (page: Page) => page.locator('.dx-dialog');
const pasoActual = (page: Page) => page.locator('wizard-steps [aria-current="step"]');
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Abre la liquidación de la fila (clic en la primera celda: con el panel abierto, la derecha queda tapada). */
async function abrirFila(page: Page, numero: string): Promise<void> {
  await filasHistorial(page).filter({ hasText: numero }).locator('td').first().click();
  await expect(panelLiquidacion(page).getByRole('heading', { name: `Liquidación ${numero}` })).toBeVisible();
}

/** Importar: Mercado Pago, archivo leído y paso de revisión. */
async function hastaRevision(page: Page): Promise<void> {
  await boton(page, 'Mercado Pago').click();
  await boton(page, 'Siguiente').click();
  await expect(pasoActual(page)).toContainText('Archivo');
  const leer = page.waitForRequest((r) => r.url() === `${API}/api/Liquidaciones/leer`);
  await page.locator('dx-file-uploader input[type=file]').setInputFiles(PDF_DE_PRUEBA);
  await leer;
  await expect(page.locator('.cc-ficha-archivo')).toBeVisible();
  await boton(page, 'Siguiente').click();
  await expect(pasoActual(page)).toContainText('Revisión');
}

/** Promesa que el test resuelve a mano: para dejar una respuesta de la API en espera. */
function pausa(): { esperar: Promise<void>; soltar: () => void } {
  let soltar = () => undefined as void;
  const esperar = new Promise<void>((resolver) => { soltar = resolver; });
  return { esperar, soltar };
}

/** Duraciones exactas de 0 s (movimiento reducido) en las animaciones registradas. */
function sinDuracion(animaciones: AnimacionRegistrada[]): void {
  for (const a of animaciones) {
    expect(`${a.nombre} (${a.tag}.${a.clases}): ${a.duracion} + ${a.demora}`).toBe(`${a.nombre} (${a.tag}.${a.clases}): 0s + 0s`);
  }
}

/** Keyframes nuevos del SPEC 07 que se ven con animationstart (los elementos que quedan en el DOM). */
const KEYFRAMES_NUEVOS = [
  'cc-paso-entra', 'cc-paso-entra-atras', 'cc-ficha-entra', 'cc-anillo-cierre', 'cc-anillo-tilde', 'cc-liq-panel-fundido',
  'cc-fila-guardada', 'cc-sale', 'cc-skeleton-sale',
];

/**
 * Movimiento reducido: cada clase de movimiento que se aplicó (`esperadas` tienen que estar) produce su animación con
 * 0 s exactos de duración y de demora, y lo mismo cada animación nueva vista con animationstart (incluidas las
 * cascadas de filas y tarjetas).
 */
async function verificarReducido(page: Page, esperadas: string[]): Promise<void> {
  const registro = await leerRegistro(page);
  expect(registro.clases.map((c) => c.clase)).toEqual(expect.arrayContaining(esperadas));
  for (const c of registro.clases) {
    expect(`${c.clase} (${c.tag}) → ${c.nombre}: ${c.duracion} + ${c.demora}`)
      .toBe(`${c.clase} (${c.tag}) → ${c.nombre === 'none' ? '(sin animación)' : c.nombre}: 0s + 0s`);
  }
  sinDuracion(registro.animaciones.filter((a) => a.vigente && (KEYFRAMES_NUEVOS.includes(a.nombre)
    || (a.nombre === 'cc-fade-up' && (a.enFila || /cc-cascada|cc-usuario-tarjeta|cc-rol-tarjeta/.test(a.clases))))));
}

// ======================================================================================================
// Capa compartida (C1–C10)
// ======================================================================================================

test.describe('SPEC 07: capa compartida', () => {
  test('las 5 pantallas tienen un solo h1, dentro de cc-encabezado-pagina, con su título', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar');
    for (const { ruta, titulo } of PANTALLAS) {
      await page.goto(`/#/${ruta}`);
      await expect(page.locator('cc-encabezado-pagina h1.cc-encabezado-titulo')).toHaveText(titulo);
      await expect(page.locator('h1')).toHaveCount(1);
    }
  });

  test('Historial: al desplazar la grilla 300 px el encabezado baja de alto y arriba de todo vuelve al original', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial', {}, { liquidaciones: { items: LIQUIDACIONES, total: 50_000, puedeBorrar: true } });
    await listo(page, 'liquidaciones/historial');
    await expect(filasHistorial(page).first()).toBeVisible();
    const encabezado = page.locator('.cc-historial .cc-encabezado');
    const alto = () => encabezado.evaluate((el) => el.getBoundingClientRect().height);
    await page.waitForTimeout(800); // la entrada del encabezado (.cc-stagger)
    const original = await alto();
    await scrollHistorial(page).evaluate((el) => { el.scrollTop = 300; });
    await expect.poll(alto).toBeLessThan(original - 8);
    await scrollHistorial(page).evaluate((el) => { el.scrollTop = 0; });
    await expect.poll(async () => Math.round(await alto())).toBe(Math.round(original));
  });

  test('error en GET /api/Liquidaciones: estado "error" con "Reintentar", sin toast; "Reintentar" vuelve a pedir la lista', async ({ page }) => {
    let intentos = 0;
    await abrir(page, 'liquidaciones/historial', {}, {}, {
      'GET /api/Liquidaciones': async (route) => {
        intentos += 1;
        if (intentos === 1) {
          await fulfillJson(route, 500, fail('Error interno del servidor.'));
        } else {
          await mockLiquidaciones({ items: LIQUIDACIONES, puedeBorrar: true })(route);
        }
      },
    });
    const estado = page.locator('cc-estado-vacio .cc-estado[data-tipo="error"]');
    await expect(estado).toBeVisible();
    await expect(estado).toHaveAttribute('role', 'alert');
    await expect(estado.locator('.cc-estado-titulo')).toHaveText('No pudimos cargar el historial.');
    const reintentar = estado.getByRole('button', { name: 'Reintentar' });
    await expect(reintentar).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator('.dx-toast, .dx-toast-wrapper, .dx-toast-content')).toHaveCount(0);

    const pedido = page.waitForRequest((r) => r.method() === 'GET' && new URL(r.url()).pathname === '/api/Liquidaciones');
    await reintentar.click();
    await pedido;
    await expect(estado).toHaveCount(0);
    await expect(filasHistorial(page)).toHaveCount(3);
    expect(intentos).toBe(2);
  });

  test('0 liquidaciones en total: estado "vacio" con "Importar liquidación"', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', {}, { liquidaciones: { items: [], total: 0 }, resumen: undefined });
    const estado = page.locator('cc-estado-vacio .cc-estado[data-tipo="vacio"]');
    await expect(estado).toBeVisible();
    await expect(estado).toHaveAttribute('role', 'status');
    await expect(page.locator('cc-estado-vacio .cc-estado[data-tipo="sin-resultados"]')).toHaveCount(0);
    await estado.getByRole('button', { name: 'Importar liquidación' }).click();
    await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
  });

  test('0 en el período y más de 0 en total: estado "sin-resultados" con "Limpiar filtros"', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    await abrir(page, 'liquidaciones/historial', {}, {
      // Con fechas (el período por defecto) no hay ninguna; sin filtros hay 3.
      liquidaciones: { items: LIQUIDACIONES, puedeBorrar: true, total: (q) => (q.has('desde') ? 0 : LIQUIDACIONES.length) },
    });
    const estado = page.locator('cc-estado-vacio .cc-estado[data-tipo="sin-resultados"]');
    await expect(estado).toBeVisible();
    await expect(page.locator('cc-estado-vacio .cc-estado[data-tipo="vacio"]')).toHaveCount(0);
    // El pedido extra sin filtros que distingue "vacío" de "sin resultados".
    expect(lista.some((u) => u.searchParams.get('skip') === '0' && u.searchParams.get('take') === '1' && !u.searchParams.has('desde'))).toBe(true);

    await estado.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(estado).toHaveCount(0);
    await expect(filasHistorial(page)).toHaveCount(3);
    expect(await page.evaluate(() => localStorage.getItem('cc-historial-periodo'))).toBe('todo');
  });

  test('guardar una cuenta del plan: toast abajo a la derecha, región aria-live y destello cc-fila-guardada', async ({ page }) => {
    await abrir(page, 'liquidaciones/plan-cuentas', {}, { puedeEditar: true });
    await listo(page, 'liquidaciones/plan-cuentas');
    const fila = page.locator('.cc-plan-cuentas .dx-data-row').filter({ hasText: 'Arancel / comisión' });
    await fila.locator('td.cc-col-editable').first().click();
    const input = page.locator('.cc-plan-cuentas .dx-editor-cell input.dx-texteditor-input');
    await expect(input).toBeVisible();
    await input.fill('5.1.01');
    const put = page.waitForRequest((r) => r.method() === 'PUT');
    await input.press('Enter');
    expect((await put).url()).toBe(`${API}/api/PlanCuentas/Arancel`);
    await verificarAviso(page, 'Cuenta actualizada', 'exito');
    await expect.poll(async () => (await animacionesDe(page, 'cc-fila-guardada', (a) => a.texto.includes('Arancel'))).length)
      .toBeGreaterThan(0);
  });

  test('guardar un usuario: toast abajo a la derecha, región aria-live y destello cc-fila-guardada', async ({ page }) => {
    const lista = usuariosDemo();
    await abrir(page, 'admin-users-list', {}, { usuarios: lista }, usuariosApi(lista));
    await listo(page, 'admin-users-list');
    await filaUsuario(page, 'Ana Pérez').locator('td').first().click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'ver');
    await panel.locator('.cc-usuario-editar').click();
    await expect(panel).toHaveAttribute('data-modo', 'editar');
    await panel.locator('input[name="phoneNumber"]').fill('1144443333');
    const put = page.waitForRequest((r) => r.method() === 'PUT');
    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();
    const pedido = await put;
    expect(pedido.url()).toBe(`${API}/api/Users/${ANA.id}`);
    expect(pedido.postDataJSON()).toMatchObject({ phoneNumber: '1144443333', roles: ['Cliente'], clienteId: CLIENTE_DEMO.id });
    await verificarAviso(page, 'Usuario actualizado.', 'exito');
    await expect.poll(async () => (await animacionesDe(page, 'cc-fila-guardada', (a) => a.enFila && a.texto.includes('Ana Pérez'))).length)
      .toBeGreaterThan(0);
  });

  test('guardar un rol: toast abajo a la derecha, región aria-live y destello cc-fila-guardada en la tarjeta', async ({ page }) => {
    const roles = rolesDemo();
    await abrir(page, 'admin-role-list', {}, { roles }, rolesApi(roles));
    await listo(page, 'admin-role-list');
    await tarjetaRol(page, 'Soporte').locator('.cc-rol-editar').click();
    await expect(popupRol(page)).toBeVisible();
    await popupRol(page).locator('textarea').fill('Atiende las consultas de los clientes por teléfono.');
    const put = page.waitForRequest((r) => r.method() === 'PUT');
    await popupRol(page).getByRole('button', { name: 'Guardar', exact: true }).click();
    expect((await put).url()).toBe(`${API}/api/Roles/${rolDemo('Soporte').id}`);
    await verificarAviso(page, 'Rol actualizado.', 'exito');
    await expect.poll(async () => (await animacionesDe(page, 'cc-fila-guardada', (a) => a.clases.includes('cc-rol-tarjeta') && a.texto.includes('Soporte'))).length)
      .toBeGreaterThan(0);
  });

  test('botón con estado: cargando con cc-anillo y "Guardando…"; éxito con el anillo cerrado; a los 1,2 s vuelve a inicial', async ({ page }) => {
    const roles = rolesDemo();
    const respuesta = pausa();
    const soporte = rolDemo('Soporte');
    await abrir(page, 'admin-role-list', {}, { roles }, {
      [`PUT /api/Roles/${soporte.id}`]: async (route) => {
        await respuesta.esperar;
        const { name, description } = route.request().postDataJSON();
        await fulfillJson(route, 200, ok({ id: soporte.id, name, description }));
      },
    });
    await listo(page, 'admin-role-list');
    await tarjetaRol(page, 'Soporte').locator('.cc-rol-editar').click();
    await expect(popupRol(page)).toBeVisible();
    await popupRol(page).locator('textarea').fill('Otra descripción.');
    const guardar = popupRol(page).locator('.cc-boton-estado-boton');
    await expect(guardar).toHaveAttribute('data-estado', 'inicial');
    await expect(guardar).toHaveAccessibleName('Guardar');
    await guardar.click();

    await expect(guardar).toHaveAttribute('data-estado', 'cargando');
    await expect(guardar).toHaveAttribute('aria-busy', 'true');
    await expect(guardar.locator('cc-anillo')).toHaveAttribute('data-estado', 'girando');
    await expect(guardar).toHaveAccessibleName(/^Guardar\s+Guardando…$/);

    respuesta.soltar();
    await expect(guardar).toHaveAttribute('data-estado', 'exito');
    await expect(guardar.locator('cc-anillo')).toHaveAttribute('data-estado', 'cerrado');
    await expect(guardar).not.toHaveAccessibleName(/Guardando…/);

    await expect.poll(async () => {
      const estados = (await leerRegistro(page)).estados.filter((e) => e.que === 'boton');
      const exito = estados.find((e) => e.estado === 'exito');
      return !!exito && estados.some((e) => e.estado === 'inicial' && e.t > exito.t);
    }, { timeout: 5_000 }).toBe(true);
    const estados = (await leerRegistro(page)).estados.filter((e) => e.que === 'boton');
    const exito = estados.find((e) => e.estado === 'exito');
    const vuelta = estados.find((e) => e.estado === 'inicial' && e.t > (exito?.t ?? Infinity));
    const espera = (vuelta?.t ?? 0) - (exito?.t ?? 0);
    expect(espera).toBeGreaterThanOrEqual(1150);
    expect(espera).toBeLessThanOrEqual(1800);
  });

  test('al terminar la carga, grid-skeleton se funde en 150 ms o menos antes de salir del DOM', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await abrir(page, 'liquidaciones/historial', {}, {}, {
      'GET /api/Liquidaciones': async (route) => {
        await new Promise((resolver) => setTimeout(resolver, 400));
        await mockLiquidaciones({ items: LIQUIDACIONES, puedeBorrar: true })(route);
      },
    });
    await expect(page.locator('.cc-historial grid-skeleton')).toBeVisible();
    await expect(page.locator('.cc-historial grid-skeleton')).toHaveCount(0);
    const registro = await leerRegistro(page);
    const fundido = registro.animaciones.find((a) => a.nombre === 'cc-skeleton-sale' && a.tag === 'grid-skeleton');
    expect(fundido, 'grid-skeleton ejecuta cc-skeleton-sale').toBeDefined();
    expect(fundido?.total).toBeGreaterThan(0);
    expect(fundido?.total).toBeLessThanOrEqual(150);
    const fuera = registro.quitados.find((q) => q.tag === 'grid-skeleton' && q.t >= (fundido?.t ?? Infinity));
    expect(fuera, 'sale del DOM después del fundido').toBeDefined();
    expect((fuera?.t ?? 0) - (fundido?.t ?? 0)).toBeGreaterThanOrEqual((fundido?.total ?? 0) * 0.5);
  });

  test('Historial: las primeras filas entran con cc-fade-up y demoras crecientes; al desplazar, las filas nuevas no animan', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    await abrir(page, 'liquidaciones/historial', {}, { liquidaciones: { items: LIQUIDACIONES, total: 50_000, puedeBorrar: true } });
    await listo(page, 'liquidaciones/historial');
    await expect(filasHistorial(page).first()).toBeVisible();
    await page.waitForTimeout(1000);
    const cascada = await animacionesDe(page, 'cc-fade-up', (a) => a.enFila);
    const porFila = new Map<number, number>();
    for (const a of cascada) {
      porFila.set(Number(a.indice), parseFloat(a.demora) * (a.demora.endsWith('ms') ? 1 : 1000));
    }
    const indices = [...porFila.keys()].sort((x, y) => x - y);
    expect(indices.length).toBeGreaterThanOrEqual(5);
    expect(indices.length).toBeLessThanOrEqual(12);
    for (let k = 1; k < indices.length; k += 1) {
      expect(porFila.get(indices[k]) as number).toBeGreaterThan(porFila.get(indices[k - 1]) as number);
    }

    const antes = cascada.length;
    // Hasta la fila 120, sea cual sea el alto de fila (44 px desde el SPEC 10).
    const altoFila = (await filasHistorial(page).first().boundingBox())!.height;
    await scrollHistorial(page).evaluate((el, y) => { el.scrollTop = y; }, Math.round(116 * altoFila));
    await expect.poll(() => lista.some((u) => Number(u.searchParams.get('skip')) > 0)).toBe(true);
    await expect(filasHistorial(page).filter({ hasText: 'E2E-000120' })).toBeVisible();
    await page.waitForTimeout(600);
    expect((await animacionesDe(page, 'cc-fade-up', (a) => a.enFila)).length).toBe(antes);
  });

  for (const { ruta, titulo } of PANTALLAS) {
    test(`2 s después de cargar ${titulo}, sin interacción, no hay animaciones en curso dentro de .content`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await abrir(page, ruta);
      await listo(page, ruta);
      await page.waitForTimeout(2000);
      const activas = await page.evaluate(() => {
        const contenido = document.querySelector('.content');
        return document.getAnimations()
          .filter((a) => a.playState === 'running')
          // Las del encabezado son scroll-driven (cc-encabezado-*): su avance sale del scroll, no del tiempo, y
          // getAnimations() las informa siempre como "running".
          .filter((a) => a.timeline === document.timeline)
          .filter((a) => !((a as CSSAnimation).animationName ?? '').startsWith('cc-encabezado-'))
          .filter((a) => {
            const objetivo = (a.effect as KeyframeEffect | null)?.target;
            return !!objetivo && !!contenido?.contains(objetivo);
          })
          .map((a) => {
            const objetivo = (a.effect as KeyframeEffect).target as Element;
            const nombre = (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? a.constructor.name;
            return `${nombre} en ${objetivo.tagName.toLowerCase()}.${objetivo.getAttribute('class') ?? ''}`;
          });
      });
      expect(activas).toEqual([]);
    });
  }

  test('Roles: el popup entra con escala (Morph o 0,96 → 1) y el diálogo de confirmar() también', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'admin-role-list');
    await listo(page, 'admin-role-list');
    await page.waitForTimeout(600);

    // "Agregar rol".
    await muestrear(page, '.cc-rol-popup .dx-overlay-content');
    await page.locator('.cc-roles-agregar').click();
    await expect(popupRol(page)).toBeVisible();
    let muestras = await leerMuestras(page);
    let final = await popupRol(page).boundingBox();
    expect(final).not.toBeNull();
    expect(entraConEscala(muestras, final as { width: number; height: number }), JSON.stringify(muestras).slice(0, 400)).toBe(true);
    test.info().annotations.push({ type: 'popup (Agregar rol)', description: muestras.morph.length ? 'Morph' : 'pop' });
    await popupRol(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(popupRol(page)).toBeHidden();
    await page.waitForTimeout(400);

    // "Editar" desde la tarjeta.
    await muestrear(page, '.cc-rol-popup .dx-overlay-content');
    await tarjetaRol(page, 'Soporte').locator('.cc-rol-editar').click();
    await expect(popupRol(page)).toBeVisible();
    muestras = await leerMuestras(page);
    final = await popupRol(page).boundingBox();
    expect(entraConEscala(muestras, final as { width: number; height: number }), JSON.stringify(muestras).slice(0, 400)).toBe(true);
    test.info().annotations.push({ type: 'popup (Editar)', description: muestras.morph.length ? 'Morph' : 'pop' });
    // La segunda apertura también se ve: el fundido del cierre anterior no deja el contenido en opacity 0
    // (toBeVisible no mira la opacidad; Impeccable, SPEC 07, F1).
    expect(await popupRol(page).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    await popupRol(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(popupRol(page)).toBeHidden();
    await page.waitForTimeout(400);

    // confirmar() al borrar un rol sin usuarios: escala 0,96 → 1 (Popup.defaultOptions).
    await muestrear(page, '.dx-dialog .dx-overlay-content, .dx-overlay-content:has(.dx-dialog-message)');
    await tarjetaRol(page, 'Auditor').locator('.cc-rol-borrar .dx-button').click();
    await expect(dialogo(page)).toContainText('¿Borrar el rol Auditor?');
    muestras = await leerMuestras(page, 800);
    const escalas = muestras.escalas.map((m) => m.escala);
    expect(escalas.some((e) => e >= 0.95 && e < 0.995), JSON.stringify(escalas)).toBe(true);
    expect(Math.min(...escalas)).toBeGreaterThanOrEqual(0.95);
    expect(escalas[escalas.length - 1]).toBeCloseTo(1, 3);
    await dialogo(page).getByRole('button', { name: 'Cancelar', exact: true }).click();
  });

  for (const [caso, ruta, selector] of [
    ['KPI', 'liquidaciones/historial', '.cc-kpi[data-kpi="neto"]'],
    ['procesadora', 'liquidaciones/importar', '.cc-procesadora-card'],
    ['usuario', 'admin-users-list', '.cc-usuario-tarjeta[data-usuario-id]'],
    ['rol', 'admin-role-list', '.cc-rol-tarjeta[data-rol="Cliente"]'],
  ] as const) {
    test(`spotlight: --cc-spot-x cambia al mover el mouse sobre una tarjeta de ${caso}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await abrir(page, ruta, { almacenamiento: { 'cc-usuarios-vista': 'tarjetas' } });
      await listo(page, ruta);
      const tarjeta = page.locator(selector).first();
      await expect(tarjeta).toBeVisible();
      const caja = await tarjeta.boundingBox();
      if (!caja) {
        throw new Error('sin caja');
      }
      await page.mouse.move(caja.x + 10, caja.y + caja.height / 2);
      await page.mouse.move(caja.x + 14, caja.y + caja.height / 2);
      await expect.poll(() => spotX(tarjeta)).not.toBe('');
      const antes = await spotX(tarjeta);
      await page.mouse.move(caja.x + caja.width - 12, caja.y + caja.height / 2, { steps: 5 });
      await expect.poll(() => spotX(tarjeta)).not.toBe(antes);
    });
  }

  // SPEC 10, B5: el borde vivo quedó como firma del login; los primarios internos son marinos y sobrios.
  for (const [pantalla, ruta, selector] of [
    ['Historial', 'liquidaciones/historial', '.cc-encabezado-acciones dx-button.dx-button-default'],
    ['Usuarios', 'admin-users-list', '.cc-usuarios-agregar'],
    ['Roles', 'admin-role-list', '.cc-roles-agregar'],
  ] as const) {
    test(`el botón principal de ${pantalla} no lleva borde vivo, ni en reposo ni con hover`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await abrir(page, ruta);
      await listo(page, ruta);
      const principal = page.locator(selector);
      await expect(principal).toBeVisible();
      await expect(principal).not.toHaveClass(/cc-borde-vivo/);
      await principal.hover();
      await page.waitForTimeout(400);
      expect((await enCurso(principal)).filter((a) => a.nombre === 'cc-borde-vivo')).toEqual([]);
    });
  }
});

// ======================================================================================================
// Importar (I1)
// ======================================================================================================

test.describe('SPEC 07: Importar', () => {
  test('"Procesadora" → "Archivo": cc-paso-sale antes de cc-paso-entra; al volver, cc-paso-sale-atras y cc-paso-entra-atras (≤ 240 ms)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await abrir(page, 'liquidaciones/importar');
    await listo(page, 'liquidaciones/importar');
    await boton(page, 'Mercado Pago').click();
    await boton(page, 'Siguiente').click();
    await expect(pasoActual(page)).toContainText('Archivo');
    await expect.poll(async () => (await animacionesDe(page, 'cc-paso-entra', (a) => a.paso === 'archivo')).length).toBe(1);
    let registro = await leerRegistro(page);
    const sale = registro.animaciones.find((a) => a.nombre === 'cc-paso-sale' && a.paso === 'procesadora');
    const entra = registro.animaciones.find((a) => a.nombre === 'cc-paso-entra' && a.paso === 'archivo');
    expect(sale, 'el panel saliente ejecuta cc-paso-sale').toBeDefined();
    expect((sale as AnimacionRegistrada).t).toBeLessThan((entra as AnimacionRegistrada).t);
    expect((sale as AnimacionRegistrada).total).toBeGreaterThan(0);
    expect((sale as AnimacionRegistrada).total).toBeLessThanOrEqual(240);

    await boton(page, 'Anterior').click();
    await expect(pasoActual(page)).toContainText('Procesadora');
    await expect.poll(async () => (await animacionesDe(page, 'cc-paso-entra-atras', (a) => a.paso === 'procesadora')).length).toBe(1);
    registro = await leerRegistro(page);
    const saleAtras = registro.animaciones.find((a) => a.nombre === 'cc-paso-sale-atras' && a.paso === 'archivo');
    const entraAtras = registro.animaciones.find((a) => a.nombre === 'cc-paso-entra-atras' && a.paso === 'procesadora');
    expect(saleAtras, 'el panel saliente ejecuta cc-paso-sale-atras').toBeDefined();
    expect((saleAtras as AnimacionRegistrada).t).toBeLessThan((entraAtras as AnimacionRegistrada).t);
    expect((saleAtras as AnimacionRegistrada).total).toBeLessThanOrEqual(240);
  });

  test('después de leer el archivo se ve la ficha (nombre, tamaño y formato) y "Cambiar archivo" vuelve a la zona de arrastre', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar');
    await listo(page, 'liquidaciones/importar');
    await boton(page, 'Mercado Pago').click();
    await boton(page, 'Siguiente').click();
    await expect(pasoActual(page)).toContainText('Archivo');
    await expect(page.locator('.cc-dropzone')).toBeVisible();
    await page.locator('dx-file-uploader input[type=file]').setInputFiles(PDF_DE_PRUEBA);

    const ficha = page.locator('.cc-ficha-archivo.cc-lectura-ok');
    await expect(ficha).toBeVisible();
    await expect(ficha).toHaveAttribute('data-formato', 'Pdf');
    await expect(ficha.locator('p.cc-ficha-titulo')).toHaveText(`Archivo leído: ${PDF_DE_PRUEBA.name}`);
    await expect(ficha.locator('.cc-ficha-formato')).toHaveText('PDF');
    await expect(ficha.locator('.cc-ficha-icono-etiqueta')).toHaveText('PDF');
    await expect(ficha.locator('.cc-ficha-tamano')).toHaveText(/^\d+\s?kB$/);
    await expect(page.locator('.cc-dropzone')).toHaveCount(0);
    await expect(boton(page, 'Siguiente')).toBeEnabled();

    await ficha.locator('.cc-ficha-cambiar').click();
    await expect(page.locator('.cc-dropzone')).toBeVisible();
    await expect(page.locator('.cc-ficha-archivo')).toHaveCount(0);
    await expect(boton(page, 'Siguiente')).toBeDisabled();
  });

  test('"Confirmar y guardar" pasa por cargando y éxito antes de "Listo", que muestra cc-anillo cerrado (≤ 600 ms)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const respuesta = pausa();
    await abrir(page, 'liquidaciones/importar', {}, {}, {
      'POST /api/Liquidaciones': async (route) => {
        await respuesta.esperar;
        await fulfillJson(route, 200, ok({ id: LIQUIDACIONES[0].id }));
      },
    });
    await listo(page, 'liquidaciones/importar');
    await hastaRevision(page);
    const confirmar = page.locator('cc-boton-estado.cc-confirmar .cc-boton-estado-boton');
    await expect(confirmar).toHaveAttribute('data-estado', 'inicial');
    await confirmar.click();
    await expect(confirmar).toHaveAttribute('data-estado', 'cargando');
    await expect(confirmar.locator('cc-anillo')).toHaveAttribute('data-estado', 'girando');
    await expect(confirmar).toHaveAccessibleName(/Confirmar y guardar\s+Guardando…/);
    respuesta.soltar();

    await expect(pasoActual(page)).toContainText('Listo');
    const anillo = page.locator('.cc-exito-check cc-anillo.cc-exito-trazo');
    await expect(anillo).toHaveAttribute('data-estado', 'cerrado');
    await expect(page.getByRole('heading', { name: 'Liquidación guardada' })).toBeVisible();

    const registro = await leerRegistro(page);
    const botones = registro.estados.filter((e) => e.que === 'boton').map((e) => e.estado);
    expect(botones).toEqual(expect.arrayContaining(['cargando', 'exito']));
    const cargando = registro.estados.find((e) => e.que === 'boton' && e.estado === 'cargando');
    const exito = registro.estados.find((e) => e.que === 'boton' && e.estado === 'exito');
    const entraListo = registro.animaciones.find((a) => a.nombre === 'cc-paso-entra' && a.paso === 'listo');
    expect((cargando?.t ?? Infinity)).toBeLessThan(exito?.t ?? 0);
    expect((exito?.t ?? Infinity)).toBeLessThan(entraListo?.t ?? 0);
    // El cierre del anillo ("la cuenta que cierra") dura 600 ms o menos: arcos y tilde.
    await expect.poll(async () => (await animacionesDe(page, 'cc-anillo-tilde')).length).toBeGreaterThan(0);
    const cierre = (await leerRegistro(page)).animaciones.filter((a) => a.nombre === 'cc-anillo-cierre' || a.nombre === 'cc-anillo-tilde');
    expect(cierre.length).toBeGreaterThan(0);
    for (const a of cierre) {
      expect(a.total, `${a.nombre}: ${a.duracion} + ${a.demora}`).toBeLessThanOrEqual(600);
    }
  });
});

// ======================================================================================================
// Historial (H1)
// ======================================================================================================

test.describe('SPEC 07: Historial', () => {
  test('sin cc-historial-periodo: "Últimos 3 meses" con desde/hasta de la tabla; "Todo" se recuerda y no envía fechas', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    await abrir(page, 'liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    const periodo = filtro(page, 'periodo').locator('input.dx-texteditor-input');
    await expect(periodo).toHaveValue('Últimos 3 meses');
    const esperado = rangoEsperado('ultimos-3-meses');
    expect(lista[0].searchParams.get('desde')).toBe(esperado.desde);
    expect(lista[0].searchParams.get('hasta')).toBe(esperado.hasta);

    await elegir(page, filtro(page, 'periodo'), 'Todo');
    await expect.poll(() => lista.length).toBeGreaterThan(1);
    const despues = lista[lista.length - 1];
    expect(despues.searchParams.has('desde')).toBe(false);
    expect(despues.searchParams.has('hasta')).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('cc-historial-periodo'))).toBe('todo');

    lista.length = 0;
    await page.reload();
    await listo(page, 'liquidaciones/historial');
    await expect(periodo).toHaveValue('Todo');
    expect(lista.length).toBeGreaterThan(0);
    expect(lista[0].searchParams.has('desde')).toBe(false);
    expect(lista[0].searchParams.has('hasta')).toBe(false);
  });

  test('cc-historial-periodo sobrevive al logout', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    await abrir(page, 'liquidaciones/historial', {}, {}, {
      'POST /api/Users/login': (route) => fulfillJson(route, 200, ok(DEMO_ADMIN)),
    });
    await listo(page, 'liquidaciones/historial');
    await elegir(page, filtro(page, 'periodo'), 'Este año');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('cc-historial-periodo'))).toBe('este-anio');

    await page.locator('.layout-header .user-button').click();
    await page.locator('.user-info-list .dx-list-item').filter({ hasText: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/#\/auth\/login/);
    expect(await page.evaluate(() => localStorage.getItem('cc-historial-periodo'))).toBe('este-anio');

    const inputs = page.locator('.login-form .dx-texteditor-input');
    await inputs.nth(0).fill('demo.user');
    await inputs.nth(1).fill('Clave-123');
    await page.locator('.login-form .btn-sign-in').click();
    await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
    lista.length = 0;
    await page.goto('/#/liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    await expect(filtro(page, 'periodo').locator('input.dx-texteditor-input')).toHaveValue('Este año');
    expect(lista[0].searchParams.get('desde')).toBe(rangoEsperado('este-anio').desde);
  });

  test('las peticiones llevan take ≤ 200; con total de 50.000, desplazar la grilla pide páginas con skip > 0', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial', {}, { liquidaciones: { items: LIQUIDACIONES, total: 50_000, puedeBorrar: true } });
    await listo(page, 'liquidaciones/historial');
    await expect(filasHistorial(page).first()).toBeVisible();
    await scrollHistorial(page).evaluate((el) => { el.scrollTop = el.scrollHeight / 2; });
    await expect.poll(() => lista.some((u) => Number(u.searchParams.get('skip')) > 0)).toBe(true);
    await scrollHistorial(page).evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect.poll(() => lista.some((u) => Number(u.searchParams.get('skip')) > 40_000)).toBe(true);
    expect(lista.length).toBeGreaterThan(1);
    for (const url of lista) {
      const take = Number(url.searchParams.get('take'));
      expect(take, url.search).toBeGreaterThanOrEqual(1);
      expect(take, url.search).toBeLessThanOrEqual(200);
    }
  });

  test('ordenar por "Sin clasificar" envía orden=sinClasificar o -sinClasificar; buscar envía busqueda', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    await page.locator('.cc-historial .cc-grilla-zona .dx-header-row td').filter({ hasText: /^Sin clasificar$/ }).click();
    await expect.poll(() => lista.map((u) => u.searchParams.get('orden'))).toEqual(
      expect.arrayContaining([expect.stringMatching(/^-?sinClasificar$/)]),
    );
    await filtro(page, 'busqueda').locator('input.dx-texteditor-input').fill('MP-1');
    await expect.poll(() => lista.some((u) => u.searchParams.get('busqueda') === 'MP-1')).toBe(true);
  });

  test('los 4 KPIs muestran el resumen con ccContador; cambiar el período o la procesadora vuelve a pedir resumen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const resumenes = pedidos(page, 'GET', '/api/Liquidaciones/resumen');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    const esperados: Record<string, string> = { cantidad: '1.234', neto: '1.234.567,89', pendientes: '7' };
    for (const [nombre, valor] of Object.entries(esperados)) {
      await expect(valorKpi(page, nombre)).toHaveText(valor);
      await expect(lectorKpi(page, nombre)).toHaveText(valor);
    }
    for (const [procesadora, valor] of [['MercadoPago', '700.000,00'], ['Payway', '334.567,89'], ['Getnet', '200.000,00']]) {
      await expect(barra(page, procesadora).locator('.cc-kpi-barra-valor > span > span[aria-hidden="true"]')).toHaveText(valor);
      await expect(barra(page, procesadora).locator('.cc-kpi-barra-valor > span > .cc-sr-only')).toHaveText(valor);
    }
    // ccContador: el neto pasa por valores intermedios hasta el final.
    const pintados = (await leerRegistro(page)).kpis['neto'] ?? [];
    expect(pintados[pintados.length - 1]).toBe('1.234.567,89');
    expect(pintados.filter((v) => v && v !== '1.234.567,89').length).toBeGreaterThan(0);
    await expect(kpi(page, 'pendientes')).toHaveClass(/is-alerta/);

    const inicial = rangoEsperado('ultimos-3-meses');
    expect(resumenes[0].searchParams.get('desde')).toBe(inicial.desde);
    expect(resumenes[0].searchParams.get('hasta')).toBe(inicial.hasta);
    const anio = rangoEsperado('este-anio');
    await elegir(page, filtro(page, 'periodo'), 'Este año');
    await expect.poll(() => resumenes.some((u) => u.searchParams.get('desde') === anio.desde && !u.searchParams.has('procesadora'))).toBe(true);
    await elegir(page, filtro(page, 'procesadora'), 'Getnet');
    await expect.poll(() => resumenes.some((u) => u.searchParams.get('desde') === anio.desde && u.searchParams.get('procesadora') === 'Getnet'))
      .toBe(true);
  });

  test('clic en "Con conceptos sin clasificar" activa "Solo con pendientes"; clic en la barra de Payway filtra por Payway', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    const resumenes = pedidos(page, 'GET', '/api/Liquidaciones/resumen');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    const pendientes = kpi(page, 'pendientes');
    await expect(pendientes).toHaveAttribute('aria-pressed', 'false');
    await pendientes.click();
    await expect(pendientes).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('switch', { name: 'Solo con pendientes' })).toHaveClass(/dx-switch-on-value/);
    await expect.poll(() => lista.some((u) => u.searchParams.get('conPendientes') === 'true')).toBe(true);

    await barra(page, 'Payway').click();
    await expect(barra(page, 'Payway')).toHaveAttribute('aria-pressed', 'true');
    await expect(filtro(page, 'procesadora').locator('input.dx-texteditor-input')).toHaveValue('Payway');
    await expect.poll(() => lista.some((u) => u.searchParams.get('procesadora') === 'Payway')).toBe(true);
    await expect.poll(() => resumenes.some((u) => u.searchParams.get('procesadora') === 'Payway')).toBe(true);
  });

  test('con el panel abierto, otra liquidación entra con un fundido (≤ 240 ms) y los totales tienen el DOM de ccContador', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    await abrirFila(page, 'MP-2026-0001');
    await page.waitForTimeout(500);
    expect(await animacionesDe(page, 'cc-liq-panel-fundido', (a) => a.clases.includes('cc-liq-panel-contenido'))).toEqual([]);
    await abrirFila(page, 'PW-2026-0002');
    await expect.poll(async () => (await animacionesDe(page, 'cc-liq-panel-fundido', (a) => a.clases.includes('cc-liq-panel-contenido'))).length)
      .toBe(1);
    const [fundido] = await animacionesDe(page, 'cc-liq-panel-fundido', (a) => a.clases.includes('cc-liq-panel-contenido'));
    expect(fundido.total).toBeGreaterThan(0);
    expect(fundido.total).toBeLessThanOrEqual(240);

    const totales = panelLiquidacion(page).locator('.cc-total-valor');
    await expect(totales).toHaveCount(5);
    await expect(totales.locator('> span[aria-hidden="true"]')).toHaveText(TOTALES_PANEL);
    await expect(totales.locator('> .cc-sr-only')).toHaveText(TOTALES_PANEL);
  });

  test('como Admin, borrar desde el panel ejecuta cc-sale (≤ 240 ms) en la fila antes de recargar la lista', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const items = [...LIQUIDACIONES];
    const borrar = items[1];
    await abrir(page, `liquidaciones/historial?id=${borrar.id}`, {}, { liquidaciones: { items, puedeBorrar: true } }, {
      [`DELETE /api/Liquidaciones/${borrar.id}`]: async (route) => {
        items.splice(items.indexOf(borrar), 1);
        await fulfillJson(route, 200, ok(null));
      },
    });
    await listo(page, 'liquidaciones/historial');
    await expect(filasHistorial(page)).toHaveCount(3);
    await panelLiquidacion(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(dialogo(page)).toContainText(`¿Borrar la liquidación ${borrar.numeroLiquidacion}?`);
    await dialogo(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(filasHistorial(page)).toHaveCount(2);

    const registro = await leerRegistro(page);
    const sale = registro.animaciones.find((a) => a.nombre === 'cc-sale' && a.texto.includes(borrar.numeroLiquidacion));
    expect(sale, 'la fila borrada ejecuta cc-sale').toBeDefined();
    expect(sale?.tag).toBe('tr');
    expect(sale?.total).toBeGreaterThan(0);
    expect(sale?.total).toBeLessThanOrEqual(240);
    const borrado = registro.pedidos.find((p) => p.metodo === 'DELETE');
    const recarga = registro.pedidos.find((p) => p.metodo === 'GET' && /\/api\/Liquidaciones\?/.test(p.url) && p.t > (borrado?.t ?? Infinity));
    expect(recarga, 'recarga la lista después de borrar').toBeDefined();
    expect((sale?.t ?? Infinity)).toBeLessThan(recarga?.t ?? 0);
  });
});

// ======================================================================================================
// Plan de cuentas (P1)
// ======================================================================================================

test.describe('SPEC 07: Plan de cuentas', () => {
  test('4 grupos expandidos (Ventas, Ajustes, Gastos e Impuestos) con su chip de tipo y las 13 cuentas', async ({ page }) => {
    await abrir(page, 'liquidaciones/plan-cuentas', { usuario: DEMO_USER });
    await listo(page, 'liquidaciones/plan-cuentas');
    const grupos = page.locator('.cc-plan-cuentas .dx-group-row');
    await expect(grupos).toHaveCount(4);
    const chips = page.locator('.cc-plan-cuentas .cc-plan-grupo span.cc-chip-tipo');
    await expect(chips).toHaveText(['Ventas', 'Ajustes', 'Gastos', 'Impuestos']);
    expect(await chips.evaluateAll((lista) => lista.map((c) => c.getAttribute('data-tipo')))).toEqual(['venta', 'ajuste', 'gasto', 'impuesto']);
    await expect(page.locator('.cc-plan-cuentas .cc-plan-grupo-cantidad')).toHaveText(['1 cuenta', '1 cuenta', '3 cuentas', '8 cuentas']);
    // Expandidos: ningún grupo cerrado y las 13 cuentas a la vista (una fila de datos por cuenta).
    await expect(page.locator('.cc-plan-cuentas .dx-datagrid-group-closed')).toHaveCount(0);
    for (const grupo of await grupos.all()) {
      await expect(grupo).not.toHaveAttribute('aria-roledescription', /collapsed|contraída/i);
    }
    await expect(page.locator('.cc-plan-cuentas .dx-data-row')).toHaveCount(13);
  });

  test('como Cliente: banda role="note" de solo lectura y ninguna celda editable', async ({ page }) => {
    const puts: string[] = [];
    page.on('request', (r) => r.method() === 'PUT' && puts.push(r.url()));
    await abrir(page, 'liquidaciones/plan-cuentas', { usuario: DEMO_USER }, { puedeEditar: false });
    await listo(page, 'liquidaciones/plan-cuentas');
    const banda = page.locator('.cc-plan-lectura .cc-alerta[role="note"]');
    await expect(banda).toBeVisible();
    await expect(banda).toHaveText(/No tenés permiso para editar el plan de cuentas\./);
    await expect(banda.locator('.cc-alerta-icono')).toHaveAttribute('aria-hidden', 'true');
    const fila = page.locator('.cc-plan-cuentas .dx-data-row').filter({ hasText: 'Arancel / comisión' });
    await fila.locator('td.cc-col-editable').first().click();
    await fila.locator('td.cc-col-editable').last().dblclick();
    await expect(page.locator('.cc-plan-cuentas .dx-editor-cell')).toHaveCount(0);
    await expect(page.locator('.cc-plan-cuentas .dx-datagrid-rowsview input')).toHaveCount(0);
    expect(puts).toEqual([]);
  });

  test('como Admin: sin la banda, y la edición guarda con avisar() y el destello', async ({ page }) => {
    await abrir(page, 'liquidaciones/plan-cuentas', {}, { puedeEditar: true });
    await listo(page, 'liquidaciones/plan-cuentas');
    await expect(page.locator('.cc-plan-lectura')).toHaveCount(0);
    const fila = page.locator('.cc-plan-cuentas .dx-data-row').filter({ hasText: 'Arancel / comisión' });
    await fila.locator('td.cc-col-editable').last().click();
    const input = page.locator('.cc-plan-cuentas .dx-editor-cell input.dx-texteditor-input');
    await input.fill('Comisiones de procesadoras');
    const put = page.waitForRequest((r) => r.method() === 'PUT');
    await input.press('Enter');
    expect((await put).postDataJSON()).toEqual({ codigo: '', nombre: 'Comisiones de procesadoras' });
    await verificarAviso(page, 'Cuenta actualizada', 'exito');
    await expect.poll(async () => (await animacionesDe(page, 'cc-fila-guardada', (a) => a.texto.includes('Arancel'))).length).toBeGreaterThan(0);
  });
});

// ======================================================================================================
// Usuarios (U1, U2, U3)
// ======================================================================================================

test.describe('SPEC 07: Usuarios', () => {
  test('sin cc-usuarios-vista, a 1440×900 se ve la grilla', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await expect(page.locator('.cc-usuarios')).toHaveAttribute('data-vista', 'grilla');
    await expect(page.locator('.cc-usuarios-grilla')).toBeVisible();
    await expect(page.locator('.cc-vista-boton[data-vista="grilla"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('sin cc-usuarios-vista, a 390×844 se ven las tarjetas', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await expect(page.locator('.cc-usuarios')).toHaveAttribute('data-vista', 'tarjetas');
    await expect(page.locator('.cc-usuario-tarjeta[data-usuario-id]').first()).toBeVisible();
    await expect(page.locator('.cc-vista-boton[data-vista="tarjetas"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('elegir "Tarjetas" a 1440×900 se recuerda al recargar, con aria-pressed="true"', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await page.locator('.cc-vista-boton[data-vista="tarjetas"]').click();
    await expect(page.locator('.cc-usuarios')).toHaveAttribute('data-vista', 'tarjetas');
    expect(await page.evaluate(() => localStorage.getItem('cc-usuarios-vista'))).toBe('tarjetas');
    await page.reload();
    await listo(page, 'admin-users-list');
    await expect(page.locator('.cc-usuarios')).toHaveAttribute('data-vista', 'tarjetas');
    await expect(page.locator('.cc-usuario-tarjeta[data-usuario-id]').first()).toBeVisible();
    await expect(page.locator('.cc-vista-boton[data-vista="tarjetas"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.cc-vista-boton[data-vista="grilla"]')).toHaveAttribute('aria-pressed', 'false');
  });

  test('tarjetas: con total de 120, llegar al final pide la página siguiente (skip=48, take=48)', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Users');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'admin-users-list', { almacenamiento: { 'cc-usuarios-vista': 'tarjetas' } }, { totalUsuarios: 120 });
    await listo(page, 'admin-users-list');
    const tarjetas = page.locator('.cc-usuario-tarjeta[data-usuario-id]');
    await expect(tarjetas).toHaveCount(48);
    expect(lista[0].searchParams.get('skip')).toBe('0');
    expect(lista[0].searchParams.get('take')).toBe('48');
    expect(lista.some((u) => u.searchParams.get('skip') === '48')).toBe(false);
    await page.locator('.cc-usuarios-tarjetas-scroll').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect.poll(() => lista.some((u) => u.searchParams.get('skip') === '48' && u.searchParams.get('take') === '48')).toBe(true);
    await expect(tarjetas).toHaveCount(96);
  });

  test('grilla: la celda "Usuario" muestra las iniciales sin imageUrl y la columna "Roles" muestra chips', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    const yo = filaUsuario(page, 'Demo User');
    await expect(yo.locator('.cc-usuario-celda .cc-avatar-iniciales')).toHaveText('DU');
    await expect(yo.locator('.cc-usuario-celda img')).toHaveCount(0);
    await expect(yo.locator('.cc-usuario-celda-email')).toHaveText(DEMO_ADMIN.email);
    await expect(yo.locator('.cc-chip-rol[data-rol="Admin"]')).toHaveText('Administrador');
    const carla = filaUsuario(page, 'Carla Gómez');
    await expect(carla.locator('.cc-chip-rol')).toHaveText(['Administrador', 'Cliente']);
    await expect(filaUsuario(page, 'Bruno Díaz').locator('.cc-chip-rol-vacio')).toHaveText('Sin rol');
  });

  test('el filtro "Sin rol" envía rol=sin-rol', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Users');
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await elegir(page, page.locator('.cc-usuarios-rol'), 'Sin rol');
    await expect.poll(() => lista.some((u) => u.searchParams.get('rol') === 'sin-rol')).toBe(true);
    await expect(page.locator('.cc-usuarios-grilla .dx-data-row')).toHaveCount(1);
    await expect(filaUsuario(page, 'Bruno Díaz')).toBeVisible();
  });

  test('#/admin-users-list?rol=Admin abre con el filtro "Administrador" elegido', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Users');
    await abrir(page, 'admin-users-list?rol=Admin');
    await listo(page, 'admin-users-list');
    await expect(page.locator('.cc-usuarios-rol input.dx-texteditor-input')).toHaveValue('Administrador');
    expect(lista[0].searchParams.get('rol')).toBe('Admin');
    await expect(page.locator('.cc-usuarios-grilla .dx-data-row')).toHaveCount(2);
  });

  test('el panel de usuario no tiene los campos ni las acciones de la plantilla', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await filaUsuario(page, 'Ana Pérez').locator('td').first().click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'ver');
    const plantilla = /Empresa|Cargo|Asignado a|Llamar|Enviar fax|Detalles|Oportunidades/;
    await expect(panel).not.toContainText(plantilla);
    await panel.locator('.cc-usuario-editar').click();
    await expect(panel).toHaveAttribute('data-modo', 'editar');
    await expect(panel).not.toContainText(plantilla);
    for (const campo of ['userName', 'firstName', 'lastName', 'email', 'phoneNumber']) {
      await expect(panel.locator(`input[name="${campo}"]`)).toHaveCount(1);
    }
    await expect(panel.locator('input[name="userName"]')).toHaveAttribute('readonly', /.*/);
  });

  test('"Agregar usuario": modo alta, reglas que se tildan, "Generar", "Copiar" y "Crear usuario" con roles', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await abrir(page, 'admin-users-list', {}, {}, {
      'POST /api/Users/register': async (route) => {
        const body = route.request().postDataJSON();
        await fulfillJson(route, 200, ok({ ...body, id: '30000000-0000-4000-8000-000000000001', password: undefined }));
      },
    });
    await listo(page, 'admin-users-list');
    await page.locator('.cc-usuarios-agregar').click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await expect(panel.locator('#cc-usuario-panel-titulo')).toHaveText('Nuevo usuario');

    const reglas = panel.locator('.cc-clave-regla');
    const cumple = (id: string) => panel.locator(`.cc-clave-regla[data-regla="${id}"]`);
    await expect(reglas).toHaveCount(5);
    for (const id of ['largo', 'mayuscula', 'minuscula', 'numero', 'simbolo']) {
      await expect(cumple(id)).toHaveAttribute('data-cumple', 'false');
    }
    const clave = panel.locator('input[name="password"]');
    await clave.pressSequentially('a');
    await expect(cumple('minuscula')).toHaveAttribute('data-cumple', 'true');
    await expect(cumple('mayuscula')).toHaveAttribute('data-cumple', 'false');
    await clave.pressSequentially('B');
    await expect(cumple('mayuscula')).toHaveAttribute('data-cumple', 'true');
    await clave.pressSequentially('3');
    await expect(cumple('numero')).toHaveAttribute('data-cumple', 'true');
    await clave.pressSequentially('$');
    await expect(cumple('simbolo')).toHaveAttribute('data-cumple', 'true');
    await expect(cumple('largo')).toHaveAttribute('data-cumple', 'false');
    await clave.pressSequentially('xyzw');
    await expect(cumple('largo')).toHaveAttribute('data-cumple', 'true');

    await panel.locator('.cc-clave-generar').click();
    await expect.poll(async () => (await clave.inputValue()).length).toBe(16);
    const generada = await clave.inputValue();
    expect(generada).not.toBe('aB3$xyzw');
    for (const id of ['largo', 'mayuscula', 'minuscula', 'numero', 'simbolo']) {
      await expect(cumple(id)).toHaveAttribute('data-cumple', 'true');
    }
    await panel.locator('.cc-clave-copiar').click();
    await verificarAviso(page, 'Contraseña copiada.', 'exito');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(generada);

    await panel.locator('input[name="userName"]').fill('nuevo.usuario');
    await panel.locator('input[name="firstName"]').fill('Nuevo');
    await panel.locator('input[name="lastName"]').fill('Usuario');
    await panel.locator('input[name="email"]').fill('nuevo.usuario@example.com');
    // SPEC 09 (F3): sin Admin, el cliente es obligatorio.
    await panel.locator('.cc-usuario-cliente-campo .dx-texteditor-input').click();
    await page.locator('.dx-selectbox-popup-wrapper .dx-list-item').filter({ hasText: CLIENTE_DEMO.nombre }).click();
    const post = page.waitForRequest((r) => r.method() === 'POST' && r.url() === `${API}/api/Users/register`);
    await panel.getByRole('button', { name: 'Crear usuario', exact: true }).click();
    expect((await post).postDataJSON()).toEqual({
      userName: 'nuevo.usuario',
      email: 'nuevo.usuario@example.com',
      password: generada,
      firstName: 'Nuevo',
      lastName: 'Usuario',
      phoneNumber: '',
      imageUrl: null,
      roles: ['Cliente'],
      clienteId: CLIENTE_DEMO.id,
    });
    await verificarAviso(page, 'Usuario creado.', 'exito');
  });

  test('un 409 en el alta se muestra en el panel con role="alert"', async ({ page }) => {
    await abrir(page, 'admin-users-list', {}, {}, {
      'POST /api/Users/register': (route) => fulfillJson(route, 409, fail('Ya existe un usuario con ese nombre de usuario o email.')),
    });
    await listo(page, 'admin-users-list');
    await page.locator('.cc-usuarios-agregar').click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await panel.locator('input[name="userName"]').fill('ana.perez');
    await panel.locator('input[name="firstName"]').fill('Ana');
    await panel.locator('input[name="lastName"]').fill('Pérez');
    await panel.locator('input[name="email"]').fill('ana.perez@example.com');
    await panel.locator('.cc-usuario-cliente-campo .dx-texteditor-input').click();
    await page.locator('.dx-selectbox-popup-wrapper .dx-list-item').filter({ hasText: CLIENTE_DEMO.nombre }).click();
    await panel.locator('.cc-clave-generar').click();
    await panel.getByRole('button', { name: 'Crear usuario', exact: true }).click();
    const alerta = panel.locator('.cc-alerta[role="alert"]');
    await expect(alerta).toHaveText('Ya existe un usuario con ese nombre de usuario o email.');
    await expect(panel).toHaveAttribute('data-modo', 'alta');
  });

  test('sobre el usuario de la sesión, "Borrar usuario" está deshabilitado con su explicación y el chip Admin no se quita', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await filaUsuario(page, 'Demo User').locator('td').first().click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'ver');
    const borrar = panel.locator('.cc-usuario-borrar-boton .dx-button');
    await expect(borrar).toHaveAttribute('aria-disabled', 'true');
    await expect(borrar).toHaveAttribute('aria-describedby', 'cc-usuario-borrar-nota');
    await expect(panel.locator('#cc-usuario-borrar-nota')).toHaveText('No podés borrar tu propio usuario.');

    await panel.locator('.cc-usuario-editar').click();
    await expect(panel).toHaveAttribute('data-modo', 'editar');
    await expect(panel.locator('#cc-usuario-admin-nota')).toHaveText('No podés quitarte el rol de administrador.');
    const fijo = panel.locator('.dx-tag .cc-tag-fijo');
    await expect(fijo).toHaveText('Administrador');
    await expect(fijo.locator('.dx-tag-remove-button')).toHaveCount(0);
    // Ni con Retroceso.
    const tagBox = panel.locator('.cc-usuario-roles .dx-tagbox');
    await tagBox.locator('input.dx-texteditor-input').focus();
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await expect(panel.locator('.dx-tag .cc-tag-fijo')).toHaveText('Administrador');
  });

  test('borrar otro usuario: confirmación, DELETE, cc-sale en su fila y "Usuario borrado."', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const lista = usuariosDemo();
    await abrir(page, 'admin-users-list', {}, { usuarios: lista }, usuariosApi(lista));
    await listo(page, 'admin-users-list');
    await filaUsuario(page, 'Ana Pérez').locator('td').first().click();
    const panel = panelUsuario(page);
    await panel.locator('.cc-usuario-borrar-boton .dx-button').click();
    await expect(dialogo(page)).toContainText('¿Borrar a Ana Pérez?');
    const borrado = page.waitForRequest((r) => r.method() === 'DELETE');
    await dialogo(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    expect((await borrado).url()).toBe(`${API}/api/Users/${ANA.id}`);
    await verificarAviso(page, 'Usuario borrado.', 'exito');
    await expect(filaUsuario(page, 'Ana Pérez')).toHaveCount(0);
    const sale = await animacionesDe(page, 'cc-sale', (a) => a.texto.includes('Ana Pérez'));
    expect(sale.length, 'la fila borrada ejecuta cc-sale').toBeGreaterThan(0);
    for (const a of sale) {
      expect(a.total).toBeGreaterThan(0);
      expect(a.total).toBeLessThanOrEqual(240);
    }
  });

  test('Usuarios y Roles no tienen botones de export', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    const exportar = page.locator('.content').getByRole('button', { name: /export|exportar|xlsx|pdf/i });
    await expect(exportar).toHaveCount(0);
    await expect(page.locator('.dx-datagrid-export-button')).toHaveCount(0);
    await page.goto('/#/admin-role-list');
    await listo(page, 'admin-role-list');
    await expect(exportar).toHaveCount(0);
    await expect(page.locator('.dx-datagrid-export-button')).toHaveCount(0);
  });
});

// ======================================================================================================
// Roles (R1)
// ======================================================================================================

test.describe('SPEC 07: Roles', () => {
  test('una tarjeta por rol con nombre, descripción, cantidad, hasta 5 avatares y "+N"; Admin y Cliente "Del sistema"', async ({ page }) => {
    await abrir(page, 'admin-role-list');
    await listo(page, 'admin-role-list');
    await expect(page.locator('article.cc-rol-tarjeta')).toHaveCount(ROLES_MOCK.length);
    for (const rol of ROLES_MOCK) {
      const tarjeta = tarjetaRol(page, rol.name);
      await expect(tarjeta.locator('.cc-rol-tarjeta-nombre')).toHaveText(rol.name);
      await expect(tarjeta.locator('.cc-rol-tarjeta-descripcion')).toHaveText(rol.description);
      await expect(tarjeta.locator('.cc-insignia-sistema')).toHaveCount(rol.delSistema ? 1 : 0);
    }
    await expect(tarjetaRol(page, 'Admin').locator('.cc-insignia-sistema')).toHaveText('Del sistema');
    await expect(tarjetaRol(page, 'Admin').locator('.cc-rol-tarjeta-cantidad')).toHaveText('1 usuario');
    await expect(tarjetaRol(page, 'Cliente').locator('.cc-rol-tarjeta-cantidad')).toHaveText('8 usuarios');
    await expect(tarjetaRol(page, 'Auditor').locator('.cc-rol-tarjeta-cantidad')).toHaveText('Sin usuarios');
    await expect(tarjetaRol(page, 'Soporte').locator('.cc-rol-tarjeta-cantidad')).toHaveText('2 usuarios');
    // Cliente: 8 usuarios, 5 avatares y "+3".
    await expect(tarjetaRol(page, 'Cliente').locator('.cc-avatar-apilado:not(.cc-avatar-mas)')).toHaveCount(5);
    await expect(tarjetaRol(page, 'Cliente').locator('.cc-avatar-mas')).toHaveText('+3');
    await expect(tarjetaRol(page, 'Soporte').locator('.cc-avatar-apilado:not(.cc-avatar-mas)')).toHaveCount(2);
    await expect(tarjetaRol(page, 'Soporte').locator('.cc-avatar-mas')).toHaveCount(0);
    await expect(tarjetaRol(page, 'Auditor').locator('.cc-avatar-apilado')).toHaveCount(0);
  });

  test('"Ver usuarios" lleva a #/admin-users-list?rol=<nombre>', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Users');
    await abrir(page, 'admin-role-list');
    await listo(page, 'admin-role-list');
    await tarjetaRol(page, 'Soporte').locator('a.cc-rol-ver').click();
    await expect(page).toHaveURL(/#\/admin-users-list\?rol=Soporte$/);
    await expect(page.locator('.cc-usuarios-rol input.dx-texteditor-input')).toHaveValue('Soporte');
    await expect.poll(() => lista.some((u) => u.searchParams.get('rol') === 'Soporte')).toBe(true);
  });

  test('"Borrar" deshabilitado en Admin, Cliente y roles con usuarios; en uno sin usuarios: confirmación, DELETE, cc-sale y "Rol borrado."', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const roles = rolesDemo();
    await abrir(page, 'admin-role-list', {}, { roles }, rolesApi(roles));
    await listo(page, 'admin-role-list');
    for (const [nombre, motivo] of [
      ['Admin', 'Es un rol del sistema: no se puede borrar.'],
      ['Cliente', 'Es un rol del sistema: no se puede borrar.'],
      ['Soporte', 'Para borrarlo, quitáselo antes a sus usuarios.'],
    ]) {
      const tarjeta = tarjetaRol(page, nombre);
      const borrar = tarjeta.locator('.cc-rol-borrar .dx-button');
      await expect(borrar).toHaveAttribute('aria-disabled', 'true');
      const id = await tarjeta.getAttribute('data-rol-id');
      await expect(borrar).toHaveAttribute('aria-describedby', `cc-rol-nota-${id}`);
      await expect(tarjeta.locator('.cc-rol-nota')).toHaveText(motivo);
    }
    const auditor = tarjetaRol(page, 'Auditor');
    await expect(auditor.locator('.cc-rol-borrar .dx-button')).not.toHaveAttribute('aria-disabled', 'true');
    await auditor.locator('.cc-rol-borrar .dx-button').click();
    await expect(dialogo(page)).toContainText('¿Borrar el rol Auditor?');
    const borrado = page.waitForRequest((r) => r.method() === 'DELETE');
    await dialogo(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    expect((await borrado).url()).toBe(`${API}/api/Roles/${rolDemo('Auditor').id}`);
    await verificarAviso(page, 'Rol borrado.', 'exito');
    await expect(tarjetaRol(page, 'Auditor')).toHaveCount(0);
    const sale = await animacionesDe(page, 'cc-sale', (a) => a.clases.includes('cc-rol-tarjeta') && a.texto.includes('Auditor'));
    expect(sale.length, 'la tarjeta borrada ejecuta cc-sale').toBe(1);
    expect(sale[0].total).toBeGreaterThan(0);
    expect(sale[0].total).toBeLessThanOrEqual(240);
  });

  test('"Editar" en Admin abre rol-popup con el nombre de solo lectura; "Agregar rol" lo abre vacío; un 409 va en línea', async ({ page }) => {
    await abrir(page, 'admin-role-list', {}, {}, {
      'POST /api/Roles': (route) => fulfillJson(route, 409, fail('Ya existe un rol con ese nombre.')),
    });
    await listo(page, 'admin-role-list');
    await tarjetaRol(page, 'Admin').locator('.cc-rol-editar').click();
    const popup = popupRol(page);
    await expect(popup).toBeVisible();
    await expect(popup.locator('.dx-popup-title')).toContainText('Editar rol');
    await expect(popup.locator('.cc-rol-form')).toHaveAttribute('data-rol', 'Admin');
    const nombre = popup.locator('input[name="name"]');
    await expect(nombre).toHaveValue('Admin');
    await expect(nombre).toHaveAttribute('readonly', /.*/);
    await expect(popup.locator('#cc-rol-sistema-nota')).toBeVisible();
    await expect(popup.locator('textarea')).not.toHaveAttribute('readonly', /.*/);
    await popup.getByRole('button', { name: 'Cancelar' }).click();
    await expect(popup).toBeHidden();

    await page.locator('.cc-roles-agregar').click();
    await expect(popup).toBeVisible();
    await expect(popup.locator('.dx-popup-title')).toContainText('Nuevo rol');
    await expect(nombre).toHaveValue('');
    await expect(nombre).not.toHaveAttribute('readonly', /.*/);
    await expect(popup.locator('textarea')).toHaveValue('');
    await nombre.fill('Soporte');
    await popup.getByRole('button', { name: 'Crear rol', exact: true }).click();
    await expect(popup.locator('.cc-alerta[role="alert"]')).toHaveText('Ya existe un rol con ese nombre.');
    await expect(popup).toBeVisible();
  });
});

// ======================================================================================================
// Por rol
// ======================================================================================================

test.describe('SPEC 07: por rol', () => {
  test('como Cliente, las 3 pantallas de Liquidaciones funcionan y Administración vuelve a Importar con avisar()', async ({ page }) => {
    const usuarios = pedidos(page, 'GET', '/api/Users');
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_USER }, { liquidaciones: { items: LIQUIDACIONES, puedeBorrar: false } });
    await listo(page, 'liquidaciones/importar');
    await boton(page, 'Mercado Pago').click();
    await expect(boton(page, 'Siguiente')).toBeEnabled();

    await page.goto('/#/liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    await expect(filasHistorial(page)).toHaveCount(3);
    await expect(valorKpi(page, 'cantidad')).toHaveText('1.234');
    await abrirFila(page, 'MP-2026-0001');
    await expect(panelLiquidacion(page).getByRole('button', { name: 'Descargar Excel', exact: true })).toBeVisible();
    await expect(panelLiquidacion(page).getByRole('button', { name: 'Borrar', exact: true })).toHaveCount(0);

    await page.goto('/#/liquidaciones/plan-cuentas');
    await listo(page, 'liquidaciones/plan-cuentas');
    await expect(page.locator('.cc-plan-lectura .cc-alerta[role="note"]')).toBeVisible();

    for (const ruta of ['admin-users-list', 'admin-role-list']) {
      await page.goto(`/#/${ruta}`);
      await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
      await verificarAviso(page, 'No tenés permiso para ver esa pantalla.', 'aviso');
    }
    expect(usuarios.map((u) => u.pathname)).not.toContain('/api/Users');
  });

  test('como Admin, las 5 pantallas cargan sin errores en la consola', async ({ page }) => {
    const errores: string[] = [];
    page.on('console', (mensaje) => {
      if (mensaje.type() === 'error') {
        errores.push(mensaje.text());
      }
    });
    page.on('pageerror', (error) => errores.push(error.message));
    await abrir(page, 'liquidaciones/importar');
    for (const { ruta } of PANTALLAS) {
      await page.goto(`/#/${ruta}`);
      await listo(page, ruta);
      await page.waitForTimeout(500);
    }
    expect(errores).toEqual([]);
  });
});

// ======================================================================================================
// Movimiento reducido (C10)
// ======================================================================================================

test.describe('SPEC 07: movimiento reducido', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('Importar: salida del paso, ficha, cascada de la cabecera y anillo sin duración; spotlight quieto', async ({ page }) => {
    const respuesta = pausa();
    await abrir(page, 'liquidaciones/importar', {}, {}, {
      'POST /api/Liquidaciones': async (route) => {
        await respuesta.esperar;
        await fulfillJson(route, 200, ok({ id: LIQUIDACIONES[0].id }));
      },
    });
    await listo(page, 'liquidaciones/importar');
    const tarjeta = page.locator('.cc-procesadora-card').first();
    await recorrer(page, tarjeta);
    await page.waitForTimeout(100);
    expect(await spotX(tarjeta)).toBe('');

    await hastaRevision(page);
    await page.locator('cc-boton-estado.cc-confirmar .cc-boton-estado-boton').click();
    const arcos = page.locator('cc-boton-estado.cc-confirmar cc-anillo .cc-anillo-arco');
    await expect(arcos).toHaveCount(2);
    expect(await arcos.evaluateAll((lista) => lista.map((a) => getComputedStyle(a).animationName))).toEqual(['none', 'none']);
    respuesta.soltar();
    await expect(pasoActual(page)).toContainText('Listo');
    await expect(page.locator('.cc-exito-check cc-anillo')).toHaveAttribute('data-estado', 'cerrado');
    await page.waitForTimeout(300);

    await verificarReducido(page, ['cc-paso-sale']);
    const anillo = (await leerRegistro(page)).animaciones.map((a) => a.nombre);
    expect(anillo).toEqual(expect.arrayContaining(['cc-anillo-cierre', 'cc-anillo-tilde']));
  });

  test('Historial: skeleton, cascada, fundido del panel y cc-sale sin duración; contadores con el valor final; spotlight quieto', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const items = [...LIQUIDACIONES];
    await abrir(page, 'liquidaciones/historial', {}, { liquidaciones: { items, puedeBorrar: true } }, {
      'GET /api/Liquidaciones': async (route) => {
        await new Promise((resolver) => setTimeout(resolver, 300));
        await mockLiquidaciones({ items, puedeBorrar: true })(route);
      },
      [`DELETE /api/Liquidaciones/${items[1].id}`]: async (route) => {
        items.splice(1, 1);
        await fulfillJson(route, 200, ok(null));
      },
    });
    await listo(page, 'liquidaciones/historial');
    await expect(filasHistorial(page)).toHaveCount(3);
    await expect(valorKpi(page, 'neto')).toHaveText('1.234.567,89');
    expect((await leerRegistro(page)).kpis['neto'].filter(Boolean)).toEqual(['1.234.567,89']);
    expect((await leerRegistro(page)).kpis['cantidad'].filter(Boolean)).toEqual(['1.234']);

    const tarjeta = kpi(page, 'neto');
    await recorrer(page, tarjeta);
    await page.waitForTimeout(100);
    expect(await spotX(tarjeta)).toBe('');

    await abrirFila(page, 'MP-2026-0001');
    await abrirFila(page, 'PW-2026-0002');
    await expect(panelLiquidacion(page).locator('.cc-total-valor > span[aria-hidden="true"]')).toHaveText(TOTALES_PANEL);
    await panelLiquidacion(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    await dialogo(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(filasHistorial(page)).toHaveCount(2);

    await verificarReducido(page, ['cc-skeleton-sale', 'cc-cascada', 'cc-liq-panel-fundido', 'cc-sale']);
  });

  test('Plan de cuentas: el skeleton sale sin duración', async ({ page }) => {
    await abrir(page, 'liquidaciones/plan-cuentas', {}, { puedeEditar: true }, {
      'GET /api/PlanCuentas': async (route) => {
        await new Promise((resolver) => setTimeout(resolver, 300));
        await fulfillJson(route, 200, ok({ puedeEditar: true, cuentas: PLAN_CUENTAS }));
      },
    });
    await listo(page, 'liquidaciones/plan-cuentas');
    await verificarReducido(page, ['cc-skeleton-sale']);
  });

  test('Usuarios: skeleton, cascada, panel, confirmar() y cc-sale sin animación; spotlight quieto', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const lista = usuariosDemo();
    await abrir(page, 'admin-users-list', {}, { usuarios: lista }, usuariosApi(lista));
    await listo(page, 'admin-users-list');
    await filaUsuario(page, 'Ana Pérez').locator('td').first().click();
    const panel = panelUsuario(page);
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((el) => getComputedStyle(el).transitionDuration.split(',').every((d) => d.trim() === '0s'))).toBe(true);
    await muestrear(page, '.dx-dialog .dx-overlay-content, .dx-overlay-content:has(.dx-dialog-message)', 600);
    await panel.locator('.cc-usuario-borrar-boton .dx-button').click();
    await expect(dialogo(page)).toContainText('¿Borrar a Ana Pérez?');
    const muestras = await leerMuestras(page, 600);
    expect(muestras.escalas.length).toBeGreaterThan(0);
    expect(Math.min(...muestras.escalas.map((m) => m.escala))).toBeGreaterThanOrEqual(0.999);
    await dialogo(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(filaUsuario(page, 'Ana Pérez')).toHaveCount(0);

    await page.locator('.cc-vista-boton[data-vista="tarjetas"]').click();
    const tarjeta = page.locator('.cc-usuario-tarjeta[data-usuario-id]').first();
    await expect(tarjeta).toBeVisible();
    await recorrer(page, tarjeta);
    await page.waitForTimeout(100);
    expect(await spotX(tarjeta)).toBe('');

    await verificarReducido(page, ['cc-skeleton-sale', 'cc-cascada', 'cc-sale']);
  });

  test('Roles: cascada, popup, confirmar() y cc-sale sin animación; spotlight quieto', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const roles = rolesDemo();
    await abrir(page, 'admin-role-list', {}, { roles }, rolesApi(roles));
    await listo(page, 'admin-role-list');
    const tarjeta = tarjetaRol(page, 'Cliente');
    await recorrer(page, tarjeta);
    await page.waitForTimeout(100);
    expect(await spotX(tarjeta)).toBe('');

    await muestrear(page, '.cc-rol-popup .dx-overlay-content', 600);
    await page.locator('.cc-roles-agregar').click();
    await expect(popupRol(page)).toBeVisible();
    let muestras = await leerMuestras(page, 600);
    expect(muestras.morph).toEqual([]);
    expect(Math.min(...muestras.escalas.map((m) => m.escala))).toBeGreaterThanOrEqual(0.999);
    await popupRol(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(popupRol(page)).toBeHidden();

    await muestrear(page, '.dx-dialog .dx-overlay-content, .dx-overlay-content:has(.dx-dialog-message)', 600);
    await tarjetaRol(page, 'Auditor').locator('.cc-rol-borrar .dx-button').click();
    await expect(dialogo(page)).toContainText('¿Borrar el rol Auditor?');
    muestras = await leerMuestras(page, 600);
    expect(muestras.escalas.length).toBeGreaterThan(0);
    expect(Math.min(...muestras.escalas.map((m) => m.escala))).toBeGreaterThanOrEqual(0.999);
    await dialogo(page).getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(tarjetaRol(page, 'Auditor')).toHaveCount(0);

    await verificarReducido(page, ['cc-cascada', 'cc-sale']);
  });
});

// ======================================================================================================
// Accesibilidad
// ======================================================================================================

test.describe('SPEC 07: accesibilidad', () => {
  for (const tema of ['light', 'dark'] as const) {
    test(`contraste ≥ 4,5:1 en títulos, descripciones, KPIs, chips, estados y avisos (${tema})`, async ({ page, context }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const medidas: Record<string, number> = {};
      const medir = async (clave: string, locator: Locator, fondoDe?: string) => {
        await expect(locator.first()).toBeVisible();
        medidas[clave] = await contraste(locator.first(), fondoDe);
      };

      // Historial: título, descripción y KPIs (con pendientes en ámbar).
      await abrir(page, 'liquidaciones/historial', { tema }, { puedeEditar: true });
      await listo(page, 'liquidaciones/historial');
      await page.waitForTimeout(800);
      await medir('título', page.locator('h1.cc-encabezado-titulo'));
      await medir('descripción', page.locator('.cc-encabezado-descripcion'));
      for (const nombre of ['cantidad', 'neto', 'pendientes']) {
        await medir(`KPI ${nombre} etiqueta`, kpi(page, nombre).locator('.cc-kpi-etiqueta'));
        await medir(`KPI ${nombre} valor`, kpi(page, nombre).locator('.cc-kpi-valor'));
      }
      // El neto no tiene pie (lleva la mini curva).
      for (const nombre of ['cantidad', 'pendientes']) {
        await medir(`KPI ${nombre} pie`, kpi(page, nombre).locator('.cc-kpi-pie'));
      }
      await medir('KPI procesadoras etiqueta', kpi(page, 'procesadoras').locator('.cc-kpi-etiqueta'));
      for (const procesadora of ['MercadoPago', 'Payway', 'Getnet']) {
        await medir(`barra ${procesadora} nombre`, barra(page, procesadora).locator('.cc-kpi-barra-nombre'));
        await medir(`barra ${procesadora} valor`, barra(page, procesadora).locator('.cc-kpi-barra-valor'));
      }

      // Plan de cuentas: chips de tipo y aviso de éxito.
      await page.goto('/#/liquidaciones/plan-cuentas');
      await listo(page, 'liquidaciones/plan-cuentas');
      await page.waitForTimeout(500);
      for (const tipo of ['venta', 'ajuste', 'gasto', 'impuesto']) {
        await medir(`chip ${tipo}`, page.locator(`.cc-chip-tipo[data-tipo="${tipo}"]`));
      }
      const fila = page.locator('.cc-plan-cuentas .dx-data-row').filter({ hasText: 'Arancel / comisión' });
      await fila.locator('td.cc-col-editable').first().click();
      const input = page.locator('.cc-plan-cuentas .dx-editor-cell input.dx-texteditor-input');
      await input.fill('5.1.01');
      await input.press('Enter');
      await expect(page.locator('.cc-aviso-exito .dx-toast-message')).toBeVisible();
      await page.waitForTimeout(400);
      await medir('aviso éxito', page.locator('.cc-aviso-exito .dx-toast-message'), '.dx-toast-content');

      // Usuarios: chips de rol.
      await page.goto('/#/admin-users-list');
      await listo(page, 'admin-users-list');
      await page.waitForTimeout(500);
      await medir('chip Admin', page.locator('.cc-usuarios-grilla .cc-chip-rol[data-rol="Admin"]'));
      await medir('chip Cliente', page.locator('.cc-usuarios-grilla .cc-chip-rol[data-rol="Cliente"]'));
      await medir('chip sin rol', page.locator('.cc-usuarios-grilla .cc-chip-rol-vacio'));
      await medir('título Usuarios', page.locator('h1.cc-encabezado-titulo'));

      // Roles: título, descripción e insignia.
      await page.goto('/#/admin-role-list');
      await listo(page, 'admin-role-list');
      await page.waitForTimeout(500);
      await medir('título Roles', page.locator('h1.cc-encabezado-titulo'));
      await medir('descripción Roles', page.locator('.cc-encabezado-descripcion'));

      // Estados: vacío y error.
      const vacia = await context.newPage();
      await abrir(vacia, 'liquidaciones/historial', { tema }, { liquidaciones: { items: [], total: 0 } });
      await expect(vacia.locator('.cc-estado[data-tipo="vacio"]')).toBeVisible();
      await vacia.waitForTimeout(600);
      medidas['estado vacío título'] = await contraste(vacia.locator('.cc-estado-titulo'));
      medidas['estado vacío texto'] = await contraste(vacia.locator('.cc-estado-texto'));
      await vacia.close();
      const conError = await context.newPage();
      await abrir(conError, 'liquidaciones/historial', { tema }, {}, {
        'GET /api/Liquidaciones': (route) => fulfillJson(route, 500, fail('Error interno del servidor.')),
      });
      await expect(conError.locator('.cc-estado[data-tipo="error"]')).toBeVisible();
      await conError.waitForTimeout(600);
      medidas['estado error título'] = await contraste(conError.locator('.cc-estado-titulo'));
      medidas['estado error texto'] = await contraste(conError.locator('.cc-estado-texto'));
      await conError.close();

      // Aviso de tipo "aviso" (Cliente que abre Administración).
      const cliente = await context.newPage();
      await abrir(cliente, 'admin-users-list', { tema, usuario: DEMO_USER });
      await expect(cliente.locator('.cc-aviso-aviso .dx-toast-message')).toBeVisible();
      await cliente.waitForTimeout(400);
      medidas['aviso'] = await contraste(cliente.locator('.cc-aviso-aviso .dx-toast-message'), '.dx-toast-content');
      await cliente.close();

      const bajos = Object.entries(medidas).filter(([, valor]) => valor < 4.5).map(([clave, valor]) => `${clave}: ${valor.toFixed(2)}`);
      expect(bajos).toEqual([]);
    });
  }

  test('teclado en Historial: se alcanzan y activan los filtros', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Liquidaciones');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    await page.locator('.cc-encabezado-acciones dx-button.dx-button-default').focus();
    const vistos: string[] = [];
    for (let k = 0; k < 10; k += 1) {
      await page.keyboard.press('Tab');
      vistos.push(await page.evaluate(() => {
        const activo = document.activeElement;
        return activo?.closest('[data-filtro]')?.getAttribute('data-filtro')
          ?? (activo?.closest('.cc-historial-columnas') ? 'columnas' : activo?.className ?? '');
      }));
    }
    expect(vistos).toEqual(expect.arrayContaining(['periodo', 'procesadora', 'pendientes', 'busqueda', 'columnas']));

    // Período: Alt+↓ abre la lista, ↓ elige "Este año" y Enter lo aplica.
    await elegirConTeclado(page, filtro(page, 'periodo'));
    await expect(filtro(page, 'periodo').locator('input.dx-texteditor-input')).toHaveValue('Este año');
    await expect.poll(() => lista.some((u) => u.searchParams.get('desde') === rangoEsperado('este-anio').desde)).toBe(true);

    // Procesadora: "Todas" → "Mercado Pago".
    await elegirConTeclado(page, filtro(page, 'procesadora'));
    await expect(filtro(page, 'procesadora').locator('input.dx-texteditor-input')).toHaveValue('Mercado Pago');
    await expect.poll(() => lista.some((u) => u.searchParams.get('procesadora') === 'MercadoPago')).toBe(true);

    // "Solo con pendientes" con la barra espaciadora.
    await page.getByRole('switch', { name: 'Solo con pendientes' }).focus();
    await page.keyboard.press('Space');
    await expect.poll(() => lista.some((u) => u.searchParams.get('conPendientes') === 'true')).toBe(true);

    // Búsqueda.
    await filtro(page, 'busqueda').locator('input.dx-texteditor-input').focus();
    await page.keyboard.type('PW-2');
    await expect.poll(() => lista.some((u) => u.searchParams.get('busqueda') === 'PW-2')).toBe(true);

    // Columnas: Enter abre el selector.
    await page.locator('.cc-historial-columnas').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.dx-datagrid-column-chooser .dx-overlay-content, .dx-datagrid-column-chooser.dx-popup-wrapper .dx-overlay-content').first()).toBeVisible();
  });

  test('teclado en Usuarios: filtros, selector de vista y tarjeta (Enter abre el panel; al cerrar vuelve el foco)', async ({ page }) => {
    const lista = pedidos(page, 'GET', '/api/Users');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await page.locator('.cc-usuarios-agregar').focus();
    const vistos: string[] = [];
    for (let k = 0; k < 6; k += 1) {
      await page.keyboard.press('Tab');
      vistos.push(await page.evaluate(() => {
        const activo = document.activeElement;
        if (activo?.closest('.cc-usuarios-busqueda')) return 'busqueda';
        if (activo?.closest('.cc-usuarios-rol')) return 'rol';
        const vista = activo?.closest('.cc-vista-boton');
        return vista ? `vista-${vista.getAttribute('data-vista')}` : activo?.className ?? '';
      }));
    }
    expect(vistos).toEqual(expect.arrayContaining(['busqueda', 'rol', 'vista-grilla', 'vista-tarjetas']));

    await page.locator('.cc-usuarios-busqueda input.dx-texteditor-input').focus();
    await page.keyboard.type('ana');
    await expect.poll(() => lista.some((u) => u.searchParams.get('busqueda') === 'ana')).toBe(true);
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await expect.poll(() => lista[lista.length - 1].searchParams.has('busqueda')).toBe(false);

    await elegirConTeclado(page, page.locator('.cc-usuarios-rol'));
    await expect(page.locator('.cc-usuarios-rol input.dx-texteditor-input')).toHaveValue('Administrador');
    await expect.poll(() => lista.some((u) => u.searchParams.get('rol') === 'Admin')).toBe(true);

    await page.locator('.cc-vista-boton[data-vista="tarjetas"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.cc-usuarios')).toHaveAttribute('data-vista', 'tarjetas');
    await expect(page.locator('.cc-vista-boton[data-vista="tarjetas"]')).toHaveAttribute('aria-pressed', 'true');

    const tarjeta = page.locator('.cc-usuario-tarjeta[data-usuario-id]').first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(300);
    await page.locator('.cc-vista-boton[data-vista="tarjetas"]').focus();
    for (let k = 0; k < 4 && !(await tarjeta.evaluate((el) => el === document.activeElement)); k += 1) {
      await page.keyboard.press('Tab');
    }
    await expect(tarjeta).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(panelUsuario(page)).toHaveAttribute('data-modo', 'ver');
    // El panel lleva el foco a su título; Esc se atiende dentro del panel.
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.cc-usuario-panel'))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('usuario-panel .cc-usuario-panel.is-abierto')).toHaveCount(0);
    await expect(tarjeta).toBeFocused();
  });

  test('teclado en el alta: "Generar" y "Copiar" se alcanzan y se activan', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await page.locator('.cc-usuarios-agregar').focus();
    await page.keyboard.press('Enter');
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.cc-usuario-panel'))).toBe(true);
    const enfocado = (selector: string) => page.evaluate((s) => !!document.activeElement?.closest(s), selector);
    for (let k = 0; k < 20 && !(await enfocado('.cc-clave-generar')); k += 1) {
      await page.keyboard.press('Tab');
    }
    expect(await enfocado('.cc-clave-generar')).toBe(true);
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await panel.locator('input[name="password"]').inputValue()).length).toBe(16);
    await page.keyboard.press('Tab');
    expect(await enfocado('.cc-clave-copiar')).toBe(true);
    await page.keyboard.press('Enter');
    await verificarAviso(page, 'Contraseña copiada.', 'exito');
  });

  test('teclado en Roles: Enter sobre la tarjeta abre el popup y al cerrarlo el foco vuelve a la tarjeta', async ({ page }) => {
    await abrir(page, 'admin-role-list');
    await listo(page, 'admin-role-list');
    const primera = page.locator('article.cc-rol-tarjeta').first();
    await page.locator('.cc-roles-agregar').focus();
    for (let k = 0; k < 4 && !(await primera.evaluate((el) => el === document.activeElement)); k += 1) {
      await page.keyboard.press('Tab');
    }
    await expect(primera).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(popupRol(page)).toBeVisible();
    await expect(popupRol(page).locator('.dx-popup-title')).toContainText('Editar rol');
    await page.keyboard.press('Escape');
    await expect(popupRol(page)).toBeHidden();
    await expect(primera).toBeFocused();
  });

  test('al cerrar el panel de usuario o el popup de rol, el foco vuelve a quien los abrió', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await listo(page, 'admin-users-list');
    await page.locator('.cc-usuarios-agregar').click();
    await expect(panelUsuario(page)).toHaveAttribute('data-modo', 'alta');
    await page.locator('.cc-usuario-panel-cerrar').click();
    await expect(page.locator('usuario-panel .cc-usuario-panel.is-abierto')).toHaveCount(0);
    await expect(page.locator('.cc-usuarios-agregar')).toBeFocused();

    await page.goto('/#/admin-role-list');
    await listo(page, 'admin-role-list');
    const editar = tarjetaRol(page, 'Soporte').locator('.cc-rol-editar');
    await editar.click();
    await expect(popupRol(page)).toBeVisible();
    await popupRol(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(popupRol(page)).toBeHidden();
    await expect(editar).toBeFocused();

    await page.locator('.cc-roles-agregar').click();
    await expect(popupRol(page)).toBeVisible();
    await popupRol(page).locator('.dx-closebutton').click();
    await expect(popupRol(page)).toBeHidden();
    await expect(page.locator('.cc-roles-agregar')).toBeFocused();
  });

  test('ilustraciones de los estados, cc-anillo y gráficos de los KPIs con aria-hidden; cada KPI con su valor accesible', async ({ page, context }) => {
    const respuesta = pausa();
    await abrir(page, 'liquidaciones/historial');
    await listo(page, 'liquidaciones/historial');
    await expect(page.locator('svg.cc-kpi-curva')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.cc-kpi-barra-pista')).toHaveCount(3);
    for (const pista of await page.locator('.cc-kpi-barra-pista').all()) {
      await expect(pista).toHaveAttribute('aria-hidden', 'true');
    }
    await expect(lectorKpi(page, 'cantidad')).toHaveText('1.234');
    await expect(lectorKpi(page, 'neto')).toHaveText('1.234.567,89');
    await expect(lectorKpi(page, 'pendientes')).toHaveText('7');
    await expect(kpi(page, 'pendientes')).toHaveAccessibleName(/Con conceptos sin clasificar\s+7\b/);
    for (const [procesadora, nombre, valor] of [['MercadoPago', 'Mercado Pago', '700.000,00'], ['Payway', 'Payway', '334.567,89'], ['Getnet', 'Getnet', '200.000,00']]) {
      await expect(barra(page, procesadora)).toHaveAccessibleName(new RegExp(`^${nombre}\\s+${valor.replace(/\./g, '\\.')}$`));
    }

    for (const [tipo, opciones, overrides] of [
      ['vacio', { liquidaciones: { items: [], total: 0 } }, {}],
      ['sin-resultados', { liquidaciones: { items: LIQUIDACIONES, total: (q: URLSearchParams) => (q.has('desde') ? 0 : 3) } }, {}],
      ['error', {}, { 'GET /api/Liquidaciones': (route: Route) => fulfillJson(route, 500, fail('Error interno del servidor.')) }],
    ] as const) {
      const otra = await context.newPage();
      await abrir(otra, 'liquidaciones/historial', {}, opciones as OpcionesApi, overrides as ApiOverrides);
      await expect(otra.locator(`.cc-estado[data-tipo="${tipo}"] svg.cc-estado-ilustracion`)).toHaveAttribute('aria-hidden', 'true');
      await otra.close();
    }

    // cc-anillo: en el botón mientras guarda y en el paso "Listo".
    const importar = await context.newPage();
    await abrir(importar, 'liquidaciones/importar', {}, {}, {
      'POST /api/Liquidaciones': async (route) => {
        await respuesta.esperar;
        await fulfillJson(route, 200, ok({ id: LIQUIDACIONES[0].id }));
      },
    });
    await listo(importar, 'liquidaciones/importar');
    await hastaRevision(importar);
    await importar.locator('cc-boton-estado.cc-confirmar .cc-boton-estado-boton').click();
    await expect(importar.locator('cc-boton-estado.cc-confirmar cc-anillo')).toHaveAttribute('aria-hidden', 'true');
    respuesta.soltar();
    await expect(pasoActual(importar)).toContainText('Listo');
    await expect(importar.locator('.cc-exito-check cc-anillo')).toHaveAttribute('aria-hidden', 'true');
    await importar.close();
  });

  for (const [ancho, alto] of [[390, 844], [320, 568]] as const) {
    for (const { ruta, titulo } of PANTALLAS) {
      test(`sin scroll horizontal a ${ancho}×${alto} en ${titulo}`, async ({ page }) => {
        await page.setViewportSize({ width: ancho, height: alto });
        await abrir(page, ruta);
        await listo(page, ruta);
        await page.waitForTimeout(500);
        const medida = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, ancho: innerWidth }));
        expect(medida.scroll).toBeLessThanOrEqual(medida.ancho);
      });
    }
  }

  test('Historial a 1440×900: una sola barra de scroll vertical, con el encabezado y los KPIs a la vista', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrir(page, 'liquidaciones/historial', {}, { liquidaciones: { items: LIQUIDACIONES, total: 50_000, puedeBorrar: true } });
    await listo(page, 'liquidaciones/historial');
    await expect(filasHistorial(page).first()).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator('.cc-historial .cc-encabezado')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.cc-kpis')).toBeInViewport({ ratio: 1 });
    const desbordes = await page.evaluate(() => {
      const documento = document.documentElement.scrollHeight > innerHeight;
      // Barras nativas (overflow auto o scroll con contenido que desborda) y las simuladas de DevExtreme (en Windows,
      // dx-scrollable usa overflow hidden y dibuja su propia barra: cuenta el contenedor que desborda).
      const conScroll = [...document.querySelectorAll('body *')].filter((el) => {
        const estilo = getComputedStyle(el);
        const desborda = el.scrollHeight > el.clientHeight + 1 && el.getBoundingClientRect().height > 0;
        const nativa = /(auto|scroll)/.test(estilo.overflowY);
        const simulada = el.classList.contains('dx-scrollable-container')
          && !!el.closest('.dx-scrollable-vertical, .dx-scrollable-both')
          && estilo.visibility !== 'hidden';
        return desborda && (nativa || simulada);
      });
      return {
        documento,
        cantidad: conScroll.length,
        enLaGrilla: conScroll.every((el) => !!el.closest('.cc-historial .dx-datagrid-rowsview')),
        quienes: conScroll.map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`),
      };
    });
    expect(desbordes.documento).toBe(false);
    expect(desbordes.cantidad, desbordes.quienes.join(' | ')).toBe(1);
    expect(desbordes.enLaGrilla, desbordes.quienes.join(' | ')).toBe(true);
  });
});
