import { prefersReducedMotion } from '../motion/reduced-motion';

/**
 * Tooltips de los botones de solo ícono (SPEC 13, B3), por delegación: un solo tooltip para toda la zona interna, sin
 * tocar cada template. Alcanza también a los botones internos de DevExtreme y a los que se agreguen después.
 *
 * - Objetivos: los `dx-button` sin texto (`.dx-button-has-icon:not(.dx-button-has-text)`), el `.dx-closebutton` de
 *   los popups y cualquier elemento con `data-cc-tooltip` (texto propio, como la versión del sidebar).
 * - Texto: `data-cc-tooltip`, o el `aria-label` del objetivo, o su `title` (que se pasa a `data-cc-tooltip` para que
 *   el navegador no muestre el suyo encima).
 * - Aparece a los 500 ms con el mouse y enseguida con el foco del teclado (`:focus-visible`). No aparece con el toque.
 * - Se va al salir, al perder el foco, al pulsar, con Esc, con el scroll y al cambiar el tamaño de la ventana. No se
 *   va mientras el mouse pasa del botón al tooltip (WCAG 1.4.13: se puede recorrer).
 * - Es solo visual (`aria-hidden`): el nombre accesible sigue siendo el `aria-label`.
 * - Estilos en theme/styles/_combos.scss (`.cc-tooltip`).
 */
const SELECTOR_OBJETIVO = [
  '[data-cc-tooltip]',
  '.dx-closebutton',
  '.dx-button.dx-button-has-icon:not(.dx-button-has-text)',
].join(', ');

/** Espera con el mouse antes de mostrarlo. */
export const ESPERA_TOOLTIP_MS = 500;

/** Margen para pasar del botón al tooltip (y del tooltip al botón) sin que se cierre. */
const GRACIA_SALIDA_MS = 120;

/** Distancia entre el objetivo y el tooltip (la flecha mide 6 px). */
const SEPARACION = 8;

/** Margen contra los bordes de la ventana. */
const MARGEN_VENTANA = 8;

interface EstadoTooltip {
  elemento: HTMLElement;
  texto: HTMLElement;
  flecha: HTMLElement;
  objetivo: HTMLElement | null;
  espera: number;
  salida: number;
}

let estado: EstadoTooltip | null = null;

let usos = 0;

let quitarEscuchas: (() => void) | null = null;

function crearElemento(): EstadoTooltip {
  const elemento = document.createElement('div');
  elemento.className = 'cc-tooltip';
  elemento.setAttribute('aria-hidden', 'true');
  elemento.setAttribute('data-visible', 'no');
  const texto = document.createElement('span');
  texto.className = 'cc-tooltip-texto';
  const flecha = document.createElement('span');
  flecha.className = 'cc-tooltip-flecha';
  elemento.append(texto, flecha);
  document.body.appendChild(elemento);
  return { elemento, texto, flecha, objetivo: null, espera: 0, salida: 0 };
}

/** El objetivo del tooltip para un nodo del evento (o null si no tiene, o si está deshabilitado y sin texto). */
function objetivoDe(nodo: EventTarget | null): HTMLElement | null {
  if (!(nodo instanceof Element)) {
    return null;
  }
  const objetivo = nodo.closest<HTMLElement>(SELECTOR_OBJETIVO);
  if (!objetivo || objetivo.closest('[data-cc-tooltip-no]')) {
    return null;
  }
  return textoDe(objetivo) ? objetivo : null;
}

function textoDe(objetivo: HTMLElement): string {
  const propio = objetivo.getAttribute('data-cc-tooltip');
  if (propio) {
    return propio;
  }
  const titulo = objetivo.getAttribute('title');
  if (titulo) {
    // El `hint` de DevExtreme es un `title`: se pasa al tooltip para que no aparezcan dos.
    objetivo.setAttribute('data-cc-tooltip', titulo);
    objetivo.removeAttribute('title');
    if (!objetivo.getAttribute('aria-label')) {
      objetivo.setAttribute('aria-label', titulo);
    }
    return titulo;
  }
  return objetivo.getAttribute('aria-label')?.trim() ?? '';
}

function ubicar(e: EstadoTooltip, objetivo: HTMLElement): void {
  const caja = objetivo.getBoundingClientRect();
  const { elemento, flecha } = e;
  elemento.style.left = '0px';
  elemento.style.top = '0px';
  const ancho = elemento.offsetWidth;
  const alto = elemento.offsetHeight;
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;

  // A la derecha si el objetivo lo pide (`data-cc-tooltip-lado="derecha"`) y entra: la versión del sidebar, cuyo
  // tooltip arriba tapaba "Contraer menú" y se quedaba con el primer clic.
  if (objetivo.getAttribute('data-cc-tooltip-lado') === 'derecha' && caja.right + SEPARACION + ancho <= vw - MARGEN_VENTANA) {
    const medio = caja.top + caja.height / 2;
    const arriba = Math.min(Math.max(medio - alto / 2, MARGEN_VENTANA), Math.max(MARGEN_VENTANA, vh - MARGEN_VENTANA - alto));
    elemento.style.left = `${Math.round(caja.right + SEPARACION)}px`;
    elemento.style.top = `${Math.round(arriba)}px`;
    elemento.setAttribute('data-lado', 'derecha');
    flecha.style.left = '';
    flecha.style.top = `${Math.round(Math.min(Math.max(medio - arriba, 8), alto - 8))}px`;
    return;
  }
  flecha.style.top = '';

  // Arriba si entra; si no, abajo.
  let lado: 'arriba' | 'abajo' = 'arriba';
  let top = caja.top - SEPARACION - alto;
  if (top < MARGEN_VENTANA && caja.bottom + SEPARACION + alto <= vh - MARGEN_VENTANA) {
    lado = 'abajo';
    top = caja.bottom + SEPARACION;
  }
  const centro = caja.left + caja.width / 2;
  const left = Math.min(Math.max(centro - ancho / 2, MARGEN_VENTANA), Math.max(MARGEN_VENTANA, vw - MARGEN_VENTANA - ancho));
  elemento.style.left = `${Math.round(left)}px`;
  elemento.style.top = `${Math.round(top)}px`;
  elemento.setAttribute('data-lado', lado);
  // La flecha apunta al centro del objetivo, sin salirse de las esquinas redondeadas.
  flecha.style.left = `${Math.round(Math.min(Math.max(centro - left, 10), ancho - 10))}px`;
}

function mostrar(objetivo: HTMLElement): void {
  if (!estado) {
    return;
  }
  const texto = textoDe(objetivo);
  if (!texto || !objetivo.isConnected) {
    return;
  }
  window.clearTimeout(estado.salida);
  estado.objetivo = objetivo;
  estado.texto.textContent = texto;
  estado.elemento.setAttribute('data-movimiento', prefersReducedMotion() ? 'no' : 'si');
  ubicar(estado, objetivo);
  estado.elemento.setAttribute('data-visible', 'si');
}

/** Oculta el tooltip (y cancela uno que estaba por aparecer). */
export function ocultarTooltip(): void {
  if (!estado) {
    return;
  }
  window.clearTimeout(estado.espera);
  window.clearTimeout(estado.salida);
  estado.objetivo = null;
  estado.elemento.setAttribute('data-visible', 'no');
}

function programarSalida(): void {
  if (!estado) {
    return;
  }
  window.clearTimeout(estado.espera);
  window.clearTimeout(estado.salida);
  estado.salida = window.setTimeout(ocultarTooltip, GRACIA_SALIDA_MS);
}

function visible(): boolean {
  return estado?.elemento.getAttribute('data-visible') === 'si';
}

function alEntrarPuntero(evento: PointerEvent): void {
  if (!estado || evento.pointerType !== 'mouse') {
    return;
  }
  if (estado.elemento.contains(evento.target as Node)) {
    // El mouse pasó al tooltip: se queda.
    window.clearTimeout(estado.salida);
    return;
  }
  const objetivo = objetivoDe(evento.target);
  if (!objetivo) {
    return;
  }
  window.clearTimeout(estado.salida);
  if (estado.objetivo === objetivo) {
    return;
  }
  window.clearTimeout(estado.espera);
  if (visible()) {
    // Ya había uno a la vista: el siguiente aparece enseguida (como en los menús de escritorio).
    mostrar(objetivo);
    return;
  }
  estado.objetivo = objetivo;
  estado.espera = window.setTimeout(() => mostrar(objetivo), ESPERA_TOOLTIP_MS);
}

function alSalirPuntero(evento: PointerEvent): void {
  const objetivo = estado?.objetivo;
  if (!estado || !objetivo || evento.pointerType !== 'mouse') {
    return;
  }
  const desde = evento.target as Node;
  const hacia = evento.relatedTarget as Node | null;
  const { elemento } = estado;
  const zona = (nodo: Node | null): boolean => !!nodo && (objetivo.contains(nodo) || elemento.contains(nodo));
  if (zona(desde) && !zona(hacia)) {
    programarSalida();
  }
}

function alEnfocar(evento: FocusEvent): void {
  if (!estado) {
    return;
  }
  const objetivo = objetivoDe(evento.target);
  if (!objetivo || objetivo !== evento.target || !objetivo.matches(':focus-visible')) {
    return;
  }
  window.clearTimeout(estado.espera);
  mostrar(objetivo);
}

function alDesenfocar(evento: FocusEvent): void {
  if (estado?.objetivo && estado.objetivo === evento.target) {
    ocultarTooltip();
  }
}

function alTeclear(evento: KeyboardEvent): void {
  if (evento.key === 'Escape' && estado?.elemento.getAttribute('data-visible') === 'si') {
    ocultarTooltip();
  }
}

/**
 * Activa los tooltips (la zona interna, `SideNavOuterToolbarComponent`). Devuelve la función que los desactiva: con
 * varios usos a la vez, el último que la llama quita las escuchas y el elemento.
 */
export function activarTooltips(): () => void {
  if (typeof document === 'undefined') {
    return () => undefined;
  }
  usos += 1;
  if (usos === 1) {
    estado = crearElemento();
    const opciones = { capture: true, passive: true } as const;
    const ocultar = (): void => ocultarTooltip();
    document.addEventListener('pointerover', alEntrarPuntero, opciones);
    document.addEventListener('pointerout', alSalirPuntero, opciones);
    document.addEventListener('pointerdown', ocultar, opciones);
    document.addEventListener('focusin', alEnfocar, opciones);
    document.addEventListener('focusout', alDesenfocar, opciones);
    document.addEventListener('keydown', alTeclear, opciones);
    document.addEventListener('scroll', ocultar, opciones);
    window.addEventListener('resize', ocultar, opciones);
    quitarEscuchas = () => {
      document.removeEventListener('pointerover', alEntrarPuntero, opciones);
      document.removeEventListener('pointerout', alSalirPuntero, opciones);
      document.removeEventListener('pointerdown', ocultar, opciones);
      document.removeEventListener('focusin', alEnfocar, opciones);
      document.removeEventListener('focusout', alDesenfocar, opciones);
      document.removeEventListener('keydown', alTeclear, opciones);
      document.removeEventListener('scroll', ocultar, opciones);
      window.removeEventListener('resize', ocultar, opciones);
    };
  }
  let activo = true;
  return () => {
    if (!activo) {
      return;
    }
    activo = false;
    usos -= 1;
    if (usos === 0) {
      quitarEscuchas?.();
      quitarEscuchas = null;
      if (estado) {
        window.clearTimeout(estado.espera);
        window.clearTimeout(estado.salida);
        estado.elemento.remove();
      }
      estado = null;
    }
  };
}
