/**
 * Salidas de estado (SPEC 07, C6). Los keyframes y las clases están en theme/styles/_motion.scss:
 * - `cc-sale`: la fila o tarjeta borrada se funde y sube 8 px en --dur-base (240 ms) antes de recargar la lista;
 * - `cc-skeleton-sale`: el skeleton se funde en --dur-fast (150 ms) antes de salir del DOM (lo usa `*ccSalida`).
 * Con movimiento reducido las dos duran 0 s exactos: el elemento desaparece enseguida y la promesa resuelve sola.
 */

export const CLASE_SALE = 'cc-sale';

export const CLASE_SKELETON_SALE = 'cc-skeleton-sale';

/** Margen por si la animación no termina nunca (pestaña en segundo plano, elemento quitado a mitad de camino). */
const MARGEN_MS = 600;

type Elementos = Element | ArrayLike<Element> | null | undefined;

function lista(elementos: Elementos): Element[] {
  if (!elementos) {
    return [];
  }
  return elementos instanceof Element ? [elementos] : Array.from(elementos).filter((el) => el instanceof Element);
}

/** Las animaciones de `clase` en curso sobre los elementos (la clase y los keyframes se llaman igual). */
function animacionesDe(elementos: Element[], clase: string): Animation[] {
  return elementos.flatMap((el) => (typeof el.getAnimations === 'function' ? el.getAnimations() : []))
    .filter((animacion) => typeof CSSAnimation === 'undefined'
      || !(animacion instanceof CSSAnimation)
      || animacion.animationName === clase);
}

/**
 * Hace salir `elementos` con la animación de `clase` y resuelve cuando terminó. Los elementos quedan invisibles
 * (relleno hacia adelante): quien llama los quita o recarga la lista después.
 *
 * Ejemplo (fila de una grilla):
 * ```ts
 * const indice = grilla.getRowIndexByKey(id);
 * await animarSalida(grilla.getRowElement(indice));
 * this.recargar();
 * ```
 * @param elementos un elemento, una lista (por ejemplo, las `tr` de `getRowElement`) o nada.
 * @param clase `cc-sale` (por defecto) o `cc-skeleton-sale`.
 */
export async function animarSalida(elementos: Elementos, clase: string = CLASE_SALE): Promise<void> {
  const destino = lista(elementos);
  if (!destino.length) {
    return;
  }
  destino.forEach((el) => el.classList.add(clase));
  const animaciones = animacionesDe(destino, clase);
  if (!animaciones.length) {
    return;
  }
  let margen = 0;
  await Promise.race([
    Promise.all(animaciones.map((animacion) => animacion.finished.catch(() => undefined))),
    new Promise<void>((resolver) => { margen = window.setTimeout(resolver, MARGEN_MS); }),
  ]);
  window.clearTimeout(margen);
}

/** Vuelve a mostrar elementos que estaban saliendo (por ejemplo, si la carga volvió a empezar). */
export function cancelarSalida(elementos: Elementos, clase: string = CLASE_SALE): void {
  lista(elementos).forEach((el) => el.classList.remove(clase));
}
