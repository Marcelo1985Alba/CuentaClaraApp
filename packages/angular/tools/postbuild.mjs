// Post-build de CuentaClara (SPEC 02, I3 / S1 / S3). Lo ejecuta `npm run build` automáticamente (script "postbuild").
//
// - Exige la variable de entorno SITE_URL (URL pública absoluta del sitio, p. ej. https://cuentaclara.com.ar).
// - Completa __SITE_URL__ y __LOCALE__ y los metadatos por idioma en build/<idioma>/index.html.
// - Escribe build/<idioma>/manifest.webmanifest con los textos de cada idioma (SPEC 04, P2).
// - Escribe en la raíz del sitio: index.html (redirige al idioma), robots.txt y sitemap.xml.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOCALES = ['es', 'en', 'pt'];
const toolsDir = dirname(fileURLToPath(import.meta.url));
const buildDir = join(toolsDir, '..', 'build');
const seoDir = join(toolsDir, 'seo');

function fail(message) {
  console.error(`\n[postbuild] ERROR: ${message}\n`);
  process.exit(1);
}

function readSiteUrl() {
  const raw = (process.env.SITE_URL ?? '').trim();
  if (!raw) {
    fail(
      'Falta la variable de entorno SITE_URL (URL pública del sitio, sin barra final).\n'
      + '  Bash:       SITE_URL=https://cuentaclara.example npm run build\n'
      + '  PowerShell: $env:SITE_URL="https://cuentaclara.example"; npm run build\n'
      + '  Para probar localmente: SITE_URL=http://localhost:8080',
    );
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(`SITE_URL no es una URL absoluta válida: "${raw}"`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    fail(`SITE_URL debe empezar con https:// (o http:// para pruebas locales): "${raw}"`);
  }
  return raw.replace(/\/+$/, '');
}

const escapeHtml = (value) => value
  .replace(/&/g, '&amp;')
  .replace(/"/g, '&quot;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

function localizeIndex(html, locale, meta, siteUrl) {
  const data = meta[locale];
  let out = html;
  // El comentario para desarrolladores de src/index.html nombra los marcadores: no se publica.
  out = out.replace(/[ \t]*<!-- SEO \(SPEC 02\)[\s\S]*?-->\r?\n?/, '');

  // <title data-cc-meta="title">…</title>
  out = out.replace(/<title data-cc-meta="(\w+)">[^<]*<\/title>/g, (_, key) => `<title>${escapeHtml(data[key])}</title>`);
  // <meta … data-cc-meta="clave" content="…" />
  out = out.replace(/(<meta\b[^>]*?)\s+data-cc-meta="(\w+)"([^>]*?\bcontent=")[^"]*(")/g,
    (_, start, key, middle, end) => `${start}${middle}${escapeHtml(data[key])}${end}`);

  const alternates = LOCALES
    .filter((other) => other !== locale)
    .map((other) => `    <meta property="og:locale:alternate" content="${meta[other].ogLocale}" />`);
  const hreflang = [
    ...LOCALES.map((l) => `    <link rel="alternate" hreflang="${l}" href="${siteUrl}/${l}/" />`),
    `    <link rel="alternate" hreflang="x-default" href="${siteUrl}/" />`,
  ];
  out = out.replace('</head>', `${[...alternates, ...hreflang].join('\n')}\n  </head>`);

  return out.split('__SITE_URL__').join(siteUrl).split('__LOCALE__').join(locale);
}

/**
 * Web manifest por idioma (SPEC 04, P2): name, description y lang salen de meta.json (lang desde ogLocale, con guion).
 * Falla si el manifest no es JSON válido o si falta alguno de sus íconos.
 */
function localizeManifest(locale, meta) {
  const file = join(buildDir, locale, 'manifest.webmanifest');
  if (!existsSync(file)) {
    fail(`No existe ${file}. ¿Está src/manifest.webmanifest en los assets de angular.json?`);
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`${file} no es JSON válido: ${error.message}`);
  }
  const data = meta[locale];
  manifest.name = data.title;
  manifest.description = data.description;
  manifest.lang = data.ogLocale.replace('_', '-');
  for (const icon of manifest.icons ?? []) {
    if (!existsSync(join(buildDir, locale, icon.src))) {
      fail(`${file}: no existe el ícono ${icon.src}.`);
    }
  }
  const content = `${JSON.stringify(manifest, null, 2)}\n`;
  JSON.parse(content);
  writeFileSync(file, content);
}

function assertNoPlaceholders(file, content) {
  const left = content.match(/__(SITE_URL|LOCALE|BUILD_DATE)__|data-cc-meta/);
  if (left) {
    fail(`${file} todavía contiene "${left[0]}".`);
  }
}

const siteUrl = readSiteUrl();
const meta = JSON.parse(readFileSync(join(seoDir, 'meta.json'), 'utf8'));
const buildDate = new Date().toISOString().slice(0, 10);

for (const locale of LOCALES) {
  const file = join(buildDir, locale, 'index.html');
  if (!existsSync(file)) {
    fail(`No existe ${file}. ¿Se compilaron los tres idiomas (ng build con "localize": true)?`);
  }
  const html = localizeIndex(readFileSync(file, 'utf8'), locale, meta, siteUrl);
  assertNoPlaceholders(file, html);
  writeFileSync(file, html);
  localizeManifest(locale, meta);
}

const rootFiles = {
  'index.html': readFileSync(join(seoDir, 'root-index.html'), 'utf8'),
  'robots.txt': readFileSync(join(seoDir, 'robots.txt'), 'utf8'),
  'sitemap.xml': readFileSync(join(seoDir, 'sitemap.xml'), 'utf8'),
};
for (const [name, template] of Object.entries(rootFiles)) {
  const content = template.split('__SITE_URL__').join(siteUrl).split('__BUILD_DATE__').join(buildDate);
  assertNoPlaceholders(name, content);
  writeFileSync(join(buildDir, name), content);
}

console.log(`[postbuild] SITE_URL=${siteUrl} · idiomas: ${LOCALES.join(', ')} (index.html y manifest.webmanifest) · raíz: index.html, robots.txt, sitemap.xml`);
