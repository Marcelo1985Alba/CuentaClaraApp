import { expect, Locator, Page, Route, test } from '@playwright/test';
import {
  ApiOverrides, CLAVE_ADMIN_CLIENTE, CLIENTE_DEMO, consentRecord, DEMO_ADMIN, fulfillJson, liquidacionSintetica,
  LiquidacionMock, mockClientes, mockLiquidaciones, mockRegistro, mockResumen, mockUsuarios, ok, RESUMEN_LIQUIDACIONES,
  ROLES_MOCK, setupPage, UsuarioMock,
} from './support';

/**
 * SPEC 10: botones y grillas modernas.
 * Primario marino (invertido en oscuro), 32 px y 8 px de radio, una jerarquía fija por zona, `confirmar()` con verbos y
 * grillas sobrias (sin marco ni líneas verticales, encabezado de 36 px, filas de 44 / 56 px y la fila elegida con barra).
 * La API está mockeada; el login no cambia (lo cubre login.spec.ts).
 */

// ---------- Datos ----------

const LIQUIDACIONES: LiquidacionMock[] = [
  { ...liquidacionSintetica(0), procesadora: 'MercadoPago', numeroLiquidacion: 'MP-2026-0001', sinClasificar: 1 },
  { ...liquidacionSintetica(1), procesadora: 'Payway', numeroLiquidacion: 'PW-2026-0002', sinClasificar: 0 },
  { ...liquidacionSintetica(2), procesadora: 'Getnet', numeroLiquidacion: 'GN-2026-0003', sinClasificar: 0 },
];

const PLAN_CUENTAS = [
  ['VentasBrutas', 'Ventas brutas', 'Venta'],
  ['DevolucionesContracargos', 'Devoluciones y contracargos', 'Ajuste'],
  ['Arancel', 'Arancel / comisión', 'Gasto'],
  ['IvaCreditoFiscal', 'IVA crédito fiscal', 'Impuesto'],
].map(([categoria, nombre, tipo]) => ({ categoria, tipo, codigo: '', nombre }));

function concepto(orden: number, conceptoOriginal: string, importe: number, categoria: string, tipo: string) {
  return {
    id: `30000000-0000-4000-8000-00000000000${orden}`, orden, fecha: '2026-11-28', conceptoOriginal, referencia: `OP-${orden}`,
    importe, categoria, tipo, clasificadoManual: false, cuentaCodigo: null, cuentaNombre: null,
  };
}

function detalle(l: LiquidacionMock) {
  return {
    id: l.id, procesadora: l.procesadora, formato: 'Pdf', numeroLiquidacion: l.numeroLiquidacion, fechaLiquidacion: '2026-11-30',
    periodoDesde: '2026-11-01', periodoHasta: '2026-11-30', numeroComercio: '123456', importeBruto: 10000, importeNeto: 8700,
    netoCalculado: 8700, diferencia: 0, totalDeducciones: -1300, nombreArchivo: 'liquidacion.pdf', subidoPor: l.subidoPor,
    fechaCarga: l.fechaCarga,
    conceptos: [
      concepto(1, 'Venta con tarjeta de crédito', 10000, 'VentasBrutas', 'Venta'),
      concepto(2, 'Comisión por venta', -1000, 'Arancel', 'Gasto'),
      concepto(3, 'Concepto de ejemplo sin regla', -300, 'SinClasificar', 'SinClasificar'),
    ],
  };
}

const ANA: UsuarioMock = {
  id: '20000000-0000-4000-8000-000000000001', userName: 'ana.perez', email: 'ana.perez@example.com', firstName: 'Ana',
  lastName: 'Pérez', phoneNumber: '1155551111', imageUrl: '', roles: ['Cliente'], clienteId: CLIENTE_DEMO.id,
  clienteNombre: CLIENTE_DEMO.nombre,
};

function api(overrides: ApiOverrides = {}): ApiOverrides {
  const usuarios = [{ ...DEMO_ADMIN } as UsuarioMock, { ...ANA }];
  return {
    'GET /api/Liquidaciones': mockLiquidaciones({ items: LIQUIDACIONES, puedeBorrar: true }),
    'GET /api/Liquidaciones/resumen': mockResumen(RESUMEN_LIQUIDACIONES),
    ...Object.fromEntries(LIQUIDACIONES.map((l) => [`GET /api/Liquidaciones/${l.id}`, (route: Route) => fulfillJson(route, 200, ok(detalle(l)))])),
    'GET /api/PlanCuentas': (route) => fulfillJson(route, 200, ok({ puedeEditar: true, cuentas: PLAN_CUENTAS })),
    'GET /api/Users': mockUsuarios({ usuarios }),
    'GET /api/Roles': (route) => fulfillJson(route, 200, ok(ROLES_MOCK)),
    'GET /api/Clientes': mockClientes(),
    'GET /api/Registro': mockRegistro(),
    ...overrides,
  };
}

async function preparar(page: Page, tema: 'light' | 'dark' = 'light', extra: Record<string, string> = {}): Promise<void> {
  const valores: Record<string, string> = {
    'cc-consent': consentRecord('denied'),
    currentUser: JSON.stringify(DEMO_ADMIN),
    [CLAVE_ADMIN_CLIENTE]: JSON.stringify(CLIENTE_DEMO),
    'app-theme': tema,
    'cc-usuarios-vista': 'grilla',
    ...extra,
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
}

async function abrir(page: Page, ruta: string, tema: 'light' | 'dark' = 'light', overrides: ApiOverrides = {}): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupPage(page, api(overrides));
  await preparar(page, tema);
  await page.goto(`/#/${ruta}`);
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator('grid-skeleton')).toHaveCount(0, { timeout: 20_000 });
}

// ---------- Medición ----------

interface Estilo {
  alto: number;
  radio: string;
  fondo: string;
  texto: string;
}

async function estilo(locator: Locator): Promise<Estilo> {
  return locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const texto = el.querySelector('.dx-button-text') ?? el;
    return { alto: el.getBoundingClientRect().height, radio: cs.borderTopLeftRadius, fondo: cs.backgroundColor, texto: getComputedStyle(texto).color };
  });
}

/** Contraste del texto del botón contra su fondo efectivo (subiendo por los ancestros si es transparente). */
async function contraste(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    const rgba = (c: string): number[] => (c.match(/[\d.]+/g) ?? ['0', '0', '0', '0']).map(Number);
    const fondoDe = (nodo: Element | null): number[] => {
      for (let n = nodo; n; n = n.parentElement) {
        const [r, g, b, a = 1] = rgba(getComputedStyle(n).backgroundColor);
        if (a > 0.9) {
          return [r, g, b];
        }
      }
      return [255, 255, 255];
    };
    const lum = ([r, g, b]: number[]): number => {
      const c = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const texto = el.querySelector('.dx-button-text') ?? el;
    const [l1, l2] = [lum(rgba(getComputedStyle(texto).color)), lum(fondoDe(el))].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  });
}

const primarioEncabezado = (page: Page) => page.locator('.cc-encabezado-acciones dx-button.dx-button-default');
const filas = (page: Page, raiz: string) => page.locator(`${raiz} .dx-datagrid-rowsview .dx-data-row`);

// ======================================================================================================
// Botones
// ======================================================================================================

test.describe('Botones (SPEC 10)', () => {
  for (const [tema, fondo, texto] of [
    ['light', 'rgb(15, 23, 42)', 'rgb(255, 255, 255)'],
    ['dark', 'rgb(241, 245, 249)', 'rgb(15, 23, 42)'],
  ] as const) {
    test(`primario marino (${tema}): colores, 32 px y 8 px de radio`, async ({ page }) => {
      await abrir(page, 'liquidaciones/historial', tema);
      const e = await estilo(primarioEncabezado(page));
      expect(e).toMatchObject({ alto: 32, radio: '8px', fondo, texto });
    });
  }

  test('los botones de pantallas, paneles y toolbar miden 32 px; tema e idioma con 10 px de radio', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    for (const boton of await page.locator('.cc-encabezado-acciones dx-button').all()) {
      expect(await estilo(boton)).toMatchObject({ alto: 32, radio: '8px' });
    }
    for (const boton of await page.locator('.cc-toolbar-acciones .dx-button:not(.user-button .dx-button)').all()) {
      expect(await estilo(boton)).toMatchObject({ alto: 32, radio: '10px' });
    }
    await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
    const pie = page.locator('usuario-panel .cc-usuario-panel-acciones');
    await expect(pie.locator('.cc-usuario-editar')).toBeVisible();
    for (const boton of await pie.locator('dx-button').all()) {
      expect(await estilo(boton)).toMatchObject({ alto: 32, radio: '8px' });
    }
    expect(await estilo(page.locator('usuario-panel .cc-panel-cerrar'))).toMatchObject({ alto: 32 });
  });

  test('los editores de un panel no crecen: el select de Cliente y su botón conservan el alto compacto', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
    await page.locator('usuario-panel .cc-usuario-editar').click();
    const select = page.locator('usuario-panel dx-select-box').first();
    await expect(select).toBeVisible();
    expect((await select.boundingBox())!.height).toBeLessThanOrEqual(26);
    expect((await select.locator('.dx-dropdowneditor-button').boundingBox())!.height).toBeLessThanOrEqual(24);
  });

  test('los filtros del encabezado y el selector de vista miden 32 px', async ({ page }) => {
    for (const ruta of ['liquidaciones/historial', 'admin-users-list', 'admin-clientes', 'admin-registro']) {
      await abrir(page, ruta);
      const editores = page.locator('.cc-encabezado-filtros .dx-texteditor');
      expect(await editores.count()).toBeGreaterThan(0);
      for (const editor of await editores.all()) {
        expect(Math.round((await editor.boundingBox())!.height), ruta).toBe(32);
      }
      if (ruta === 'admin-users-list') {
        expect(Math.round((await page.locator('.cc-vista-selector').boundingBox())!.height)).toBe(32);
        // El segmento activo se distingue con un anillo slate de 3:1 o más contra el riel, no solo con la superficie.
        const anillo = await page.locator('.cc-vista-boton.is-activo').evaluate((el) => getComputedStyle(el).boxShadow);
        expect(anillo).toContain('rgb(100, 116, 139)');
      }
      if (ruta === 'liquidaciones/historial') {
        // Los selects con etiqueta flotante y la búsqueda quedan alineados por abajo.
        const abajo = async (sel: string) => Math.round((await page.locator(sel).boundingBox())!.y + (await page.locator(sel).boundingBox())!.height);
        expect(await abajo('.cc-filtro-periodo')).toBe(await abajo('.cc-filtro-busqueda'));
      }
    }
  });

  test('presión: el botón se achica a 0,97 mientras se presiona, y con movimiento reducido no', async ({ page }) => {
    for (const reducido of [false, true]) {
      await page.emulateMedia({ reducedMotion: reducido ? 'reduce' : 'no-preference' });
      await abrir(page, 'admin-users-list');
      const boton = page.locator('.cc-usuarios-agregar');
      const caja = (await boton.boundingBox())!;
      await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
      await page.mouse.down();
      await expect(boton).toHaveClass(/dx-state-active/);
      await expect
        .poll(() => boton.evaluate((el) => getComputedStyle(el).transform))
        .toBe(reducido ? 'none' : 'matrix(0.97, 0, 0, 0.97, 0, 0)');
      // Se suelta afuera, así no abre el alta.
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
  });

  test('ningún botón interno lleva el borde vivo; el login lo conserva',async ({ page }) => {
    for (const ruta of ['liquidaciones/historial', 'admin-users-list', 'admin-role-list', 'admin-clientes']) {
      await abrir(page, ruta);
      await expect(page.locator('.layout-contenido .cc-borde-vivo')).toHaveCount(0);
    }
    await page.evaluate(() => localStorage.removeItem('currentUser'));
    await page.goto('/#/auth/login');
    await expect(page.locator('.btn-sign-in')).toHaveClass(/cc-borde-vivo/);
  });

  for (const tema of ['light', 'dark'] as const) {
    test(`contraste de 4,5:1 o más en cada variante, en reposo y con hover (${tema})`, async ({ page }) => {
      await abrir(page, 'admin-users-list', tema);
      await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
      const panel = page.locator('usuario-panel');
      await expect(panel.locator('.cc-usuario-editar')).toBeVisible();
      await page.waitForTimeout(500);
      const variantes: [string, Locator][] = [
        ['primario', page.locator('.cc-usuarios-agregar')],
        ['terciario', page.locator('.cc-encabezado-acciones dx-button').nth(1)],
        ['secundario', panel.locator('.cc-usuario-restablecer')],
        ['peligro', panel.locator('.cc-usuario-borrar-boton .dx-button')],
      ];
      for (const [nombre, boton] of variantes) {
        await page.mouse.move(5, 895);
        expect(await contraste(boton), `${nombre} en reposo`).toBeGreaterThanOrEqual(4.5);
        await boton.hover();
        await page.waitForTimeout(250);
        expect(await contraste(boton), `${nombre} con hover`).toBeGreaterThanOrEqual(4.5);
      }
      await panel.locator('.cc-usuario-borrar-boton .dx-button').click();
      const borrar = page.locator('.dx-dialog-button').filter({ hasText: 'Borrar' });
      await expect(borrar).toBeVisible();
      expect(await contraste(borrar), 'peligro relleno').toBeGreaterThanOrEqual(4.5);
      await borrar.hover();
      await page.waitForTimeout(250);
      expect(await contraste(borrar), 'peligro relleno con hover').toBeGreaterThanOrEqual(4.5);
    });
  }

  test('un solo primario por zona: encabezado, pie del panel y estado de error', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    const rellenos = (zona: string) => page.locator(`${zona} .dx-button-mode-contained.dx-button-default:visible`);
    await expect(rellenos('.cc-encabezado-acciones')).toHaveCount(1);
    await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
    await expect(page.locator('usuario-panel .cc-usuario-editar')).toBeVisible();
    await expect(rellenos('.cc-usuario-panel-acciones')).toHaveCount(1);
    await page.locator('usuario-panel .cc-usuario-editar').click();
    await expect(rellenos('.cc-usuario-panel-acciones')).toHaveCount(1);

    await abrir(page, 'liquidaciones/historial', 'light', {
      'GET /api/Liquidaciones': (route) => fulfillJson(route, 500, { success: false, message: 'Error', errors: [], data: null }),
    });
    const reintentar = page.locator('cc-estado-vacio dx-button').filter({ hasText: 'Reintentar' }).first();
    await expect(reintentar).toBeVisible();
    await expect(reintentar).toHaveClass(/dx-button-mode-outlined/);
    await expect(page.locator('cc-estado-vacio .dx-button-mode-contained.dx-button-default:visible')).toHaveCount(0);
  });

  test('pie del panel de usuario: [Borrar] a la izquierda y el primario a la derecha, después de Cancelar', async ({ page }) => {
    await abrir(page, 'admin-users-list');
    await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
    const panel = page.locator('usuario-panel');
    await expect(panel.locator('.cc-usuario-editar')).toBeVisible();
    const x = async (sel: string) => (await panel.locator(sel).boundingBox())!.x;
    expect(await x('.cc-usuario-borrar-boton .dx-button')).toBeLessThan(await x('.cc-usuario-restablecer'));
    expect(await x('.cc-usuario-restablecer')).toBeLessThan(await x('.cc-usuario-editar'));
    await panel.locator('.cc-usuario-editar').click();
    const cancelar = panel.locator('.cc-usuario-panel-acciones dx-button').filter({ hasText: 'Cancelar' });
    await expect(cancelar).toBeVisible();
    expect((await cancelar.boundingBox())!.x).toBeLessThan((await panel.locator('cc-boton-estado.cc-usuario-guardar').boundingBox())!.x);
  });

  test('al guardar, el botón con estado se pinta de esmeralda durante el éxito', async ({ page }) => {
    await abrir(page, 'admin-users-list', 'light', {
      [`PUT /api/Users/${ANA.id}`]: (route) => fulfillJson(route, 200, ok({ ...ANA })),
    });
    await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
    await page.locator('usuario-panel .cc-usuario-editar').click();
    const guardar = page.locator('usuario-panel cc-boton-estado.cc-usuario-guardar dx-button');
    await expect(guardar).toBeVisible();
    await guardar.click();
    await expect(guardar).toHaveAttribute('data-estado', 'exito');
    // El fondo pasa con una transición: se espera al valor final.
    await expect.poll(async () => (await estilo(guardar)).fondo, { timeout: 1000 }).toBe('rgb(4, 120, 87)');
  });

  test('diálogos: Cancelar y el verbo, borrar en rojo con el foco en Cancelar, y Esc cancela', async ({ page }) => {
    const borrados: string[] = [];
    await abrir(page, 'admin-users-list', 'light', {
      [`DELETE /api/Users/${ANA.id}`]: async (route) => {
        borrados.push(route.request().url());
        await fulfillJson(route, 200, ok(null));
      },
    });
    await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
    await page.locator('usuario-panel .cc-usuario-borrar-boton .dx-button').click();
    const botones = page.locator('.dx-dialog-button');
    await expect(botones).toHaveText(['Cancelar', 'Borrar']);
    expect((await estilo(botones.nth(1))).fondo).toBe('rgb(185, 28, 28)');
    await expect(botones.nth(0)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.dx-dialog-button:visible')).toHaveCount(0);
    expect(borrados).toEqual([]);
  });
});

// ======================================================================================================
// Grillas
// ======================================================================================================

test.describe('Grillas (SPEC 10)', () => {
  const GRILLAS: [string, string, number][] = [
    ['liquidaciones/historial', '.cc-historial', 44],
    ['liquidaciones/plan-cuentas', '.cc-plan-cuentas', 44],
    ['admin-users-list', '.cc-usuarios-grilla', 56],
    ['admin-clientes', '.cc-clientes-grilla', 56],
    ['admin-registro', '.cc-registro-grilla', 44],
  ];

  for (const [ruta, raiz, alto] of GRILLAS) {
    test(`${ruta}: sin marco, sin líneas verticales ni cebra; encabezado de 36 px y filas de ${alto} px o más`, async ({ page }) => {
      await abrir(page, ruta);
      const grilla = page.locator(`${raiz} .cc-grilla, ${raiz}.cc-grilla`).first();
      await expect(grilla).toBeVisible();
      const medidas = await grilla.evaluate((g) => {
        const celdas = Array.from(g.querySelectorAll('.dx-header-row > td, .dx-data-row > td')) as HTMLElement[];
        const encabezado = g.querySelector('.dx-header-row > td') as HTMLElement;
        const cs = getComputedStyle(encabezado);
        return {
          lados: Math.max(...celdas.map((td) => parseFloat(getComputedStyle(td).borderLeftWidth) + parseFloat(getComputedStyle(td).borderRightWidth))),
          alternas: g.querySelectorAll('.dx-row-alt').length,
          marco: g.querySelector('.dx-datagrid-borders') !== null,
          encabezado: { alto: encabezado.getBoundingClientRect().height, letra: cs.fontSize, peso: cs.fontWeight },
          filas: (Array.from(g.querySelectorAll('.dx-datagrid-rowsview .dx-data-row')) as HTMLElement[]).map((f) => Math.round(f.getBoundingClientRect().height)),
        };
      });
      expect(medidas.lados).toBe(0);
      expect(medidas.alternas).toBe(0);
      expect(medidas.marco).toBe(false);
      expect(medidas.encabezado).toEqual({ alto: 36, letra: '12px', peso: '600' });
      expect(medidas.filas.length).toBeGreaterThan(0);
      expect(Math.min(...medidas.filas)).toBeGreaterThanOrEqual(alto);
      if (ruta !== 'admin-registro') {
        expect(medidas.filas.every((h) => h === alto)).toBe(true);
      }
    });
  }

  for (const tema of ['light', 'dark'] as const) {
    test(`encabezado de columnas con 4,5:1 o más (${tema})`, async ({ page }) => {
      await abrir(page, 'liquidaciones/historial', tema);
      const encabezado = page.locator('.cc-historial .dx-header-row > td').first();
      expect(await contraste(encabezado)).toBeGreaterThanOrEqual(4.5);
    });
  }

  test('hover neutro (no esmeralda) y fila elegida con barra de 3 px en Historial, Usuarios y Clientes', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    const fila = filas(page, '.cc-historial').nth(1);
    const fondo = (f: Locator) => f.locator('td').nth(1).evaluate((td) => getComputedStyle(td).backgroundColor);
    const enReposo = await fondo(fila);
    await fila.hover();
    await expect(fila).toHaveClass(/dx-state-hover/);
    await expect.poll(() => fondo(fila)).not.toBe(enReposo);
    const [r, g, b] = await fila.locator('td').nth(1).evaluate((td) => {
      // color-mix() se computa como color(srgb r g b) con canales de 0 a 1.
      const valor = getComputedStyle(td).backgroundColor;
      const canales = (valor.match(/[\d.]+/g) ?? []).map(Number);
      return valor.startsWith('color(') ? canales.slice(0, 3).map((c) => c * 255) : canales.slice(0, 3);
    });
    expect(Math.abs(r - g)).toBeLessThanOrEqual(8);
    expect(Math.abs(g - b)).toBeLessThanOrEqual(8);

    const barra = (f: Locator) => f.locator('td').first().evaluate((td) => getComputedStyle(td).boxShadow);
    await filas(page, '.cc-historial').first().locator('td').first().click();
    await expect(page.locator('liquidacion-panel .panel.open')).toBeVisible();
    expect(await barra(filas(page, '.cc-historial').first())).toContain('3px 0px 0px 0px inset');

    for (const [ruta, raiz, texto] of [['admin-users-list', '.cc-usuarios-grilla', 'Ana Pérez'], ['admin-clientes', '.cc-clientes-grilla', CLIENTE_DEMO.nombre]]) {
      await abrir(page, ruta);
      const elegida = filas(page, raiz).filter({ hasText: texto });
      await elegida.locator('td').first().click();
      await expect(elegida).toHaveClass(/cc-fila-elegida/);
      await expect(elegida).toHaveAttribute('aria-selected', 'true');
      expect(await barra(elegida)).toContain('3px 0px 0px 0px inset');
      await expect(page.locator(`${raiz} .cc-fila-elegida`)).toHaveCount(1);
      await page.locator('.cc-panel-cerrar').first().click();
      await expect(page.locator(`${raiz} .cc-fila-elegida`)).toHaveCount(0);
      await expect(page.locator(`${raiz} [aria-selected="true"]`)).toHaveCount(0);
    }
  });

  test('la superficie termina en la última fila: sin línea suelta y con las esquinas de la tarjeta', async ({ page }) => {
    await abrir(page, 'admin-clientes', 'dark');
    const celdas = filas(page, '.cc-clientes-grilla').last().locator('td');
    await expect(celdas.first()).toBeVisible();
    const estiloCelda = (td: Locator) => td.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { borde: cs.borderBottomColor, izquierda: cs.borderBottomLeftRadius };
    });
    const primera = await estiloCelda(celdas.first());
    expect(primera.borde).toBe('rgba(0, 0, 0, 0)');
    expect(primera.izquierda).toBe('14px');
    // Las demás filas conservan su separador.
    const otra = await estiloCelda(filas(page, '.cc-clientes-grilla').first().locator('td').first());
    expect(otra.borde).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('conceptos del panel: sin paginador con una sola página, y Borrar a la izquierda de las descargas', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    await filas(page, '.cc-historial').first().locator('td').first().click();
    const panel = page.locator('liquidacion-panel .panel.open');
    await expect(panel.locator('.cc-conceptos-grid .dx-data-row')).toHaveCount(3);
    await expect(panel.locator('.dx-datagrid-pager')).toBeHidden();
    const x = async (nombre: string) => (await panel.getByRole('button', { name: nombre, exact: true }).boundingBox())!.x;
    expect(await x('Borrar')).toBeLessThan(await x('Descargar original'));
    expect(await x('Descargar original')).toBeLessThan(await x('Descargar Excel'));
  });

  test('columnas ocultas: un chevron de 28 px con nombre accesible en español, no el "…" de acciones', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, 'liquidaciones/historial');
    const celda = filas(page, '.cc-historial').first().locator('td.dx-command-adaptive');
    await expect(celda).toHaveAttribute('aria-label', 'Ver los datos ocultos de la fila');
    const boton = celda.locator('.dx-datagrid-adaptive-more');
    const caja = (await boton.boundingBox())!;
    expect(Math.round(caja.width)).toBe(28);
    expect(Math.round(caja.height)).toBe(28);
    const glifo = await boton.evaluate((el) => getComputedStyle(el, '::before').content);
    expect(glifo).toBe('"\uf016"');
  });

  test('importes con cifras tabulares y alineados a la derecha', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    const neto = filas(page, '.cc-historial').first().locator('td').filter({ hasText: '900,00' });
    const cs = await neto.evaluate((td) => ({ numeros: getComputedStyle(td).fontVariantNumeric, alineado: getComputedStyle(td).textAlign }));
    expect(cs.numeros).toContain('tabular-nums');
    expect(cs.alineado).toBe('right');
  });

  for (const [ruta, raiz, clave] of [
    ['admin-users-list', '.cc-usuarios-grilla', 'GET /api/Users'],
    ['admin-clientes', '.cc-clientes-grilla', 'GET /api/Clientes'],
    ['admin-registro', '.cc-registro-grilla', 'GET /api/Registro'],
  ] as const) {
    test(`skeleton alineado con la primera fila real (±2 px) en ${ruta}`, async ({ page }) => {
      const real = api()[clave];
      let soltar: () => void = () => undefined;
      const espera = new Promise<void>((r) => { soltar = r; });
      await page.setViewportSize({ width: 1440, height: 900 });
      await setupPage(page, api({
        [clave]: async (route) => {
          await espera;
          await real(route);
        },
      }));
      await preparar(page);
      await page.goto(`/#/${ruta}`);
      await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 20_000 });
      const filaSkeleton = page.locator('grid-skeleton .grid-skeleton-row:not(.grid-skeleton-row-head)').first();
      await expect(filaSkeleton).toBeVisible();
      await page.waitForTimeout(400);
      const ySkeleton = (await filaSkeleton.boundingBox())!.y;
      soltar();
      await expect(page.locator('grid-skeleton')).toHaveCount(0, { timeout: 20_000 });
      const yReal = (await filas(page, raiz).first().boundingBox())!.y;
      expect(Math.abs(ySkeleton - yReal)).toBeLessThanOrEqual(2);
    });
  }

  test('con colores forzados, los botones tienen borde y la fila elegida se distingue', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await abrir(page, 'admin-users-list');
    const borde = await page.locator('.cc-usuarios-agregar').evaluate((el) => getComputedStyle(el).borderTopStyle);
    expect(borde).toBe('solid');
    const elegida = filas(page, '.cc-usuarios-grilla').filter({ hasText: 'Ana Pérez' });
    await elegida.locator('td').first().click();
    await expect(elegida).toHaveClass(/cc-fila-elegida/);
    expect(await elegida.locator('td').first().evaluate((td) => getComputedStyle(td).borderLeftWidth)).toBe('3px');
  });
});
