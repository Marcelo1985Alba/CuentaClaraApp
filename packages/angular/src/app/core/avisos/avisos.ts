import notify from 'devextreme/ui/notify';
import { DUR_FAST_MS, EASE_OUT } from '../motion/animations';
import { prefersReducedMotion } from '../motion/reduced-motion';

/**
 * Avisos de la app (SPEC 07, C2). Reemplazan a los `notify` sueltos: misma pila, mismas duraciones y mismo estilo
 * en todas las pantallas.
 *
 * - Pila abajo a la derecha; el aviso nuevo empuja a los anteriores hacia arriba (`up-push`).
 * - Duración fija por tipo: éxito e info 3 s, aviso 5 s, error 6 s.
 * - Estilo de marca: `wrapperAttr` con `cc-aviso cc-aviso-<tipo>` (theme/styles/_pantallas.scss). Entra con resorte
 *   por CSS (`cc-aviso-entra`) y sale con un fundido de --dur-fast; con movimiento reducido, sin animación.
 * - Lectores de pantalla: el mensaje se escribe en una región `aria-live` propia, creada una sola vez en el body
 *   (`#cc-avisos-vivos`): `polite` para éxito e info, `assertive` para aviso y error. Al toast se le quita el
 *   `role="alert"` que pone DevExtreme, para que no se anuncie dos veces.
 */
export type TipoAviso = 'exito' | 'info' | 'aviso' | 'error';

/** Cuánto queda visible cada tipo, en ms. */
export const DURACION_AVISO: Readonly<Record<TipoAviso, number>> = {
  exito: 3000,
  info: 3000,
  aviso: 5000,
  error: 6000,
};

/** Id del contenedor de las regiones `aria-live` (una `polite` y una `assertive`). */
export const ID_AVISOS_VIVOS = 'cc-avisos-vivos';

const TIPO_DEVEXTREME: Readonly<Record<TipoAviso, 'success' | 'info' | 'warning' | 'error'>> = {
  exito: 'success',
  info: 'info',
  aviso: 'warning',
  error: 'error',
};

const PILA = { position: 'bottom right', direction: 'up-push' } as const;

/** Pausa entre vaciar la región y escribir el mensaje: así un mensaje repetido se vuelve a anunciar. */
const PAUSA_ANUNCIO_MS = 60;

const anunciosPendientes = new Map<string, number>();

/** La región `aria-live` del nivel pedido; la primera vez crea el contenedor con las dos. */
function regionViva(nivel: 'polite' | 'assertive'): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) {
    return null;
  }
  let contenedor = document.getElementById(ID_AVISOS_VIVOS);
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.id = ID_AVISOS_VIVOS;
    contenedor.className = 'cc-sr-only';
    (['polite', 'assertive'] as const).forEach((valor) => {
      const region = document.createElement('div');
      region.setAttribute('aria-live', valor);
      region.setAttribute('aria-atomic', 'true');
      contenedor?.appendChild(region);
    });
    document.body.appendChild(contenedor);
  }
  return contenedor.querySelector<HTMLElement>(`[aria-live="${nivel}"]`);
}

function anunciar(mensaje: string, nivel: 'polite' | 'assertive'): void {
  const region = regionViva(nivel);
  if (!region) {
    return;
  }
  window.clearTimeout(anunciosPendientes.get(nivel));
  region.textContent = '';
  anunciosPendientes.set(nivel, window.setTimeout(() => {
    region.textContent = mensaje;
    anunciosPendientes.delete(nivel);
  }, PAUSA_ANUNCIO_MS));
}

/**
 * Muestra un aviso (toast) y lo anuncia a los lectores de pantalla.
 * @param mensaje texto ya traducido (`$localize`) o el mensaje de la API.
 * @param tipo `info` por defecto.
 */
export function avisar(mensaje: string, tipo: TipoAviso = 'info'): void {
  if (!mensaje) {
    return;
  }
  anunciar(mensaje, tipo === 'aviso' || tipo === 'error' ? 'assertive' : 'polite');
  notify({
    message: mensaje,
    type: TIPO_DEVEXTREME[tipo],
    displayTime: DURACION_AVISO[tipo],
    maxWidth: 'min(420px, calc(100vw - 32px))',
    wrapperAttr: { class: `cc-aviso cc-aviso-${tipo}` },
    // La entrada la hace el CSS (resorte con --ease-spring); DevExtreme solo funde la salida.
    animation: {
      show: null,
      hide: prefersReducedMotion() ? null : { type: 'fade', duration: DUR_FAST_MS, easing: EASE_OUT, from: 1, to: 0 },
    },
    onContentReady: (e: { component: { content(): HTMLElement } }) => {
      e.component.content()?.querySelector('.dx-toast-message')?.removeAttribute('role');
    },
  }, PILA);
}
