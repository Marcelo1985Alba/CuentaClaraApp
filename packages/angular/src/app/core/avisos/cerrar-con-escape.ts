/**
 * Esc cierra un `dx-popup` con formulario desde cualquier control (SPEC 11, pulido S11-02). DevExtreme solo atiende Esc
 * cuando el foco está en el contenedor del popup (`ignoreChildEvents`), así que con el foco en un campo o en el botón
 * cerrar del título no hacía nada.
 *
 * - Escucha en `.dx-overlay-content` (incluye el título con el botón cerrar) en la fase de captura: así ve si el Esc
 *   es para un desplegable abierto ("Para" del anuncio) antes de que el desplegable lo cierre, y en ese caso lo deja.
 * - `puedeCerrar()` en `false` (guardando, enviando) lo ignora.
 * - Devuelve la función que quita el listener (se llama al ocultarse el popup).
 */
export function cerrarConEscape(dentro: Element | null | undefined, cerrar: () => void, puedeCerrar: () => boolean): () => void {
  const contenedor = dentro?.closest('.dx-overlay-content');
  if (!contenedor) {
    return () => undefined;
  }
  const alTeclear = (evento: Event): void => {
    if (!(evento instanceof KeyboardEvent) || evento.key !== 'Escape' || evento.defaultPrevented) {
      return;
    }
    const destino = evento.target instanceof Element ? evento.target : null;
    if (destino?.closest('.dx-dropdowneditor-active') || !puedeCerrar()) {
      return;
    }
    evento.preventDefault();
    evento.stopPropagation();
    cerrar();
  };
  contenedor.addEventListener('keydown', alTeclear, true);
  return () => contenedor.removeEventListener('keydown', alTeclear, true);
}
