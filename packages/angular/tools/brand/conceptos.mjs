// Exploración de 3 conceptos de símbolo para el logo de CuentaClara (SPEC 04, D1).
//
// Genera docs/marca/conceptos.html (autocontenida: fuentes incrustadas, sin requests) y su captura
// docs/marca/conceptos.png con: una matriz para comparar los tres en los contextos que deciden,
// y por concepto los tamaños de 16 a 180 px, los logos horizontal y vertical sobre fondo oscuro y claro,
// el header (escritorio y móvil), un solo color y la animación de entrada.
//
// Uso: npm run brand:conceptos   (si no está el Chromium de Playwright: PW_CHANNEL=chrome)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { documentoSvg, formasSvg, n, rectRedondeado, SIMBOLO } from './logo.mjs';

const require = createRequire(import.meta.url);
const brandDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(brandDir, '..', '..', '..', '..');
const salida = join(repoRoot, 'docs', 'marca');

// ---------------------------------------------------------------------------------------------
// Conceptos. Cada forma: { d, rol: 'acento' | 'neutro', animacion: 'trazo' | 'revelado', anchoTrazo?, remate? }.
// Todos se dibujan en una grilla de 100 × 100; `caja` es el borde visual (incluye el grosor del trazo).
// `proporciones` compensa el tamaño óptico en los logos (ver PROPORCIONES en logo.mjs).
// ---------------------------------------------------------------------------------------------

/**
 * A — "C con check": la C de CuentaClara con un tilde de punteo. Cortes rectos paralelos al tilde.
 * Es el concepto elegido: su geometría vive en logo.mjs (SIMBOLO), la fuente única del logo.
 */
function conceptoA() {
  return {
    ...SIMBOLO,
    id: 'A',
    nombre: 'C con check',
    idea: 'La C de CuentaClara con el tilde con que se puntea cada movimiento conciliado. Los cortes de la C siguen '
      + 'el ángulo del tilde, y el conjunto mantiene la continuidad con el favicon y las imágenes para compartir de hoy.',
  };
}

/**
 * B — "Columnas que cuadran": tres columnas partidas en extracto (arriba) y registros (abajo).
 * Los cortes cambian, pero los extractos suman lo mismo que los registros (112,5 = 112,5).
 */
function conceptoB() {
  const y0 = 8;
  const alto = 84;
  const ancho = 22;
  const separacion = 9;
  const radio = 6;
  const columnas = [
    { x: 8, arriba: 51 },
    { x: 39, arriba: 24 },
    { x: 70, arriba: 37.5 },
  ];
  const formas = [];
  for (const columna of columnas) {
    const abajo = alto - columna.arriba - separacion;
    formas.push({ d: rectRedondeado(columna.x, y0, ancho, columna.arriba, radio), rol: 'neutro', animacion: 'revelado' });
    formas.push({ d: rectRedondeado(columna.x, y0 + columna.arriba + separacion, ancho, abajo, radio), rol: 'acento', animacion: 'revelado' });
  }
  return {
    id: 'B',
    nombre: 'Columnas que cuadran',
    idea: 'Tres columnas, cada una partida en dos: el extracto arriba y los registros abajo. Los cortes cambian, '
      + 'pero lo de arriba suma lo mismo que lo de abajo y el bloque cierra en un cuadrado: todo cuadra.',
    caja: [8, 8, 92, 92],
    proporciones: { horizontal: { simbolo: 1.32 } },
    formas,
  };
}

/**
 * C — "Cruce": dos hojas verticales que se cruzan en horizontal (no en diagonal, que es el ícono "copiar").
 * La franja compartida (lo conciliado) va en esmeralda debajo de los contornos, que se ven completos.
 */
function conceptoC() {
  const trazo = 12;
  return {
    id: 'C',
    nombre: 'Cruce',
    idea: 'Dos hojas que se cruzan: el extracto bancario y el registro contable. Donde coinciden, la franja '
      + 'compartida se vuelve esmeralda: eso es lo conciliado.',
    // Hojas desfasadas 12 en vertical: con la misma altura, la silueta sería un solo rectángulo.
    caja: [12, 8, 88, 92],
    formas: [
      { d: rectRedondeado(36, 26, 28, 48, 10), rol: 'acento', animacion: 'revelado' },
      { d: rectRedondeado(18, 14, 46, 60, 10), rol: 'neutro', animacion: 'trazo', anchoTrazo: trazo },
      { d: rectRedondeado(36, 26, 46, 60, 10), rol: 'neutro', animacion: 'trazo', anchoTrazo: trazo },
    ],
  };
}

export const CONCEPTOS = [conceptoA(), conceptoB(), conceptoC()];

/** Símbolo actual (src/favicon.svg antes del SPEC 04), como referencia del concepto A. */
const ACTUAL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="Símbolo actual">'
  + '<rect width="64" height="64" rx="14" fill="#0F172A"/>'
  + '<path d="M43.3 20.7A16 16 0 1 0 43.3 43.3" fill="none" stroke="#34D399" stroke-width="6" stroke-linecap="round"/>'
  + '<path d="M25.5 32.5l5 5 9-9.5" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------------------------------------------------------------------------------------------
// Piezas de la página
// ---------------------------------------------------------------------------------------------

const etiqueta = (simbolo, que) => `Concepto ${simbolo.id} (${simbolo.nombre}), ${que}`;

/** Símbolo suelto, con alto fijo en px. */
function simboloSvg(simbolo, tono, alto, { colorActual = false, que = 'símbolo' } = {}) {
  const [x1, y1, x2, y2] = simbolo.caja;
  const ancho = ((x2 - x1) / (y2 - y1)) * alto;
  return `<svg viewBox="${x1} ${y1} ${n(x2 - x1)} ${n(y2 - y1)}" width="${n(ancho)}" height="${alto}" role="img" aria-label="${etiqueta(simbolo, que)}">`
    + `${formasSvg(simbolo, tono, { colorActual })}</svg>`;
}

/**
 * Ícono (favicon o app): el símbolo en tono oscuro sobre un cuadrado azul marino redondeado.
 * Hasta 48 px el símbolo ocupa el 80 % del cuadrado (se lee mejor en la pestaña); el ícono de app, el 66 %.
 */
function iconoMarkup(simbolo, lado) {
  const [x1, y1, x2, y2] = simbolo.caja;
  const ocupacion = lado <= 48 ? 80 : 66;
  const k = ocupacion / Math.max(x2 - x1, y2 - y1);
  const tx = 50 - ((x1 + x2) / 2) * k;
  const ty = 50 - ((y1 + y2) / 2) * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${lado}" height="${lado}" role="img" aria-label="${etiqueta(simbolo, `ícono de ${lado} px`)}">`
    + `<rect width="100" height="100" rx="${lado <= 48 ? 20 : 22}" fill="#0F172A"/>`
    + `<g transform="translate(${n(tx)} ${n(ty)}) scale(${n(k)})">${formasSvg(simbolo, 'fondo-oscuro')}</g></svg>`;
}

/** Píxeles reales: el ícono rasterizado a su tamaño y ampliado 4× sin suavizado (lo dibuja el script de la página). */
const pixeles = (simbolo, lado) => `<figure><canvas class="pixeles" width="${lado}" height="${lado}" style="width:${lado * 4}px;height:${lado * 4}px"
  data-svg="${encodeURIComponent(iconoMarkup(simbolo, lado))}" role="img" aria-label="${etiqueta(simbolo, `ícono de ${lado} px ampliado 4 veces`)}"></canvas><figcaption>${lado} px ×4</figcaption></figure>`;

const logo = (simbolo, variante, tono, alto, que, opciones = {}) => documentoSvg(simbolo, variante, tono, { alto, etiqueta: etiqueta(simbolo, que), ...opciones });

const icono = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${d}" fill="none" stroke="#E2E8F0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const MENU = icono('M4 7h16M4 12h16M4 17h16');
const LUPA = icono('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4');
const SOL = icono('M12 3v2M12 19v2M5 12H3M21 12h-2M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z');
const CAMPANA = icono('M6 9a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4');

function headerEscritorio(simbolo, { compacto = false } = {}) {
  const extras = compacto
    ? LUPA
    : `<div class="header-search">${LUPA}<span>Buscar…</span></div><span class="header-text">Español</span>${SOL}${CAMPANA}<div class="header-avatar"></div>`;
  return `<div class="header">${MENU}<div class="header-logo">${logo(simbolo, 'horizontal', 'fondo-oscuro', 26, 'logo horizontal en el header')}</div>
    <div class="header-spacer"></div>${extras}</div>`;
}

function headerMovil(simbolo) {
  return `<div class="header header-movil">${MENU}<div class="header-logo">${simboloSvg(simbolo, 'fondo-oscuro', 26, { que: 'símbolo en el header móvil' })}</div>
    <div class="header-spacer"></div>${LUPA}<div class="header-avatar"></div></div>`;
}

const pestanas = (simbolo) => `<div class="pestana"><span>${iconoMarkup(simbolo, 16)}</span><span class="pestana-titulo">CuentaClara — Conciliación bancaria…</span></div>
  <div class="pestana pestana-oscura"><span>${iconoMarkup(simbolo, 16)}</span><span class="pestana-titulo">CuentaClara — Conciliación bancaria…</span></div>`;

const unColor = (simbolo) => `<div class="un-color">
    <div class="un-color-celda claro">${simboloSvg(simbolo, 'mono', 40, { que: 'símbolo en un solo color' })}</div>
    <div class="un-color-celda oscuro blanco">${simboloSvg(simbolo, 'mono', 40, { colorActual: true, que: 'símbolo en blanco' })}</div>
    <div class="un-color-celda esmeralda blanco">${simboloSvg(simbolo, 'mono', 40, { colorActual: true, que: 'símbolo en blanco sobre esmeralda' })}</div>
  </div>`;

const animacion = (simbolo, alto = 104) => `<div class="animacion">
    <div class="panel auth centrado chico"><div class="cc-anim">${logo(simbolo, 'vertical', 'fondo-oscuro', alto, 'animación de entrada del logo vertical', { animable: true })}</div></div>
    <button type="button" class="repetir">Repetir animación</button>
  </div>`;

function matriz() {
  const filas = [
    ['Pestaña del navegador', 'Tamaño real, 16 px', (c) => pestanas(c)],
    ['Píxeles reales', 'Favicon de 16 y 32 px, ampliado 4 veces', (c) => `<div class="pixeles-fila">${pixeles(c, 16)}${pixeles(c, 32)}</div>`],
    ['Header', 'Escritorio, junto al botón de menú', (c) => headerEscritorio(c, { compacto: true })],
    ['Header en el celular', 'Debajo de 600 px queda solo el símbolo', (c) => headerMovil(c)],
    ['Inicio de sesión', 'Logo vertical sobre el fondo de la pantalla', (c) => `<div class="panel auth centrado chico"><div class="auth-marca">${logo(c, 'vertical', 'fondo-oscuro', 96, 'logo vertical en el inicio de sesión')}<span>Conciliación bancaria para empresas</span></div></div>`],
    ['Un solo color', 'Azul marino, blanco y blanco sobre esmeralda', (c) => unColor(c)],
    ['Animación de entrada', 'Así aparece al iniciar sesión (máx. 700 ms)', (c) => animacion(c, 88)],
  ];
  const cabecera = CONCEPTOS.map((c) => `<div class="matriz-concepto"><span class="concepto-letra">${c.id}</span>${c.nombre}</div>`).join('');
  const cuerpo = filas.map(([titulo, detalle, celda]) => `<div class="matriz-rotulo"><strong>${titulo}</strong><span>${detalle}</span></div>
    ${CONCEPTOS.map((c) => `<div class="matriz-celda">${celda(c)}</div>`).join('')}`).join('');
  return `<section class="matriz" aria-label="Comparación de los tres conceptos">
    <h2>Los tres, lado a lado</h2>
    <div class="matriz-grilla"><div></div>${cabecera}${cuerpo}</div>
  </section>`;
}

function seccion(simbolo) {
  const tamanos = [16, 32, 48, 64, 180];
  const fila = (tono) => tamanos.map((t) => `<figure>${simboloSvg(simbolo, tono, t, { que: `símbolo de ${t} px` })}<figcaption>${t} px</figcaption></figure>`).join('');
  const referencia = simbolo.id === 'A'
    ? `<figure class="referencia">${ACTUAL_SVG}<figcaption>Símbolo actual, para comparar</figcaption></figure>`
    : '';
  return `<section class="concepto" aria-labelledby="concepto-${simbolo.id}">
  <header class="concepto-cabecera">
    <span class="concepto-letra">${simbolo.id}</span>
    <div><h2 id="concepto-${simbolo.id}">${simbolo.nombre}</h2><p>${simbolo.idea}</p></div>
  </header>

  <h3>Tamaños</h3>
  <div class="par">
    <div class="panel oscuro tamanos">${fila('fondo-oscuro')}</div>
    <div class="panel claro tamanos">${fila('fondo-claro')}</div>
  </div>
  <div class="panel gris tamanos iconos">
    <figure>${iconoMarkup(simbolo, 16)}<figcaption>Favicon 16</figcaption></figure>
    <figure>${iconoMarkup(simbolo, 32)}<figcaption>Favicon 32</figcaption></figure>
    <figure>${iconoMarkup(simbolo, 48)}<figcaption>Favicon 48</figcaption></figure>
    <figure>${iconoMarkup(simbolo, 120)}<figcaption>Ícono de app</figcaption></figure>
    ${referencia}
  </div>

  <h3>Logo horizontal (símbolo + nombre)</h3>
  <div class="par">
    <div class="panel oscuro centrado">${logo(simbolo, 'horizontal', 'fondo-oscuro', 64, 'logo horizontal sobre fondo oscuro')}</div>
    <div class="panel claro centrado">${logo(simbolo, 'horizontal', 'fondo-claro', 64, 'logo horizontal sobre fondo claro')}</div>
  </div>

  <h3>Logo vertical (pantallas de inicio de sesión)</h3>
  <div class="par">
    <div class="panel auth centrado">
      <div class="auth-marca">${logo(simbolo, 'vertical', 'fondo-oscuro', 128, 'logo vertical sobre el fondo del inicio de sesión')}<span>Conciliación bancaria para empresas</span></div>
    </div>
    <div class="panel claro centrado">${logo(simbolo, 'vertical', 'fondo-claro', 128, 'logo vertical sobre fondo claro')}</div>
  </div>

  <h3>Un solo color (documentos y sellos)</h3>
  <div class="panel claro centrado mono-fila">${logo(simbolo, 'horizontal', 'mono', 48, 'logo horizontal en un solo color')}${logo(simbolo, 'vertical', 'mono', 96, 'logo vertical en un solo color')}</div>

  <h3>En el header (escritorio y celular)</h3>
  ${headerEscritorio(simbolo)}
  ${headerMovil(simbolo)}
</section>`;
}

const fuente = (pkg, archivo) => readFileSync(join(dirname(require.resolve(`${pkg}/package.json`)), 'files', archivo)).toString('base64');

function pagina() {
  const inter = fuente('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2');
  const jakarta = fuente('@fontsource-variable/plus-jakarta-sans', 'plus-jakarta-sans-latin-wght-normal.woff2');
  return `<!DOCTYPE html>
<!-- Generado por tools/brand/conceptos.mjs (npm run brand:conceptos). SPEC 04, D1. No editar a mano. -->
<html lang="es">
<head>
<meta charset="utf-8" />
<title>CuentaClara: conceptos de logo</title>
<style>
  @font-face { font-family: "Inter"; src: url(data:font/woff2;base64,${inter}) format("woff2"); font-weight: 100 900; }
  @font-face { font-family: "Plus Jakarta Sans"; src: url(data:font/woff2;base64,${jakarta}) format("woff2"); font-weight: 200 800; }
  :root { --ease-out: cubic-bezier(0.22, 1, 0.36, 1); --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 48px 56px 56px; width: 1440px; background: #f1f5f9; color: #0f172a;
    font-family: "Inter", system-ui, sans-serif; }
  h1, h2 { font-family: "Plus Jakarta Sans", "Inter", sans-serif; letter-spacing: -0.02em; }
  h1 { margin: 0 0 8px; font-size: 32px; }
  p { text-wrap: pretty; }
  .bajada { margin: 0 0 32px; color: #475569; font-size: 16px; max-width: 720px; line-height: 1.55; }
  h2 { margin: 0 0 6px; font-size: 24px; }
  h3 { margin: 28px 0 12px; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #475569; }
  .concepto { margin-top: 56px; padding-top: 48px; border-top: 1px solid #cbd5e1; }
  .concepto-cabecera { display: flex; gap: 18px; align-items: flex-start; }
  .concepto-cabecera p { margin: 0; color: #475569; font-size: 15px; line-height: 1.55; max-width: 820px; }
  .concepto-letra { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px;
    background: #0f172a; color: #34d399; font-weight: 700; font-size: 18px; font-family: "Plus Jakarta Sans", sans-serif; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
  .panel { border-radius: 16px; padding: 28px; min-height: 120px; }
  .oscuro { background: #0f172a; color: #94a3b8; }
  .claro { background: #ffffff; color: #475569; border: 1px solid #e2e8f0; }
  .gris { background: #e2e8f0; color: #334155; }
  .auth { background: radial-gradient(600px 360px at 0% 0%, rgb(5 150 105 / 55%), transparent 70%),
    linear-gradient(160deg, #0f2a2a 0%, #0f172a 55%, #0b1120 100%); min-height: 300px; }
  .auth.chico { min-height: 220px; padding: 20px; }
  .centrado { display: flex; align-items: center; justify-content: center; min-height: 180px; }
  .tamanos { display: flex; align-items: flex-end; gap: 32px; }
  figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  figcaption { font-size: 12px; }
  .iconos { margin-bottom: 16px; }
  .referencia { margin-left: auto; }
  .pestana { display: flex; align-items: center; gap: 10px; max-width: 330px; padding: 9px 14px; border-radius: 10px 10px 0 0;
    background: #e2e8f0; font-size: 13px; color: #334155; margin-bottom: 8px; }
  .pestana-oscura { background: #202124; color: #e8eaed; }
  .pestana span { display: flex; }
  .pestana-titulo { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mono-fila { gap: 64px; }
  .auth-marca { display: flex; flex-direction: column; align-items: center; gap: 16px; color: #e2e8f0; font-size: 16px; }
  .header { display: flex; align-items: center; gap: 18px; height: 60px; padding: 0 20px; margin-bottom: 12px;
    background: #0f172a; border-radius: 12px; color: #e2e8f0; font-size: 13px; }
  .header-movil { width: 375px; max-width: 100%; }
  .header > svg { flex: none; }
  .header-logo { display: flex; align-items: center; }
  .header-spacer { flex: 1; }
  .header-search { display: flex; align-items: center; gap: 8px; width: 200px; height: 34px; padding: 0 12px;
    border-radius: 8px; background: rgb(255 255 255 / 8%); color: #94a3b8; }
  .header-avatar { flex: none; width: 30px; height: 30px; border-radius: 50%; background: linear-gradient(135deg, #34d399, #0ea5e9); }
  .matriz { padding: 28px; border-radius: 20px; background: #fff; border: 1px solid #e2e8f0; }
  .matriz h2 { margin-bottom: 20px; }
  .matriz-grilla { display: grid; grid-template-columns: 200px repeat(3, 1fr); gap: 16px 20px; align-items: center; }
  .matriz-concepto { display: flex; align-items: center; gap: 12px; font-weight: 600; font-size: 17px; font-family: "Plus Jakarta Sans", sans-serif; }
  .matriz-rotulo { display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
  .matriz-rotulo span { color: #475569; font-size: 13px; line-height: 1.4; }
  .matriz-celda { min-width: 0; padding-top: 16px; border-top: 1px solid #e2e8f0; }
  .matriz-celda .header { margin-bottom: 0; }
  .pixeles-fila { display: flex; align-items: flex-end; gap: 24px; }
  canvas.pixeles { image-rendering: pixelated; border-radius: 4px; }
  .un-color { display: flex; gap: 12px; }
  .un-color-celda { display: grid; place-items: center; width: 84px; height: 84px; border-radius: 14px; }
  .un-color-celda.claro { border: 1px solid #e2e8f0; }
  .blanco { color: #ffffff; }
  .esmeralda { background: #059669; }
  .animacion { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
  .animacion .panel { width: 100%; }
  .repetir { font: inherit; font-size: 13px; font-weight: 600; color: #0f172a; background: #fff; border: 1px solid #cbd5e1;
    border-radius: 8px; padding: 6px 12px; cursor: pointer; }
  .repetir:focus-visible { outline: 2px solid #059669; outline-offset: 2px; }
  .elegir { margin-top: 56px; padding: 32px; border-radius: 20px; background: #0f172a; color: #e2e8f0; }
  .elegir h2 { color: #fff; }
  .elegir ul { margin: 16px 0; padding-left: 20px; line-height: 1.7; color: #cbd5e1; max-width: 860px; }
  .elegir p { margin: 0; color: #a7f3d0; font-weight: 600; }
  .pie { margin-top: 24px; font-size: 12px; color: #475569; }

  /* Animación de entrada (M1): el símbolo se dibuja y después aparece el nombre. Total ≤ 700 ms. */
  .cc-anim .cc-logo-forma-trazo { stroke-dasharray: 1; stroke-dashoffset: 1; animation: cc-trazo 440ms var(--ease-out) forwards; animation-delay: calc(var(--i) * 70ms); }
  .cc-anim .cc-logo-forma-revelado { transform-box: fill-box; transform-origin: center; opacity: 0; transform: scale(0.6);
    animation: cc-revelado 380ms var(--ease-spring) forwards; animation-delay: calc(var(--i) * 45ms); }
  .cc-anim .cc-logo-wordmark { opacity: 0; transform: translateY(4px); animation: cc-aparecer 300ms var(--ease-out) 360ms forwards; }
  @keyframes cc-trazo { to { stroke-dashoffset: 0; } }
  @keyframes cc-revelado { to { opacity: 1; transform: scale(1); } }
  @keyframes cc-aparecer { to { opacity: 1; transform: translateY(0); } }
  @media (prefers-reduced-motion: reduce) {
    .cc-anim .cc-logo-forma-trazo, .cc-anim .cc-logo-forma-revelado, .cc-anim .cc-logo-wordmark {
      animation: none; stroke-dashoffset: 0; opacity: 1; transform: none; }
  }
</style>
</head>
<body>
  <h1>CuentaClara: conceptos de logo</h1>
  <p class="bajada">Tres ideas para el símbolo, con la paleta de la app (esmeralda y azul marino) y el nombre en
  Plus Jakarta Sans. Cada una se muestra donde va a vivir: la pestaña del navegador, el header, el inicio de sesión
  y los documentos.</p>
  ${matriz()}
  ${CONCEPTOS.map(seccion).join('\n')}
  <section class="elegir" aria-labelledby="elegir">
    <h2 id="elegir">Cómo elegir</h2>
    <ul>
      <li><strong>Pestaña del navegador:</strong> con veinte pestañas abiertas, ¿cuál encontrás en un segundo?</li>
      <li><strong>Header:</strong> ¿se distingue del botón de menú y de los íconos de acción?</li>
      <li><strong>Un solo color:</strong> ¿sigue funcionando sin el verde?</li>
      <li><strong>La idea:</strong> ¿se entiende sin leer la explicación?</li>
    </ul>
    <p>Respondé con la letra del concepto y qué le cambiarías. Después hay hasta 2 rondas de ajustes.</p>
  </section>
  <p class="pie">Generado por tools/brand/conceptos.mjs (npm run brand:conceptos) · SPEC 04, D1.</p>
  <script>
    window.__listo = Promise.all([...document.querySelectorAll('canvas.pixeles')].map((canvas) => new Promise((ok) => {
      const img = new Image();
      img.onload = () => { const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); ok(); };
      img.onerror = ok;
      img.src = 'data:image/svg+xml;charset=utf-8,' + canvas.dataset.svg;
    })));
    document.querySelectorAll('.repetir').forEach((boton) => boton.addEventListener('click', () => {
      const anim = boton.closest('.animacion').querySelector('.cc-anim');
      anim.classList.remove('cc-anim');
      void anim.getBoundingClientRect();
      anim.classList.add('cc-anim');
    }));
  </script>
</body>
</html>
`;
}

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

const esPrincipal = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esPrincipal) {
  mkdirSync(salida, { recursive: true });
  const html = pagina();
  const archivoHtml = join(salida, 'conceptos.html');
  writeFileSync(archivoHtml, html);
  console.log(`[brand] ${archivoHtml}`);

  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await window.__listo;
    });
    await page.waitForTimeout(900); // la captura muestra el final de la animación de entrada
    const archivoPng = join(salida, 'conceptos.png');
    await page.screenshot({ path: archivoPng, fullPage: true });
    console.log(`[brand] ${archivoPng}`);
  } finally {
    await browser.close();
  }
}
