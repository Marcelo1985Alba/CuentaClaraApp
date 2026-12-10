import Popover from 'devextreme/ui/popover';
import Popup from 'devextreme/ui/popup';
import { DUR_BASE_MS, DUR_FAST_MS, EASE_OUT } from './animations';
import { prefersReducedMotion } from './reduced-motion';

/**
 * Animación común de los popups (SPEC 07, C7): entran con escala 0,96 y fundido en --dur-base (240 ms) y salen con
 * un fundido en --dur-fast (150 ms), con --ease-out. Es la excepción documentada a `var(--ease-*)`: DevExtreme anima
 * los popups desde JS (como el `dx-drawer` del SPEC 06), así que las curvas y tiempos son los de animations.ts.
 */
const ANIMACION_POPUP = {
  show: {
    type: 'pop', duration: DUR_BASE_MS, easing: EASE_OUT, from: { opacity: 0, scale: 0.96 }, to: { opacity: 1, scale: 1 },
  },
  hide: { type: 'fade', duration: DUR_FAST_MS, easing: EASE_OUT, from: 1, to: 0 },
} as const;

type AnimacionPopup = typeof ANIMACION_POPUP;

/**
 * La animación de un popup al abrirse o cerrarse. DevExtreme acepta una función en `animation` y la evalúa en cada
 * apertura (`_getOptionValue`): así el movimiento reducido se respeta aunque cambie con la página abierta.
 */
export function animacionPopup(): AnimacionPopup | null {
  return prefersReducedMotion() ? null : ANIMACION_POPUP;
}

/** Los diálogos de `confirm()` / `alert()` traen su propia animación ("pop" de 400 ms desde escala 0). */
function alInicializarPopup(e: { component?: { option(nombre: string, valor: unknown): void }; element?: unknown }): void {
  if (e.element instanceof HTMLElement && e.element.classList.contains('dx-dialog')) {
    e.component?.option('animation', animacionPopup);
  }
}

let configurado = false;

/**
 * Se llama una sola vez, al arrancar (AppComponent, junto a `config({ licenseKey })`).
 * - `Popup.defaultOptions`: todos los `dx-popup` que no fijan su `animation` (también el column chooser de la
 *   grilla y el menú del toolbar).
 * - `devextreme/ui/dialog` crea su popup con una `animation` explícita, que le gana a los valores por defecto: por
 *   eso el `onInitialized` por defecto se la reemplaza cuando el popup es un diálogo (`.dx-dialog`).
 * - `Popover` (y `Tooltip`, que lo extiende) hereda las reglas de `Popup`: se le da su propia lista para que los
 *   tooltips y popovers conserven su fundido.
 */
export function configurarPopups(): void {
  if (configurado) {
    return;
  }
  configurado = true;
  Popup.defaultOptions({
    options: {
      animation: animacionPopup as unknown as AnimacionPopup,
      onInitialized: alInicializarPopup,
    },
  });
  Popover.defaultOptions({ options: {} });
}
