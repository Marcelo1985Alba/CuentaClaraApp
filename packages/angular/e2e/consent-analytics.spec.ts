import { expect, test } from '@playwright/test';
import {
  API, DEMO_ADMIN, USER_ID, consentRecord, events, fulfillJson, readDataLayer, seedStorage, setupPage, signedIn,
} from './support';

// Consentimiento de cookies y analítica GA4 (SPEC 02, criterios de "Privacidad y analítica").
// Servidor: configuración "e2e" (gaMeasurementId = G-TEST000000). API mockeada y gtag.js stubeado.

const banner = '.cookie-consent';
const LOGIN = '/#/auth/login';

test.describe('Cartel de cookies y analítica', () => {
  test('sin decisión: cartel visible, nada de Google y sin dataLayer', async ({ page, baseURL }) => {
    const net = await setupPage(page);
    await page.goto(LOGIN);
    await expect(page.locator(banner)).toBeVisible();
    await page.waitForLoadState('networkidle');

    expect(net.googleRequests()).toEqual([]);
    // Todas las requests van al origen de la app (sin Google Fonts, Matomo ni Google).
    const origin = new URL(baseURL!).origin;
    const foreign = net.requests.filter((url) => !url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== origin);
    expect(foreign).toEqual([]);

    const cookies = await page.context().cookies();
    expect(cookies.filter((cookie) => cookie.name.startsWith('_ga'))).toEqual([]);
    expect(await page.evaluate(() => typeof (window as unknown as { dataLayer?: unknown }).dataLayer)).toBe('undefined');
  });

  test('"Aceptar" y "Rechazar" tienen el mismo peso visual', async ({ page }) => {
    await setupPage(page);
    await page.goto(LOGIN);
    const accept = page.locator(`${banner} .cookie-consent-accept`);
    const reject = page.locator(`${banner} .cookie-consent-reject`);
    await expect(accept).toBeVisible();

    for (const cls of ['dx-button-default', 'dx-button-mode-contained']) {
      await expect(accept).toHaveClass(new RegExp(cls));
      await expect(reject).toHaveClass(new RegExp(cls));
    }
    const [a, r] = [await accept.boundingBox(), await reject.boundingBox()];
    expect(a!.width).toBe(r!.width);
    expect(a!.height).toBe(r!.height);
  });

  test('rechazar: se guarda "denied", no reaparece y no hay requests a Google', async ({ page }) => {
    const net = await setupPage(page);
    await page.goto(LOGIN);
    await page.locator(`${banner} .cookie-consent-reject`).click();
    await expect(page.locator(banner)).toBeHidden();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cc-consent') ?? 'null'));
    expect(stored).toMatchObject({ version: 1, analytics: 'denied' });

    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(page.locator(banner)).toBeHidden();
    expect(net.googleRequests()).toEqual([]);
  });

  test('aceptar: carga gtag.js y configura GA4 sin señales ni personalización', async ({ page }) => {
    const net = await setupPage(page);
    await page.goto(LOGIN);
    const gtagRequest = page.waitForRequest((request) => request.url().includes('googletagmanager.com/gtag/js?id=G-TEST000000'));
    await page.locator(`${banner} .cookie-consent-accept`).click();
    await gtagRequest;
    await expect(page.locator(banner)).toBeHidden();

    const layer = await readDataLayer(page);
    const config = (layer ?? []).find((entry) => entry[0] === 'config');
    expect(config?.[1]).toBe('G-TEST000000');
    expect(config?.[2]).toEqual({
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });

    const pageViews = events(layer, 'page_view');
    expect(pageViews.length).toBeGreaterThan(0);
    const location = String(pageViews[0].page_location);
    expect(location).not.toContain('#');
    expect(location).toMatch(/\/es\/auth\/login$/);
    expect(pageViews[0].app_locale).toBe('es');
    expect(net.googleRequests().every((url) => url.includes('googletagmanager.com/gtag/js'))).toBe(true);
  });

  test('login fallido: login_attempt + login_error sin datos personales', async ({ page }) => {
    const userName = 'usuario.secreto';
    const password = 'Clave-Secreta-123';
    await setupPage(page, {
      'POST /api/Users/login': (route) => fulfillJson(route, 401, {
        success: false, message: 'Credenciales inválidas', errors: null, data: null,
      }),
    });
    await page.goto(LOGIN);
    await seedStorage(page, { 'cc-consent': consentRecord('granted') });
    await page.reload();

    const inputs = page.locator('.login-form .dx-texteditor-input');
    await inputs.nth(0).fill(userName);
    await inputs.nth(1).fill(password);
    const loginResponse = page.waitForResponse((response) => response.url().endsWith('/api/Users/login'));
    await page.locator('.login-form .btn-sign-in').click();
    await loginResponse;

    await expect.poll(async () => events(await readDataLayer(page), 'login_error').length).toBeGreaterThan(0);
    const layer = await readDataLayer(page);
    expect(events(layer, 'login_attempt').length).toBe(1);
    expect(events(layer, 'login_error')[0]).toEqual({ reason: 'invalid_credentials' });

    const serialized = JSON.stringify(layer);
    expect(serialized).not.toContain(userName);
    expect(serialized).not.toContain(password);
  });

  test('login con campos vacíos: form_validation_error con el nombre del campo', async ({ page }) => {
    await setupPage(page);
    await page.goto(LOGIN);
    await seedStorage(page, { 'cc-consent': consentRecord('granted') });
    await page.reload();

    await page.locator('.login-form .dx-texteditor-input').nth(0).fill('');
    await page.locator('.login-form .btn-sign-in').click();

    await expect.poll(async () => events(await readDataLayer(page), 'form_validation_error'))
      .toContainEqual({ form: 'login', field: 'userName' });
    expect(events(await readDataLayer(page), 'login_attempt')).toEqual([]);
  });

  test('error de API: api_error con el endpoint normalizado (sin GUID)', async ({ page }) => {
    // SPEC 07: el panel de usuario muestra los datos de la lista y ya no pide GET /api/Users/{id}; la ruta con el GUID
    // se pide al guardar (PUT /api/Users/{id}).
    await setupPage(page, {
      [`PUT /api/Users/${USER_ID}`]: (route) => fulfillJson(route, 500, {
        success: false, message: 'Error interno', errors: null, data: null,
      }),
    });
    await page.goto(LOGIN);
    await signedIn(page, DEMO_ADMIN);
    await seedStorage(page, { 'cc-consent': consentRecord('granted') });
    // Cambiar solo el hash no recarga la app: se recarga para que lea el consentimiento.
    await page.goto('/#/admin-users-list');
    await page.reload();

    await page.locator('.dx-data-row').first().click();
    const panel = page.locator('usuario-panel .cc-usuario-panel.is-abierto');
    await panel.locator('.cc-usuario-editar').click();
    await panel.locator('input[name="phoneNumber"]').fill('1155559999');
    const update = page.waitForResponse((response) => response.url() === `${API}/api/Users/${USER_ID}`
      && response.request().method() === 'PUT');
    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();
    await update;

    await expect.poll(async () => events(await readDataLayer(page), 'api_error').length).toBeGreaterThan(0);
    const layer = await readDataLayer(page);
    expect(events(layer, 'api_error')).toContainEqual({ endpoint: '/api/Users/:id', method: 'PUT', status: 500 });
    expect(JSON.stringify(layer)).not.toContain(USER_ID);
  });

  test('revocar desde "Preferencias de cookies": borra _ga*, recarga y no vuelve a pedir gtag', async ({ page }) => {
    const net = await setupPage(page);
    await page.goto(LOGIN);
    const gtagRequest = page.waitForRequest((request) => request.url().includes('gtag/js?id=G-TEST000000'));
    await page.locator(`${banner} .cookie-consent-accept`).click();
    await gtagRequest;

    // gtag.js está stubeado: las cookies de GA se simulan.
    await page.evaluate(() => {
      document.cookie = '_ga=GA1.1.123456.789; path=/';
      document.cookie = '_ga_TEST000000=GS1.1.123; path=/';
    });

    await page.locator('.auth-links button').click();
    await expect(page.locator(banner)).toBeVisible();
    await expect(page.locator(`${banner} .cookie-consent-current`)).toBeVisible();

    const googleBefore = net.googleRequests().length;
    const reload = page.waitForEvent('load');
    await page.locator(`${banner} .cookie-consent-reject`).click();
    await reload;
    await page.waitForLoadState('networkidle');

    expect(await page.evaluate(() => document.cookie)).not.toMatch(/(^|;\s*)_ga/);
    expect(net.googleRequests().length).toBe(googleBefore);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cc-consent') ?? 'null')?.analytics)).toBe('denied');
    await expect(page.locator(banner)).toBeHidden();
  });

  test('logout: conserva cc-consent, cc-lang y cc-apariencia', async ({ page }) => {
    await setupPage(page);
    await page.goto(LOGIN);
    await signedIn(page, DEMO_ADMIN);
    await seedStorage(page, { 'cc-consent': consentRecord('denied'), 'cc-lang': 'es', 'app-theme': 'dark' });
    await page.goto('/#/admin-role-list');
    await expect(page.locator('.layout-header')).toBeVisible();

    const logout = page.waitForRequest((request) => request.url() === `${API}/api/Users/logout`);
    await page.locator('.layout-header .user-button').click();
    await page.locator('.user-info-list .dx-list-item').filter({ hasText: 'Cerrar sesión' }).click();
    await logout;
    await expect(page).toHaveURL(/#\/auth\/login/);

    const storage = await page.evaluate(() => ({
      consent: localStorage.getItem('cc-consent'),
      lang: localStorage.getItem('cc-lang'),
      // SPEC 12, P4: app-theme se migró a cc-apariencia, que el logout conserva.
      apariencia: JSON.parse(localStorage.getItem('cc-apariencia') ?? 'null')?.modo ?? null,
      themeViejo: localStorage.getItem('app-theme'),
      user: localStorage.getItem('currentUser'),
    }));
    expect(storage.consent).not.toBeNull();
    expect(storage.lang).toBe('es');
    expect(storage.apariencia).toBe('Oscuro');
    expect(storage.themeViejo).toBeNull();
    expect(storage.user).toBeNull();
  });

  for (const [name, record] of [
    ['decisión de hace 366 días', consentRecord('granted', 366)],
    ['decisión de otra versión', consentRecord('granted', 0, 2)],
  ] as const) {
    test(`vencimiento (${name}): el cartel vuelve y gtag.js no se pide`, async ({ page }) => {
      const net = await setupPage(page);
      await page.goto(LOGIN);
      await seedStorage(page, { 'cc-consent': record });
      await page.reload();
      await expect(page.locator(banner)).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(net.googleRequests()).toEqual([]);
    });
  }

  test('política de cookies: pública, con marcadores y enlazada desde el cartel, auth y footer', async ({ page }) => {
    await setupPage(page);
    await page.goto('/#/cookies');
    await expect(page.locator('h1')).toHaveText('Política de cookies');
    const text = await page.locator('.policy-content').innerText();
    for (const marker of ['[RAZÓN SOCIAL]', '[CUIT]', '[EMAIL DE CONTACTO]']) {
      expect(text).toContain(marker);
    }
    await expect(page.locator(`${banner} a[href="#/cookies"]`)).toBeVisible();

    await page.goto(LOGIN);
    await expect(page.locator('.auth-links a[href="#/cookies"]')).toBeVisible();

    await signedIn(page, DEMO_ADMIN);
    await page.goto('/#/admin-role-list');
    await expect(page.locator('app-footer a[href="#/cookies"]')).toBeVisible();
    await expect(page.locator('app-footer')).not.toContainText('Developer Express');
    await expect(page.locator('app-footer')).toContainText('© ');
    await expect(page.locator('app-footer')).toContainText('CuentaClara');
    await expect(page.locator('app-footer')).toContainText('Preferencias de cookies');
  });
});
