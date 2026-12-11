import { expect, Locator, Page, Route, test } from '@playwright/test';
import { consentRecord, DEMO_USER, fulfillJson, leerSplashes, ok, registrarPantallaDeCarga, setupPage } from './support';

// Login moderno, responsive y sin scroll (SPEC 05, Q1). Servidor: configuración "e2e". API mockeada con page.route.

type Tema = 'light' | 'dark';

/** localStorage antes de que arranque la app: consentimiento decidido (sin cartel) y tema opcional. */
async function preparar(page: Page, { tema }: { tema?: Tema } = {}): Promise<void> {
  const valores: Record<string, string> = { 'cc-consent': consentRecord('denied') };
  if (tema) {
    valores['app-theme'] = tema;
  }
  await page.addInitScript((entradas) => {
    for (const [clave, valor] of Object.entries(entradas)) {
      localStorage.setItem(clave, valor);
    }
  }, valores);
}

// SPEC 09 (K3): ya no existen crear cuenta ni cambiar contraseña por link; restablecer es solo informativa.
const RUTAS = ['auth/login', 'auth/reset-password'];

const TAMANOS: [number, number][] = [
  [2560, 1440], [1920, 1080], [1440, 900], [1366, 657], [1280, 540],
  [1024, 768], [768, 1024], [600, 540], [390, 844], [360, 640],
];

const inputs = (page: Page) => page.locator('.login-form .dx-texteditor-input');
const botonIngresar = (page: Page) => page.locator('.login-form .btn-sign-in');
const alerta = (page: Page) => page.locator('.login-form [role="alert"]');

/**
 * Carga la ruta desde cero. Un goto a otra ruta con hash no recarga la página, y si el viewport cambió con la página abierta
 * Chrome emulado puede dejar el alto viejo en los elementos con 100dvh (pasa cuando el viewport emulado supera la ventana
 * headless; con una ventana real se recalcula). El criterio es el render en cada tamaño, así que se mide sobre una carga nueva.
 */
async function cargar(page: Page, ruta: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`/#/${ruta}`);
  await formularioListo(page);
}

/** Espera a que el formulario de la ruta esté armado (dx-form dibuja sus ítems después de montar). */
async function formularioListo(page: Page): Promise<void> {
  await expect(page.locator('.auth-form-content .dx-button').first()).toBeVisible();
}

/** Sin scroll en el documento ni en .auth-shell, y los controles visibles completamente dentro del viewport. */
async function esperarSinScroll(page: Page, contexto: string): Promise<void> {
  const medida = await page.evaluate(() => {
    const documento = document.scrollingElement as HTMLElement;
    const shell = document.querySelector('.auth-shell') as HTMLElement;
    const selector = [
      '.auth-panel input:not([type="hidden"])', '.auth-panel .dx-button', '.auth-panel a',
      '.auth-panel button', '.auth-panel .dx-checkbox', 'language-switcher .dx-dropdownbutton',
    ].join(', ');
    const fuera = Array.from(document.querySelectorAll<HTMLElement>(selector))
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el: `${el.tagName}.${el.className}`.slice(0, 60), r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
      .map(({ el }) => el);
    return {
      documento: [documento.scrollWidth, documento.scrollHeight, innerWidth, innerHeight],
      shell: [shell.scrollWidth, shell.clientWidth, shell.scrollHeight, shell.clientHeight],
      fuera,
    };
  });
  const [docW, docH, ancho, alto] = medida.documento;
  const [shellSW, shellCW, shellSH, shellCH] = medida.shell;
  expect(docW, `${contexto}: scroll horizontal del documento`).toBeLessThanOrEqual(ancho);
  expect(docH, `${contexto}: scroll vertical del documento`).toBeLessThanOrEqual(alto);
  expect(shellSW, `${contexto}: scroll horizontal de .auth-shell`).toBeLessThanOrEqual(shellCW);
  expect(shellSH, `${contexto}: scroll vertical de .auth-shell`).toBeLessThanOrEqual(shellCH);
  expect(medida.fuera, `${contexto}: controles fuera del viewport`).toEqual([]);
}

/** Login mockeado: guarda el body de cada POST /api/Users/login. */
function loginMock(cuerpos: Record<string, unknown>[], respuesta: (route: Route) => Promise<void> = (route) => fulfillJson(route, 200, ok(DEMO_USER))) {
  return {
    'POST /api/Users/login': async (route: Route) => {
      cuerpos.push(route.request().postDataJSON());
      await respuesta(route);
    },
  };
}

async function completar(page: Page, usuario = 'qa.usuario', clave = 'Clave-123'): Promise<void> {
  await inputs(page).nth(0).fill(usuario);
  await inputs(page).nth(1).fill(clave);
}

function nombresAnimaciones(elemento: Locator): Promise<{ nombre: string; estado: string; total: number; infinita: boolean }[]> {
  return elemento.evaluate((el) => el.getAnimations({ subtree: true }).map((animacion) => {
    const timing = animacion.effect?.getTiming();
    return {
      nombre: (animacion as CSSAnimation).animationName ?? animacion.constructor.name,
      estado: animacion.playState,
      total: Number(timing?.delay ?? 0) + Number(timing?.duration ?? 0),
      infinita: timing?.iterations === Infinity,
    };
  }));
}

test.describe('Login: sin scroll y responsive', () => {
  for (const tema of ['light', 'dark'] as const) {
    test(`las rutas /auth/* (login y restablecer) no tienen scroll en 10 tamaños (tema ${tema})`, async ({ page }) => {
      test.setTimeout(240_000);
      // Sin movimiento: se mide el layout final, sin los desplazamientos de las entradas.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setupPage(page);
      await preparar(page, { tema });
      for (const [ancho, alto] of TAMANOS) {
        await page.setViewportSize({ width: ancho, height: alto });
        await cargar(page, RUTAS[0]);
        for (const ruta of RUTAS) {
          // Entre rutas /auth/* la navegación es en el mismo documento, como la hace el usuario.
          await page.goto(`/#/${ruta}`);
          await formularioListo(page);
          await esperarSinScroll(page, `${ruta} ${ancho}×${alto} ${tema}`);
        }
      }
    });
  }

  test('con el error 401 visible sigue sin scroll a 1280×540 y a 360×640', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setupPage(page, loginMock([], (route) => fulfillJson(route, 401, { success: false, message: 'Credenciales inválidas', errors: null, data: null })));
    await preparar(page);
    for (const [ancho, alto] of [[1280, 540], [360, 640]] as const) {
      await page.setViewportSize({ width: ancho, height: alto });
      await cargar(page, 'auth/login');
      await completar(page);
      await botonIngresar(page).click();
      await expect(alerta(page)).toBeVisible();
      await esperarSinScroll(page, `401 ${ancho}×${alto}`);
    }
  });

  test('scroll de respaldo a 740×360 y sin scroll horizontal a 320×568', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setupPage(page);
    await preparar(page);
    await page.setViewportSize({ width: 740, height: 360 });
    await page.goto('/#/auth/login');
    await formularioListo(page);
    const shell = page.locator('.auth-shell');
    expect(await shell.evaluate((el) => getComputedStyle(el).overflowY)).toBe('auto');
    await botonIngresar(page).scrollIntoViewIfNeeded();
    // Medio píxel de borde puede quedar recortado por el redondeo: alcanza con que el botón se vea casi entero.
    await expect(botonIngresar(page)).toBeInViewport({ ratio: 0.95 });

    await page.setViewportSize({ width: 320, height: 568 });
    const anchos = await page.evaluate(() => {
      const documento = document.scrollingElement as HTMLElement;
      const caja = document.querySelector('.auth-shell') as HTMLElement;
      return [documento.scrollWidth, innerWidth, caja.scrollWidth, caja.clientWidth];
    });
    expect(anchos[0]).toBeLessThanOrEqual(anchos[1]);
    expect(anchos[2]).toBeLessThanOrEqual(anchos[3]);
  });

  test('tramos: dividida a 1280×800, franja a 800×1024 y solo formulario a 390×844', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await expect(page.locator('.auth-marca')).toBeVisible();
    await expect(page.locator('.auth-titular')).toHaveText('Cada acreditación, explicada.');
    await expect(page.locator('cc-auth-escena')).toBeVisible();

    await page.setViewportSize({ width: 800, height: 1024 });
    await expect(page.locator('.auth-marca')).toBeVisible();
    await expect(page.locator('.auth-titular')).toBeVisible();
    await expect(page.locator('cc-auth-escena')).toBeHidden();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.auth-marca')).toBeHidden();
    const logo = page.locator('.auth-panel-logo');
    await expect(logo).toBeVisible();
    const cajaLogo = await logo.boundingBox();
    const cajaTitulo = await page.locator('.auth-title').boundingBox();
    expect(cajaLogo && cajaTitulo && cajaLogo.y + cajaLogo.height <= cajaTitulo.y).toBe(true);
  });
});

test.describe('Login: tema', () => {
  const fondo = (elemento: Locator) => elemento.evaluate((el) => getComputedStyle(el).backgroundColor);

  test('el panel de marca es igual en los dos temas y el del formulario cambia', async ({ page, browser }) => {
    const colores: Record<Tema, { marca: string; panel: string }> = {} as never;
    for (const tema of ['light', 'dark'] as const) {
      const contexto = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const pagina = await contexto.newPage();
      await setupPage(pagina);
      await preparar(pagina, { tema });
      await pagina.goto('/#/auth/login');
      await formularioListo(pagina);
      colores[tema] = { marca: await fondo(pagina.locator('.auth-marca')), panel: await fondo(pagina.locator('.auth-panel')) };
      await contexto.close();
    }
    expect(colores.light.marca).toBe(colores.dark.marca);
    expect(colores.light.panel).not.toBe(colores.dark.panel);
    expect(page).toBeTruthy();
  });

  test('en celular el fondo coincide con la pantalla de carga', async ({ browser }) => {
    for (const [tema, esperado] of [[undefined, 'rgb(241, 245, 249)'], ['dark', 'rgb(2, 6, 23)']] as const) {
      const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const pagina = await contexto.newPage();
      await setupPage(pagina);
      await preparar(pagina, { tema });
      await pagina.goto('/#/auth/login');
      await formularioListo(pagina);
      expect(await fondo(pagina.locator('.auth-shell'))).toBe(esperado);
      await contexto.close();
    }
  });
});

test.describe('Login: formulario', () => {
  test('al cargar: contraseña vacía, "Recordarme" desmarcado y sin botones quitados', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await expect(inputs(page).nth(1)).toHaveValue('');
    await expect(page.locator('.login-recordarme')).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('button', { name: 'Crear una cuenta' })).toHaveCount(0);
    await expect(page.getByText(/Google|Microsoft/)).toHaveCount(0);

    // SPEC 09 (K3): #/auth/create-account ya no existe y vuelve al login.
    await page.goto('/#/auth/create-account');
    await expect(page).toHaveURL(/#\/auth\/login$/);
    await formularioListo(page);
    await expect(page.getByText(/Google|Microsoft/)).toHaveCount(0);
  });

  test('"¿Olvidaste tu contraseña?" lleva a #/auth/reset-password', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
    await expect(page).toHaveURL(/#\/auth\/reset-password$/);
  });

  test('el ojo alterna el tipo del input, su nombre accesible y aria-pressed', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    const clave = inputs(page).nth(1);
    await expect(clave).toHaveAttribute('type', 'password');
    const mostrar = page.getByRole('button', { name: 'Mostrar contraseña' });
    await expect(mostrar).toHaveAttribute('aria-pressed', 'false');
    await mostrar.click();
    await expect(clave).toHaveAttribute('type', 'text');
    const ocultar = page.getByRole('button', { name: 'Ocultar contraseña' });
    await expect(ocultar).toHaveAttribute('aria-pressed', 'true');
    await ocultar.click();
    await expect(clave).toHaveAttribute('type', 'password');
  });

  for (const recordar of [false, true]) {
    test(`"Recordarme" ${recordar ? 'marcado' : 'desmarcado'}: rememberMe=${recordar} y currentUser en ${recordar ? 'localStorage' : 'sessionStorage'}`, async ({ page }) => {
      const cuerpos: Record<string, unknown>[] = [];
      await setupPage(page, loginMock(cuerpos));
      await preparar(page);
      await page.goto('/#/auth/login');
      await formularioListo(page);
      await completar(page);
      if (recordar) {
        await page.locator('.login-recordarme').click();
        await expect(page.locator('.login-recordarme')).toHaveAttribute('aria-checked', 'true');
      }
      await botonIngresar(page).click();
      await expect(page).not.toHaveURL(/#\/auth\//);
      expect(cuerpos).toHaveLength(1);
      expect(cuerpos[0]).toMatchObject({ username: 'qa.usuario', rememberMe: recordar });
      const guardado = await page.evaluate(() => ({
        local: localStorage.getItem('currentUser'),
        sesion: sessionStorage.getItem('currentUser'),
      }));
      if (recordar) {
        expect(guardado.local).not.toBeNull();
        expect(guardado.sesion).toBeNull();
      } else {
        expect(guardado.sesion).not.toBeNull();
        expect(guardado.local).toBeNull();
      }
    });
  }

  test('401: mensaje en el formulario, contraseña vacía y con foco, sin toast; al escribir desaparece y el reintento sale', async ({ page }) => {
    const cuerpos: Record<string, unknown>[] = [];
    await setupPage(page, loginMock(cuerpos, (route) => fulfillJson(route, 401, { success: false, message: 'Credenciales inválidas', errors: null, data: null })));
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await completar(page);
    await botonIngresar(page).click();
    await expect(alerta(page)).toHaveText('Usuario o contraseña incorrectos.');
    await expect(inputs(page).nth(1)).toHaveValue('');
    await expect(inputs(page).nth(1)).toBeFocused();
    await expect(page.locator('.dx-toast-content')).toHaveCount(0);

    await inputs(page).nth(1).pressSequentially('x');
    await expect(alerta(page)).toHaveCount(0);

    // El mensaje se va al tipear, no en el blur del clic: así el botón no se mueve bajo el puntero y el reintento sale.
    await botonIngresar(page).click();
    await expect(alerta(page)).toHaveText('Usuario o contraseña incorrectos.');
    expect(cuerpos).toHaveLength(2);
  });

  test('sin conexión (status 0) y error del servidor (500) muestran sus mensajes', async ({ page }) => {
    let modo: 'abortar' | '500' = 'abortar';
    await setupPage(page, loginMock([], async (route) => {
      if (modo === 'abortar') {
        await route.abort('failed');
      } else {
        await fulfillJson(route, 500, { success: false, message: 'Error', errors: null, data: null });
      }
    }));
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await completar(page);
    await botonIngresar(page).click();
    await expect(alerta(page)).toHaveText('No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.');

    modo = '500';
    await botonIngresar(page).click();
    await expect(alerta(page)).toHaveText('El servidor tuvo un problema. Intentá de nuevo en unos minutos.');
    await expect(page.locator('.dx-toast-content')).toHaveCount(0);
  });

  test('login exitoso: el anillo del botón gira mientras valida; al entrar la pantalla de carga sale de él y cierra con el check', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await setupPage(page, loginMock([], async (route) => {
      await new Promise((resolver) => { setTimeout(resolver, 1200); });
      await fulfillJson(route, 200, ok(DEMO_USER));
    }));
    await preparar(page);
    await registrarPantallaDeCarga(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await completar(page);
    await botonIngresar(page).click();

    // Validando: el anillo (la C de la marca) gira en el botón, con su texto para lectores de pantalla.
    const anillo = page.locator('.login-form[data-estado="cargando"] .login-anillo');
    await expect(anillo).toBeVisible();
    await expect(botonIngresar(page)).toContainText('Iniciando sesión…');
    const animaciones = (await nombresAnimaciones(anillo)).filter((a) => a.estado === 'running').map((a) => a.nombre).sort();
    expect(animaciones).toEqual(['cc-anillo-giro', 'cc-anillo-giro']);
    await expect(page.locator('#cc-splash')).toHaveCount(0);

    // Al entrar: la pantalla de carga (data-origen="login") aparece, la app carga debajo y la cuenta cierra.
    await expect(page.locator('#cc-splash[data-origen="login"]')).toBeAttached();
    await expect(page).not.toHaveURL(/#\/auth\//);
    await expect(page.locator('#cc-splash')).toHaveCount(0, { timeout: 5000 });
    await expect(page.locator('app-header')).toBeVisible();
    const { splashes, cierres } = await leerSplashes(page);
    expect(splashes).toEqual(['', 'login']);
    const cierre = cierres.find((c) => c.origen === 'login');
    expect(cierre).toMatchObject({ largo: 268, giro: 46, tildeOpacidad: 1, tildeCorrimiento: 0, animaciones: [] });
  });

  test('login exitoso con movimiento reducido: sin pantalla de carga al entrar y el anillo del botón quieto', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setupPage(page, loginMock([], async (route) => {
      await new Promise((resolver) => { setTimeout(resolver, 800); });
      await fulfillJson(route, 200, ok(DEMO_USER));
    }));
    await preparar(page);
    await registrarPantallaDeCarga(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await completar(page);
    await botonIngresar(page).click();
    const anillo = page.locator('.login-form[data-estado="cargando"] .login-anillo');
    await expect(anillo).toBeVisible();
    expect((await nombresAnimaciones(anillo)).filter((a) => a.estado === 'running')).toEqual([]);
    await expect(page).not.toHaveURL(/#\/auth\//);
    await expect(page.locator('app-header')).toBeVisible();
    expect((await leerSplashes(page)).splashes).toEqual(['']);
  });
});

test.describe('Login: movimiento', () => {
  test('la escena llega al estado final en 5 s o menos, con los importes de la liquidación ficticia', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    const escena = page.locator('cc-auth-escena');
    await expect(escena).toBeAttached();
    await expect(escena).toHaveAttribute('data-estado', 'animando');
    await expect(escena).toHaveAttribute('data-estado', 'final', { timeout: 5000 });
    expect((await nombresAnimaciones(escena)).filter((a) => a.estado === 'running')).toEqual([]);

    await expect(escena.locator('.escena-renglon')).toHaveCount(4);
    await expect(escena.locator('.escena-chip')).toHaveText(['Ventas brutas', 'Arancel / comisión', 'IVA crédito fiscal', 'Retención de Ingresos Brutos']);
    await expect(escena.locator('.escena-neto')).toHaveText('$ 113.844,00');
    await expect(escena.locator('.escena-diferencia-valor')).toHaveText('$ 0,00');
  });

  test('401: sacudida de 400 ms o menos', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await setupPage(page, loginMock([], (route) => fulfillJson(route, 401, { success: false, message: 'Credenciales inválidas', errors: null, data: null })));
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await completar(page);
    await botonIngresar(page).click();
    await expect(page.locator('.login-form.cc-sacudir')).toBeAttached();
    const sacudida = (await nombresAnimaciones(page.locator('.login-form'))).filter((a) => a.nombre === 'cc-sacudida');
    expect(sacudida.length).toBeGreaterThan(0);
    expect(sacudida[0].total).toBeLessThanOrEqual(400);
  });

  test('borde vivo: sin hover no hay animaciones infinitas en el botón; con hover gira', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await page.mouse.move(5, 5);
    expect((await nombresAnimaciones(botonIngresar(page))).filter((a) => a.infinita)).toEqual([]);
    await botonIngresar(page).hover();
    await expect.poll(async () => (await nombresAnimaciones(botonIngresar(page))).filter((a) => a.infinita && a.estado === 'running').length)
      .toBeGreaterThan(0);
  });

  test('spotlight: --cc-spot-x cambia al mover el mouse sobre el panel de marca', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    const marca = page.locator('.auth-marca');
    const spot = () => marca.evaluate((el) => el.style.getPropertyValue('--cc-spot-x'));
    await page.mouse.move(200, 300);
    await expect.poll(spot).not.toBe('');
    const primero = await spot();
    await page.mouse.move(420, 500);
    await expect.poll(spot).not.toBe(primero);
  });

  test('View Transitions: entre rutas /auth/* solo cambia el formulario; al iniciar sesión hay transición pero el logo no viaja', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
      const ventana = window as unknown as { __transiciones: number };
      ventana.__transiciones = 0;
      const doc = document as Document & { startViewTransition?: (cb: () => unknown) => unknown };
      const original = doc.startViewTransition?.bind(document);
      if (original) {
        doc.startViewTransition = (cb: () => unknown) => {
          ventana.__transiciones += 1;
          return original(cb);
        };
      }
    });
    await setupPage(page, loginMock([]));
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    const nombre = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).viewTransitionName);
    // El logo ya no viaja al header: al entrar lo tapa la pantalla de carga ("la cuenta que cierra").
    expect(await nombre('.auth-marca cc-logo')).toBe('none');
    expect(await nombre('.auth-marca')).toBe('cc-auth-marca');
    expect(await nombre('.auth-form-content')).toBe('cc-auth-form');

    await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
    await expect(page).toHaveURL(/reset-password/);
    expect(await nombre('.auth-form-content')).toBe('cc-auth-form');
    expect(await nombre('.auth-marca')).toBe('cc-auth-marca');

    await page.goto('/#/auth/login');
    await formularioListo(page);
    const antes = await page.evaluate(() => (window as unknown as { __transiciones: number }).__transiciones);
    await completar(page);
    await botonIngresar(page).click();
    await expect(page).not.toHaveURL(/#\/auth\//);
    // Desde el SPEC 06 el logo de escritorio está en el sidebar.
    await expect(page.locator('.cc-sidebar cc-logo')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __transiciones: number }).__transiciones)).toBeGreaterThan(antes);
    expect(await nombre('.cc-sidebar cc-logo')).toBe('none');
  });

  test('reduced motion: escena final directa, aurora quieta, sin sacudida ni spotlight', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupPage(page, loginMock([], (route) => fulfillJson(route, 401, { success: false, message: 'Credenciales inválidas', errors: null, data: null })));
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await expect(page.locator('cc-auth-escena')).toHaveAttribute('data-estado', 'final');
    expect((await nombresAnimaciones(page.locator('.auth-aurora'))).filter((a) => a.estado === 'running')).toEqual([]);

    const marca = page.locator('.auth-marca');
    await page.mouse.move(200, 300);
    await page.mouse.move(420, 500);
    expect(await marca.evaluate((el) => el.style.getPropertyValue('--cc-spot-x'))).toBe('');

    await completar(page);
    await botonIngresar(page).click();
    await expect(alerta(page)).toBeVisible();
    expect((await nombresAnimaciones(page.locator('.login-form'))).filter((a) => a.nombre === 'cc-sacudida')).toEqual([]);
  });
});

test.describe('Login: accesibilidad', () => {
  test('la escena y la aurora son decorativas (aria-hidden)', async ({ page }) => {
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await expect(page.locator('cc-auth-escena')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.auth-aurora')).toHaveAttribute('aria-hidden', 'true');
  });

  test('orden de foco con teclado', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupPage(page);
    await preparar(page);
    await page.goto('/#/auth/login');
    await formularioListo(page);
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    const orden: string[] = [];
    for (let i = 0; i < 9; i += 1) {
      await page.keyboard.press('Tab');
      orden.push(await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) {
          return 'ninguno';
        }
        const casos: [string, string][] = [
          ['language-switcher', 'idioma'], ['input[name="userName"]', 'usuario'], ['input[name="password"]', 'contrasena'],
          ['.login-ojo', 'ojo'], ['.login-recordarme', 'recordarme'], ['.login-olvide', 'olvide'],
          ['.btn-sign-in', 'iniciar'], ['.auth-links a', 'politica'], ['.auth-links button', 'preferencias'],
        ];
        const caso = casos.find(([selector]) => el.matches(selector) || el.closest(selector));
        return caso ? caso[1] : `${el.tagName}.${el.className}`;
      }));
    }
    expect(orden).toEqual(['idioma', 'usuario', 'contrasena', 'ojo', 'recordarme', 'olvide', 'iniciar', 'politica', 'preferencias']);
  });

  for (const tema of ['light', 'dark'] as const) {
    test(`contraste de 4,5:1 o más en el panel del formulario y en el de marca (tema ${tema})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await setupPage(page);
      await preparar(page, { tema });
      await page.goto('/#/auth/login');
      await formularioListo(page);
      const resultados = await page.evaluate(() => {
        const rgb = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number);
        const luminancia = ([r, g, b]: number[]) => {
          const canal = (c: number) => {
            const v = c / 255;
            return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
        };
        const fondo = (el: Element | null): number[] => {
          for (let actual = el; actual; actual = actual.parentElement) {
            const valores = rgb(getComputedStyle(actual).backgroundColor);
            if (valores.length >= 3 && (valores.length < 4 || valores[3] > 0.99)) {
              return valores.slice(0, 3);
            }
          }
          return [255, 255, 255];
        };
        const selectores = ['.auth-title', '.login-olvide', '.login-recordarme .dx-checkbox-text', '.auth-links a', '.auth-links button', '.auth-titular', '.auth-tagline'];
        return selectores.map((selector) => {
          const el = document.querySelector(selector);
          if (!el) {
            return { selector, ratio: 0 };
          }
          const l1 = luminancia(rgb(getComputedStyle(el).color));
          const l2 = luminancia(fondo(el));
          return { selector, ratio: Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100 };
        });
      });
      for (const { selector, ratio } of resultados) {
        expect(ratio, selector).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
