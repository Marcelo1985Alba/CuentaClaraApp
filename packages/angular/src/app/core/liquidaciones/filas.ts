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
