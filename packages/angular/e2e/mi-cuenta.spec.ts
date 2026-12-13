import { expect, Page, test } from '@playwright/test';
import {
  ApiOverrides, CLIENTE_DEMO, consentRecord, DEMO_ADMIN, DEMO_USER, fail, fulfillJson, ok, PREFERENCIAS_SIN_PUSH, setupPage,
} from './support';

// Mi cuenta (SPEC 11, M1–M2 y P6): ruta, menú de usuario, perfil, seguridad, preferencias de notificaciones e
// instalar. Servidor: configuración "e2e" (ng serve: sin service worker, así que sin push). El push con un
// PushManager simulado y la baja al cerrar sesión se prueban sobre el build (pwa.spec.ts).

type Usuario = Record<string, unknown>;

const tarjeta = (page: Page, titulo: string) => page.locator('.cc-cuenta-tarjeta').filter({
  has: page.getByRole('heading', { name: titulo, exact: true }),
});
const items = (page: Page) => page.locator('.user-info-list .dx-list-item');
const toast = (page: Page) => page.locator('.dx-toast-message');

async function abrir(page: Page, ruta: string, usuario: Usuario = DEMO_USER, overrides: ApiOverrides = {}): Promise<void> {
  await setupPage(page, overrides);
  await page.addInitScript(({ usuarioJson, consentimiento }) => {
    if (sessionStorage.getItem('__e2e-preparado')) {
      return;
    }
    sessionStorage.setItem('__e2e-preparado', '1');
    localStorage.setItem('cc-consent', consentimiento);
    localStorage.setItem('currentUser', usuarioJson);
  }, { usuarioJson: JSON.stringify(usuario), consentimiento: consentRecord('denied') });
  await page.goto(`/#/${ruta}`);
  await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 15_000 });
}

/** El evento con el que Chrome ofrece instalar la app, simulado: `prompt()` acepta. */
async function ofrecerInstalar(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ventana = window as unknown as { __promptLlamado?: boolean };
    const evento = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => {
        ventana.__promptLlamado = true;
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    });
    window.dispatchEvent(evento);
  });
}

for (const [usuario, rol] of [[DEMO_USER, 'Cliente'], [DEMO_ADMIN, 'Administrador']] as const) {
  test(`"Mi cuenta" es el primer ítem del menú y abre /mi-cuenta (${rol})`, async ({ page }) => {
    await abrir(page, 'liquidaciones/importar', usuario);
    await page.locator('.layout-header .user-button').click();
    await expect(items(page)).toHaveText(['Mi cuenta', 'Cambiar contraseña', 'Cerrar sesión']);
    await items(page).first().click();
    await expect(page).toHaveURL(/#\/mi-cuenta$/);
    // El menú se cierra al elegir.
    await expect(page.locator('.user-info-list')).toBeHidden();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mi cuenta');
    const ubicacion = page.getByRole('navigation', { name: 'Ubicación' });
    await expect(ubicacion.locator('.cc-toolbar-pantalla')).toHaveText('Mi cuenta');
    await expect(ubicacion.locator('.cc-toolbar-seccion')).toHaveCount(0);
    await expect(page.locator('.cc-sidebar .dx-treeview-item').filter({ hasText: 'Mi cuenta' })).toHaveCount(0);
    // Ninguna pantalla del menú queda resaltada (antes "Importar" conservaba .dx-state-focused).
    await expect(page.locator('.cc-sidebar .dx-treeview-node.dx-state-focused')).toHaveCount(0);
    await expect(page.locator('.cc-sidebar .dx-treeview-node.dx-state-selected')).toHaveCount(0);
    expect(await page.locator('.cc-cuenta-titulo').allTextContents()).toEqual(['Perfil', 'Seguridad', 'Notificaciones', 'Apariencia', 'App']);

    // Usuario, email, empresa y roles se ven y no se editan.
    const perfil = tarjeta(page, 'Perfil');
    await expect(perfil.locator('[data-dato="usuario"]')).toHaveText('demo.user');
    await expect(perfil.locator('[data-dato="email"]')).toHaveText('demo@example.com');
    await expect(perfil.locator('[data-dato="roles"]')).toHaveText(rol);
    await expect(perfil.locator('[data-dato="empresa"]')).toHaveCount(rol === 'Cliente' ? 1 : 0);
    if (rol === 'Cliente') {
      await expect(perfil.locator('[data-dato="empresa"]')).toHaveText(CLIENTE_DEMO.nombre);
    }
    // SPEC 12, S12-F13: el administrador no tiene a quién pedírselo; los cambia en Usuarios.
    await expect(perfil.locator('.cc-nota')).toHaveText(
      rol === 'Cliente' ? 'Estos datos los cambia un administrador de CuentaClara.' : 'Estos datos se cambian en Administración › Usuarios.',
    );
    await expect(perfil.locator('input.dx-texteditor-input')).toHaveCount(3);
    await expect(perfil.locator('input[value="demo@example.com"], input[value="demo.user"]')).toHaveCount(0);
  });
}

test('guardar el perfil actualiza el nombre y el avatar del toolbar sin recargar', async ({ page }) => {
  const cuerpos: unknown[] = [];
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'PUT /api/Users/me': async (route) => {
      const cuerpo = route.request().postDataJSON() as Record<string, unknown>;
      cuerpos.push(cuerpo);
      await fulfillJson(route, 200, ok({ ...DEMO_USER, ...cuerpo }));
    },
  });
  const perfil = tarjeta(page, 'Perfil');
  await expect(page.locator('.layout-header .user-button .cc-avatar-iniciales')).toHaveText('DU');

  const nombre = perfil.locator('.cc-cuenta-nombre .dx-texteditor-input');
  await expect(nombre).toHaveValue('Demo');
  await nombre.fill('Marta');
  await perfil.locator('.cc-cuenta-apellido .dx-texteditor-input').fill('Gómez');
  await perfil.locator('.cc-cuenta-telefono .dx-texteditor-input').fill('1144443333');
  await perfil.getByRole('button', { name: 'Guardar', exact: true }).click();

  await expect(toast(page).filter({ hasText: 'Tus datos quedaron guardados.' })).toBeVisible();
  expect(cuerpos).toEqual([{ firstName: 'Marta', lastName: 'Gómez', phoneNumber: '1144443333', imageUrl: null }]);
  await expect(page.locator('.layout-header .user-button .cc-avatar-iniciales')).toHaveText('MG');
  const guardado = JSON.parse((await page.evaluate(() => localStorage.getItem('currentUser')))!);
  expect(guardado).toMatchObject({ firstName: 'Marta', lastName: 'Gómez', phoneNumber: '1144443333', roles: ['Cliente'] });
  await page.locator('.layout-header .user-button').click();
  await expect(page.locator('.user-info .user-name')).toHaveText('Marta Gómez');
});

test('sin nombre no guarda; un error de la API queda en la tarjeta', async ({ page }) => {
  let pedidos = 0;
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'PUT /api/Users/me': async (route) => {
      pedidos += 1;
      await fulfillJson(route, 400, fail('El teléfono no es válido.'));
    },
  });
  const perfil = tarjeta(page, 'Perfil');
  const guardar = perfil.getByRole('button', { name: 'Guardar', exact: true });
  await perfil.locator('.cc-cuenta-nombre .dx-texteditor-input').fill('');
  await guardar.click();
  await expect(perfil.locator('.cc-cuenta-nombre .dx-texteditor-input')).toBeFocused();
  await expect(perfil).toContainText('Escribí el nombre.');
  expect(pedidos).toBe(0);

  await perfil.locator('.cc-cuenta-nombre .dx-texteditor-input').fill('Diana');
  await guardar.click();
  await expect(perfil.getByRole('alert')).toHaveText('El teléfono no es válido.');
  expect(pedidos).toBe(1);
});

test('"Guardar" se habilita con un cambio y el teléfono solo acepta un teléfono', async ({ page }) => {
  let pedidos = 0;
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'PUT /api/Users/me': async (route) => {
      pedidos += 1;
      await fulfillJson(route, 200, ok({ ...DEMO_USER, ...(route.request().postDataJSON() as object) }));
    },
  });
  const perfil = tarjeta(page, 'Perfil');
  const guardar = perfil.getByRole('button', { name: 'Guardar', exact: true });
  const telefono = perfil.locator('.cc-cuenta-telefono .dx-texteditor-input');
  // Sin cambios no hay nada que guardar; volver al valor original lo deshabilita otra vez.
  await expect(guardar).toHaveAttribute('aria-disabled', 'true');
  await expect(telefono).toHaveAttribute('type', 'tel');
  await telefono.fill('abc');
  await expect(guardar).not.toHaveAttribute('aria-disabled', 'true');
  await guardar.click();
  await expect(perfil).toContainText('Usá solo números, espacios, +, - y paréntesis.');
  await expect(telefono).toBeFocused();
  await telefono.fill('12');
  await guardar.click();
  await expect(perfil).toContainText('El teléfono lleva entre 6 y 20 caracteres.');
  expect(pedidos).toBe(0);
  await telefono.fill('1155550000');
  await expect(guardar).toHaveAttribute('aria-disabled', 'true');

  // Un teléfono con código de país, espacios, guion y paréntesis se guarda.
  await telefono.fill('+54 (11) 5555-0000');
  await guardar.click();
  await expect(toast(page).filter({ hasText: 'Tus datos quedaron guardados.' })).toBeVisible();
  expect(pedidos).toBe(1);
  // Guardado, vuelve a quedar sin cambios.
  await expect(guardar).toHaveAttribute('aria-disabled', 'true', { timeout: 5_000 });
});

test('sin foto, el perfil muestra las iniciales que siguen al nombre', async ({ page }) => {
  await abrir(page, 'mi-cuenta');
  const perfil = tarjeta(page, 'Perfil');
  const iniciales = perfil.locator('form-photo .photo-iniciales');
  await expect(iniciales).toHaveText('DU');
  await expect(iniciales).toHaveAttribute('aria-hidden', 'true');
  await perfil.locator('.cc-cuenta-nombre .dx-texteditor-input').fill('Marta');
  await expect(iniciales).toHaveText('MU');
});

test('con ng serve, Notificaciones dice que el navegador no permite push y no muestra el switch', async ({ page }) => {
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: 'BElv1', silenciadas: [],
    })),
  });
  const notificaciones = tarjeta(page, 'Notificaciones');
  await expect(notificaciones.locator('[data-push="sin-switch"]')).toHaveText('Este navegador no permite notificaciones push.');
  await expect(notificaciones.locator('.cc-cuenta-push-switch')).toHaveCount(0);
  await expect(notificaciones).toContainText('En la campana vas a ver todas, aunque no lleguen como push.');
});

test('con el teclado, Enter y Espacio en "Guardar" (botón con estado) guardan el perfil', async ({ page }) => {
  const cuerpos: unknown[] = [];
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'PUT /api/Users/me': async (route) => {
      const cuerpo = route.request().postDataJSON() as Record<string, unknown>;
      cuerpos.push(cuerpo);
      await fulfillJson(route, 200, ok({ ...DEMO_USER, ...cuerpo }));
    },
  });
  const perfil = tarjeta(page, 'Perfil');
  const nombre = perfil.locator('.cc-cuenta-nombre .dx-texteditor-input');
  const guardar = perfil.getByRole('button', { name: 'Guardar', exact: true });

  await nombre.fill('Marta');
  await guardar.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => cuerpos.length).toBe(1);
  await expect(toast(page).filter({ hasText: 'Tus datos quedaron guardados.' })).toBeVisible();
  await expect(guardar).toBeFocused();

  // Vuelve solo a "inicial" a los 1,2 s; con otro cambio, Espacio también guarda (una sola vez).
  await expect(perfil.locator('.cc-cuenta-guardar .cc-boton-estado-boton')).toHaveAttribute('data-estado', 'inicial', { timeout: 5_000 });
  await nombre.fill('Marina');
  await guardar.focus();
  await page.keyboard.press(' ');
  await expect.poll(() => cuerpos.length).toBe(2);
  await page.waitForTimeout(500);
  expect(cuerpos).toHaveLength(2);
  expect(cuerpos[1]).toMatchObject({ firstName: 'Marina' });
});

test('una casilla de tipo cambiada con Espacio conserva el foco mientras se guarda', async ({ page }) => {
  let liberar: () => void = () => undefined;
  const puts: unknown[] = [];
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: 'BElv1', silenciadas: [],
    })),
    'PUT /api/Notificaciones/preferencias': async (route) => {
      puts.push(route.request().postDataJSON());
      await new Promise<void>((resolver) => { liberar = resolver; });
      await fulfillJson(route, 200, ok(null));
    },
  });
  const casilla = tarjeta(page, 'Notificaciones').locator('.cc-cuenta-tipo-casilla[data-tipo="LiquidacionNueva"]');
  await casilla.focus();
  await page.keyboard.press(' ');
  await expect.poll(() => puts.length).toBe(1);
  // Con el pedido en curso, el foco sigue en la casilla (antes se deshabilitaba y el foco caía a <body>).
  await expect(casilla).toBeFocused();
  await expect(casilla).toHaveAttribute('aria-checked', 'false');
  liberar();
  await expect(toast(page).filter({ hasText: 'Preferencias guardadas.' })).toBeVisible();
  await expect(casilla).toBeFocused();
});

test('dos casillas seguidas mientras se guarda la primera: se guarda también la segunda (gana el último)', async ({ page }) => {
  const liberar: (() => void)[] = [];
  const puts: unknown[] = [];
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: 'BElv1', silenciadas: [],
    })),
    'PUT /api/Notificaciones/preferencias': async (route) => {
      puts.push(route.request().postDataJSON());
      await new Promise<void>((resolver) => { liberar.push(resolver); });
      await fulfillJson(route, 200, ok(null));
    },
  });
  const casilla = (tipo: string) => tarjeta(page, 'Notificaciones').locator(`.cc-cuenta-tipo-casilla[data-tipo="${tipo}"]`);
  await casilla('LiquidacionNueva').click();
  await expect.poll(() => puts.length).toBe(1);
  await casilla('Anuncio').click();
  await expect(casilla('Anuncio')).toHaveAttribute('aria-checked', 'false');
  expect(puts).toHaveLength(1);
  liberar[0]();
  // Al terminar el primero sale uno solo más, con las dos silenciadas.
  await expect.poll(() => puts.length).toBe(2);
  expect(puts[1]).toEqual({ silenciadas: ['LiquidacionNueva', 'Anuncio'] });
  liberar[1]();
  await expect(toast(page).filter({ hasText: 'Preferencias guardadas.' })).toBeVisible();
  await expect(casilla('LiquidacionNueva')).toHaveAttribute('aria-checked', 'false');
  await expect(casilla('Anuncio')).toHaveAttribute('aria-checked', 'false');
  expect(puts).toHaveLength(2);
});

test('si falla el guardado de un tipo, las casillas vuelven a lo último guardado y el 500 no muestra el detalle', async ({ page }) => {
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: 'BElv1', silenciadas: [],
    })),
    'PUT /api/Notificaciones/preferencias': (route) => fulfillJson(route, 500, {
      success: false, message: 'An exception has been raised that is likely due to a transient failure.', errors: null, data: null,
    }),
  });
  const casilla = tarjeta(page, 'Notificaciones').locator('.cc-cuenta-tipo-casilla[data-tipo="LiquidacionNueva"]');
  await casilla.click();
  await expect(toast(page).filter({ hasText: 'El servidor tuvo un problema. Intentá de nuevo en unos minutos.' })).toBeVisible();
  await expect(toast(page).filter({ hasText: 'An exception' })).toHaveCount(0);
  await expect(casilla).toHaveAttribute('aria-checked', 'true');
});

test('los tipos de push son los del rol; ClaveCambiada va marcada y deshabilitada, y cada cambio se guarda', async ({ page }) => {
  const puts: unknown[] = [];
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: 'BElv1', silenciadas: ['Anuncio'],
    })),
    'PUT /api/Notificaciones/preferencias': async (route) => {
      puts.push(route.request().postDataJSON());
      await fulfillJson(route, 200, ok(null));
    },
  });
  const tipos = tarjeta(page, 'Notificaciones').locator('.cc-cuenta-tipo');
  await expect(tipos).toHaveCount(5);
  expect(await tipos.evaluateAll((filas) => filas.map((f) => f.getAttribute('data-tipo')))).toEqual([
    'LiquidacionNueva', 'LiquidacionBorrada', 'ClienteReactivado', 'Anuncio', 'ClaveCambiada',
  ]);
  const casilla = (tipo: string) => tipos.locator(`.cc-cuenta-tipo-casilla[data-tipo="${tipo}"]`);
  await expect(casilla('LiquidacionNueva')).toHaveAttribute('aria-checked', 'true');
  await expect(casilla('Anuncio')).toHaveAttribute('aria-checked', 'false');
  await expect(casilla('ClaveCambiada')).toHaveAttribute('aria-checked', 'true');
  await expect(casilla('ClaveCambiada')).toHaveAttribute('aria-disabled', 'true');
  const siempre = tipos.and(page.locator('[data-tipo="ClaveCambiada"]'));
  await expect(siempre).toContainText('Siempre se avisa.');
  await expect(siempre.locator('.cc-nota.cc-cuenta-tipo-aviso .dx-icon-lock')).toHaveCount(1);
  // Deshabilitada, la casilla se dibuja entera (sin la opacidad de Fluent) para que se lea como "siempre activo".
  expect(await casilla('ClaveCambiada').evaluate((c) => getComputedStyle(c).opacity)).toBe('1');
  await expect(casilla('LiquidacionNueva')).toContainText('Liquidación nueva');

  await casilla('LiquidacionNueva').click();
  await expect(toast(page).filter({ hasText: 'Preferencias guardadas.' })).toBeVisible();
  await expect(casilla('LiquidacionNueva')).toHaveAttribute('aria-checked', 'false');
  await casilla('Anuncio').click();
  await expect.poll(() => puts.length).toBe(2);
  expect(puts).toEqual([{ silenciadas: ['Anuncio', 'LiquidacionNueva'] }, { silenciadas: ['LiquidacionNueva'] }]);
});

test('un administrador ve solo ConceptosSinClasificar y ClaveCambiada', async ({ page }) => {
  await abrir(page, 'mi-cuenta', DEMO_ADMIN, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok({
      pushHabilitado: true, clavePublica: 'BElv1', silenciadas: [],
    })),
  });
  const tipos = tarjeta(page, 'Notificaciones').locator('.cc-cuenta-tipo');
  await expect(tipos).toHaveCount(2);
  expect(await tipos.evaluateAll((filas) => filas.map((f) => f.getAttribute('data-tipo')))).toEqual([
    'ConceptosSinClasificar', 'ClaveCambiada',
  ]);
});

test('sin push en el servidor no se muestran los tipos', async ({ page }) => {
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'GET /api/Notificaciones/preferencias': (route) => fulfillJson(route, 200, ok(PREFERENCIAS_SIN_PUSH)),
  });
  const notificaciones = tarjeta(page, 'Notificaciones');
  await expect(notificaciones.locator('[data-push="sin-switch"]')).toBeVisible();
  await expect(notificaciones.locator('.cc-cuenta-tipo')).toHaveCount(0);
});

test('si no cargan las preferencias, la tarjeta ofrece reintentar', async ({ page }) => {
  let fallar = true;
  await abrir(page, 'mi-cuenta', DEMO_USER, {
    'GET /api/Notificaciones/preferencias': (route) => (fallar
      ? fulfillJson(route, 500, fail('Error inesperado.'))
      : fulfillJson(route, 200, ok(PREFERENCIAS_SIN_PUSH))),
  });
  const notificaciones = tarjeta(page, 'Notificaciones');
  await expect(notificaciones.getByRole('alert')).toContainText('No pudimos cargar tus preferencias de notificaciones.');
  fallar = false;
  await notificaciones.getByRole('button', { name: 'Reintentar' }).click();
  await expect(notificaciones.locator('[data-push="sin-switch"]')).toBeVisible();
});

test('"Cambiar contraseña" abre el popup y al cerrarlo el foco vuelve al botón', async ({ page }) => {
  await abrir(page, 'mi-cuenta');
  const boton = tarjeta(page, 'Seguridad').getByRole('button', { name: 'Cambiar contraseña' });
  await boton.click();
  const popup = page.locator('.cc-clave-popup .dx-overlay-content');
  await expect(popup).toBeVisible();
  await popup.getByRole('button', { name: 'Cancelar' }).click();
  await expect(popup).toBeHidden();
  await expect(boton).toBeFocused();
});

test('App: sin el evento del navegador explica cómo instalar; con beforeinstallprompt ofrece "Instalar app"', async ({ page }) => {
  await abrir(page, 'mi-cuenta');
  const app = tarjeta(page, 'App');
  await expect(app.locator('[data-app="menu"]')).toHaveText('Si tu navegador lo permite, buscá Instalar en su menú.');
  await page.locator('.layout-header .user-button').click();
  await expect(items(page).filter({ hasText: 'Instalar app' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await ofrecerInstalar(page);
  await expect(app.getByRole('button', { name: 'Instalar app' })).toBeVisible();
  await page.locator('.layout-header .user-button').click();
  await expect(items(page)).toHaveText(['Mi cuenta', 'Cambiar contraseña', 'Instalar app', 'Cerrar sesión']);
  await items(page).filter({ hasText: 'Instalar app' }).click();
  await expect(toast(page).filter({ hasText: 'CuentaClara quedó instalada.' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __promptLlamado?: boolean }).__promptLlamado)).toBe(true);
  // El aviso del navegador se usa una sola vez.
  await expect(app.getByRole('button', { name: 'Instalar app' })).toHaveCount(0);
});

test('cerrar sesión borra cc-push', async ({ page }) => {
  await abrir(page, 'mi-cuenta');
  await page.evaluate(() => localStorage.setItem('cc-push', '1'));
  await page.locator('.layout-header .user-button').click();
  await items(page).filter({ hasText: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/#\/auth\/login/);
  expect(await page.evaluate(() => localStorage.getItem('cc-push'))).toBeNull();
});
