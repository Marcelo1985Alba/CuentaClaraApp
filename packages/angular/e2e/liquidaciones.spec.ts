import { expect, Locator, Page, test } from '@playwright/test';
import {
  API, ApiOverrides, consentRecord, fail, fulfillFile, fulfillJson, LiquidacionMock, mockLiquidaciones, mockResumen,
  multipartFields, ok, setupPage, DEMO_USER,
} from './support';

// Liquidaciones de procesadoras de pago (SPEC 03, Q2 y criterios de "Pantallas"): asistente de importación,
// historial y plan de cuentas. Servidor: configuración "e2e". API mockeada con page.route y gtag.js stubeado.

const LIQUIDACION_ID = '7d0c2b4e-1f3a-4c5d-9e8f-0a1b2c3d4e5f';
const EXISTENTE_ID = 'b2c4e6f8-0a1b-4c3d-8e5f-6a7b8c9d0e1f';
const NUMERO = 'MP-E2E-0001';
const CONCEPTO_SIN_REGLA = 'Concepto de ejemplo sin regla';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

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

function concepto(orden: number, conceptoOriginal: string, importe: number, categoria: string, id: string | null = null) {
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

// Vista previa de `leer` (conceptos con id null): cuadra y tiene un concepto sin regla.
const PREVIEW = {
  procesadora: 'MercadoPago',
  formato: 'Pdf',
  numeroLiquidacion: NUMERO,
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
    concepto(1, 'Venta con tarjeta de crédito', 10000, 'VentasBrutas'),
    concepto(2, 'Comisión por venta', -1000, 'Arancel'),
    concepto(3, CONCEPTO_SIN_REGLA, -300, 'SinClasificar'),
  ],
};

function detalle(id: string) {
  return {
    ...PREVIEW,
    id,
    nombreArchivo: 'liquidacion-mp.pdf',
    subidoPor: `${DEMO_USER.firstName} ${DEMO_USER.lastName}`,
    fechaCarga: '2026-12-01T12:00:00Z',
    conceptos: PREVIEW.conceptos.map((c, i) => ({ ...c, id: `${id.slice(0, -1)}${i + 1}` })),
  };
}

function resumen(id: string) {
  return {
    id,
    procesadora: PREVIEW.procesadora,
    numeroLiquidacion: PREVIEW.numeroLiquidacion,
    fechaLiquidacion: PREVIEW.fechaLiquidacion,
    numeroComercio: PREVIEW.numeroComercio,
    importeBruto: PREVIEW.importeBruto,
    totalDeducciones: PREVIEW.totalDeducciones,
    importeNeto: PREVIEW.importeNeto,
    sinClasificar: 1,
    subidoPor: `${DEMO_USER.firstName} ${DEMO_USER.lastName}`,
    fechaCarga: '2026-12-01T12:00:00Z',
  };
}

/** Mock de la API de liquidaciones y plan de cuentas (más los overrides de cada test). */
function liquidacionesApi(
  { puedeBorrar = false, puedeEditar = false }: { puedeBorrar?: boolean; puedeEditar?: boolean } = {},
  overrides: ApiOverrides = {},
): ApiOverrides {
  return {
    'GET /api/PlanCuentas': (route) => fulfillJson(route, 200, ok({ puedeEditar, cuentas: PLAN_CUENTAS })),
    // Contrato paginado del SPEC 07: { puedeBorrar, items, total } y el resumen de los KPIs.
    'GET /api/Liquidaciones': mockLiquidaciones({ puedeBorrar, items: [resumen(LIQUIDACION_ID) as LiquidacionMock] }),
    'GET /api/Liquidaciones/resumen': mockResumen(),
    [`GET /api/Liquidaciones/${LIQUIDACION_ID}`]: (route) => fulfillJson(route, 200, ok(detalle(LIQUIDACION_ID))),
    [`GET /api/Liquidaciones/${EXISTENTE_ID}`]: (route) => fulfillJson(route, 200, ok(detalle(EXISTENTE_ID))),
    ...overrides,
  };
}

/** Sesión simulada y consentimiento ya decidido (sin cartel) antes de que arranque la app; después, la ruta. */
async function abrir(page: Page, ruta: string): Promise<void> {
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values)) {
      localStorage.setItem(key, value);
    }
  }, { currentUser: JSON.stringify(DEMO_USER), 'cc-consent': consentRecord('denied') });
  await page.goto(`/#/${ruta}`);
}

interface EstadoMovimiento {
  clase: string;
  nombre: string;
  duraciones: string[];
  demoras: string[];
  opacidad: string;
  enCurso: number;
}

/** Animación CSS computada de cada elemento, su opacidad y cuántas animaciones CSS con duración siguen en curso. */
function movimiento(locator: Locator): Promise<EstadoMovimiento[]> {
  return locator.evaluateAll((elementos) => elementos.map((el) => {
    const style = getComputedStyle(el);
    const lista = (valor: string) => valor.split(',').map((parte) => parte.trim());
    return {
      clase: el.getAttribute('class') ?? el.tagName,
      nombre: style.animationName,
      duraciones: lista(style.animationDuration),
      demoras: lista(style.animationDelay),
      opacidad: style.opacity,
      enCurso: el.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === 'running'
        && Number(a.effect?.getComputedTiming().duration) > 0).length,
    };
  }));
}

/** Con reduced motion: sin animación, o con duración y demora 0 y nada en curso. Opcionalmente, opacidad 1. */
function sinMovimiento(estados: EstadoMovimiento[], { opacidad = false } = {}): void {
  for (const estado of estados) {
    if (estado.nombre !== 'none') {
      expect(estado.duraciones.every((d) => d === '0s'), `animation-duration de ${estado.clase}: ${estado.duraciones}`).toBe(true);
      expect(estado.demoras.every((d) => d === '0s'), `animation-delay de ${estado.clase}: ${estado.demoras}`).toBe(true);
    }
    expect(estado.enCurso, `animaciones en curso en ${estado.clase}`).toBe(0);
    if (opacidad) {
      expect(estado.opacidad, `opacidad de ${estado.clase}`).toBe('1');
    }
  }
}

const pasoActual = (page: Page) => page.locator('wizard-steps [aria-current="step"]');
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

const PDF_DE_PRUEBA = {
  name: 'liquidacion-mp.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n% liquidación de prueba (e2e)\n%%EOF\n'),
};

/** Paso 1 → 2 con Mercado Pago. */
async function elegirMercadoPago(page: Page): Promise<void> {
  const tarjeta = boton(page, 'Mercado Pago');
  await tarjeta.click();
  await expect(tarjeta).toHaveAttribute('aria-pressed', 'true');
  await boton(page, 'Siguiente').click();
  await expect(pasoActual(page)).toContainText('Archivo');
}

async function subirArchivo(page: Page): Promise<void> {
  const leer = page.waitForRequest((request) => request.url() === `${API}/api/Liquidaciones/leer` && request.method() === 'POST');
  await page.locator('dx-file-uploader input[type=file]').setInputFiles(PDF_DE_PRUEBA);
  await leer;
}

test.describe('Liquidaciones: asistente de importación', () => {
  test('flujo feliz: corrige el concepto sin clasificar, guarda con la corrección y descarga el Excel', async ({ page }) => {
    // Nombre distinto del que armaría el front por defecto: así se comprueba que usa el de Content-Disposition.
    const excel = `Liquidacion_MercadoPago_${NUMERO}_api.xlsx`;
    await setupPage(page, liquidacionesApi({}, {
      'POST /api/Liquidaciones/leer': (route) => fulfillJson(route, 200, ok(PREVIEW)),
      'POST /api/Liquidaciones': (route) => fulfillJson(route, 200, ok({ id: LIQUIDACION_ID })),
      [`GET /api/Liquidaciones/${LIQUIDACION_ID}/excel`]: (route) => fulfillFile(route, excel, XLSX),
    }));
    await abrir(page, 'liquidaciones/importar');
    await expect(pasoActual(page)).toContainText('Procesadora');

    await elegirMercadoPago(page);
    await subirArchivo(page);
    await expect(page.getByText(`Archivo leído: ${PDF_DE_PRUEBA.name}`)).toBeVisible();
    await boton(page, 'Siguiente').click();

    // Paso 3: el concepto sin regla se cuenta y se resalta.
    await expect(pasoActual(page)).toContainText('Revisión');
    const contador = page.locator('.cc-contador-sin-clasificar');
    await expect(contador).toHaveText('1 sin clasificar');
    const filas = page.locator('.cc-conceptos-grid .dx-data-row');
    await expect(filas).toHaveCount(3);
    const fila = filas.filter({ hasText: CONCEPTO_SIN_REGLA });
    await expect(fila).toHaveClass(/cc-row-sin-clasificar/);
    await expect(page.locator('.cc-conceptos-grid .dx-data-row.cc-row-sin-clasificar')).toHaveCount(1);

    // Filtro "Solo sin clasificar": el nombre accesible sale de la etiqueta visible (aria-labelledby),
    // porque DevExtreme pisa el aria-label del switch con "APAGADO"/"ENCENDIDO".
    const filtro = page.locator('.cc-revision-toolbar').getByRole('switch', { name: 'Solo sin clasificar' });
    await filtro.click();
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText(CONCEPTO_SIN_REGLA);
    await filtro.click();
    await expect(filas).toHaveCount(3);

    // Asignar la categoría en la grilla (lookup en la celda).
    await fila.locator('td.cc-col-categoria').click();
    const editor = page.locator('.cc-conceptos-grid .dx-editor-cell .dx-selectbox');
    await expect(editor).toBeVisible();
    await editor.locator('input.dx-texteditor-input').click();
    await page.getByRole('listbox').getByRole('option').filter({ hasText: 'Arancel / comisión' }).click();
    await page.locator('.cc-wizard-title').click(); // sale de la celda: la grilla guarda la edición
    await expect(contador).toHaveText('0 sin clasificar');
    await expect(fila).not.toHaveClass(/cc-row-sin-clasificar/);
    await expect(fila.locator('td.cc-col-categoria')).toHaveText('Arancel / comisión');

    // "Confirmar y guardar" reenvía el archivo con la corrección.
    const guardar = page.waitForRequest((request) => request.url() === `${API}/api/Liquidaciones` && request.method() === 'POST');
    await boton(page, 'Confirmar y guardar').click();
    const campos = multipartFields(await guardar);
    expect(campos.procesadora).toBe('MercadoPago');
    expect(campos.archivo).toBe(PDF_DE_PRUEBA.name);
    expect(JSON.parse(campos.correcciones)).toEqual([{ orden: 3, categoria: 'Arancel' }]);

    // Paso 4: listo y descarga del Excel con el nombre que envía la API.
    await expect(pasoActual(page)).toContainText('Listo');
    await expect(page.getByRole('heading', { name: 'Liquidación guardada' })).toBeVisible();
    const descarga = page.waitForEvent('download');
    const pedido = page.waitForRequest(`${API}/api/Liquidaciones/${LIQUIDACION_ID}/excel`);
    await boton(page, 'Descargar Excel').click();
    await pedido;
    expect((await descarga).suggestedFilename()).toBe(excel);
  });

  test('400 al leer: se ve el mensaje de la API y el asistente sigue en el paso 2', async ({ page }) => {
    const mensaje = 'El archivo no parece una liquidación de Mercado Pago.';
    await setupPage(page, liquidacionesApi({}, {
      'POST /api/Liquidaciones/leer': (route) => fulfillJson(route, 400, fail(mensaje)),
    }));
    await abrir(page, 'liquidaciones/importar');
    await elegirMercadoPago(page);
    await subirArchivo(page);

    const alerta = page.getByRole('alert').filter({ hasText: 'No pudimos leer el archivo' });
    await expect(alerta).toBeVisible();
    await expect(alerta).toContainText(mensaje);
    await expect(pasoActual(page)).toContainText('Archivo');
    await expect(page.locator('.cc-wizard-panel[data-paso="archivo"]')).toBeVisible();
    await expect(boton(page, 'Siguiente')).toBeDisabled();
  });

  test('409 al leer: "Abrir liquidación existente" lleva al historial con ese detalle abierto', async ({ page }) => {
    const mensaje = `La liquidación ${NUMERO} de Mercado Pago ya fue importada.`;
    await setupPage(page, liquidacionesApi({}, {
      'POST /api/Liquidaciones/leer': (route) => fulfillJson(route, 409, fail(mensaje, { liquidacionId: EXISTENTE_ID })),
    }));
    await abrir(page, 'liquidaciones/importar');
    await elegirMercadoPago(page);
    await subirArchivo(page);

    const aviso = page.getByRole('alert').filter({ hasText: 'Liquidación ya importada' });
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText(mensaje);
    await expect(boton(page, 'Siguiente')).toBeDisabled();

    const detallePedido = page.waitForRequest(`${API}/api/Liquidaciones/${EXISTENTE_ID}`);
    await aviso.getByRole('button', { name: 'Abrir liquidación existente' }).click();
    await expect(page).toHaveURL(new RegExp(`#/liquidaciones/historial\\?id=${EXISTENTE_ID}$`));
    await detallePedido;
    const panel = page.locator('liquidacion-panel .panel.open');
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('heading', { name: `Liquidación ${NUMERO}` })).toBeVisible();
  });

  test('"Siguiente" deshabilitado sin procesadora (paso 1) y sin lectura exitosa (paso 2)', async ({ page }) => {
    await setupPage(page, liquidacionesApi());
    await abrir(page, 'liquidaciones/importar');

    const siguiente = boton(page, 'Siguiente');
    await expect(siguiente).toBeDisabled();
    await expect(page.locator('button.cc-procesadora-select[aria-pressed="true"]')).toHaveCount(0);
    await siguiente.click({ force: true });
    await expect(pasoActual(page)).toContainText('Procesadora');

    await elegirMercadoPago(page);
    await expect(boton(page, 'Siguiente')).toBeDisabled();
  });

  test('enlaces de ejemplo: descargan el PDF y el Excel de la procesadora', async ({ page }) => {
    await setupPage(page, liquidacionesApi({}, {
      'GET /api/Liquidaciones/ejemplos/MercadoPago/pdf': (route) => fulfillFile(route, 'Ejemplo_MercadoPago.pdf', 'application/pdf'),
      'GET /api/Liquidaciones/ejemplos/MercadoPago/xlsx': (route) => fulfillFile(route, 'Ejemplo_MercadoPago.xlsx', XLSX),
    }));
    await abrir(page, 'liquidaciones/importar');

    for (const [nombre, texto, formato] of [
      ['Ejemplo PDF de Mercado Pago', 'Ejemplo PDF', 'pdf'],
      ['Ejemplo Excel de Mercado Pago', 'Ejemplo Excel', 'xlsx'],
    ] as const) {
      const enlace = boton(page, nombre);
      await expect(enlace).toHaveText(texto);
      const pedido = page.waitForRequest(`${API}/api/Liquidaciones/ejemplos/MercadoPago/${formato}`);
      const descarga = page.waitForEvent('download');
      await enlace.click();
      expect((await pedido).method()).toBe('GET');
      expect((await descarga).suggestedFilename()).toBe(`Ejemplo_MercadoPago.${formato}`);
    }
    // Descargar un ejemplo no elige la procesadora.
    await expect(boton(page, 'Siguiente')).toBeDisabled();
  });

  test('reduced motion: el panel del paso nuevo no se anima (animation-duration 0s)', async ({ page }) => {
    await setupPage(page, liquidacionesApi());
    await abrir(page, 'liquidaciones/importar');
    const animacion = (paso: string) => page.locator(`.cc-wizard-panel[data-paso="${paso}"]`).evaluate((panel) => {
      const style = getComputedStyle(panel);
      return { name: style.animationName, duration: style.animationDuration };
    });

    // Sin preferencia: el cambio de paso tiene su animación (A1), así el chequeo con reduce no es trivial.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await elegirMercadoPago(page);
    const normal = await animacion('archivo');
    expect(normal.name).toBe('cc-paso-entra');
    expect(normal.duration).not.toBe('0s');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boton(page, 'Anterior').click();
    await expect(pasoActual(page)).toContainText('Procesadora');
    expect(await animacion('procesadora')).toEqual({ name: 'cc-paso-entra-atras', duration: '0s' });
    await boton(page, 'Siguiente').click();
    expect(await animacion('archivo')).toEqual({ name: 'cc-paso-entra', duration: '0s' });
  });

  test('reduced motion: stagger, conteo y check de éxito sin animación (duración 0 y valor final)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setupPage(page, liquidacionesApi({}, {
      'POST /api/Liquidaciones/leer': (route) => fulfillJson(route, 200, ok(PREVIEW)),
      'POST /api/Liquidaciones': (route) => fulfillJson(route, 200, ok({ id: LIQUIDACION_ID })),
    }));
    await abrir(page, 'liquidaciones/importar');

    // A8: stagger de las tarjetas de procesadora.
    const tarjetas = page.locator('.cc-procesadoras.cc-stagger > *');
    await expect(tarjetas).toHaveCount(3);
    sinMovimiento(await movimiento(tarjetas), { opacidad: true });

    await elegirMercadoPago(page);
    await subirArchivo(page);
    await expect(page.getByText(`Archivo leído: ${PDF_DE_PRUEBA.name}`)).toBeVisible();

    // A5: se registra cada valor que pinta el conteo desde que se crea el paso 3.
    await page.evaluate(() => {
      const registro: string[][] = [];
      (window as unknown as { conteoE2e: string[][] }).conteoE2e = registro;
      new MutationObserver(() => {
        const valores = Array.from(document.querySelectorAll('.cc-totales .cc-total-valor > [aria-hidden="true"]'))
          .map((span) => span.textContent ?? '');
        if (valores.length) {
          registro.push(valores);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await boton(page, 'Siguiente').click();

    // Bruto, deducciones, neto informado, neto calculado y diferencia del mock (separador de miles siempre).
    const finales = ['10.000,00', '-1.300,00', '8.700,00', '8.700,00', '0,00'];
    const valores = page.locator('.cc-totales .cc-total-valor > [aria-hidden="true"]');
    await expect(valores.first()).toBeVisible();
    expect(await valores.allTextContents()).toEqual(finales);
    const registro = await page.evaluate(() => (window as unknown as { conteoE2e: string[][] }).conteoE2e);
    expect(registro.length).toBeGreaterThan(0);
    for (const instantanea of registro) {
      // Antes del primer pintado el span puede estar vacío; un número tiene que ser siempre el final.
      instantanea.forEach((valor, i) => expect(['', finales[i]]).toContain(valor));
    }
    expect(registro).toContainEqual(finales);

    // A8: stagger de los totales.
    const totales = page.locator('.cc-totales.cc-stagger > *');
    await expect(totales).toHaveCount(5);
    sinMovimiento(await movimiento(totales), { opacidad: true });

    // A7: check de éxito del paso 4.
    await boton(page, 'Confirmar y guardar').click();
    await expect(page.getByRole('heading', { name: 'Liquidación guardada' })).toBeVisible();
    const check = page.locator('.cc-exito-check, .cc-exito-circulo, .cc-exito-trazo');
    await expect(check).toHaveCount(3);
    sinMovimiento(await movimiento(check));
  });
});

test.describe('Liquidaciones: historial', () => {
  test('puedeBorrar: false: el detalle no tiene el botón "Borrar"', async ({ page }) => {
    await setupPage(page, liquidacionesApi({ puedeBorrar: false }));
    await abrir(page, 'liquidaciones/historial');

    const detallePedido = page.waitForRequest(`${API}/api/Liquidaciones/${LIQUIDACION_ID}`);
    await page.locator('.cc-historial .dx-data-row', { hasText: NUMERO }).click();
    await detallePedido;
    const panel = page.locator('liquidacion-panel .panel.open');
    await expect(panel.getByRole('button', { name: 'Descargar Excel', exact: true })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Descargar original', exact: true })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Borrar', exact: true })).toHaveCount(0);
    await expect(panel.locator('.cc-boton-borrar')).toHaveCount(0);
  });

  test('puedeBorrar: true: "Borrar" pide confirmación y envía DELETE', async ({ page }) => {
    await setupPage(page, liquidacionesApi({ puedeBorrar: true }, {
      [`DELETE /api/Liquidaciones/${LIQUIDACION_ID}`]: (route) => fulfillJson(route, 200, ok(null)),
    }));
    await abrir(page, `liquidaciones/historial?id=${LIQUIDACION_ID}`);

    const panel = page.locator('liquidacion-panel .panel.open');
    const borrar = panel.getByRole('button', { name: 'Borrar', exact: true });
    await expect(borrar).toBeVisible();
    await borrar.click();

    const dialogo = page.locator('.dx-dialog');
    await expect(dialogo).toContainText(`¿Borrar la liquidación ${NUMERO}?`);
    const borrado = page.waitForRequest((request) => request.method() === 'DELETE');
    await dialogo.getByRole('button', { name: 'Borrar', exact: true }).click();
    expect((await borrado).url()).toBe(`${API}/api/Liquidaciones/${LIQUIDACION_ID}`);
    await expect(page.locator('liquidacion-panel .panel.open')).toHaveCount(0);
  });
});

test.describe('Liquidaciones: plan de cuentas', () => {
  test('puedeEditar: false: solo lectura, con aviso y sin editores', async ({ page }) => {
    const puts: string[] = [];
    page.on('request', (request) => request.method() === 'PUT' && puts.push(request.url()));
    await setupPage(page, liquidacionesApi({ puedeEditar: false }));
    await abrir(page, 'liquidaciones/plan-cuentas');

    await expect(page.locator('.cc-plan-cuentas').getByRole('note')).toHaveText(/No tenés permiso para editar el plan de cuentas\./);
    const filas = page.locator('.cc-plan-cuentas .dx-data-row');
    await expect(filas).toHaveCount(13);

    const fila = filas.filter({ hasText: 'Arancel / comisión' });
    await fila.locator('td.cc-col-editable').first().click();
    await fila.locator('td.cc-col-editable').last().dblclick();
    await expect(page.locator('.cc-plan-cuentas .dx-editor-cell')).toHaveCount(0);
    await expect(page.locator('.cc-plan-cuentas .dx-datagrid-rowsview input')).toHaveCount(0);
    expect(puts).toEqual([]);
  });

  test('puedeEditar: true: editar un código envía PUT /api/PlanCuentas/{categoria}', async ({ page }) => {
    await setupPage(page, liquidacionesApi({ puedeEditar: true }, {
      'PUT /api/PlanCuentas/Arancel': async (route) => {
        const body = route.request().postDataJSON();
        await fulfillJson(route, 200, ok({ categoria: 'Arancel', tipo: 'Gasto', ...body }));
      },
    }));
    await abrir(page, 'liquidaciones/plan-cuentas');

    const filas = page.locator('.cc-plan-cuentas .dx-data-row');
    await expect(filas).toHaveCount(13);
    await expect(page.locator('.cc-plan-cuentas').getByRole('note')).toBeHidden();

    const codigo = filas.filter({ hasText: 'Arancel / comisión' }).locator('td.cc-col-editable').first();
    await codigo.click();
    const input = page.locator('.cc-plan-cuentas .dx-editor-cell input.dx-texteditor-input');
    await expect(input).toBeVisible();
    await input.fill('5.1.01');
    const put = page.waitForRequest((request) => request.method() === 'PUT');
    await input.press('Enter');
    const request = await put;
    expect(request.url()).toBe(`${API}/api/PlanCuentas/Arancel`);
    expect(request.postDataJSON()).toEqual({ codigo: '5.1.01', nombre: 'Arancel / comisión' });
    await expect(codigo).toHaveText('5.1.01');
  });
});
