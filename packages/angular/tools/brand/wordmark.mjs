// Wordmark "CuentaClara" en trazos (SPEC 04, D3).
//
// Pasa el texto a paths SVG con opentype.js a partir de Plus Jakarta Sans 800 estática
// (@fontsource/plus-jakarta-sans, .woff: el paquete variable solo trae woff2 variable).
// Así el logo se ve igual en la app, en GitHub y en las imágenes, sin depender de que cargue la fuente.
//
// Uso: node tools/brand/wordmark.mjs   → escribe por consola un SVG de prueba con el wordmark.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';

const require = createRequire(import.meta.url);

export const TEXTO = 'CuentaClara';

/** Tracking del `.cc-wordmark` original (letter-spacing: -0.03em). */
export const TRACKING_EM = -0.03;

/**
 * Ajustes de kerning por par, en unidades de la fuente (1000 por em), sumados al kerning propio
 * de la fuente y al tracking. Corrigen los huecos ópticos que deja el peso 800 con tracking negativo.
 */
export const AJUSTES_KERNING = {
  Cu: -6,
  nt: -4,
  ta: -10,
  aC: 14,
  Cl: -10,
  ra: -16,
};

/** Tamaño de cuerpo de trabajo: 1 em = 100 unidades del viewBox. */
const CUERPO = 100;
const DECIMALES = 2;

let fuenteCache;

export function cargarFuente() {
  if (!fuenteCache) {
    const archivo = require.resolve('@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-800-normal.woff');
    const datos = readFileSync(archivo);
    fuenteCache = opentype.parse(datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength));
  }
  return fuenteCache;
}

const redondear = (n) => Math.round(n * 10 ** DECIMALES) / 10 ** DECIMALES;

/** Posiciones x (en unidades de cuerpo) de cada glifo sobre la línea de base. */
function posiciones(fuente, glifos) {
  const escala = CUERPO / fuente.unitsPerEm;
  const tablas = fuente.position.defaultKerningTables;
  const xs = [];
  let x = 0;
  glifos.forEach((glifo, i) => {
    xs.push(x);
    const siguiente = glifos[i + 1];
    if (!siguiente) return;
    const kerningFuente = tablas
      ? fuente.position.getKerningValue(tablas, glifo.index, siguiente.index)
      : fuente.getKerningValue(glifo, siguiente);
    const par = TEXTO[i] + TEXTO[i + 1];
    x += (glifo.advanceWidth + kerningFuente + (AJUSTES_KERNING[par] ?? 0)) * escala + TRACKING_EM * CUERPO;
  });
  return xs;
}

/**
 * Devuelve el wordmark recortado a su caja:
 * - `d`: path único (todos los glifos), con origen arriba a la izquierda;
 * - `ancho` y `alto`: tamaño de la caja, en las mismas unidades;
 * - `linea_base`: y de la línea de base dentro de la caja;
 * - `alto_mayuscula`: altura de la C (para alinear el símbolo en los lockups).
 */
export function trazarWordmark() {
  const fuente = cargarFuente();
  const glifos = fuente.stringToGlyphs(TEXTO);
  const xs = posiciones(fuente, glifos);

  // 1.ª pasada: caja con la línea de base en y = 0.
  const caja = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  glifos.forEach((glifo, i) => {
    const b = glifo.getPath(xs[i], 0, CUERPO).getBoundingBox();
    caja.x1 = Math.min(caja.x1, b.x1);
    caja.y1 = Math.min(caja.y1, b.y1);
    caja.x2 = Math.max(caja.x2, b.x2);
    caja.y2 = Math.max(caja.y2, b.y2);
  });

  // 2.ª pasada: se trasladan los glifos para que la caja empiece en (0, 0).
  const d = glifos
    .map((glifo, i) => glifo.getPath(xs[i] - caja.x1, -caja.y1, CUERPO).toPathData(DECIMALES))
    .join('');

  return {
    d,
    ancho: redondear(caja.x2 - caja.x1),
    alto: redondear(caja.y2 - caja.y1),
    linea_base: redondear(-caja.y1),
    alto_mayuscula: redondear((fuente.tables.os2.sCapHeight / fuente.unitsPerEm) * CUERPO),
  };
}

const esPrincipal = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esPrincipal) {
  const w = trazarWordmark();
  const margen = 8;
  console.log(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margen} ${-margen} ${w.ancho + 2 * margen} ${w.alto + 2 * margen}">`
    + `<title>CuentaClara</title><path fill="#0F172A" d="${w.d}"/></svg>`,
  );
}
