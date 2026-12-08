// Genera los recursos de marca (SPEC 02, S1/S2) con Playwright:
//   src/assets/og/og-image-{es,en,pt}.png  (1200×630, uno por idioma porque lleva texto)
//   src/favicon.ico                        (16 y 32 px, PNG dentro de ICO)
//   src/assets/icons/apple-touch-icon.png  (180×180)
// a partir de tools/brand/og-image.html, tools/seo/meta.json y src/favicon.svg.
// Uso: npm run brand   (si no está el Chromium de Playwright: npx playwright install chromium, o PW_CHANNEL=chrome)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const brandDir = dirname(fileURLToPath(import.meta.url));
const root = join(brandDir, '..', '..');
const src = join(root, 'src');

const meta = JSON.parse(readFileSync(join(brandDir, '..', 'seo', 'meta.json'), 'utf8'));
const template = readFileSync(join(brandDir, 'og-image.html'), 'utf8');
const faviconSvg = readFileSync(join(src, 'favicon.svg'), 'utf8');

// Las fuentes van embebidas como data: URL (una página creada con setContent no puede leer file://).
const fontFile = (pkg, file) => {
  const data = readFileSync(join(dirname(require.resolve(`${pkg}/package.json`)), 'files', file));
  return `data:font/woff2;base64,${data.toString('base64')}`;
};
const FONT_DISPLAY = fontFile('@fontsource-variable/plus-jakarta-sans', 'plus-jakarta-sans-latin-wght-normal.woff2');
const FONT_SANS = fontFile('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2');

const CHECK = '<span class="check"><svg width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const AMOUNTS = [184250.4, 12980, 3415.75];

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
    LOGO: faviconSvg,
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

async function renderSvg(page, size, background) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${background}">${faviconSvg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  return page.screenshot({ omitBackground: background === 'transparent', clip: { x: 0, y: 0, width: size, height: size } });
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
    console.log(`[brand] ${file}`);
  }

  const icons = [];
  for (const size of [16, 32]) {
    icons.push({ size, data: await renderSvg(page, size, 'transparent') });
  }
  writeFileSync(join(src, 'favicon.ico'), toIco(icons));
  console.log(`[brand] ${join(src, 'favicon.ico')}`);

  // iOS aplica su propia máscara redondeada: el ícono va a sangre sobre el azul marino.
  mkdirSync(join(src, 'assets', 'icons'), { recursive: true });
  writeFileSync(join(src, 'assets', 'icons', 'apple-touch-icon.png'), await renderSvg(page, 180, '#0F172A'));
  console.log(`[brand] ${join(src, 'assets', 'icons', 'apple-touch-icon.png')}`);
} finally {
  await browser.close();
}
