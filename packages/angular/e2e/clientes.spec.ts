import { expect, Locator, Page, Request, Route, test } from '@playwright/test';
import {
  API, ApiOverrides, CLAVE_ADMIN_CLIENTE, CLIENTE_DEMO, ClienteMock, clientesApi, clientesDemo, consentRecord, DEMO_ADMIN,
  DEMO_USER, fail, fulfillJson, liquidacionSintetica, mockLiquidaciones, mockRegistro, mockUsuarios, ok, registroDemo,
  setupPage, UsuarioMock,
} from './support';

// Clientes con datos separados (SPEC 09): pantalla Clientes y cliente-panel, selector de cliente del administrador
// (X-Cliente-Id), columna Cliente, Importar en "Todos", usuario de un cliente, sesión cortada por un cliente suspendido o
// sin cliente, cambiar y restablecer la contraseña, Registro de acciones y pantallas de autenticación que quedan.
// Servidor: configuración "e2e". API mockeada con page.route.

type Usuario = Record<string, unknown>;

const ITEMS_CLIENTE = ['Liquidaciones', 'Importar', 'Historial', 'Plan de cuentas'];
const OTRO_CLIENTE = clientesDemo()[1];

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

const ADMIN_LISTA: UsuarioMock = { ...DEMO_ADMIN };

/** Plan de cuentas mínimo (Importar lo pide al elegir un cliente). */
const PLAN = { puedeEditar: true, esModelo: false, cuentas: [] };

interface Preparacion {
  usuario?: Usuario | null;
  /** Cliente elegido en el selector antes de cargar (`localStorage['cc-admin-cliente']`). */
  cliente?: { id: string; nombre: string } | null;
}

/** Almacenamiento antes de que arranque la app, solo en la primera carga de la pestaña (las recargas lo conservan). */
async function preparar(page: Page, { usuario = DEMO_ADMIN, cliente = null }: Preparacion = {}): Promise<void> {
  const valores: Record<string, string> = { 'cc-consent': consentRecord('denied') };
  if (usuario) {
    valores.currentUser = JSON.stringify(usuario);
  }
  if (cliente) {
    valores[CLAVE_ADMIN_CLIENTE] = JSON.stringify(cliente);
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

/** API de las pantallas con datos de ejemplo (más los overrides de cada test). */
function api(overrides: ApiOverrides = {}): ApiOverrides {
  return {
    'GET /api/Liquidaciones': mockLiquidaciones({
      items: [
        liquidacionSintetica(0),
        { ...liquidacionSintetica(1), clienteNombre: OTRO_CLIENTE.nombre },
      ],
    }),
    'GET /api/PlanCuentas': (route) => fulfillJson(route, 200, ok(PLAN)),
    'GET /api/Users': mockUsuarios({ usuarios: [ADMIN_LISTA, { ...ANA }] }),
    ...overrides,
  };
}

async function abrir(page: Page, ruta: string, preparacion: Preparacion = {}, overrides: ApiOverrides = {}): Promise<void> {
  await setupPage(page, api(overrides));
  await preparar(page, preparacion);
  await page.goto(`/#/${ruta}`);
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
}

/** Registra las requests a la API con ese método y esa ruta (desde que se llama). */
function pedidos(page: Page, metodo: string, ruta: string): Request[] {
  const lista: Request[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (request.method() === metodo && url.origin === API && url.pathname === ruta) {
      lista.push(request);
    }
  });
  return lista;
}

const selectorToolbar = (page: Page) => page.locator('selector-cliente.cc-toolbar-selector');
const opcionCliente = (page: Page, id: string) => page.locator(`.cc-selector-cliente-lista .cc-selector-cliente-opcion[data-cliente-id="${id}"]`);
const filaCliente = (page: Page, nombre: string) => page.locator('.cc-clientes-grilla .dx-data-row').filter({ hasText: nombre });
const panelCliente = (page: Page) => page.locator('cliente-panel .cc-usuario-panel.is-abierto');
const panelUsuario = (page: Page) => page.locator('usuario-panel .cc-usuario-panel.is-abierto');
const dialogo = (page: Page) => page.locator('.dx-dialog');
const encabezadoCliente = (page: Page) => page.locator('.cc-historial .dx-header-row td').filter({ hasText: /^\s*Cliente\s*$/ });
const filasHistorial = (page: Page) => page.locator('.cc-historial .cc-grilla-zona .dx-data-row');
const filasRegistro = (page: Page) => page.locator('.cc-registro-grilla .dx-data-row');

/** Toast de `avisar()` con ese texto y ese tipo. */
function aviso(page: Page, mensaje: string, tipo: 'exito' | 'info' | 'aviso' | 'error'): Locator {
  return page.locator(`.cc-aviso-${tipo} .dx-toast-content`).filter({ hasText: mensaje }).last();
}

/** Abre la lista de un selector de cliente y elige la opción con ese id. */
async function elegirCliente(page: Page, selector: Locator, id: string): Promise<void> {
  await selector.locator('input.dx-texteditor-input').click();
  await opcionCliente(page, id).filter({ visible: true }).click();
}

/** Abre el menú de usuario del toolbar y elige un ítem. */
async function menuUsuario(page: Page, item: string): Promise<void> {
  await page.locator('.layout-header .user-button').click();
  await page.locator('.user-info-list .dx-list-item').filter({ hasText: item }).click();
}

async function esperarClientes(page: Page): Promise<void> {
  await expect(page.locator('.cc-clientes grid-skeleton')).toHaveCount(0);
  await expect(page.locator('.cc-clientes-grilla .dx-data-row').first()).toBeVisible();
}

// ======================================================================================================

test.describe('SPEC 09: pantalla Clientes', () => {
  test('lista con CUIT con guiones, estado y conteos; el menú de Administración incluye Clientes y Registro', async ({ page }) => {
    const lista = clientesDemo();
    await abrir(page, 'admin-clientes', {}, clientesApi(lista));
    await esperarClientes(page);
    await expect(page.locator('cc-encabezado-pagina h1')).toHaveText('Clientes');
    await expect(page.locator('.cc-clientes-grilla .dx-data-row')).toHaveCount(3);
    await expect(filaCliente(page, CLIENTE_DEMO.nombre)).toContainText('30-71234567-1');
    await expect(filaCliente(page, OTRO_CLIENTE.nombre).locator('.cc-chip-estado')).toHaveAttribute('data-estado', 'suspendido');
    await expect(filaCliente(page, CLIENTE_DEMO.nombre).locator('.cc-chip-estado')).toHaveAttribute('data-estado', 'activo');
    const menu = page.locator('.cc-sidebar .dx-treeview-item');
    await expect(menu.filter({ hasText: 'Clientes' })).toHaveCount(1);
    await expect(menu.filter({ hasText: 'Registro de acciones' })).toHaveCount(1);
  });

  test('alta: un CUIT con el dígito verificador mal no se envía; con 20-12345678-6 se crea y se muestra con guiones', async ({ page }) => {
    const lista = clientesDemo();
    const cuerpos: unknown[] = [];
    await abrir(page, 'admin-clientes', {}, {
      ...clientesApi(lista),
      'POST /api/Clientes': async (route: Route) => {
        const body = route.request().postDataJSON();
        cuerpos.push(body);
        const nuevo: ClienteMock = {
          id: 'c0000000-0000-4000-8000-000000000009',
          nombre: body.nombre,
          cuit: body.cuit ? String(body.cuit).replace(/\D/g, '') : null,
          emailContacto: body.emailContacto,
          activo: true,
          fechaAltaUtc: '2026-12-11T12:00:00Z',
          cantidadUsuarios: 0,
          cantidadLiquidaciones: 0,
          ultimaCargaUtc: null,
          notas: body.notas,
          fechaSuspensionUtc: null,
        };
        lista.push(nuevo);
        await fulfillJson(route, 200, ok(nuevo));
      },
    });
    await esperarClientes(page);
    await page.locator('.cc-clientes-agregar').click();
    const panel = panelCliente(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await expect(panel.locator('#cc-cliente-panel-titulo')).toHaveText('Nuevo cliente');

    await panel.locator('input[name="nombre"]').fill('Nueva Empresa SA');
    await panel.locator('input[name="cuit"]').fill('20-12345678-5');
    await panel.getByRole('button', { name: 'Crear cliente', exact: true }).click();
    await expect(panel.locator('.dx-texteditor.dx-invalid input[name="cuit"]')).toHaveCount(1);
    await expect(page.locator('.cc-campo-error', { hasText: 'El CUIT no es válido: revisá los 11 dígitos.' })).toBeVisible();
    expect(cuerpos).toEqual([]);

    await panel.locator('input[name="cuit"]').fill('20-12345678-6');
    await panel.locator('input[name="emailContacto"]').fill('contacto@nueva.com.ar');
    const post = page.waitForRequest((r) => r.method() === 'POST' && r.url() === `${API}/api/Clientes`);
    await panel.getByRole('button', { name: 'Crear cliente', exact: true }).click();
    expect((await post).postDataJSON()).toEqual({
      nombre: 'Nueva Empresa SA',
      cuit: '20-12345678-6',
      emailContacto: 'contacto@nueva.com.ar',
      notas: null,
      // SPEC 12 (I3): sin elegir un color, "Sin color".
      acento: null,
    });
    await expect(aviso(page, 'Cliente creado.', 'exito')).toBeVisible();
    await expect(filaCliente(page, 'Nueva Empresa SA')).toContainText('20-12345678-6');
    await expect(panel).toHaveAttribute('data-modo', 'ver');
  });

  test('un 409 en el alta (nombre repetido) se muestra en el panel con role="alert"', async ({ page }) => {
    await abrir(page, 'admin-clientes', {}, {
      ...clientesApi(clientesDemo()),
      'POST /api/Clientes': (route) => fulfillJson(route, 409, fail('Ya existe un cliente con ese nombre o CUIT.')),
    });
    await esperarClientes(page);
    await page.locator('.cc-clientes-agregar').click();
    const panel = panelCliente(page);
    await panel.locator('input[name="nombre"]').fill(CLIENTE_DEMO.nombre);
    await panel.getByRole('button', { name: 'Crear cliente', exact: true }).click();
    await expect(panel.locator('.cc-alerta[role="alert"]')).toContainText('Ya existe un cliente con ese nombre o CUIT.');
    await expect(panel).toHaveAttribute('data-modo', 'alta');
  });

  test('tocar otra fila mientras el alta muestra el éxito no deja el panel ocupado', async ({ page }) => {
    const lista = clientesDemo();
    await abrir(page, 'admin-clientes', {}, {
      ...clientesApi(lista),
      'POST /api/Clientes': async (route: Route) => {
        const nuevo: ClienteMock = {
          id: 'c0000000-0000-4000-8000-00000000000a',
          nombre: route.request().postDataJSON().nombre,
          cuit: null,
          emailContacto: null,
          activo: true,
          fechaAltaUtc: '2026-12-11T12:00:00Z',
          cantidadUsuarios: 0,
          cantidadLiquidaciones: 0,
          ultimaCargaUtc: null,
          notas: null,
          fechaSuspensionUtc: null,
        };
        lista.push(nuevo);
        await fulfillJson(route, 200, ok(nuevo));
      },
    });
    await esperarClientes(page);
    await page.locator('.cc-clientes-agregar').click();
    const panel = panelCliente(page);
    await panel.locator('input[name="nombre"]').fill('Empresa Apurada SA');
    await panel.getByRole('button', { name: 'Crear cliente', exact: true }).click();
    await expect(aviso(page, 'Cliente creado.', 'exito')).toBeVisible();
    // Antes de que el botón vuelva solo a "inicial" (1,2 s): el botón con estado desaparece al pasar a ver.
    await filaCliente(page, CLIENTE_DEMO.nombre).locator('td').first().click();
    await expect(panel.locator('.cc-cliente-ficha-nombre')).toHaveText(CLIENTE_DEMO.nombre);
    await page.waitForTimeout(1_500);
    await expect(panel.locator('.cc-cliente-agregar-usuario')).not.toHaveClass(/dx-state-disabled/);
    await expect(panel.locator('.cc-cliente-suspender .dx-button')).not.toHaveClass(/dx-state-disabled/);
  });

  test('"Borrar cliente" deshabilitado con usuarios o liquidaciones; uno vacío se borra con confirmación', async ({ page }) => {
    const lista = clientesDemo();
    await abrir(page, 'admin-clientes', {}, clientesApi(lista));
    await esperarClientes(page);
    await filaCliente(page, CLIENTE_DEMO.nombre).locator('td').first().click();
    const panel = panelCliente(page);
    await expect(panel).toHaveAttribute('data-modo', 'ver');
    await expect(panel.locator('.cc-cliente-borrar .dx-button')).toHaveClass(/dx-state-disabled/);
    await expect(panel.locator('#cc-cliente-borrar-nota')).toBeVisible();
    await expect(panel.locator('.cc-cliente-notas')).toContainText('Paga por transferencia.');

    await filaCliente(page, 'Kiosco Sur').locator('td').first().click();
    await expect(panel.locator('.cc-cliente-ficha-nombre')).toHaveText('Kiosco Sur');
    await expect(panel.locator('.cc-cliente-borrar .dx-button')).not.toHaveClass(/dx-state-disabled/);
    await panel.locator('.cc-cliente-borrar .dx-button').click();
    await expect(dialogo(page)).toContainText('Kiosco Sur');
    // SPEC 13, M3: "Borrar" se habilita recién al escribir el nombre (sin distinguir mayúsculas ni espacios de los extremos).
    const verbo = dialogo(page).getByRole('button', { name: 'Borrar', exact: true });
    await expect(verbo).toHaveAttribute('aria-disabled', 'true');
    await dialogo(page).locator('.cc-dialogo-escribir-campo').fill(' kiosco SUR ');
    await expect(verbo).not.toHaveAttribute('aria-disabled', 'true');
    const borrado = page.waitForRequest((r) => r.method() === 'DELETE');
    await verbo.click();
    expect((await borrado).url()).toBe(`${API}/api/Clientes/${clientesDemo()[2].id}`);
    await expect(aviso(page, 'Cliente borrado.', 'exito')).toBeVisible();
    await expect(filaCliente(page, 'Kiosco Sur')).toHaveCount(0);
  });

  test('suspender pide confirmación, llama a /suspender y deja el chip en Suspendido', async ({ page }) => {
    const lista = clientesDemo();
    await abrir(page, 'admin-clientes', {}, clientesApi(lista));
    await esperarClientes(page);
    await filaCliente(page, CLIENTE_DEMO.nombre).locator('td').first().click();
    const panel = panelCliente(page);
    await panel.locator('.cc-cliente-suspender .dx-button').click();
    await expect(dialogo(page)).toContainText(`¿Suspender a ${CLIENTE_DEMO.nombre}?`);
    const put = page.waitForRequest((r) => r.method() === 'PUT');
    await dialogo(page).getByRole('button', { name: 'Suspender', exact: true }).click();
    expect((await put).url()).toBe(`${API}/api/Clientes/${CLIENTE_DEMO.id}/suspender`);
    await expect(aviso(page, 'Cliente suspendido. Sus usuarios ya no pueden entrar.', 'aviso')).toBeVisible();
    await expect(panel.locator('.cc-cliente-reactivar .dx-button')).toBeVisible();
    await expect(filaCliente(page, CLIENTE_DEMO.nombre).locator('.cc-chip-estado')).toHaveAttribute('data-estado', 'suspendido');
  });

  test('"Operar como este cliente" deja el selector en ese cliente y abre Historial', async ({ page }) => {
    await abrir(page, 'admin-clientes', {}, clientesApi(clientesDemo()));
    await esperarClientes(page);
    await filaCliente(page, CLIENTE_DEMO.nombre).locator('td').first().click();
    await panelCliente(page).locator('.cc-cliente-operar').click();
    await expect(page).toHaveURL(/#\/liquidaciones\/historial$/);
    await expect(aviso(page, `Operando como ${CLIENTE_DEMO.nombre}.`, 'info')).toBeVisible();
    expect(JSON.parse(await page.evaluate((clave) => localStorage.getItem(clave) ?? 'null', CLAVE_ADMIN_CLIENTE)))
      .toMatchObject({ id: CLIENTE_DEMO.id, nombre: CLIENTE_DEMO.nombre });
    await expect(selectorToolbar(page)).toHaveAttribute('data-operando', 'si');
    await expect(selectorToolbar(page).locator('input.dx-texteditor-input')).toHaveValue(CLIENTE_DEMO.nombre);
  });

  test('"Agregar usuario" abre el alta con el cliente elegido y lo envía en el POST', async ({ page }) => {
    await abrir(page, 'admin-clientes', {}, {
      ...clientesApi(clientesDemo()),
      'POST /api/Users/register': async (route) => {
        const body = route.request().postDataJSON();
        await fulfillJson(route, 200, ok({ ...body, id: '30000000-0000-4000-8000-000000000001', password: undefined }));
      },
    });
    await esperarClientes(page);
    await filaCliente(page, CLIENTE_DEMO.nombre).locator('td').first().click();
    await panelCliente(page).locator('.cc-cliente-agregar-usuario').click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await expect(panel.locator('.cc-usuario-cliente-campo input.dx-texteditor-input')).toHaveValue(CLIENTE_DEMO.nombre);
    await panel.locator('input[name="userName"]').fill('nuevo.cliente');
    await panel.locator('input[name="firstName"]').fill('Nuevo');
    await panel.locator('input[name="lastName"]').fill('Cliente');
    await panel.locator('input[name="email"]').fill('nuevo.cliente@example.com');
    await panel.locator('.cc-clave-generar').click();
    const post = page.waitForRequest((r) => r.method() === 'POST' && r.url() === `${API}/api/Users/register`);
    await panel.getByRole('button', { name: 'Crear usuario', exact: true }).click();
    expect((await post).postDataJSON()).toMatchObject({ userName: 'nuevo.cliente', roles: ['Cliente'], clienteId: CLIENTE_DEMO.id });
  });

  test('"Ver usuarios" y "Ver registro" abren esas pantallas filtradas por el cliente', async ({ page }) => {
    const usuarios = pedidos(page, 'GET', '/api/Users');
    const registro = pedidos(page, 'GET', '/api/Registro');
    await abrir(page, 'admin-clientes', {}, clientesApi(clientesDemo()));
    await esperarClientes(page);
    await filaCliente(page, CLIENTE_DEMO.nombre).locator('td').first().click();
    await panelCliente(page).locator('.cc-cliente-ver-usuarios').click();
    await expect(page).toHaveURL(new RegExp(`#/admin-users-list\\?cliente=${CLIENTE_DEMO.id}$`));
    await expect.poll(() => usuarios.map((r) => new URL(r.url()).searchParams.get('cliente'))).toContain(CLIENTE_DEMO.id);
    await expect(page.locator('.cc-usuarios-grilla .dx-data-row')).toHaveCount(1);
    await expect(page.locator('.cc-usuarios-grilla .dx-data-row')).toContainText('Ana Pérez');

    await page.goto('/#/admin-clientes');
    await esperarClientes(page);
    await filaCliente(page, CLIENTE_DEMO.nombre).locator('td').first().click();
    await panelCliente(page).locator('.cc-cliente-ver-registro').click();
    await expect(page).toHaveURL(new RegExp(`#/admin-registro\\?cliente=${CLIENTE_DEMO.id}$`));
    await expect.poll(() => registro.map((r) => new URL(r.url()).searchParams.get('cliente'))).toContain(CLIENTE_DEMO.id);
    await expect(filasRegistro(page)).toHaveCount(1);
  });
});

test.describe('SPEC 09: selector de cliente del administrador', () => {
  test('en "Todos" no manda X-Cliente-Id y Historial muestra la columna Cliente; al elegir un cliente la manda y la oculta', async ({ page }) => {
    const listas = pedidos(page, 'GET', '/api/Liquidaciones');
    await abrir(page, 'liquidaciones/historial');
    await expect(filasHistorial(page)).toHaveCount(2);
    await expect(selectorToolbar(page)).toHaveAttribute('data-operando', 'no');
    await expect(encabezadoCliente(page)).toHaveCount(1);
    await expect(filasHistorial(page).filter({ hasText: OTRO_CLIENTE.nombre })).toHaveCount(1);
    expect(listas.length).toBeGreaterThan(0);
    for (const pedido of listas) {
      expect(await pedido.headerValue('x-cliente-id')).toBeNull();
    }

    const desde = listas.length;
    await elegirCliente(page, selectorToolbar(page), CLIENTE_DEMO.id);
    await expect.poll(() => listas.length).toBeGreaterThan(desde);
    await expect.poll(async () => listas[listas.length - 1].headerValue('x-cliente-id')).toBe(CLIENTE_DEMO.id);
    await expect(selectorToolbar(page)).toHaveAttribute('data-operando', 'si');
    await expect(encabezadoCliente(page)).toHaveCount(0);
    expect(JSON.parse(await page.evaluate((clave) => localStorage.getItem(clave) ?? 'null', CLAVE_ADMIN_CLIENTE)))
      .toMatchObject({ id: CLIENTE_DEMO.id });

    // Volver a "Todos" quita el encabezado y la selección guardada.
    await elegirCliente(page, selectorToolbar(page), 'todos');
    await expect(encabezadoCliente(page)).toHaveCount(1);
    expect(await page.evaluate((clave) => localStorage.getItem(clave), CLAVE_ADMIN_CLIENTE)).toBeNull();
    await expect.poll(async () => listas[listas.length - 1].headerValue('x-cliente-id')).toBeNull();
  });

  test('la lista ofrece "Todos los clientes" primero y marca al suspendido con "(suspendido)"', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial');
    await selectorToolbar(page).locator('input.dx-texteditor-input').click();
    const opciones = page.locator('.cc-selector-cliente-lista .cc-selector-cliente-opcion').filter({ visible: true });
    await expect(opciones.first()).toHaveText('Todos los clientes');
    await expect(opcionCliente(page, OTRO_CLIENTE.id)).toHaveText(`${OTRO_CLIENTE.nombre} (suspendido)`);
  });

  test('con la selección guardada, el selector la muestra al cargar y la request lleva X-Cliente-Id', async ({ page }) => {
    const listas = pedidos(page, 'GET', '/api/Liquidaciones');
    await abrir(page, 'liquidaciones/historial', { cliente: CLIENTE_DEMO });
    await expect(selectorToolbar(page).locator('input.dx-texteditor-input')).toHaveValue(CLIENTE_DEMO.nombre);
    await expect.poll(() => listas.length).toBeGreaterThan(0);
    expect(await listas[0].headerValue('x-cliente-id')).toBe(CLIENTE_DEMO.id);
    await expect(encabezadoCliente(page)).toHaveCount(0);
  });

  test('si el cliente elegido ya no existe (404 cliente-inexistente), vuelve a "Todos" con el aviso', async ({ page }) => {
    const inexistente = { id: 'c0000000-0000-4000-8000-0000000000ff', nombre: 'Cliente Borrado SA' };
    const normal = mockLiquidaciones({ items: [liquidacionSintetica(0)] });
    await abrir(page, 'liquidaciones/historial', { cliente: inexistente }, {
      'GET /api/Liquidaciones': async (route) => {
        if (route.request().headers()['x-cliente-id']) {
          await fulfillJson(route, 404, { success: false, message: 'El cliente no existe.', errors: ['cliente-inexistente'], data: null });
        } else {
          await normal(route);
        }
      },
    });
    await expect(aviso(page, 'El cliente elegido ya no existe.', 'aviso')).toBeVisible();
    await expect.poll(() => page.evaluate((clave) => localStorage.getItem(clave), CLAVE_ADMIN_CLIENTE)).toBeNull();
    await expect(selectorToolbar(page)).toHaveAttribute('data-operando', 'no');
    await expect(page).toHaveURL(/#\/liquidaciones\/historial$/);
  });

  test('a 390 px el selector está en el cajón del menú, no en el toolbar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, 'liquidaciones/historial');
    await expect(selectorToolbar(page)).toHaveCount(0);
    await page.locator('.cc-toolbar-menu').click();
    await expect(page.locator('selector-cliente.cc-sidebar-selector')).toBeVisible();
  });

  test('Importar en "Todos" pide elegir un cliente; al elegirlo aparece el asistente con "Vas a importar para…"', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar');
    const vacio = page.locator('.cc-importar-sin-cliente');
    await expect(vacio).toContainText('Elegí un cliente para importar');
    await expect(page.locator('.cc-procesadora-card')).toHaveCount(0);
    await elegirCliente(page, page.locator('selector-cliente.cc-importar-selector'), CLIENTE_DEMO.id);
    await expect(page.locator('.cc-procesadora-card')).toHaveCount(3);
    await expect(page.locator('.cc-importar-para[role="note"]')).toHaveText(`Vas a importar para ${CLIENTE_DEMO.nombre}.`);
    await expect(selectorToolbar(page)).toHaveAttribute('data-operando', 'si');
  });

  test('después de un logout del Admin, cc-admin-cliente no existe', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { cliente: CLIENTE_DEMO }, {
      'POST /api/Users/logout': (route) => fulfillJson(route, 200, ok(null)),
    });
    await expect(selectorToolbar(page)).toHaveAttribute('data-operando', 'si');
    await menuUsuario(page, 'Cerrar sesión');
    await expect(page).toHaveURL(/#\/auth\/login/);
    expect(await page.evaluate((clave) => localStorage.getItem(clave), CLAVE_ADMIN_CLIENTE)).toBeNull();
  });
});

test.describe('SPEC 09: usuario de un cliente', () => {
  test('sin selector, sin Clientes ni Registro en el menú y con su empresa en el menú de usuario', async ({ page }) => {
    await abrir(page, 'liquidaciones/historial', { usuario: DEMO_USER });
    await expect(filasHistorial(page).first()).toBeVisible();
    await expect(page.locator('selector-cliente')).toHaveCount(0);
    await expect(encabezadoCliente(page)).toHaveCount(0);
    await expect.poll(() => page.locator('.cc-sidebar .dx-treeview-item').allTextContents().then((t) => t.map((x) => x.trim())))
      .toEqual(ITEMS_CLIENTE);
    await page.locator('.layout-header .user-button').click();
    await expect(page.locator('.user-info .user-empresa')).toHaveText(CLIENTE_DEMO.nombre);
  });

  for (const ruta of ['admin-clientes', 'admin-registro']) {
    test(`#/${ruta} vuelve a Importar con el aviso de permiso`, async ({ page }) => {
      await abrir(page, ruta, { usuario: DEMO_USER });
      await expect(page).toHaveURL(/#\/liquidaciones\/importar$/);
      await expect(page.locator('.dx-toast-message')).toHaveText('No tenés permiso para ver esa pantalla.');
    });
  }

  test('Importar no pide elegir cliente', async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_USER });
    await expect(page.locator('.cc-procesadora-card')).toHaveCount(3);
    await expect(page.locator('.cc-importar-sin-cliente')).toHaveCount(0);
  });
});

test.describe('SPEC 09: sesión cortada por el cliente', () => {
  const casos = [
    ['cliente-suspendido', 'La cuenta de tu empresa está suspendida. Comunicate con CuentaClara.'],
    ['sin-cliente', 'Tu usuario no tiene una empresa asignada. Comunicate con CuentaClara.'],
  ] as const;

  for (const [codigo, mensaje] of casos) {
    test(`un 403 ${codigo} lleva al login con el mensaje y borra la sesión`, async ({ page }) => {
      const prohibido = (route: Route) => fulfillJson(route, 403, { success: false, message: 'Prohibido', errors: [codigo], data: null });
      await abrir(page, 'liquidaciones/historial', { usuario: DEMO_USER }, {
        'GET /api/Users/me': prohibido,
        'GET /api/Liquidaciones': prohibido,
        'GET /api/Liquidaciones/resumen': prohibido,
      });
      await expect(page).toHaveURL(new RegExp(`#/auth/login\\?motivo=${codigo}$`));
      await expect(page.locator('.login-form [role="alert"]')).toHaveText(mensaje);
      const guardado = await page.evaluate(() => localStorage.getItem('currentUser') ?? sessionStorage.getItem('currentUser'));
      expect(guardado).toBeNull();
    });
  }

  test('el login con 403 muestra el mensaje de la API, no borra la contraseña y no navega', async ({ page }) => {
    const mensaje = 'La cuenta de Acme SA está suspendida. Comunicate con CuentaClara.';
    await abrir(page, 'auth/login', { usuario: null }, {
      'POST /api/Users/login': (route) => fulfillJson(route, 403, { success: false, message: mensaje, errors: ['cliente-suspendido'], data: null }),
    });
    const inputs = page.locator('.login-form .dx-texteditor-input');
    await inputs.nth(0).fill('usuario.acme');
    await inputs.nth(1).fill('Clave-123');
    await page.locator('.login-form .btn-sign-in').click();
    await expect(page.locator('.login-form [role="alert"]')).toHaveText(mensaje);
    await expect(inputs.nth(1)).toHaveValue('Clave-123');
    await expect(page).toHaveURL(/#\/auth\/login$/);
  });
});

test.describe('SPEC 09: contraseñas', () => {
  const popup = (page: Page) => page.locator('.cc-clave-popup .dx-overlay-content');

  test('cambiar mi contraseña: no coinciden, la actual es incorrecta y después se cambia', async ({ page }) => {
    const cuerpos: unknown[] = [];
    let intento = 0;
    await abrir(page, 'liquidaciones/importar', { usuario: DEMO_USER }, {
      'POST /api/Users/me/clave': async (route) => {
        cuerpos.push(route.request().postDataJSON());
        intento += 1;
        await (intento === 1
          ? fulfillJson(route, 400, fail('La contraseña actual no es correcta.'))
          : fulfillJson(route, 200, ok(null)));
      },
    });
    await menuUsuario(page, 'Cambiar contraseña');
    await expect(popup(page)).toBeVisible();
    await expect(popup(page).locator('.cc-clave-regla')).toHaveCount(5);

    const actual = popup(page).locator('input[name="claveActual"]');
    const nueva = popup(page).locator('input[name="claveNueva"]');
    const repetida = popup(page).locator('input[name="claveRepetida"]');
    const cambiar = popup(page).getByRole('button', { name: 'Cambiar contraseña', exact: true });

    await actual.fill('Vieja-Clave-1');
    await nueva.fill('Nueva-Clave-1');
    await repetida.fill('Otra-Clave-1');
    await cambiar.click();
    await expect(popup(page).locator('.cc-campo-error', { hasText: 'Las contraseñas no coinciden.' })).toBeVisible();
    expect(cuerpos).toEqual([]);

    await repetida.fill('Nueva-Clave-1');
    await cambiar.click();
    await expect(popup(page).locator('.cc-alerta[role="alert"]')).toContainText('La contraseña actual no es correcta.');
    await expect(actual).toHaveValue('');
    await expect(actual).toBeFocused();
    expect(cuerpos).toEqual([{ claveActual: 'Vieja-Clave-1', claveNueva: 'Nueva-Clave-1' }]);

    await actual.fill('Vieja-Clave-2');
    await cambiar.click();
    await expect(aviso(page, 'Contraseña cambiada.', 'exito')).toBeVisible();
    expect(cuerpos[1]).toEqual({ claveActual: 'Vieja-Clave-2', claveNueva: 'Nueva-Clave-1' });
    await expect(popup(page)).toBeHidden();
  });

  test('restablecer desde el panel de usuario: "Generar", "Copiar", POST /clave y "Listo"', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await abrir(page, 'admin-users-list', {}, {
      [`POST /api/Users/${ANA.id}/clave`]: (route) => fulfillJson(route, 200, ok(null)),
    });
    await page.locator('.cc-usuarios-grilla .dx-data-row').filter({ hasText: 'Ana Pérez' }).locator('td').first().click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'ver');
    await expect(panel.locator('.cc-usuario-cliente')).toHaveText(CLIENTE_DEMO.nombre);
    await panel.locator('.cc-usuario-restablecer').click();
    await expect(panel).toHaveAttribute('data-modo', 'clave');

    const clave = panel.locator('input[name="claveNueva"]');
    await panel.locator('.cc-clave-generar').click();
    await expect.poll(async () => (await clave.inputValue()).length).toBe(16);
    const generada = await clave.inputValue();
    await panel.locator('.cc-clave-copiar').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(generada);

    const post = page.waitForRequest((r) => r.method() === 'POST' && r.url() === `${API}/api/Users/${ANA.id}/clave`);
    await panel.getByRole('button', { name: 'Restablecer contraseña', exact: true }).click();
    expect((await post).postDataJSON()).toEqual({ claveNueva: generada });
    const avisoRestablecida = aviso(page, 'Contraseña restablecida. Copiala y pasásela al usuario.', 'exito');
    await expect(avisoRestablecida).toBeVisible();
    // SPEC 13: con el panel abierto, la pila de avisos va a su izquierda y no tapa "Listo" (el mouse lo pausaría).
    const cajaAviso = (await avisoRestablecida.boundingBox())!;
    expect(cajaAviso.x + cajaAviso.width).toBeLessThanOrEqual((await panel.boundingBox())!.x);
    await expect(panel.locator('.cc-clave-lista[role="status"]')).toBeVisible();
    await expect(clave).toHaveValue(generada);
    await panel.locator('.cc-usuario-clave-listo').click();
    await expect(panel).toHaveAttribute('data-modo', 'ver');
  });
});

test.describe('SPEC 09: Usuarios con cliente', () => {
  test('columna Cliente, filtro "Administradores (sin cliente)" y alta que exige el cliente sin Admin', async ({ page }) => {
    const usuarios = pedidos(page, 'GET', '/api/Users');
    const registrados: unknown[] = [];
    await abrir(page, 'admin-users-list', {}, {
      'POST /api/Users/register': (route) => {
        registrados.push(route.request().postDataJSON());
        return fulfillJson(route, 200, ok(null));
      },
    });
    const filas = page.locator('.cc-usuarios-grilla .dx-data-row');
    await expect(filas).toHaveCount(2);
    await expect(filas.filter({ hasText: 'Ana Pérez' })).toContainText(CLIENTE_DEMO.nombre);

    await page.locator('.cc-usuarios-cliente input.dx-texteditor-input').click();
    await page.locator('.dx-overlay-wrapper .dx-list-item').filter({ hasText: 'Administradores (sin cliente)' }).filter({ visible: true }).click();
    await expect.poll(() => usuarios.map((r) => new URL(r.url()).searchParams.get('cliente'))).toContain('sin-cliente');
    await expect(filas).toHaveCount(1);
    await expect(filas).toContainText('Demo User');

    await page.locator('.cc-usuarios-agregar').click();
    const panel = panelUsuario(page);
    await expect(panel).toHaveAttribute('data-modo', 'alta');
    await panel.locator('input[name="userName"]').fill('sin.cliente');
    await panel.locator('input[name="firstName"]').fill('Sin');
    await panel.locator('input[name="lastName"]').fill('Cliente');
    await panel.locator('input[name="email"]').fill('sin.cliente@example.com');
    await panel.locator('.cc-clave-generar').click();
    await panel.getByRole('button', { name: 'Crear usuario', exact: true }).click();
    await expect(panel.locator('.cc-usuario-cliente-campo .dx-invalid')).toHaveCount(1);
    await expect(page.locator('.cc-campo-error', { hasText: 'Elegí el cliente del usuario.' })).toBeVisible();
    expect(registrados).toEqual([]);
  });
});

test.describe('SPEC 09: Registro de acciones', () => {
  test('lista las acciones con fecha, usuario (chip Admin), cliente y acción; ?cliente= filtra', async ({ page }) => {
    const registro = pedidos(page, 'GET', '/api/Registro');
    await abrir(page, 'admin-registro', {}, { 'GET /api/Registro': mockRegistro(registroDemo()) });
    await expect(page.locator('cc-encabezado-pagina h1')).toHaveText('Registro de acciones');
    await expect(filasRegistro(page)).toHaveCount(3);
    await expect.poll(() => registro.map((r) => new URL(r.url()).searchParams.get('orden'))).toContain('-fecha');
    const suspension = filasRegistro(page).filter({ hasText: 'Distribuidora Norte SRL' }).first();
    await expect(suspension.locator('.cc-chip-accion')).toHaveText('Cliente suspendido');
    await expect(suspension.locator('.cc-chip-rol[data-rol="Admin"]')).toBeVisible();
    const guardada = filasRegistro(page).filter({ hasText: 'Mercado Pago 12345678' });
    await expect(guardada.locator('.cc-chip-accion')).toHaveText('Liquidación guardada');
    await expect(guardada.locator('.cc-chip-rol')).toHaveCount(0);

    await page.goto(`/#/admin-registro?cliente=${CLIENTE_DEMO.id}`);
    await expect.poll(() => registro.map((r) => new URL(r.url()).searchParams.get('cliente'))).toContain(CLIENTE_DEMO.id);
    await expect(filasRegistro(page)).toHaveCount(1);
    await expect(filasRegistro(page)).toContainText('Liquidación guardada');
  });
});

test.describe('SPEC 09: autenticación', () => {
  test('#/auth/reset-password es informativa y "Volver a iniciar sesión" lleva al login', async ({ page }) => {
    await abrir(page, 'auth/reset-password', { usuario: null });
    await expect(page.getByText('Pedile una contraseña nueva al administrador de tu empresa en CuentaClara.')).toBeVisible();
    await expect(page.locator('.auth-form-content input:not([type="hidden"])')).toHaveCount(0);
    await page.getByRole('button', { name: 'Volver a iniciar sesión' }).click();
    await expect(page).toHaveURL(/#\/auth\/login$/);
  });

  for (const ruta of ['auth/create-account', 'auth/change-password/abc123']) {
    test(`#/${ruta} lleva al login`, async ({ page }) => {
      await abrir(page, ruta, { usuario: null });
      await expect(page).toHaveURL(/#\/auth\/login$/);
      await expect(page.locator('.login-form')).toBeVisible();
    });
  }
});
