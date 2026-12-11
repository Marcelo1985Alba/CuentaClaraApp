// Feedback de guardado en las grillas de liquidaciones (SPEC 03, I3): la fila recién guardada se ilumina en
// esmeralda y se apaga (animación cc-fila-guardada en theme/styles/_liquidaciones.scss).

export const CLASE_FILA_GUARDADA = 'cc-fila-guardada';

/** Marca las filas (`dx-data-row`) recién guardadas. La clase se quita sola al terminar la animación. */
export function destacarFilaGuardada(filas: ArrayLike<Element> | null | undefined): void {
  Array.from(filas ?? []).forEach((fila) => {
    // Si ya estaba marcada (dos guardados seguidos), se reinicia la animación.
    fila.classList.remove(CLASE_FILA_GUARDADA);
    fila.getBoundingClientRect();
    fila.classList.add(CLASE_FILA_GUARDADA);
    fila.addEventListener('animationend', () => fila.classList.remove(CLASE_FILA_GUARDADA), { once: true });
  });
}

/** Lo mínimo de la instancia de `dx-data-grid` que usa `FilaElegida`. */
interface GrillaConFilas {
  getVisibleRows(): { rowType: string; rowIndex: number; key: unknown }[];
  getRowElement(rowIndex: number): ArrayLike<Element> | undefined;
}

export const CLASE_FILA_ELEGIDA = 'cc-fila-elegida';

/**
 * Fila elegida (SPEC 10, G6): la fila cuyo panel está abierto lleva `cc-fila-elegida` (tinte y barra esmeralda de 3 px,
 * theme/styles/_grillas.scss). La usan Usuarios y Clientes; Historial marca la fila enfocada de DevExtreme.
 *
 * - `revisar(grilla, clave)` va en `ngDoCheck`: solo repinta las filas visibles cuando la clave elegida cambió (se abre,
 *   se cierra o se cambia de panel, venga de donde venga el cambio).
 * - `preparar(fila, clave)` va en `onRowPrepared`: una fila que se vuelve a dibujar (recarga, scroll) nace marcada.
 */
export class FilaElegida {
  private elegida: unknown = null;

  revisar(grilla: GrillaConFilas | undefined, clave: unknown): void {
    const nueva = clave ?? null;
    if (nueva === this.elegida) {
      return;
    }
    this.elegida = nueva;
    grilla?.getVisibleRows().forEach((fila) => {
      if (fila.rowType === 'data') {
        Array.from(grilla.getRowElement(fila.rowIndex) ?? []).forEach((el) => this.preparar(el, fila.key));
      }
    });
  }

  /** Pinta la fila y la anuncia como seleccionada (`aria-selected` solo en la elegida, para no leer "no seleccionada"
   * en cada fila). */
  preparar(fila: Element, clave: unknown): void {
    const elegida = this.elegida !== null && clave === this.elegida;
    fila.classList.toggle(CLASE_FILA_ELEGIDA, elegida);
    if (elegida) {
      fila.setAttribute('aria-selected', 'true');
    } else {
      fila.removeAttribute('aria-selected');
    }
  }
}
