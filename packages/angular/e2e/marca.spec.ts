import { expect, Locator, Page, test } from '@playwright/test';
import { consentRecord, DEMO_USER, setupPage } from './support';

// Logo y kit de marca (SPEC 04, Q2): header, autenticación, política de cookies, movimiento,
// pantalla de carga y web manifest. Servidor: configuración "e2e". API mockeada con page.route.

/** localStorage antes de que arranque la app: consentimiento decidido (sin cartel), sesión y tema opcionales. */
async function preparar(page: Page, { sesion = false, tema }: { sesion?: boolean; tema?: 'light' | 'dark' } = {}): Promise<void> {
  const valores: Record<string, string> = { 'cc-consent': consentRecord('denied') };
  if (sesion) {
    valores['currentUser'] = JSON.stringify(DEMO_USER);
  }
  if (tema) {
    valores['app-theme'] = tema;
  }
  await page.addInitScript((entradas) => {
    for (const [clave, valor] of Object.entries(entradas)) {
      localStorage.setItem(clave, valor);
    }
  }, valores);
}

interface Animacion {
  tipo: string;
  estado: string;
  retardo: number;
  duracion: number;
}

/** Animaciones y transiciones del elemento y sus descendientes. */
function animaciones(elemento: Locator): Promise<Animacion[]> {
  return elemento.evaluate((el) => el.getAnimations({ subtree: true }).map((animacion) => {
    const timing = animacion.effect?.getTiming();
    return {
      tipo: animacion.constructor.name,
      estado: animacion.playState,
      retardo: Number(timing?.delay ?? 0),
      duracion: Number(timing?.duration ?? 0),
    };
  }));
}

const logoHeader = (page: Page) => page.locator('app-header cc-logo');
const logoAuth = (page: Page) => page.locator('.auth-brand cc-logo');

test.describe('Marca: logo en la app', () => {
  test('header a 1280 px: logo horizontal con role="img" y nombre accesible "CuentaClara"', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupPage(page);
    await preparar(page, { sesion: true });
    await page.goto('/#/admin-role-list');

    const logo = logoHeader(page);
    await expect(logo).toHaveAttribute('role', 'img');
    await expect(page.getByRole('img', { name: 'CuentaClara' }).first()).toBeVisible();
    await expect(logo).toHaveAccessibleName('CuentaClara');
    await expect(logo).toHaveClass(/cc-logo-horizontal/);
    await expect(logo.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  test('header a 375 px: queda solo el símbolo', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 780 });
    await setupPage(page);
    await preparar(page, { sesion: true });
    await page.goto('/#/admin-role-list');

    const logo = logoHeader(page);
    await expect(logo).toHaveClass(/cc-logo-simbolo/);
    await expect(logo).toHaveAccessibleName('CuentaClara');
    await expect(logo.locator('.cc-logo-texto')).toHaveCount(0);
  });

  for (const ancho of [580, 590, 600, 640]) {
    test(`header: al agrandar la ventana de 375 a ${ancho} px el buscador no tapa el nombre`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 780 });
      await setupPage(page);
      await preparar(page, { sesion: true });
      await page.goto('/#/admin-role-list');
      await expect(logoHeader(page)).toHaveClass(/cc-logo-simbolo/);

      await page.setViewportSize({ width: ancho, height: 780 });
      await expect(logoHeader(page)).toHaveClass(/cc-logo-horizontal/);
      await page.waitForTimeout(300);
      const logo = await logoHeader(page).boundingBox();
      const buscador = page.locator('app-header .global-search-box');
      if (logo && await buscador.isVisible()) {
        const caja = await buscador.boundingBox();
        expect(caja && caja.x >= logo.x + logo.width).toBe(true);
      }
    });
  }

  test('alto contraste (forced-colors): el símbolo y el nombre usan el color del texto del sistema', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');

    const colores = await logoAuth(page).evaluate((logo) => {
      const color = (selector: string) => getComputedStyle(logo.querySelector(selector) as Element).color;
      return { acento: color('.cc-logo-acento'), neutro: color('.cc-logo-neutro'), texto: color('.cc-logo-texto') };
    });
    expect(new Set(Object.values(colores)).size).toBe(1);
    expect(colores.acento).not.toBe('rgb(52, 211, 153)');
  });

  test('login: logo vertical con el tagline debajo', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');

    const logo = logoAuth(page);
    await expect(logo).toHaveClass(/cc-logo-vertical/);
    await expect(logo).toHaveAccessibleName('CuentaClara');
    const tagline = page.locator('.auth-tagline');
    await expect(tagline).toHaveText('Conciliación bancaria para empresas');
    await expect.poll(async () => {
      const cajaLogo = await logo.boundingBox();
      const cajaTagline = await tagline.boundingBox();
      return cajaLogo && cajaTagline ? cajaTagline.y >= cajaLogo.y + cajaLogo.height : false;
    }).toBe(true);
  });

  test('política de cookies: el logo es un link a "/" con nombre accesible "CuentaClara"', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/cookies');

    const link = page.locator('.policy-header').getByRole('link', { name: 'CuentaClara', exact: true });
    await expect(link).toHaveAttribute('href', /#\/$/);
    await expect(link.locator('cc-logo')).toHaveClass(/cc-logo-horizontal/);
  });

  for (const tema of ['light', 'dark'] as const) {
    test(`rutas sin errores de consola (tema ${tema})`, async ({ page }) => {
      const errores: string[] = [];
      page.on('console', (mensaje) => {
        if (mensaje.type() === 'error') {
          errores.push(mensaje.text());
        }
      });
      page.on('pageerror', (error) => errores.push(error.message));
      await setupPage(page);
      await preparar(page, { tema });
      for (const ruta of ['auth/login', 'auth/create-account', 'auth/reset-password', 'auth/change-password/abc123', 'cookies']) {
        await page.goto(`/#/${ruta}`);
        await expect(page.locator('cc-logo').first()).toBeVisible();
      }
      await page.evaluate((usuario) => localStorage.setItem('currentUser', usuario), JSON.stringify(DEMO_USER));
      await page.goto('/#/admin-role-list');
      await expect(logoHeader(page)).toBeVisible();
      expect(errores).toEqual([]);
    });
  }
});

test.describe('Marca: movimiento', () => {
  test('login: el logo se anima al cargar y cada animación termina en 700 ms o menos', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');

    const lista = await animaciones(logoAuth(page));
    expect(lista.length).toBeGreaterThan(0);
    for (const animacion of lista) {
      expect(animacion.retardo + animacion.duracion).toBeLessThanOrEqual(700);
    }
  });

  test('header: el hover anima el símbolo en 240 ms o menos', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupPage(page);
    await preparar(page, { sesion: true });
    await page.goto('/#/admin-role-list');

    const logo = logoHeader(page);
    await expect(logo).toHaveClass(/cc-logo-hover/);
    await logo.hover();
    const lista = await animaciones(logo);
    expect(lista.length).toBeGreaterThan(0);
    for (const animacion of lista) {
      expect(animacion.retardo + animacion.duracion).toBeLessThanOrEqual(240);
    }
  });

  test('reduced motion: el login no anima, el hover no anima y la pantalla de carga no pulsa ni hace fundido', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setupPage(page);
    await preparar(page);
    await page.addInitScript(() => {
      // Registra si la pantalla de carga llegó a hacer el fundido de salida.
      (window as unknown as { __splashFundido: boolean }).__splashFundido = false;
      new MutationObserver((cambios) => {
        if (cambios.some((c) => (c.target as Element).id === 'cc-splash' && (c.target as Element).classList.contains('cc-splash-saliendo'))) {
          (window as unknown as { __splashFundido: boolean }).__splashFundido = true;
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
    });
    await page.route('**/main.js', async (route) => {
      await new Promise((resolver) => { setTimeout(resolver, 1000); });
      await route.continue();
    });
    await page.goto('/#/auth/login', { waitUntil: 'commit' });

    const splash = page.locator('#cc-splash');
    await expect(splash).toBeAttached();
    expect(await splash.locator('svg').evaluate((svg) => getComputedStyle(svg).animationName)).toBe('none');

    await expect(logoAuth(page)).toBeVisible();
    await expect(splash).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __splashFundido: boolean }).__splashFundido)).toBe(false);
    expect((await animaciones(logoAuth(page))).filter((a) => a.estado === 'running')).toEqual([]);

    await page.evaluate((usuario) => localStorage.setItem('currentUser', usuario), JSON.stringify(DEMO_USER));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/admin-role-list');
    const logo = logoHeader(page);
    await logo.hover();
    expect((await animaciones(logo)).filter((a) => a.estado === 'running')).toEqual([]);
  });
});

test.describe('Marca: pantalla de carga', () => {
  /** Demora el bundle principal para que la pantalla de carga quede a la vista. */
  async function demorarApp(page: Page): Promise<void> {
    await page.route('**/main.js', async (route) => {
      await new Promise((resolver) => { setTimeout(resolver, 1500); });
      await route.continue();
    });
  }

  const fondo = (page: Page) => page.locator('#cc-splash').evaluate((splash) => getComputedStyle(splash).backgroundColor);

  test('con app-theme=dark: fondo #020617 y se retira en menos de 1 s cuando arranca la app', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await setupPage(page);
    await preparar(page, { tema: 'dark' });
    await demorarApp(page);
    await page.goto('/#/auth/login', { waitUntil: 'commit' });

    const splash = page.locator('#cc-splash');
    await expect(splash).toBeVisible();
    expect(await fondo(page)).toBe('rgb(2, 6, 23)');
    expect(await splash.locator('svg').evaluate((svg) => getComputedStyle(svg).animationName)).toBe('cc-splash-pulso');

    await page.waitForFunction(() => (document.querySelector('app-root')?.childElementCount ?? 0) > 0, null, { timeout: 30_000 });
    await expect(splash).toHaveCount(0, { timeout: 1000 });
  });

  test('sin app-theme: fondo #F1F5F9 (tema claro, el default de ThemeService)', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await demorarApp(page);
    await page.goto('/#/auth/login', { waitUntil: 'commit' });

    await expect(page.locator('#cc-splash')).toBeVisible();
    expect(await fondo(page)).toBe('rgb(241, 245, 249)');
  });
});

test.describe('Marca: web manifest', () => {
  test('el manifest enlazado no tiene errores (CDP Page.getAppManifest)', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', 'manifest.webmanifest');

    const cdp = await page.context().newCDPSession(page);
    const manifest = await cdp.send('Page.getAppManifest');
    expect(manifest.url).toMatch(/manifest\.webmanifest$/);
    expect(manifest.errors).toEqual([]);
    expect(JSON.parse(manifest.data ?? '{}')).toMatchObject({ short_name: 'CuentaClara', display: 'standalone', start_url: './' });
  });
});
