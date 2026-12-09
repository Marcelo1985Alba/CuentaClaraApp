/** Margen para quitar el nodo si `transitionend` no llega (pestaña en segundo plano, transición cortada). */
const MARGEN_MS = 600;

/**
 * Retira la pantalla de carga (#cc-splash de src/index.html, SPEC 04 P1/M3) cuando arranca Angular.
 * Se llama desde main.ts tanto si el bootstrap resuelve como si falla, para que nunca quede tapando la app.
 * Con movimiento reducido se quita de inmediato. Si no, el fundido (--dur-base) arranca dos cuadros después:
 * justo al resolver el bootstrap el hilo principal está ocupado y el fundido no llegaría a pintarse.
 */
export function ocultarSplash(doc: Document = document): void {
  const splash = doc.getElementById('cc-splash');
  if (!splash || splash.dataset['saliendo']) {
    return;
  }
  splash.dataset['saliendo'] = 'si';
  const ventana = doc.defaultView;
  const reducido = ventana?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (reducido || !ventana) {
    splash.remove();
    return;
  }
  const quitar = () => splash.remove();
  ventana.setTimeout(quitar, MARGEN_MS);
  ventana.requestAnimationFrame(() => ventana.requestAnimationFrame(() => {
    splash.addEventListener('transitionend', quitar, { once: true });
    splash.classList.add('cc-splash-saliendo');
  }));
}
