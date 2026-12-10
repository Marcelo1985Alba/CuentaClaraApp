/**
 * Cascada de las primeras filas o tarjetas de una lista (SPEC 07, C6). La animación es `.cc-cascada` en
 * theme/styles/_motion.scss: `cc-fade-up` en --dur-base, con `--cc-cascada-i` × --stagger-step de demora. En las
 * filas de `dx-data-grid` animan las celdas (`.dx-data-row.cc-cascada > td`).
 *
 * Reglas: a lo sumo 12 elementos, solo en la primera carga y al cambiar filtros; nunca al desplazar ni al cargar
 * otra página. Con movimiento reducido dura 0 s.
 */

/** Cuántos elementos entran en cascada como máximo; el resto aparece de una. */
export const CASCADA_MAXIMO = 12;

export const CLASE_CASCADA = 'cc-cascada';

/**
 * Marca `elemento` para entrar en la posición `indice` (0 a 11). La clase se quita sola al terminar la animación,
 * así un repintado posterior del mismo nodo no la repite. Devuelve `false` si el índice pasa del máximo.
 */
export function entrarEnCascada(elemento: Element, indice: number): boolean {
  if (indice < 0 || indice >= CASCADA_MAXIMO || !(elemento instanceof HTMLElement || elemento instanceof SVGElement)) {
    return false;
  }
  elemento.style.setProperty('--cc-cascada-i', String(indice));
  elemento.classList.add(CLASE_CASCADA);
  // En una fila de grilla animan las celdas (la `tr` no): vale el fin de la animación del elemento o de un hijo directo.
  const terminar = (evento: AnimationEvent) => {
    const origen = evento.target as Element | null;
    if (evento.animationName !== 'cc-fade-up' || (origen !== elemento && origen?.parentElement !== elemento)) {
      return;
    }
    elemento.removeEventListener('animationend', terminar);
    elemento.classList.remove(CLASE_CASCADA);
    elemento.style.removeProperty('--cc-cascada-i');
  };
  elemento.addEventListener('animationend', terminar);
  return true;
}

/**
 * Lleva la cuenta de una cascada por lista. Arranca armada (la primera carga anima).
 *
 * Con una `dx-data-grid`:
 * ```ts
 * readonly cascada = new Cascada();
 * recargarPorFiltro() { this.cascada.armar(); this.cargar(); }      // al cambiar filtros (no al desplazar)
 * onRowPrepared(e) { if (e.rowType === 'data') this.cascada.preparar(e.rowElement); }
 * onContentReady() { this.cascada.listo(); }                         // las filas que se pinten después no animan
 * ```
 * Con tarjetas (`*ngFor`): `preparar(el)` por cada tarjeta nueva (por ejemplo, desde una directiva o en
 * `ngAfterViewInit`) y `listo()` cuando terminó de pintarse la página.
 */
export class Cascada {
  private armada = true;

  private cantidad = 0;

  /** La próxima lista que se pinte entra en cascada (primera carga, "Actualizar" o cambio de filtros). */
  armar(): void {
    this.armada = true;
    this.cantidad = 0;
  }

  /** Marca el elemento si la cascada está armada y no llegó al máximo. */
  preparar(elemento: Element | null | undefined): void {
    if (!this.armada || !elemento) {
      return;
    }
    if (entrarEnCascada(elemento, this.cantidad)) {
      this.cantidad += 1;
    }
  }

  /** Terminó de pintarse la lista: si ya animó algún elemento, se desarma hasta el próximo `armar()`. */
  listo(): void {
    if (this.cantidad > 0) {
      this.armada = false;
    }
  }
}
