// Genera los recursos de marca de CuentaClara (SPEC 02 S1/S2 y SPEC 04 G1) a partir de tools/brand/logo.mjs,
// la única fuente del logo:
//   src/assets/brand/cuentaclara-{horizontal,vertical,simbolo}-{fondo-oscuro,fondo-claro,mono}.svg  (kit, 9 SVG)
//   src/favicon.svg                                    (símbolo sobre azul marino redondeado)
//   src/app/components/utils/logo/logo-paths.ts        (geometría para el componente cc-logo)
//   src/index.html                                     (bloque de la pantalla de carga, entre <!-- cc-splash:… -->)
//   src/favicon.ico                                    (16, 32 y 48 px, PNG dentro de ICO)
//   src/assets/icons/apple-touch-icon.png              (180×180, a sangre)
//   src/assets/icons/icon-192.png, icon-512.png        (web manifest)
//   src/assets/icons/icon-maskable-512.png             (web manifest, purpose "maskable")
//   src/assets/icons/badge-96.png                      (insignia de las notificaciones push, blanca y transparente)
//   src/assets/og/og-image-{es,en,pt}.png              (1200×630, uno por idioma porque lleva texto)
// Los textos (SVG, TS, HTML) solo se reescriben si cambian, y la salida es determinística.
// Uso: npm run brand   (si no está el Chromium de Playwright: npx playwright install chromium, o PW_CHANNEL=chrome)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  AZUL_MARINO, componer, documentoSvg, iconoSvg, insigniaSvg, REMATES, SIMBOLO, TONOS, VARIANTES, wordmark,
} from './logo.mjs';

const require = createRequire(import.meta.url);
const brandDir = dirname(fileURLToPath(import.meta.url));
const root = join(brandDir, '..', '..');
const src = join(root, 'src');

const meta = JSON.parse(readFileSync(join(brandDir, '..', 'seo', 'meta.json'), 'utf8'));
const template = readFileSync(join(brandDir, 'og-image.html'), 'utf8');

// Las fuentes van embebidas como data: URL (una página creada con setContent no puede leer file://).
const fontFile = (pkg, file) => {
  const data = readFileSync(join(dirname(require.resolve(`${pkg}/package.json`)), 'files', file));
  return `data:font/woff2;base64,${data.toString('base64')}`;
};
const FONT_DISPLAY = fontFile('@fontsource-variable/plus-jakarta-sans', 'plus-jakarta-sans-latin-wght-normal.woff2');
const FONT_SANS = fontFile('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2');

const CHECK = '<span class="check"><svg width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const AMOUNTS = [184250.4, 12980, 3415.75];

/** Ícono maskable: Android puede recortar todo lo que quede fuera del círculo central del 80 %. */
const MASKABLE = { lado: 512, diametroSeguro: 410 };

const log = (file) => console.log(`[brand] ${relative(root, file)}`);

/** Escribe un archivo de texto solo si cambió (dos corridas seguidas no dejan cambios). */
function escribirTexto(file, contenido) {
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file) && readFileSync(file, 'utf8') === contenido) {
    return;
  }
  writeFileSync(file, contenido);
  log(file);
}

// ---------------------------------------------------------------------------------------------
// Vectores: kit, favicon.svg, logo-paths.ts y pantalla de carga
// ---------------------------------------------------------------------------------------------

function generarKit() {
  for (const variante of VARIANTES) {
    for (const tono of TONOS) {
      escribirTexto(join(src, 'assets', 'brand', `cuentaclara-${variante}-${tono}.svg`), `${documentoSvg(SIMBOLO, variante, tono)}\n`);
    }
  }
}

/** Literal TypeScript con comillas simples (para logo-paths.ts). */
function literalTs(valor, sangria = '') {
  const interior = `${sangria}  `;
  if (Array.isArray(valor)) {
    return `[\n${valor.map((v) => `${interior}${literalTs(v, interior)},`).join('\n')}\n${sangria}]`;
  }
  if (valor && typeof valor === 'object') {
    const claves = Object.entries(valor).filter(([, v]) => v !== undefined);
    return `{\n${claves.map(([k, v]) => `${interior}${k}: ${literalTs(v, interior)},`).join('\n')}\n${sangria}}`;
  }
  if (typeof valor === 'string') {
    return `'${valor.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  }
  return String(valor);
}

function logoPathsTs() {
  const w = wordmark();
  const lockup = (variante) => {
    const c = componer(SIMBOLO, variante);
    return { viewBox: c.viewBox, simbolo: c.simbolo, wordmark: c.wordmark };
  };
  const simbolo = {
    viewBox: componer(SIMBOLO, 'simbolo').viewBox,
    formas: SIMBOLO.formas.map(({ d, rol, animacion, anchoTrazo, remate }) => ({ d, rol, animacion, anchoTrazo, remate })),
  };
  return `// Generado por \`npm run brand\` (tools/brand/generate.mjs) a partir de tools/brand/logo.mjs. No editar a mano.

/** acento = esmeralda; neutro = blanco o azul marino según el tono. */
export type LogoRol = 'acento' | 'neutro';

/** trazo: se dibuja con stroke-dashoffset; revelado: aparece con escala y opacidad. */
export type LogoAnimacion = 'trazo' | 'revelado';

export interface LogoForma {
  d: string;
  rol: LogoRol;
  animacion: LogoAnimacion;
  /** Si está, la forma es un trazo de ese ancho (en unidades del viewBox); si no, un relleno. */
  anchoTrazo?: number;
  remate?: 'recto' | 'redondo';
}

export interface LogoLockup {
  viewBox: string;
  /** transform del grupo del símbolo */
  simbolo: string;
  /** transform del grupo del wordmark */
  wordmark: string;
}

export const SIMBOLO: { viewBox: string; formas: LogoForma[] } = ${literalTs(simbolo)};

export const WORDMARK: { viewBox: string; d: string } = ${literalTs({ viewBox: `0 0 ${Math.round(w.ancho * 100) / 100} ${Math.round(w.alto * 100) / 100}`, d: w.d })};

export const LOCKUPS: Record<'horizontal' | 'vertical', LogoLockup> = ${literalTs({ horizontal: lockup('horizontal'), vertical: lockup('vertical') })};

/**
 * La C como anillo (preloader): circunferencia de centro (cx, cy) y radio \`radio\`, con trazo \`trazo\`; la C es el
 * tramo de \`largo\` grados que empieza en \`desde\` (0° a la derecha, sentido horario, como el <circle> de SVG).
 * El preloader la arma con dos arcos de \`arco\` grados: uno empieza en \`desde\` y el otro termina en \`desde + largo\`.
 */
export const ANILLO: { cx: number; cy: number; radio: number; trazo: number; desde: number; largo: number; arco: number } = ${literalTs(SIMBOLO.anillo)};
`;
}

/**
 * Bloque de la pantalla de carga (SPEC 04, P1/M3; preloader "la cuenta que cierra"). Los estilos están en el
 * <head> de src/index.html y el cierre (arcos → C, tilde, fundido) en src/app/core/brand/splash.ts.
 * - La C se arma con dos arcos de `arco` grados, cada uno en un <span> que gira con `transform`: así los compone
 *   la GPU y siguen fluidos aunque el hilo principal esté ocupado arrancando Angular (`stroke-dasharray` y la
 *   propiedad `rotate` sobre un SVG no se componen). Quietos en `--cc-splash-a` / `--cc-splash-b` son la C.
 * - `.cc-splash-simbolo` mide lo que la caja del símbolo (el SVG del tilde) y centra el logo terminado; mientras
 *   gira, `--cc-splash-desvio` lo corre para que el anillo completo quede centrado. `--cc-splash-origen` es el
 *   centro del anillo dentro de esa caja (para escalar desde ahí al salir del botón del login).
 * El script lee la apariencia guardada (SPEC 12, I5): `cc-apariencia` o, si no existe, `app-theme` de antes. Resuelve
 * `Sistema` y el alto contraste "según el sistema" con matchMedia, pone `data-tema` y `data-contraste` en el
 * #cc-splash, actualiza <meta name="theme-color"> (T6) y, con alto contraste, pide ya su bundle (`inject: false`):
 * AparienciaService encuentra ese <link> y no lo vuelve a pedir. Si algo falla, queda lo del sistema.
 */
function bloqueSplash() {
  const [x1, y1, x2, y2] = SIMBOLO.caja;
  const ancho = x2 - x1;
  const { cx, cy, radio, trazo, desde, largo, arco } = SIMBOLO.anillo;
  const tilde = SIMBOLO.formas.find((forma) => forma.rol === 'neutro');
  const desvio = (x1 + ancho / 2 - cx) / ancho;
  const origen = `${Math.round(((cx - x1) / ancho) * 10000) / 100}% ${Math.round(((cy - y1) / (y2 - y1)) * 10000) / 100}%`;
  const variables = `--cc-splash-a: ${desde}deg; --cc-splash-b: ${desde + largo - arco}deg; --cc-splash-arco: ${arco}; `
    + `--cc-splash-desvio: ${Math.round(desvio * 10000) / 100}%; --cc-splash-origen: ${origen}`;
  const exterior = radio + trazo / 2;
  const cajaAnillo = `${cx - exterior} ${cy - exterior} ${exterior * 2} ${exterior * 2}`;
  const arcoSvg = (letra) => `<span class="cc-splash-arco cc-splash-arco-${letra}"><svg xmlns="http://www.w3.org/2000/svg" viewBox="${cajaAnillo}" focusable="false">`
    + `<circle cx="${cx}" cy="${cy}" r="${radio}" fill="none" stroke="currentColor" stroke-width="${trazo}" pathLength="360"/></svg></span>`;
  const tildeSvg = `<svg class="cc-splash-tilde-svg" xmlns="http://www.w3.org/2000/svg" viewBox="${x1} ${y1} ${Math.round(ancho * 100) / 100} ${y2 - y1}" focusable="false">`
    + `<path class="cc-splash-tilde" d="${tilde.d}" fill="none" stroke="currentColor" stroke-width="${tilde.anchoTrazo}" stroke-linecap="${REMATES[tilde.remate ?? 'redondo']}" stroke-linejoin="round" pathLength="1"/></svg>`;
  return [
    '<!-- cc-splash:inicio (lo genera `npm run brand`; no editar a mano) -->',
    '    <div id="cc-splash" data-tema="claro" aria-hidden="true">',
    `      <div class="cc-splash-simbolo" style="${variables}">${arcoSvg('a')}${arcoSvg('b')}${tildeSvg}</div>`,
    '    </div>',
    '    <script>',
    '      (function () {',
    "        var a = null;",
    "        try {",
    "          a = JSON.parse(localStorage.getItem('cc-apariencia') || 'null');",
    "          if (!a) { var viejo = localStorage.getItem('app-theme'); a = { modo: viejo === 'dark' ? 'Oscuro' : viejo === 'light' ? 'Claro' : 'Sistema' }; }",
    "        } catch (e) { /* sin acceso: lo del sistema */ }",
    '        a = a || {};',
    "        var q = function (c) { try { return window.matchMedia(c).matches; } catch (e) { return false; } };",
    "        var oscuro = a.modo === 'Oscuro' || (a.modo !== 'Claro' && q('(prefers-color-scheme: dark)'));",
    "        var alto = a.altoContraste === true || (a.altoContraste !== false && q('(prefers-contrast: more)'));",
    "        var splash = document.getElementById('cc-splash');",
    "        splash.setAttribute('data-tema', oscuro ? 'oscuro' : 'claro');",
    "        var barra = document.querySelector('meta[name=\"theme-color\"]');",
    "        if (barra) { barra.setAttribute('content', alto ? (oscuro ? '#000000' : '#FFFFFF') : (oscuro ? '#0F172A' : '#FFFFFF')); }",
    '        if (alto) {',
    "          splash.setAttribute('data-contraste', 'alto');",
    "          var hoja = document.createElement('link');",
    "          hoja.rel = 'stylesheet';",
    "          hoja.href = 'theme-' + (oscuro ? 'dark' : 'light') + '-contrast.css';",
    '          document.head.appendChild(hoja);',
    '        }',
    '      })();',
    '    </script>',
    '    <!-- cc-splash:fin -->',
  ].join('\n');
}

function generarSplash() {
  const file = join(src, 'index.html');
  const html = readFileSync(file, 'utf8');
  const marcas = /<!-- cc-splash:inicio[\s\S]*?<!-- cc-splash:fin -->/;
  if (!marcas.test(html)) {
    throw new Error('src/index.html no tiene el bloque <!-- cc-splash:inicio --> … <!-- cc-splash:fin -->.');
  }
  escribirTexto(file, html.replace(marcas, bloqueSplash()));
}

generarKit();
escribirTexto(join(src, 'favicon.svg'), `${iconoSvg(SIMBOLO, { ocupacion: 80, radio: 20 })}\n`);
escribirTexto(join(src, 'app', 'components', 'utils', 'logo', 'logo-paths.ts'), logoPathsTs());
generarSplash();

// ---------------------------------------------------------------------------------------------
// Raster: íconos y OpenGraph
// ---------------------------------------------------------------------------------------------

async function launch() {
  const channel = process.env.PW_CHANNEL;
  try {
    return await chromium.launch(channel ? { channel } : {});
  } catch (error) {
    if (channel) throw error;
    console.warn('[brand] Sin Chromium de Playwright; se usa Google Chrome instalado (channel "chrome").');
    return chromium.launch({ channel: 'chrome' });
  }
}

function ogHtml(lang) {
  const t = meta[lang];
  const format = new Intl.NumberFormat({ es: 'es-AR', en: 'en-US', pt: 'pt-BR' }[lang], { minimumFractionDigits: 2 });
  const rows = AMOUNTS.map((n) => `<div class="row"><div class="amount">$ ${format.format(n)}</div><div class="amount">${CHECK}$ ${format.format(n)}</div></div>`).join('\n');
  const values = {
    LANG: lang,
    FONT_DISPLAY,
    FONT_SANS,
    LOGO: documentoSvg(SIMBOLO, 'horizontal', 'fondo-oscuro'),
    TAGLINE: t.tagline,
    SUBLINE: t.subline,
    BANK: t.ogBank,
    LEDGER: t.ogLedger,
    MATCHED: t.ogMatched,
    ROWS: rows,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? '');
}

/** ICO con imágenes PNG embebidas (válido en navegadores y Windows Vista+). */
function toIco(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

async function renderSvg(page, svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/**
 * Falla si algún píxel fuera del círculo seguro del ícono maskable no es azul marino:
 * eso es lo que Android podría recortar.
 */
async function validarMaskable(page, png) {
  const fuera = await page.evaluate(async ({ b64, lado, diametro, fondo }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = lado;
    canvas.height = lado;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, lado, lado);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(fondo.slice(i, i + 2), 16));
    const radio = diametro / 2;
    let malos = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (Math.hypot(x + 0.5 - lado / 2, y + 0.5 - lado / 2) <= radio) continue;
        const i = (y * lado + x) * 4;
        if (data[i] !== r || data[i + 1] !== g || data[i + 2] !== b || data[i + 3] !== 255) malos++;
      }
    }
    return malos;
  }, { b64: png.toString('base64'), lado: MASKABLE.lado, diametro: MASKABLE.diametroSeguro, fondo: AZUL_MARINO });
  if (fuera > 0) {
    throw new Error(`icon-maskable-512.png: ${fuera} píxeles fuera del círculo seguro de ${MASKABLE.diametroSeguro} px no son ${AZUL_MARINO}.`);
  }
}

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

  mkdirSync(join(src, 'assets', 'og'), { recursive: true });
  for (const lang of Object.keys(meta)) {
    await page.setViewportSize({ width: 1200, height: 630 });
    await page.setContent(ogHtml(lang), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const file = join(src, 'assets', 'og', `og-image-${lang}.png`);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 1200, height: 630 } });
    log(file);
  }

  const favicon = iconoSvg(SIMBOLO, { ocupacion: 80, radio: 20 });
  const icons = [];
  for (const size of [16, 32, 48]) {
    icons.push({ size, data: await renderSvg(page, favicon, size) });
  }
  writeFileSync(join(src, 'favicon.ico'), toIco(icons));
  log(join(src, 'favicon.ico'));

  const iconos = join(src, 'assets', 'icons');
  mkdirSync(iconos, { recursive: true });
  const raster = [
    // iOS aplica su propia máscara redondeada: el ícono va a sangre sobre el azul marino.
    ['apple-touch-icon.png', 180, iconoSvg(SIMBOLO, { ocupacion: 66, radio: 0 })],
    ['icon-192.png', 192, iconoSvg(SIMBOLO, { ocupacion: 66, radio: 22 })],
    ['icon-512.png', 512, iconoSvg(SIMBOLO, { ocupacion: 66, radio: 22 })],
    ['icon-maskable-512.png', MASKABLE.lado, iconoSvg(SIMBOLO, { ocupacion: 66, radio: 0 })],
    // Insignia de las notificaciones push (SPEC 11, P3): blanca sobre transparente, para la barra de estado de Android.
    ['badge-96.png', 96, insigniaSvg(SIMBOLO)],
  ];
  for (const [nombre, size, svg] of raster) {
    const png = await renderSvg(page, svg, size);
    if (nombre.startsWith('icon-maskable')) {
      await validarMaskable(page, png);
    }
    writeFileSync(join(iconos, nombre), png);
    log(join(iconos, nombre));
  }
} finally {
  await browser.close();
}
