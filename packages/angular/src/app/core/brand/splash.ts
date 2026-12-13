/**
 * Pantalla de carga: preloader "la cuenta que cierra" (SPEC 04, P1/M3).
 *
 * El #cc-splash de src/index.html (lo genera `npm run brand`; estilos en su <head>) arma la C del logo con dos arcos
 * del mismo color que giran por separado mientras la app carga: juntos crecen casi hasta cerrar el anillo y se
 * vuelven a abrir. Cuando la app está lista, ocultarSplash():
 *  1. frena los dos arcos, siempre hacia adelante, superpuestos justo en la C;
 *  2. traza el tilde: el check aparece recién cuando la carga terminó de verdad;
 *  3. funde la pantalla y la quita.
 * Si la carga falló (`listo: false`) no hay check, solo el fundido. Con movimiento reducido o la pestaña oculta se
 * quita sin animar. Después del login, mostrarSplash() la vuelve a poner: se abre en círculo desde el anillo del
 * botón, que vuela al centro y crece hasta el tamaño de la pantalla de carga.
 *
 * Todo lo que se mueve mientras el hilo principal puede estar ocupado (el giro, el frenado, el vuelo) usa
 * `transform` / `translate` / `scale` en px sobre elementos HTML: así lo compone la GPU y no se traba.
 */

import { temaInicial } from '../apariencia/apariencia';

/** Frenado de los arcos hasta la C. */
const CIERRE_MS = 360;

/** El tilde empieza cuando los arcos ya casi llegaron (con --ease-out, a mitad de tiempo recorrieron ~85 %). */
const TILDE_DEMORA_MS = 180;

const TILDE_MS = 200;

/** Apertura desde el botón del login. */
const APERTURA_MS = 360;

/** El arco A avanza al menos esto al cerrar: frena hacia adelante aunque ya esté cerca de su lugar. */
const GIRO_MINIMO = 30;

/** Margen para quitar el nodo si `transitionend` no llega (pestaña en segundo plano, transición cortada). */
const MARGEN_MS = 1500;

/** Copia intacta de la pantalla de carga de index.html, para volver a ponerla después del login. */
let plantilla: HTMLElement | null = null;

function movimientoReducido(ventana: Window): boolean {
  return ventana.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** --ease-out de theme/styles/_motion.scss (con su valor por si los estilos globales todavía no cargaron). */
function curvaSalida(ventana: Window): string {
  return ventana.getComputedStyle(ventana.document.documentElement).getPropertyValue('--ease-out').trim()
    || 'cubic-bezier(0.22, 1, 0.36, 1)';
}


/** Ángulo (grados) de un elemento según su transformación calculada: `matrix(a, b, c, d, e, f)` → atan2(b, a). */
function anguloDe(elemento: Element, ventana: Window): number {
  const valores = /matrix\(([^)]+)\)/.exec(ventana.getComputedStyle(elemento).transform)?.[1].split(',').map(Number);
  return valores ? (Math.atan2(valores[1], valores[0]) * 180) / Math.PI : 0;
}

/** Diferencia angular llevada a (-180°, 180°]. */
function diferencia(grados: number): number {
  return grados - 360 * Math.ceil((grados - 180) / 360);
}

/** Desvío horizontal del símbolo (su `translate`, que en el CSS está en %), en px: así la animación se compone. */
function desvioEnPx(simbolo: HTMLElement, ventana: Window): number {
  const x = ventana.getComputedStyle(simbolo).translate.split(' ')[0] ?? '';
  return x.endsWith('%') ? (parseFloat(x) * simbolo.offsetWidth) / 100 : parseFloat(x) || 0;
}

/**
 * Pone los arcos de `destino` en la misma fase que los de `origen` (el anillo del botón): las dos animaciones de giro
 * (cc-anillo-giro ↔ cc-splash-giro) en el mismo orden, arco A y arco B.
 */
function sincronizarGiro(destino: Element, origen: Element): void {
  const deOrigen = origen.getAnimations({ subtree: true });
  destino.getAnimations({ subtree: true }).forEach((animacion, indice) => {
    const par = deOrigen[indice];
    if (par && par.startTime !== null) {
      animacion.startTime = par.startTime;
    }
  });
}

/** Pasos 1 y 2: los arcos frenan superpuestos en la C y se traza el tilde. Resuelve cuando el tilde terminó. */
function cerrarCuenta(splash: HTMLElement, ventana: Window): Promise<void> {
  const simbolo = splash.querySelector<HTMLElement>('.cc-splash-simbolo');
  const arcoA = splash.querySelector<HTMLElement>('.cc-splash-arco-a');
  const arcoB = splash.querySelector<HTMLElement>('.cc-splash-arco-b');
  const tilde = splash.querySelector<SVGPathElement>('.cc-splash-tilde');
  if (!simbolo || !arcoA || !arcoB || !tilde || typeof simbolo.animate !== 'function') {
    return Promise.resolve();
  }
  // Dónde está cada arco ahora (los mueven las animaciones CSS) y dónde van: A empieza la C y B la termina.
  const variables = ventana.getComputedStyle(simbolo);
  const finalA = parseFloat(variables.getPropertyValue('--cc-splash-a'));
  const finalB = parseFloat(variables.getPropertyValue('--cc-splash-b'));
  const a0 = anguloDe(arcoA, ventana);
  const b0 = a0 - diferencia(a0 - anguloDe(arcoB, ventana));
  const desvio = desvioEnPx(simbolo, ventana);
  [arcoA, arcoB].forEach((arco) => arco.getAnimations().forEach((animacion) => animacion.cancel()));

  // A va a la primera posición de la C que quede adelante; B, a la suya respecto de A (como B nunca le saca más de
  // 135° a A y en la C le saca 112°, siempre avanza). La separación entre los dos se interpola entre la actual y la
  // final, las dos menores que un arco: nunca se abre un hueco.
  let aF = finalA + 360 * Math.ceil((a0 + GIRO_MINIMO - finalA) / 360);
  if (aF + (finalB - finalA) <= b0) {
    aF += 360;
  }
  const bF = aF + (finalB - finalA);

  const curva = curvaSalida(ventana);
  const tiempos: KeyframeAnimationOptions = { duration: CIERRE_MS, easing: curva, fill: 'forwards' };
  arcoA.animate([{ transform: `rotate(${a0}deg)` }, { transform: `rotate(${aF}deg)` }], tiempos);
  arcoB.animate([{ transform: `rotate(${b0}deg)` }, { transform: `rotate(${bF}deg)` }], tiempos);
  simbolo.animate([{ translate: `${desvio}px 0px` }, { translate: '0px 0px' }], tiempos);
  const trazo = tilde.animate(
    [{ opacity: 1, strokeDashoffset: 1 }, { opacity: 1, strokeDashoffset: 0 }],
    { duration: TILDE_MS, delay: TILDE_DEMORA_MS, easing: curva, fill: 'forwards' },
  );
  return trazo.finished.then(() => undefined, () => undefined);
}

/**
 * Retira la pantalla de carga. main.ts la llama cuando arranca Angular (con `listo: false` si el bootstrap falló,
 * para que nunca quede tapando la app) y el login, cuando terminó de navegar.
 * El cierre arranca dos cuadros después: justo al resolver el bootstrap el hilo principal está ocupado y la
 * animación no llegaría a pintarse.
 */
export function ocultarSplash({ listo = true }: { listo?: boolean } = {}, doc: Document = document): Promise<void> {
  const splash = doc.getElementById('cc-splash');
  if (!splash || splash.dataset['saliendo']) {
    return Promise.resolve();
  }
  if (!plantilla) {
    plantilla = splash.cloneNode(true) as HTMLElement;
  }
  splash.dataset['saliendo'] = 'si';
  const ventana = doc.defaultView;
  if (!ventana || movimientoReducido(ventana) || doc.visibilityState === 'hidden') {
    splash.remove();
    return Promise.resolve();
  }
  return new Promise((resolver) => {
    const quitar = () => {
      splash.remove();
      resolver();
    };
    ventana.setTimeout(quitar, MARGEN_MS);
    ventana.requestAnimationFrame(() => ventana.requestAnimationFrame(async () => {
      if (listo) {
        await cerrarCuenta(splash, ventana);
      }
      splash.addEventListener('transitionend', quitar, { once: true });
      splash.classList.add('cc-splash-saliendo');
    }));
  });
}

/**
 * Vuelve a poner la pantalla de carga después del login, abriéndose en círculo desde `origen` (el anillo del botón):
 * el anillo de la pantalla arranca en el lugar, el tamaño y la fase del botón y vuela al centro.
 * Resuelve cuando la pantalla ya cubre todo (recién ahí conviene navegar: la view transition la captura entera).
 * Con movimiento reducido no se muestra: se navega directo.
 */
export function mostrarSplash(origen?: HTMLElement | null, doc: Document = document): Promise<void> {
  const ventana = doc.defaultView;
  if (!plantilla || !ventana || movimientoReducido(ventana) || doc.getElementById('cc-splash')) {
    return Promise.resolve();
  }
  const splash = plantilla.cloneNode(true) as HTMLElement;
  // Mismo criterio que el script inline de index.html (SPEC 12, I5): la apariencia guardada, resuelta con el sistema.
  const { tema, altoContraste } = temaInicial(ventana);
  splash.setAttribute('data-tema', tema);
  if (altoContraste) {
    splash.setAttribute('data-contraste', 'alto');
  } else {
    splash.removeAttribute('data-contraste');
  }
  splash.dataset['origen'] = 'login';
  doc.body.appendChild(splash);

  const simbolo = splash.querySelector<HTMLElement>('.cc-splash-simbolo');
  const arcoA = splash.querySelector<HTMLElement>('.cc-splash-arco-a');
  const caja = origen?.getBoundingClientRect();
  if (!origen || !simbolo || !arcoA || !caja?.width || typeof splash.animate !== 'function') {
    return Promise.resolve();
  }
  sincronizarGiro(simbolo, origen);

  const x = caja.left + caja.width / 2;
  const y = caja.top + caja.height / 2;
  const radio = Math.hypot(Math.max(x, ventana.innerWidth - x), Math.max(y, ventana.innerHeight - y));
  const tiempos: KeyframeAnimationOptions = { duration: APERTURA_MS, easing: curvaSalida(ventana) };
  const apertura = splash.animate(
    [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${radio}px at ${x}px ${y}px)` }],
    tiempos,
  );

  // Vuelo: del centro y el diámetro del anillo del botón a los de la pantalla. El centro sale de la caja del arco
  // (gira sobre su centro, así que el centro no cambia aunque la caja se agrande) y los diámetros, de los altos sin
  // transformaciones. El símbolo escala sobre el centro del anillo (transform-origin: --cc-splash-origen).
  const anillo = arcoA.getBoundingClientRect();
  const desvio = desvioEnPx(simbolo, ventana);
  simbolo.animate([
    {
      translate: `${desvio + x - (anillo.left + anillo.width / 2)}px ${y - (anillo.top + anillo.height / 2)}px`,
      scale: `${origen.offsetHeight / arcoA.offsetHeight}`,
    },
    { translate: `${desvio}px 0px`, scale: '1' },
  ], tiempos);

  return apertura.finished.then(() => undefined, () => undefined);
}

/**
 * Resuelve cuando no hay pantalla de carga en el DOM (SPEC 06, M4): la entrada del sidebar (aurora y cascada)
 * espera a que se vaya, porque si no se reproduciría debajo de ella. Sin pantalla de carga, resuelve en el momento.
 */
export function sinSplash(doc: Document = document): Promise<void> {
  if (!doc.getElementById('cc-splash') || typeof MutationObserver === 'undefined') {
    return Promise.resolve();
  }
  return new Promise((resolver) => {
    const observador = new MutationObserver(() => {
      if (!doc.getElementById('cc-splash')) {
        observador.disconnect();
        resolver();
      }
    });
    observador.observe(doc.body, { childList: true });
  });
}
