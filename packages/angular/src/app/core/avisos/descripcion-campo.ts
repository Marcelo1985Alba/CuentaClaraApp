/**
 * Mantiene `id` en el `aria-describedby` de un campo de DevExtreme.
 *
 * El editor pisa ese atributo con el id de su mensaje de validación y, cuando el error se va, lo borra entero
 * (`_disposeValidationMessage`): el campo perdía su descripción propia, por ejemplo el contador de caracteres del
 * anuncio. Esto suma `id` después de lo que haya (primero el error, después el contador). Devuelve la función que deja
 * de observar.
 */
export function mantenerDescripcion(campo: Element | null | undefined, id: string): () => void {
  if (!campo || typeof MutationObserver === 'undefined') {
    return () => undefined;
  }
  const asegurar = (): void => {
    const ids = (campo.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    if (!ids.includes(id)) {
      campo.setAttribute('aria-describedby', [...ids, id].join(' '));
    }
  };
  asegurar();
  const observador = new MutationObserver(asegurar);
  observador.observe(campo, { attributes: true, attributeFilter: ['aria-describedby'] });
  return () => observador.disconnect();
}
