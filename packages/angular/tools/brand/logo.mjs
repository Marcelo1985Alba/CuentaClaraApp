// Logo de CuentaClara (SPEC 04): colores por tono, composición de lockups y documentos SVG.
// Es la única fuente del logo: tools/brand/generate.mjs (npm run brand) genera todo a partir de acá,
// y tools/brand/conceptos.mjs usa las mismas composiciones para mostrar los conceptos.
import { trazarWordmark } from './wordmark.mjs';

export const COLORES = {
  'fondo-oscuro': { acento: '#34D399', neutro: '#FFFFFF', wordmark: '#FFFFFF' },
  'fondo-claro': { acento: '#059669', neutro: '#0F172A', wordmark: '#0F172A' },
  mono: { acento: '#0F172A', neutro: '#0F172A', wordmark: '#0F172A' },
};

export const TONOS = Object.keys(COLORES);
export const VARIANTES = ['horizontal', 'vertical', 'simbolo'];

/**
 * Proporciones de los lockups, relativas a la altura de las mayúsculas del wordmark:
 * - horizontal: el símbolo mide 1,45 mayúsculas, centrado en ellas, y lo separa del texto 0,34 del símbolo;
 * - vertical: el símbolo mide 2,8 mayúsculas, centrado arriba del texto, con 0,26 del símbolo de separación.
 * Cada símbolo puede compensar su tamaño óptico con `simbolo.proporciones` (una forma redonda se ve más chica
 * que un bloque del mismo alto).
 */
export const PROPORCIONES = {
  horizontal: { simbolo: 1.45, separacion: 0.34 },
  vertical: { simbolo: 2.8, separacion: 0.26 },
};

/** `stroke-linecap` de cada remate. */
export const REMATES = { recto: 'butt', redondo: 'round' };

/** Redondeo fijo: la salida tiene que ser idéntica en cada corrida (criterio de determinismo). */
export const n = (valor) => {
  const r = Math.round(valor * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};

/** Path de un rectángulo redondeado (para símbolos geométricos). */
export function rectRedondeado(x, y, ancho, alto, radio) {
  const r = Math.min(radio, ancho / 2, alto / 2);
  return `M${n(x + r)} ${n(y)}H${n(x + ancho - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + ancho)} ${n(y + r)}`
    + `V${n(y + alto - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + ancho - r)} ${n(y + alto)}`
    + `H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + alto - r)}`
    + `V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`;
}

/** Punto de una circunferencia; el ángulo en grados, 0° a la derecha y positivo hacia abajo (como SVG). */
export function punto(cx, cy, radio, grados) {
  const a = (grados * Math.PI) / 180;
  return [cx + radio * Math.cos(a), cy + radio * Math.sin(a)];
}

/**
 * Símbolo elegido (SPEC 04, D2): concepto A, "C con check", sin rondas de ajuste.
 * Grilla de 100 × 100. La C es un arco de radio 35 y trazo 14 con cortes rectos a ±46°, paralelos al brazo
 * largo del tilde; el tilde de punteo va adentro, con remates redondos. Todo el símbolo entra en el círculo
 * de radio 42 con centro (50, 50), lo que se aprovecha en el ícono maskable.
 *
 * Formas: { d, rol: 'acento' | 'neutro', animacion: 'trazo' | 'revelado', anchoTrazo?, remate?: 'recto' | 'redondo' }.
 * `caja` es el borde visual [x1, y1, x2, y2] (incluye el grosor del trazo).
 */
export const SIMBOLO = (() => {
  const radio = 35;
  const trazo = 14;
  const angulo = 46;
  const [ax, ay] = punto(50, 50, radio, -angulo);
  const [bx, by] = punto(50, 50, radio, angulo);
  const [esquinaX] = punto(50, 50, radio + trazo / 2, -angulo);
  return {
    caja: [8, 8, Math.round(esquinaX * 100) / 100, 92],
    // La C vista como un anillo (pantalla de carga y botón del login): circunferencia completa con un tramo de
    // `largo` grados que empieza en `desde` (0° a la derecha, positivo en sentido horario, como el <circle> de SVG).
    // El preloader la dibuja con dos arcos de `arco` grados que giran por separado (los compone la GPU). Mientras
    // giran se separan hasta 135° (2 vueltas por ciclo con --ease-in-out), así que `arco` > 135 para que nunca quede
    // un hueco; y 2 × `arco` ≥ `largo` para que, superpuestos, formen la C.
    anillo: { cx: 50, cy: 50, radio, trazo, desde: angulo, largo: 360 - 2 * angulo, arco: 156 },
    proporciones: { horizontal: { simbolo: 1.52, separacion: 0.4 } },
    formas: [
      { d: `M${n(ax)} ${n(ay)}A${radio} ${radio} 0 1 0 ${n(bx)} ${n(by)}`, rol: 'acento', animacion: 'trazo', anchoTrazo: trazo, remate: 'recto' },
      { d: 'M38 54.5L45.5 62L63.5 43', rol: 'neutro', animacion: 'trazo', anchoTrazo: 12, remate: 'redondo' },
    ],
  };
})();

/** Azul marino de la marca: fondo de los íconos. */
export const AZUL_MARINO = '#0F172A';

/**
 * Ícono cuadrado (viewBox 0 0 100 100): el símbolo en tono fondo oscuro sobre azul marino.
 * - `ocupacion`: alto del símbolo en % del lado (80 en el favicon, 66 en los íconos de app);
 * - `radio`: radio de las esquinas (0 = a sangre, para iOS y el maskable, que recortan solos).
 * El símbolo se centra por su caja visual.
 */
export function iconoSvg(simbolo, { ocupacion = 80, radio = 20, alto } = {}) {
  const [x1, y1, x2, y2] = simbolo.caja;
  const k = ocupacion / Math.max(x2 - x1, y2 - y1);
  const tx = 50 - ((x1 + x2) / 2) * k;
  const ty = 50 - ((y1 + y2) / 2) * k;
  const fondo = radio > 0 ? `<rect width="100" height="100" rx="${n(radio)}" fill="${AZUL_MARINO}"/>` : `<rect width="100" height="100" fill="${AZUL_MARINO}"/>`;
  const medidas = alto ? ` width="${alto}" height="${alto}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${medidas} role="img" aria-label="CuentaClara">`
    + `<title>CuentaClara</title>${fondo}`
    + `<g transform="translate(${n(tx)} ${n(ty)}) scale(${Math.round(k * 10000) / 10000})">${formasSvg(simbolo, 'fondo-oscuro')}</g></svg>`;
}

/**
 * Insignia de las notificaciones push (SPEC 11, P3), para la barra de estado de Android: el símbolo entero en blanco
 * sobre fondo transparente (Android solo usa el canal alfa). `ocupacion`: alto del símbolo en % del lado.
 */
export function insigniaSvg(simbolo, { ocupacion = 84 } = {}) {
  const [x1, y1, x2, y2] = simbolo.caja;
  const k = ocupacion / Math.max(x2 - x1, y2 - y1);
  const tx = 50 - ((x1 + x2) / 2) * k;
  const ty = 50 - ((y1 + y2) / 2) * k;
  const formas = simbolo.formas
    .map((forma) => (forma.anchoTrazo
      ? `<path d="${forma.d}" fill="none" stroke="#FFFFFF" stroke-width="${n(forma.anchoTrazo)}" stroke-linecap="${REMATES[forma.remate ?? 'redondo']}" stroke-linejoin="round"/>`
      : `<path d="${forma.d}" fill="#FFFFFF"/>`))
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="CuentaClara">`
    + `<g transform="translate(${n(tx)} ${n(ty)}) scale(${Math.round(k * 10000) / 10000})">${formas}</g></svg>`;
}

/**
 * Las formas del símbolo como elementos SVG, con los colores del tono (o `currentColor`).
 * Con `animable`, cada forma lleva la clase de su animación (`cc-logo-forma-trazo|revelado`),
 * su índice en `--i` y, si es un trazo, `pathLength="1"` para animar `stroke-dashoffset` de 1 a 0.
 */
export function formasSvg(simbolo, tono, { colorActual = false, animable = false } = {}) {
  const c = COLORES[tono];
  return simbolo.formas
    .map((forma, i) => {
      const color = colorActual ? 'currentColor' : forma.rol === 'acento' ? c.acento : c.neutro;
      const extra = animable
        ? ` class="cc-logo-forma cc-logo-forma-${forma.animacion}" style="--i:${i}"${forma.anchoTrazo ? ' pathLength="1"' : ''}`
        : '';
      const remate = REMATES[forma.remate ?? 'redondo'];
      return forma.anchoTrazo
        ? `<path d="${forma.d}" fill="none" stroke="${color}" stroke-width="${n(forma.anchoTrazo)}" stroke-linecap="${remate}" stroke-linejoin="round"${extra}/>`
        : `<path d="${forma.d}" fill="${color}"${extra}/>`;
    })
    .join('');
}

let wordmarkCache;
export function wordmark() {
  wordmarkCache ??= trazarWordmark();
  return wordmarkCache;
}

/**
 * Ubica el símbolo y el wordmark en una variante. Devuelve el viewBox y los transforms de cada grupo
 * (es lo que va a `LOCKUPS` en logo-paths.ts) más el tamaño de la caja.
 */
export function componer(simbolo, variante) {
  const w = wordmark();
  const [x1, y1, x2, y2] = simbolo.caja;
  const cajaAncho = x2 - x1;
  const cajaAlto = y2 - y1;

  if (variante === 'simbolo') {
    return {
      viewBox: `${n(x1)} ${n(y1)} ${n(cajaAncho)} ${n(cajaAlto)}`,
      ancho: cajaAncho,
      alto: cajaAlto,
      simbolo: '',
      wordmark: null,
    };
  }

  const p = { ...PROPORCIONES[variante], ...simbolo.proporciones?.[variante] };
  const altoSimbolo = p.simbolo * w.alto_mayuscula;
  const k = altoSimbolo / cajaAlto;
  const anchoSimbolo = cajaAncho * k;
  const separacion = p.separacion * altoSimbolo;

  let sx;
  let sy;
  let wx;
  let wy;
  if (variante === 'horizontal') {
    const centroMayusculas = w.linea_base - w.alto_mayuscula / 2;
    sx = 0;
    sy = centroMayusculas - altoSimbolo / 2;
    wx = anchoSimbolo + separacion;
    wy = 0;
  } else {
    const ancho = Math.max(anchoSimbolo, w.ancho);
    sx = (ancho - anchoSimbolo) / 2;
    sy = 0;
    wx = (ancho - w.ancho) / 2;
    wy = altoSimbolo + separacion;
  }

  // Se corre todo para que la caja empiece en (0, 0).
  const arriba = Math.min(sy, wy);
  const izquierda = Math.min(sx, wx);
  sx -= izquierda;
  wx -= izquierda;
  sy -= arriba;
  wy -= arriba;
  const ancho = Math.max(sx + anchoSimbolo, wx + w.ancho);
  const alto = Math.max(sy + altoSimbolo, wy + w.alto);

  return {
    viewBox: `0 0 ${n(ancho)} ${n(alto)}`,
    ancho,
    alto,
    simbolo: `translate(${n(sx)} ${n(sy)}) scale(${Math.round(k * 10000) / 10000}) translate(${n(-x1)} ${n(-y1)})`,
    wordmark: `translate(${n(wx)} ${n(wy)})`,
  };
}

/** Contenido SVG (sin la etiqueta <svg>) de una variante en un tono. */
export function contenidoSvg(simbolo, variante, tono, opciones = {}) {
  const lockup = componer(simbolo, variante);
  const formas = formasSvg(simbolo, tono, opciones);
  if (variante === 'simbolo') {
    return { lockup, contenido: formas };
  }
  const colorWordmark = opciones.colorActual ? 'currentColor' : COLORES[tono].wordmark;
  const trazoWordmark = `<path fill="${colorWordmark}" d="${wordmark().d}"/>`;
  // Un transform CSS reemplaza al atributo transform del mismo elemento: la clase animable va en un grupo interno.
  const wordmarkSvg = opciones.animable ? `<g class="cc-logo-wordmark">${trazoWordmark}</g>` : trazoWordmark;
  const contenido = `<g transform="${lockup.simbolo}">${formas}</g>`
    + `<g transform="${lockup.wordmark}">${wordmarkSvg}</g>`;
  return { lockup, contenido };
}

/** Documento SVG completo, autocontenido: sin <text>, sin fuentes y sin referencias externas. */
export function documentoSvg(simbolo, variante, tono, { alto, etiqueta = 'CuentaClara', ...opciones } = {}) {
  const { lockup, contenido } = contenidoSvg(simbolo, variante, tono, opciones);
  const medidas = alto ? ` width="${n((lockup.ancho / lockup.alto) * alto)}" height="${n(alto)}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${lockup.viewBox}"${medidas} role="img" aria-label="${etiqueta}">`
    + `<title>${etiqueta}</title>${contenido}</svg>`;
}
