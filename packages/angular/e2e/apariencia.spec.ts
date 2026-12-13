import { expect, Locator, Page, Route, test } from '@playwright/test';
import {
  API, ApiOverrides, CLAVE_ADMIN_CLIENTE, CLIENTE_DEMO, ClienteMock, clientesApi, clientesDemo, consentRecord, contraste,
  DEMO_ADMIN, DEMO_USER, fulfillJson, mockLiquidaciones, liquidacionSintetica, ok, setupPage, USER_ID,
} from './support';

// Tema y colores (SPEC 12): preferencias y su caché (P1–P6), prioridad del acento (P2), acentos (A1–A3), alto
// contraste (C1–C4) e interfaz (I1–I3). Servidor: configuración "e2e" (ng serve), con la API mockeada.

type Usuario = Record<string, unknown>;
type Modo = 'Claro' | 'Oscuro' | 'Sistema';

interface Apertura {
  usuario?: Usuario | null;
  storage?: Record<string, string>;
  overrides?: ApiOverrides;
  colorScheme?: 'light' | 'dark';
  contrast?: 'more' | 'no-preference';
}

const CLAVE = 'cc-apariencia';
const IDS = ['esmeralda', 'cian', 'azul', 'indigo', 'violeta', 'grafito'];
/** #059669, #047857, #34D399 y #6EE7B7. */
const ESMERALDAS = [[5, 150, 105], [4, 120, 87], [52, 211, 153], [110, 231, 183]];
const AVISO_PUT = 'No se pudo guardar la apariencia en tu cuenta. Quedó en este dispositivo.';

/** La caché `cc-apariencia` (P4). */
function cache(modo: Modo, acento: string | null = null, altoContraste: boolean | null = null, pendiente?: { usuarioId: string | null }): string {
  return JSON.stringify({ v: 1, modo, acento, altoContraste, ...(pendiente ? { pendiente } : {}) });
}

/** Clientes demo con color: el demo violeta, el suspendido sin color y Kiosco Sur cian. */
function clientesConColor(): ClienteMock[] {
  const colores = ['Violeta', null, 'Cian'];
  return clientesDemo().map((c, i) => ({ ...c, acento: colores[i] ?? null }));
}

async function abrir(page: Page, ruta: string, opciones: Apertura = {}): Promise<void> {
  const { usuario = DEMO_USER, storage = {}, overrides = {}, colorScheme = 'light', contrast = 'no-preference' } = opciones;
  await page.emulateMedia({ colorScheme, contrast });
  await setupPage(page, overrides);
  await page.addInitScript(({ usuarioJson, consentimiento, valores }) => {
    // Solo la primera carga de la pestaña: las recargas conservan lo que cambió la app.
    if (sessionStorage.getItem('__e2e-preparado')) {
      return;
    }
    sessionStorage.setItem('__e2e-preparado', '1');
    localStorage.setItem('cc-consent', consentimiento);
    if (usuarioJson) {
      localStorage.setItem('currentUser', usuarioJson);
    }
    for (const [clave, valor] of Object.entries(valores)) {
      localStorage.setItem(clave, valor);
    }
  }, { usuarioJson: usuario ? JSON.stringify(usuario) : '', consentimiento: consentRecord('denied'), valores: storage });
  await page.goto(`/#/${ruta}`);
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
}

const html = (page: Page) => page.locator('html');

async function leerCache(page: Page): Promise<Record<string, unknown> | null> {
  return page.evaluate((clave) => JSON.parse(localStorage.getItem(clave) ?? 'null'), CLAVE);
}

/** Los bundles de tema activos (con su hoja cargada y sin desactivar). */
async function bundlesActivos(page: Page): Promise<string[]> {
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))
    .map((link) => ({ link, nombre: /theme-(light|dark)(-contrast)?/.exec(link.getAttribute('href') ?? '')?.[0] }))
    .filter(({ link, nombre }) => nombre && link.sheet && !link.sheet.disabled)
    .map(({ nombre }) => nombre as string));
}

/** El color computado de un valor CSS (por ejemplo, `var(--accent-color)`), en el documento. */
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

/** Los colores de un elemento (y de sus ::before / ::after): texto, fondo, bordes, contorno, sombra, fill y stroke. */
async function coloresDe(locator: Locator): Promise<string> {
  return locator.evaluate((el) => [null, '::before', '::after'].map((pseudo) => {
    const e = getComputedStyle(el, pseudo);
    return [e.color, e.backgroundColor, e.borderTopColor, e.borderRightColor, e.borderBottomColor, e.borderLeftColor,
      e.outlineColor, e.boxShadow, e.fill, e.stroke].join(' ');
  }).join(' | '));
}

/** ¿Algún color del texto es uno de los esmeraldas? (rgb() o color(srgb), como computa color-mix()). */
function conEsmeralda(texto: string): string | null {
  const colores: number[][] = [];
  for (const m of texto.matchAll(/rgba?\(([^)]+)\)/g)) {
    colores.push(m[1].split(/[ ,/]+/).filter(Boolean).slice(0, 3).map(Number));
  }
  for (const m of texto.matchAll(/color\(srgb ([^)]+)\)/g)) {
    colores.push(m[1].split(/[ /]+/).filter(Boolean).slice(0, 3).map((v) => Number(v) * 255));
  }
  const hallado = colores.find((c) => ESMERALDAS.some((e) => e.every((v, i) => Math.abs(v - c[i]) <= 1)));
  return hallado ? `rgb(${hallado.map(Math.round).join(', ')})` : null;
}

/** Relación de contraste entre dos colores rgb() computados. */
function relacion(a: string, b: string): number {
  const lum = (texto: string) => {
    const [r, g, bl] = (/rgba?\(([^)]+)\)/.exec(texto)?.[1] ?? '0,0,0').split(/[ ,/]+/).filter(Boolean).slice(0, 3)
      .map((v) => {
        const s = Number(v) / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const botonApariencia = (page: Page) => page.locator('app-header .cc-apariencia-boton');
const menu = (page: Page) => page.getByRole('menu', { name: 'Apariencia' });
const seccion = (page: Page) => page.locator('.cc-cuenta-apariencia');
const muestra = (page: Page, id: string) => seccion(page).locator(`.cc-acento-opcion[data-acento="${id}"]`);
const selectorToolbar = (page: Page) => page.locator('selector-cliente.cc-toolbar-selector');

async function elegirClienteToolbar(page: Page, id: string): Promise<void> {
  await selectorToolbar(page).locator('input.dx-texteditor-input').click();
  await page.locator(`.cc-selector-cliente-lista .cc-selector-cliente-opcion[data-cliente-id="${id}"]`).filter({ visible: true }).click();
}

// ======================================================================================================
// Preferencias y persistencia (P1, P3–P6)
// ======================================================================================================

test.describe('SPEC 12: preferencias y persistencia', () => {
  for (const esquema of ['dark', 'light'] as const) {
    test(`sin preferencias sigue a prefers-color-scheme: ${esquema}`, async ({ page }) => {
      await abrir(page, 'liquidaciones/historial', { colorScheme: esquema });
      const tema = esquema === 'dark' ? 'oscuro' : 'claro';
      await expect(html(page)).toHaveAttribute('data-tema', tema);
      await expect(html(page)).not.toHaveAttribute('data-contraste', /.*/);
      expect(await bundlesActivos(page)).toEqual([`theme-${esquema}`]);
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', esquema === 'dark' ? '#0F172A' : '#FFFFFF');
    });
  }

  test('con "Según el sistema", cambiar prefers-color-scheme cambia el tema sin recargar', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { colorScheme: 'light' });
    await expect(html(page)).toHaveAttribute('data-tema', 'claro');
    await page.evaluate(() => { (window as unknown as { __sinRecargar: boolean }).__sinRecargar = true; });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');
    await expect.poll(() => bundlesActivos(page)).toEqual(['theme-dark']);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html(page)).toHaveAttribute('data-tema', 'claro');
    expect(await page.evaluate(() => (window as unknown as { __sinRecargar?: boolean }).__sinRecargar)).toBe(true);
  });

  test('migra app-theme=dark: abre en oscuro, crea cc-apariencia pendiente sin usuario y borra app-theme', async ({ page }) => {
    await abrir(page, 'auth/login', { usuario: null, storage: { 'app-theme': 'dark' } });
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');
    await expect(page.locator('.auth-shell')).toHaveAttribute('data-tema', 'oscuro');
    expect(await leerCache(page)).toEqual({ v: 1, modo: 'Oscuro', acento: null, altoContraste: null, pendiente: { usuarioId: null } });
    expect(await page.evaluate(() => localStorage.getItem('app-theme'))).toBeNull();
  });

  test('cuenta sin apariencia y caché pendiente: se sube la caché con el PUT y se quita pendiente', async ({ page }) => {
    const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url() === `${API}/api/Users/me/apariencia`);
    await abrir(page, 'liquidaciones/historial', {
      usuario: { ...DEMO_USER, apariencia: null },
      storage: { [CLAVE]: cache('Oscuro', 'Violeta', null, { usuarioId: null }) },
    });
    expect((await put).postDataJSON()).toEqual({ modo: 'Oscuro', acento: 'Violeta', altoContraste: null });
    await expect.poll(() => leerCache(page)).toEqual({ v: 1, modo: 'Oscuro', acento: 'Violeta', altoContraste: null });
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');
    await expect(html(page)).toHaveAttribute('data-acento', 'violeta');
  });

  test('cuenta sin apariencia y caché sin pendiente: no hay PUT y se aplican los valores por defecto', async ({ page }) => {
    const puts: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'PUT' && r.url().endsWith('/api/Users/me/apariencia')) {
        puts.push(r.url());
      }
    });
    const me = page.waitForResponse((r) => r.url() === `${API}/api/Users/me`);
    await abrir(page, 'liquidaciones/historial', {
      usuario: { ...DEMO_USER, apariencia: null },
      storage: { [CLAVE]: cache('Oscuro', 'Violeta', false) },
    });
    await me;
    await expect(html(page)).toHaveAttribute('data-tema', 'claro');
    await expect(html(page)).toHaveAttribute('data-acento', 'esmeralda');
    expect(await leerCache(page)).toEqual({ v: 1, modo: 'Sistema', acento: null, altoContraste: null });
    await page.waitForTimeout(700);
    expect(puts).toEqual([]);
  });

  test('cuenta con apariencia y caché sin pendiente: gana la cuenta y reemplaza la caché', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', {
      usuario: { ...DEMO_USER, apariencia: { modo: 'Oscuro', acento: 'Cian', altoContraste: false } },
      storage: { [CLAVE]: cache('Claro', 'Azul', null) },
    });
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');
    await expect(html(page)).toHaveAttribute('data-acento', 'cian');
    await expect.poll(() => leerCache(page)).toEqual({ v: 1, modo: 'Oscuro', acento: 'Cian', altoContraste: false });
  });

  test('si el PUT falla, el cambio queda aplicado, avisa y la caché queda pendiente del usuario', async ({ page }) => {
    await abrir(page, 'mi-cuenta', {
      storage: { [CLAVE]: cache('Claro') },
      overrides: { 'PUT /api/Users/me/apariencia': (route: Route) => fulfillJson(route, 500, { success: false, message: 'x', errors: null, data: null }) },
    });
    await seccion(page).locator('.cc-ap-modo[data-modo="Oscuro"]').click();
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');
    await expect(page.locator('.cc-aviso-aviso .dx-toast-content').filter({ hasText: AVISO_PUT })).toBeVisible();
    expect(await leerCache(page)).toEqual({ v: 1, modo: 'Oscuro', acento: null, altoContraste: null, pendiente: { usuarioId: USER_ID } });
  });

  test('un cambio en una pestaña se aplica en otra abierta, sin recargar', async ({ page, context }) => {
    await abrir(page, 'liquidaciones/historial', { storage: { [CLAVE]: cache('Claro') } });
    const otra = await context.newPage();
    await otra.emulateMedia({ colorScheme: 'light' });
    await setupPage(otra);
    await otra.goto('/#/liquidaciones/historial');
    await expect(otra.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
    await expect(html(otra)).toHaveAttribute('data-tema', 'claro');

    await botonApariencia(page).click();
    await menu(page).getByRole('menuitemradio', { name: 'Oscuro' }).click();
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');
    await expect(html(otra)).toHaveAttribute('data-tema', 'oscuro');
    await expect.poll(() => bundlesActivos(otra)).toEqual(['theme-dark']);
  });

  test('con la caché en oscuro de alto contraste, la pantalla de carga ya lo muestra antes de Angular', async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const splash = document.getElementById('cc-splash');
        (window as unknown as { __splash: unknown }).__splash = splash
          ? { tema: splash.getAttribute('data-tema'), contraste: splash.getAttribute('data-contraste'), fondo: getComputedStyle(splash).backgroundColor }
          : null;
      }, { once: true });
    });
    await abrir(page, 'liquidaciones/historial', { storage: { [CLAVE]: cache('Oscuro', null, true) } });
    expect(await page.evaluate(() => (window as unknown as { __splash: unknown }).__splash))
      .toEqual({ tema: 'oscuro', contraste: 'alto', fondo: 'rgb(0, 0, 0)' });
    await expect(html(page)).toHaveAttribute('data-contraste', 'alto');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#000000');
  });
});

// ======================================================================================================
// Prioridad del acento (P2)
// ======================================================================================================

test.describe('SPEC 12: prioridad del acento', () => {
  test('usuario sin acento, de un cliente sin color: esmeralda', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { usuario: { ...DEMO_USER, clienteAcento: null } });
    await expect(html(page)).toHaveAttribute('data-acento', 'esmeralda');
  });

  test('usuario de un cliente azul: azul, y "El de tu empresa (Azul)"; si elige violeta, violeta', async ({ page }) => {
    await abrir(page, 'mi-cuenta', { usuario: { ...DEMO_USER, clienteAcento: 'Azul' } });
    await expect(html(page)).toHaveAttribute('data-acento', 'azul');
    const primera = seccion(page).locator('.cc-acento-opcion').first();
    await expect(primera.locator('.cc-acento-nombre')).toHaveText('El de tu empresa (Azul)');
    await expect(primera.locator('input')).toBeChecked();
    await muestra(page, 'violeta').click();
    await expect(html(page)).toHaveAttribute('data-acento', 'violeta');
    // Volver a "El de tu empresa".
    await primera.click();
    await expect(html(page)).toHaveAttribute('data-acento', 'azul');
  });

  test('Admin con acento cian: cian en "Todos", violeta en un cliente violeta, cian en uno sin color y al volver', async ({ page }) => {
    const lista = clientesConColor();
    const admin = { ...DEMO_ADMIN, apariencia: { modo: 'Claro', acento: 'Cian', altoContraste: false } };
    await abrir(page, 'liquidaciones/historial', { usuario: admin, overrides: clientesApi(lista) });
    await expect(html(page)).toHaveAttribute('data-acento', 'cian');
    await elegirClienteToolbar(page, CLIENTE_DEMO.id);
    await expect(html(page)).toHaveAttribute('data-acento', 'violeta');
    // El punto del color en el selector.
    await expect(selectorToolbar(page).locator('.cc-selector-cliente-punto')).toBeVisible();
    await elegirClienteToolbar(page, lista[1].id);
    await expect(html(page)).toHaveAttribute('data-acento', 'cian');
    await elegirClienteToolbar(page, 'todos');
    await expect(html(page)).toHaveAttribute('data-acento', 'cian');
  });

  for (const [modo, esperado] of [['Claro', 'rgb(30, 64, 175)'], ['Oscuro', 'rgb(250, 204, 21)']] as const) {
    test(`con alto contraste (${modo}) el acento es el fijo, aunque el cliente tenga color`, async ({ page }) => {
      await abrir(page, 'liquidaciones/historial', {
        usuario: { ...DEMO_USER, clienteAcento: 'Violeta', apariencia: { modo, acento: 'Cian', altoContraste: true } },
      });
      await expect(html(page)).toHaveAttribute('data-contraste', 'alto');
      await expect.poll(() => colorDe(page, 'var(--accent-color)')).toBe(esperado);
      expect(await colorDe(page, 'var(--dx-color-primary)')).toBe(esperado);
    });
  }

  test('si el Admin cambia el color del cliente elegido en su panel, la app lo toma sin recargar', async ({ page }) => {
    const lista = clientesConColor();
    await abrir(page, 'admin-clientes', {
      usuario: DEMO_ADMIN,
      storage: { [CLAVE_ADMIN_CLIENTE]: JSON.stringify({ ...CLIENTE_DEMO, acento: 'Violeta' }) },
      overrides: clientesApi(lista),
    });
    await expect(html(page)).toHaveAttribute('data-acento', 'violeta');
    await page.locator('.cc-clientes-grilla .dx-data-row').filter({ hasText: CLIENTE_DEMO.nombre }).click();
    const panel = page.locator('cliente-panel .cc-usuario-panel.is-abierto');
    await expect(panel.locator('.cc-cliente-color-dato')).toContainText('Violeta');
    await panel.getByRole('button', { name: 'Editar', exact: true }).click();
    const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url() === `${API}/api/Clientes/${CLIENTE_DEMO.id}`);
    await panel.locator('.cc-acento-opcion[data-acento="cian"]').click();
    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();
    expect((await put).postDataJSON()).toMatchObject({ nombre: CLIENTE_DEMO.nombre, acento: 'Cian' });
    await expect(html(page)).toHaveAttribute('data-acento', 'cian');
  });
});

// ======================================================================================================
// Acentos (A1–A3)
// ======================================================================================================

test.describe('SPEC 12: acentos', () => {
  test('en claro, la etiqueta del campo enfocado tiene 4,5:1 con esmeralda y con cian (S12-D1)', async ({ page }) => {
    for (const acento of [null, 'Cian'] as const) {
      const pestana = await page.context().newPage();
      await abrir(pestana, 'mi-cuenta', { storage: { [CLAVE]: cache('Claro', acento, false) } });
      const campo = pestana.locator('.cc-cuenta-tarjeta .dx-texteditor.dx-texteditor-with-floating-label').first();
      await campo.locator('input').focus();
      const etiqueta = pestana.locator('.dx-texteditor.dx-state-focused .dx-texteditor-label .dx-label span').first();
      await expect(etiqueta).toBeVisible();
      expect(await contraste(etiqueta, '.cc-cuenta-tarjeta'), `etiqueta con ${acento ?? 'Esmeralda'}`).toBeGreaterThanOrEqual(4.5);
      await pestana.close();
    }
  });

  for (const modo of ['Claro', 'Oscuro'] as const) {
    test(`en ${modo.toLowerCase()}, los 6 acentos: texto 4,5:1 y foco 3:1 sobre la superficie y el fondo`, async ({ page }) => {
      await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN, storage: { [CLAVE]: cache(modo, null, false) } });
      const medidas = await page.evaluate((ids) => {
        const sonda = document.createElement('span');
        document.body.appendChild(sonda);
        const color = (valor: string) => {
          sonda.style.color = valor;
          return getComputedStyle(sonda).color;
        };
        const resultado: Record<string, Record<string, string>> = {};
        for (const id of ids) {
          document.documentElement.setAttribute('data-acento', id);
          resultado[id] = {
            superficie: color('var(--base-bg)'),
            fondo: color('var(--dx-color-main-bg)'),
            texto: color('var(--accent-color)'),
            foco: color('var(--dx-color-primary)'),
          };
        }
        sonda.remove();
        return resultado;
      }, IDS);
      for (const id of IDS) {
        const m = medidas[id];
        expect(relacion(m.texto, m.superficie), `${id}: texto sobre la superficie`).toBeGreaterThanOrEqual(4.5);
        expect(relacion(m.texto, m.fondo), `${id}: texto sobre el fondo`).toBeGreaterThanOrEqual(4.5);
        expect(relacion(m.foco, m.superficie), `${id}: foco sobre la superficie`).toBeGreaterThanOrEqual(3);
        expect(relacion(m.foco, m.fondo), `${id}: foco sobre el fondo`).toBeGreaterThanOrEqual(3);
      }
      // Cada acento es distinto (no quedó ninguno en esmeralda).
      expect(new Set(IDS.map((id) => medidas[id].foco)).size).toBe(6);
    });
  }

  for (const modo of ['Claro', 'Oscuro'] as const) {
    test(`en ${modo.toLowerCase()}, el sidebar sigue el modo: fondo, logo y textos con 4,5:1 con los 6 acentos`, async ({ page }) => {
      await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN, storage: { [CLAVE]: cache(modo, null, false) } });
      const sidebar = page.locator('nav.cc-sidebar');
      await expect(sidebar).toHaveAttribute('data-entrada', 'lista');
      const claro = modo === 'Claro';
      await expect(sidebar.locator('cc-logo')).toHaveClass(claro ? /cc-logo-fondo-claro/ : /cc-logo-fondo-oscuro/);
      const medidas = await sidebar.evaluate((nav, ids) => {
        // Sin transiciones: si no, getComputedStyle da el color de partida de la transición del ítem.
        const quieto = document.createElement('style');
        quieto.textContent = '*, *::before, *::after { transition: none !important; }';
        document.head.append(quieto);
        const color = (sel: string) => getComputedStyle(nav.querySelector(sel) as Element).color;
        const resultado: Record<string, Record<string, string>> = {};
        for (const id of ids) {
          document.documentElement.setAttribute('data-acento', id);
          resultado[id] = {
            fondo: getComputedStyle(nav).backgroundColor,
            item: color('.dx-treeview-node:not(.dx-state-selected):not(.cc-nav-nodo-seccion) .cc-nav-texto'),
            seccion: color('.cc-nav-seccion-texto'),
            activo: color('.dx-treeview-node.dx-state-selected .cc-nav-texto'),
            indicador: getComputedStyle(nav.querySelector('.cc-nav-indicador') as Element).backgroundImage,
          };
        }
        quieto.remove();
        return resultado;
      }, IDS);
      // El primer color del degradado del indicador (el más intenso), compuesto sobre el fondo del sidebar.
      const canales = (texto: string): number[] => {
        const srgb = /color\(srgb ([^)]+)\)/.exec(texto);
        if (srgb) {
          const p = srgb[1].split(/[ /]+/).filter(Boolean).map(Number);
          return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1];
        }
        const p = (/rgba?\(([^)]+)\)/.exec(texto)?.[1] ?? '0,0,0').split(/[ ,/]+/).filter(Boolean).map(Number);
        return [p[0], p[1], p[2], p[3] ?? 1];
      };
      const rgb = (c: number[]) => `rgb(${c.slice(0, 3).map(Math.round).join(', ')})`;
      const sobre = (arriba: number[], abajo: number[]) => [0, 1, 2].map((i) => arriba[i] * arriba[3] + abajo[i] * (1 - arriba[3]));
      for (const id of IDS) {
        const m = medidas[id];
        expect(m.fondo, id).toBe(claro ? 'rgb(255, 255, 255)' : 'rgb(15, 23, 42)');
        const debajoDelActivo = rgb(sobre(canales(m.indicador), canales(m.fondo)));
        expect(relacion(rgb(canales(m.item)), m.fondo), `${id}: ítem`).toBeGreaterThanOrEqual(4.5);
        expect(relacion(rgb(canales(m.seccion)), m.fondo), `${id}: sección`).toBeGreaterThanOrEqual(4.5);
        expect(relacion(rgb(canales(m.activo)), debajoDelActivo), `${id}: ítem activo sobre el indicador`).toBeGreaterThanOrEqual(4.5);
      }
      // El ítem activo sigue al acento: 6 colores distintos.
      expect(new Set(IDS.map((id) => medidas[id].activo)).size).toBe(6);
    });
  }

  for (const modo of ['Claro', 'Oscuro'] as const) {
    test(`con violeta (${modo.toLowerCase()}), foco, switches, casillas, fila elegida, sidebar y avatar sin esmeralda`, async ({ page }) => {
      const violeta = { [CLAVE]: cache(modo, 'Violeta', false) };
      const usuario = { ...DEMO_ADMIN, apariencia: { modo, acento: 'Violeta', altoContraste: false } };
      const hallazgos: string[] = [];
      const revisar = async (nombre: string, locator: Locator) => {
        await expect(locator.first(), nombre).toBeVisible();
        const esmeralda = conEsmeralda(await coloresDe(locator.first()));
        if (esmeralda) {
          hallazgos.push(`${nombre}: ${esmeralda}`);
        }
      };

      // Historial: switch "Solo con pendientes", fila enfocada, foco de teclado, sidebar y avatar.
      await abrir(page, 'liquidaciones/historial', {
        usuario,
        storage: violeta,
        overrides: { 'GET /api/Liquidaciones': mockLiquidaciones({ items: [liquidacionSintetica(0), liquidacionSintetica(1)] }) },
      });
      await expect(html(page)).toHaveAttribute('data-acento', 'violeta');
      await page.locator('.cc-filtro-pendientes .dx-switch').click();
      await expect(page.locator('.dx-switch.dx-switch-on-value')).toHaveCount(1);
      await revisar('switch marcado', page.locator('.dx-switch.dx-switch-on-value .dx-switch-container'));
      await revisar('switch marcado (manija)', page.locator('.dx-switch.dx-switch-on-value .dx-switch-handle'));
      await revisar('indicador del sidebar', page.locator('.cc-sidebar .cc-nav-indicador'));
      await revisar('ítem activo del sidebar', page.locator('.cc-sidebar .dx-treeview-node.dx-state-selected > .dx-treeview-item'));
      await revisar('avatar', page.locator('app-header .cc-avatar'));
      await page.locator('.cc-filtro-busqueda input.dx-texteditor-input').click();
      await revisar('editor enfocado', page.locator('.cc-encabezado-filtros .dx-texteditor.dx-state-focused'));
      await page.keyboard.press('Shift+Tab');
      const conFoco = page.locator(':focus-visible').first();
      await revisar('anillo de foco', conFoco);

      // Usuarios: la fila elegida.
      await page.goto('/#/admin-users-list');
      await page.locator('.dx-data-row').first().click();
      await expect(page.locator('.dx-data-row.cc-fila-elegida')).toHaveCount(1);
      await revisar('fila elegida', page.locator('.dx-data-row.cc-fila-elegida > td').first());

      // Mi cuenta: el radio marcado (alto contraste "Desactivado") y la tarjeta del modo elegido.
      await page.goto('/#/mi-cuenta');
      await revisar('radio marcado', page.locator('.cc-ap-opcion:has(.cc-ap-radio:checked) .cc-ap-modo-marca'));
      await revisar('modo elegido', page.locator('.cc-ap-modo:has(.cc-ap-radio:checked)'));
      await revisar('foto del perfil', page.locator('.cc-mi-cuenta form-photo .photo-iniciales'));

      expect(hallazgos).toEqual([]);
    });
  }

  test('con violeta, el login, el éxito, los chips de tipo y el borde vivo conservan sus colores', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { usuario: DEMO_ADMIN, storage: { [CLAVE]: cache('Claro', 'Violeta', false) } });
    const fijos = ['--cc-boton-exito', '--cc-boton-exito-texto', '--cc-tipo-venta', '--cc-tipo-ajuste', '--cc-tipo-gasto',
      '--cc-tipo-impuesto', '--cc-borde-vivo-1', '--cc-borde-vivo-2', '--cc-esmeralda-texto'];
    const leer = (acento: string) => page.evaluate(({ id, variables }) => {
      document.documentElement.setAttribute('data-acento', id);
      const estilo = getComputedStyle(document.documentElement);
      return variables.map((v) => estilo.getPropertyValue(v).trim());
    }, { id: acento, variables: fijos });
    const conEsmeraldaFijo = await leer('esmeralda');
    expect(await leer('violeta')).toEqual(conEsmeraldaFijo);
    // Y el acento sí cambió.
    expect(await colorDe(page, 'var(--accent-color)')).not.toBe('rgb(4, 120, 87)');

    // El login (fuera de la zona interna) sigue en esmeralda, con violeta en la caché.
    await page.evaluate(() => {
      localStorage.removeItem('currentUser');
      sessionStorage.removeItem('currentUser');
    });
    await page.goto('/#/auth/login');
    await expect(page.locator('.auth-panel')).toBeVisible();
    await expect(html(page)).not.toHaveAttribute('data-zona', /.*/);
    expect(await colorDe(page, 'var(--dx-color-primary)')).toBe('rgb(5, 150, 105)');
    expect(await colorDe(page, 'var(--accent-color)')).toBe('rgb(4, 120, 87)');
  });

  test('cambiar el acento no descarga ningún archivo', async ({ page }) => {
    await abrir(page, 'mi-cuenta', { storage: { [CLAVE]: cache('Claro') } });
    const pedidos: string[] = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await muestra(page, 'indigo').click();
    await expect(html(page)).toHaveAttribute('data-acento', 'indigo');
    await muestra(page, 'grafito').click();
    await expect(html(page)).toHaveAttribute('data-acento', 'grafito');
    await page.waitForTimeout(600);
    expect(pedidos.filter((url) => !url.startsWith(`${API}/api/`))).toEqual([]);
  });
});

// ======================================================================================================
// Alto contraste (C1–C4)
// ======================================================================================================

/** Pantallas del SPEC 10, Mi cuenta y el login. */
const PANTALLAS = [
  'liquidaciones/importar', 'liquidaciones/historial', 'liquidaciones/plan-cuentas', 'admin-users-list', 'admin-role-list',
  'admin-clientes', 'admin-registro', 'mi-cuenta', 'auth/login',
];

/** Muestras de texto de cada pantalla: títulos, celdas, etiquetas, chips, notas y botones habilitados. */
const MUESTRAS_TEXTO = [
  'h1', 'h2', '.cc-encabezado-pagina p', '.dx-header-row td', '.dx-data-row td', '.dx-texteditor .dx-label span',
  '[class*="cc-chip"]', '.cc-admin-nota', '.cc-cuenta-bajada', '.dx-button:not(.dx-state-disabled) .dx-button-text',
  '.auth-panel label, .auth-panel .dx-checkbox-text',
];

test.describe('SPEC 12: alto contraste', () => {
  for (const modo of ['Claro', 'Oscuro'] as const) {
    test(`en ${modo.toLowerCase()}: texto 7:1, bordes 4,5:1, foco de 3 px, sin transparencias ni aurora`, async ({ page }) => {
      test.setTimeout(120_000);
      const usuarioAdmin = { ...DEMO_ADMIN, apariencia: { modo, acento: 'Violeta', altoContraste: true } };
      const bajos: string[] = [];
      await abrir(page, 'liquidaciones/historial', {
        usuario: usuarioAdmin,
        overrides: {
          ...clientesApi(clientesConColor()),
          'GET /api/Liquidaciones': mockLiquidaciones({ items: [liquidacionSintetica(0), liquidacionSintetica(1)] }),
        },
      });
      await expect(html(page)).toHaveAttribute('data-contraste', 'alto');

      // Sin transparencias en el toolbar; el sidebar, plano (negro en oscuro, blanco en claro), sin aurora ni grano.
      expect(await page.locator('header.cc-toolbar').evaluate((el) => getComputedStyle(el).backdropFilter)).toBe('none');
      expect(await page.locator('.cc-sidebar').evaluate((el) => ({
        fondo: getComputedStyle(el).backgroundColor,
        aurora: getComputedStyle(el.querySelector('.cc-sidebar-fondo') ?? el).display,
        spot: getComputedStyle(el, '::after').display,
      }))).toEqual({ fondo: modo === 'Oscuro' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)', aurora: 'none', spot: 'none' });

      // Foco de 3 px.
      await page.locator('.cc-filtro-busqueda input.dx-texteditor-input').click();
      await page.keyboard.press('Shift+Tab');
      const foco = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return el ? { ancho: getComputedStyle(el).outlineWidth, estilo: getComputedStyle(el).outlineStyle } : null;
      });
      expect(foco).toMatchObject({ ancho: '3px' });

      // Bordes: editores del encabezado, botones secundarios y separadores de grilla, 4,5:1 o más.
      const borde = (locator: Locator, propiedad: 'borderBottomColor' | 'borderTopColor' | 'borderLeftColor') => locator.evaluate((el, prop) => {
        let fondo = 'rgba(0, 0, 0, 0)';
        for (let nodo: Element | null = el.parentElement; nodo; nodo = nodo.parentElement) {
          const c = getComputedStyle(nodo).backgroundColor;
          if (!/rgba\([^)]*,\s*0\)$/.test(c) && c !== 'transparent') {
            fondo = c;
            break;
          }
        }
        return { borde: getComputedStyle(el)[prop], fondo };
      }, propiedad);
      const medirBorde = async (nombre: string, locator: Locator, propiedad: 'borderBottomColor' | 'borderLeftColor') => {
        const m = await borde(locator.first(), propiedad);
        expect(relacion(m.borde, m.fondo), `${nombre}: ${m.borde} sobre ${m.fondo}`).toBeGreaterThanOrEqual(4.5);
      };
      await medirBorde('editor', page.locator('.cc-filtro-busqueda.dx-texteditor'), 'borderLeftColor');
      await medirBorde('separador de grilla', page.locator('.dx-data-row td'), 'borderBottomColor');

      // Texto de las pantallas, 7:1 o más.
      for (const ruta of PANTALLAS) {
        if (ruta === 'auth/login') {
          await page.evaluate(() => {
            localStorage.removeItem('currentUser');
            sessionStorage.removeItem('currentUser');
          });
        }
        await page.goto(`/#/${ruta}`);
        await expect(page.locator(ruta === 'auth/login' ? '.auth-panel h1, .auth-panel h2' : 'cc-encabezado-pagina h1').first()).toBeVisible();
        await page.waitForTimeout(400);
        if (ruta === 'mi-cuenta') {
          await medirBorde('botón secundario', page.locator('dx-button.dx-button-mode-outlined:not(.dx-state-disabled)'), 'borderLeftColor');
        }
        for (const selector of MUESTRAS_TEXTO) {
          const elementos = page.locator(selector).filter({ visible: true });
          const cantidad = Math.min(await elementos.count(), 3);
          for (let i = 0; i < cantidad; i++) {
            const el = elementos.nth(i);
            if (!((await el.textContent()) ?? '').trim()) {
              continue;
            }
            const valor = await contraste(el);
            if (valor < 7) {
              bajos.push(`${ruta} ${selector} #${i} "${((await el.textContent()) ?? '').trim().slice(0, 30)}": ${valor.toFixed(2)}`);
            }
          }
        }
      }
      expect(bajos).toEqual([]);
    });
  }

  test('en oscuro, el avatar usa el amarillo fijo con texto negro, y en claro el azul con texto blanco', async ({ page }) => {
    for (const [modo, fondo, texto] of [['Oscuro', 'rgb(250, 204, 21)', 'rgb(0, 0, 0)'], ['Claro', 'rgb(30, 64, 175)', 'rgb(255, 255, 255)']] as const) {
      const pestana = await page.context().newPage();
      await abrir(pestana, 'liquidaciones/historial', { storage: { [CLAVE]: cache(modo, null, true) } });
      const avatar = pestana.locator('app-header .cc-avatar');
      await expect(avatar).toHaveCSS('background-color', fondo);
      await expect(avatar).toHaveCSS('color', texto);
      await pestana.close();
    }
  });

  test('"Según el sistema" sigue a prefers-contrast: more, y lo quita en vivo', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { storage: { [CLAVE]: cache('Claro', null, null) }, contrast: 'more' });
    await expect(html(page)).toHaveAttribute('data-contraste', 'alto');
    await expect.poll(() => bundlesActivos(page)).toEqual(['theme-light-contrast']);
    await page.emulateMedia({ contrast: 'no-preference' });
    await expect(html(page)).not.toHaveAttribute('data-contraste', /.*/);
    await expect.poll(() => bundlesActivos(page)).toEqual(['theme-light']);
  });

  test('pasar al alto contraste no muestra la página sin estilos: el bundle nuevo se activa con su load', async ({ page }) => {
    let soltar: () => void = () => undefined;
    const demora = new Promise<void>((resolver) => { soltar = resolver; });
    await page.route(/theme-light-contrast[^/]*\.css/, async (route) => {
      await demora;
      await route.continue();
    });
    await abrir(page, 'mi-cuenta', { storage: { [CLAVE]: cache('Claro', null, false) } });
    await seccion(page).locator('.cc-ap-opcion[data-contraste="si"]').click();
    // Mientras el bundle no cargó, sigue el anterior, entero.
    await page.waitForTimeout(500);
    expect(await bundlesActivos(page)).toEqual(['theme-light']);
    await expect(html(page)).not.toHaveAttribute('data-contraste', /.*/);
    expect(await page.locator('.cc-cuenta-apariencia').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)');
    soltar();
    await expect(html(page)).toHaveAttribute('data-contraste', 'alto');
    await expect.poll(() => bundlesActivos(page)).toEqual(['theme-light-contrast']);
  });
});

// ======================================================================================================
// Interfaz (I1–I3)
// ======================================================================================================

test.describe('SPEC 12: interfaz', () => {
  test('el botón del toolbar abre el menú con los 3 modos y "Más opciones de apariencia"', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { storage: { [CLAVE]: cache('Oscuro') } });
    await expect(botonApariencia(page)).toHaveAttribute('aria-haspopup', 'menu');
    await expect(botonApariencia(page)).toHaveAttribute('aria-expanded', 'false');
    await botonApariencia(page).click();
    await expect(menu(page)).toBeVisible();
    await expect(botonApariencia(page)).toHaveAttribute('aria-expanded', 'true');
    const radios = menu(page).getByRole('menuitemradio');
    await expect(radios).toHaveText(['Claro', 'Oscuro', 'Según el sistema']);
    await expect(menu(page).locator('[role="menuitemradio"][aria-checked="true"]')).toHaveCount(1);
    await expect(menu(page).getByRole('menuitemradio', { name: 'Oscuro' })).toHaveAttribute('aria-checked', 'true');
    await expect(menu(page).getByRole('menuitem', { name: 'Más opciones de apariencia' })).toBeVisible();
  });

  test('en claro, el hover del botón del toolbar se distingue del fondo del toolbar (S12-F6)', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { storage: { [CLAVE]: cache('Claro') } });
    const fondoToolbar = await page.locator('.cc-toolbar').evaluate((el) => getComputedStyle(el).backgroundColor);
    await botonApariencia(page).hover();
    await expect(botonApariencia(page)).toHaveClass(/dx-state-hover/);
    // Con poll: el fondo entra con una transición.
    await expect.poll(() => botonApariencia(page).evaluate((el) => getComputedStyle(el).backgroundColor))
      .toMatch(/color-mix|color\(srgb [\d.]+ [\d.]+ [\d.]+ \/ 0\.08\)/);
    expect(await botonApariencia(page).evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(fondoToolbar);
  });

  test('el menú se usa con el teclado y Esc devuelve el foco al botón', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { storage: { [CLAVE]: cache('Claro') } });
    await botonApariencia(page).focus();
    await page.keyboard.press('Enter');
    await expect(menu(page)).toBeVisible();
    // El foco empieza en la opción elegida.
    await expect(menu(page).getByRole('menuitemradio', { name: 'Claro' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu(page).getByRole('menuitemradio', { name: 'Oscuro' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(menu(page).getByRole('menuitem', { name: 'Más opciones de apariencia' })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(menu(page).getByRole('menuitemradio', { name: 'Claro' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(menu(page).getByRole('menuitem', { name: 'Más opciones de apariencia' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(botonApariencia(page)).toBeFocused();

    // Enter sobre una opción la elige, cierra el menú y devuelve el foco.
    await page.keyboard.press('Enter');
    await expect(menu(page).getByRole('menuitemradio', { name: 'Claro' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');
    await expect(menu(page)).toBeHidden();
    await expect(botonApariencia(page)).toBeFocused();
  });

  for (const ancho of [1440, 390]) {
    test(`"Más opciones de apariencia" abre Mi cuenta con la sección a la vista (${ancho} px)`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ancho > 1000 ? 900 : 844 });
      await abrir(page, 'liquidaciones/historial');
      await botonApariencia(page).click();
      await menu(page).getByRole('menuitem', { name: 'Más opciones de apariencia' }).click();
      await expect(page).toHaveURL(/#\/mi-cuenta$/);
      const titulo = page.getByRole('heading', { name: 'Apariencia', level: 2 });
      await expect(titulo).toBeFocused();
      await expect(titulo).toBeInViewport();
      // Sin nada encima (S12-D2: a 390 lo tapaba el encabezado sticky). Con poll: el scroll puede ser suave.
      await expect.poll(() => titulo.evaluate((el) => {
        const caja = el.getBoundingClientRect();
        const arriba = document.elementFromPoint(caja.left + 8, caja.top + caja.height / 2);
        return !!arriba && el.contains(arriba);
      })).toBe(true);
    });
  }

  test('"Apariencia" va entre Notificaciones y App, con 3 grupos con nombre que se manejan con las flechas', async ({ page }) => {
    await abrir(page, 'mi-cuenta', { storage: { [CLAVE]: cache('Claro', null, false) } });
    await expect(page.locator('.cc-cuenta-titulo')).toHaveText(['Perfil', 'Seguridad', 'Notificaciones', 'Apariencia', 'App']);
    const modo = seccion(page).getByRole('radiogroup', { name: 'Modo' });
    const contrasteGrupo = seccion(page).getByRole('radiogroup', { name: 'Alto contraste' });
    const acento = seccion(page).getByRole('radiogroup', { name: 'Color de acento' });
    await expect(modo).toBeVisible();
    await expect(contrasteGrupo).toBeVisible();
    await expect(acento).toBeVisible();

    // Modo: flechas entre los radios.
    await modo.getByRole('radio', { name: 'Claro' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(modo.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
    await expect(html(page)).toHaveAttribute('data-tema', 'oscuro');

    // Color de acento: cada muestra con su nombre visible.
    const opciones = acento.locator('.cc-acento-opcion');
    await expect(opciones).toHaveCount(7);
    await expect(opciones.locator('.cc-acento-nombre'))
      .toHaveText(['Predeterminado (Esmeralda)', 'Esmeralda', 'Cian', 'Azul', 'Índigo', 'Violeta', 'Grafito']);
    await acento.getByRole('radio', { name: 'Cian' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(acento.getByRole('radio', { name: 'Azul' })).toBeChecked();
    await expect(html(page)).toHaveAttribute('data-acento', 'azul');

    // Alto contraste: de "Desactivado" a "Activado" con la flecha.
    await contrasteGrupo.getByRole('radio', { name: 'Desactivado' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(contrasteGrupo.getByRole('radio', { name: 'Activado', exact: true })).toBeChecked();
    await expect(html(page)).toHaveAttribute('data-contraste', 'alto');
  });

  test('con alto contraste, las muestras siguen con foco y aparece la nota', async ({ page }) => {
    await abrir(page, 'mi-cuenta', { storage: { [CLAVE]: cache('Claro', null, true) } });
    await expect(html(page)).toHaveAttribute('data-contraste', 'alto');
    await expect(seccion(page).locator('[data-nota="contraste"]')).toBeVisible();
    const violeta = seccion(page).getByRole('radio', { name: 'Violeta' });
    await violeta.focus();
    await expect(violeta).toBeFocused();
    await page.keyboard.press('Space');
    await expect(violeta).toBeChecked();
    await expect.poll(() => colorDe(page, 'var(--accent-color)')).toBe('rgb(30, 64, 175)');
  });

  test('el Admin ve la nota del color del cliente; el usuario de un cliente, no', async ({ page }) => {
    await abrir(page, 'mi-cuenta', { usuario: DEMO_ADMIN });
    await expect(seccion(page).locator('[data-nota="admin"]')).toBeVisible();
    await expect(seccion(page).locator('.cc-acento-opcion').first().locator('.cc-acento-nombre')).toHaveText('Predeterminado (Esmeralda)');
    await page.evaluate((usuario) => localStorage.setItem('currentUser', usuario), JSON.stringify(DEMO_USER));
    await page.reload();
    await expect(seccion(page)).toBeVisible();
    await expect(seccion(page).locator('[data-nota="admin"]')).toHaveCount(0);
  });

  test('cliente-panel guarda el color en el alta y en la edición; la grilla y el selector muestran el punto', async ({ page }) => {
    const lista = clientesConColor();
    const cuerpos: Record<string, unknown>[] = [];
    await abrir(page, 'admin-clientes', {
      usuario: DEMO_ADMIN,
      overrides: {
        ...clientesApi(lista),
        'POST /api/Clientes': async (route: Route) => {
          const body = route.request().postDataJSON();
          cuerpos.push(body);
          const nuevo = {
            id: 'c0000000-0000-4000-8000-000000000009', nombre: body.nombre, cuit: null, emailContacto: null, activo: true,
            fechaAltaUtc: '2026-12-12T12:00:00Z', cantidadUsuarios: 0, cantidadLiquidaciones: 0, ultimaCargaUtc: null,
            notas: null, fechaSuspensionUtc: null, acento: body.acento,
          } as ClienteMock;
          lista.push(nuevo);
          await fulfillJson(route, 200, ok(nuevo));
        },
      },
    });
    const filas = page.locator('.cc-clientes-grilla .dx-data-row');
    await expect(filas).toHaveCount(3);
    // Punto en la grilla: los dos clientes con color.
    await expect(page.locator('.cc-clientes-grilla .cc-cliente-celda .cc-punto-color:not(.cc-punto-color-vacio)')).toHaveCount(2);

    // Alta con color.
    await page.locator('.cc-clientes-agregar').click();
    const panel = page.locator('cliente-panel .cc-usuario-panel.is-abierto');
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await expect(panel.getByRole('radiogroup', { name: 'Color' })).toBeVisible();
    await expect(panel.getByRole('radio', { name: 'Sin color' })).toBeChecked();
    await panel.locator('input[name="nombre"]').fill('Empresa Índigo SA');
    await panel.locator('.cc-acento-opcion[data-acento="indigo"]').click();
    await panel.getByRole('button', { name: 'Crear cliente', exact: true }).click();
    await expect.poll(() => cuerpos.length).toBe(1);
    expect(cuerpos[0]).toMatchObject({ nombre: 'Empresa Índigo SA', acento: 'Indigo' });
    await expect(panel).toHaveAttribute('data-modo', 'ver');
    await expect(panel.locator('.cc-cliente-color-dato')).toContainText('Índigo');
    await expect(filas.filter({ hasText: 'Empresa Índigo SA' }).locator('.cc-punto-color:not(.cc-punto-color-vacio)')).toHaveCount(1);

    // Edición: "Sin color" borra el color (el PUT lo manda siempre).
    const kiosco = lista[2];
    await filas.filter({ hasText: kiosco.nombre }).click();
    await expect(panel.locator('.cc-cliente-color-dato')).toContainText('Cian');
    await panel.getByRole('button', { name: 'Editar', exact: true }).click();
    await expect(panel.getByRole('radio', { name: 'Cian' })).toBeChecked();
    const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url() === `${API}/api/Clientes/${kiosco.id}`);
    await panel.locator('.cc-acento-opcion[data-acento="ninguno"]').click();
    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();
    expect((await put).postDataJSON()).toMatchObject({ nombre: kiosco.nombre, acento: null });
    await expect(panel.locator('.cc-cliente-color-dato')).toContainText('Sin color');
    await expect(filas.filter({ hasText: kiosco.nombre }).locator('.cc-punto-color:not(.cc-punto-color-vacio)')).toHaveCount(0);

    // Selector del toolbar: punto en las opciones con color.
    await selectorToolbar(page).locator('input.dx-texteditor-input').click();
    const opcionDemo = page.locator(`.cc-selector-cliente-lista .cc-selector-cliente-opcion[data-cliente-id="${CLIENTE_DEMO.id}"]`).filter({ visible: true });
    await expect(opcionDemo.locator('.cc-punto-color:not(.cc-punto-color-vacio)')).toHaveCount(1);
  });
});
