import { animate, query, stagger, style, transition, trigger } from '@angular/animations';

// Mismas curvas y tiempos que los tokens de _motion.scss (las animaciones de Angular y de DevExtreme no leen
// variables CSS): --ease-out, --stagger-step, --dur-fast, --dur-base y --dur-slow.
export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const STAGGER_STEP_MS = 40;
export const DUR_FAST_MS = 150;
export const DUR_BASE_MS = 240;
export const DUR_SLOW_MS = 420;

/**
 * Stagger: los elementos de una lista *ngFor entran en cascada, 40 ms después del anterior.
 * Uso: <div [@listStagger]="items.length"><div *ngFor="let item of items">…</div></div>
 */
export const listStagger = trigger('listStagger', [
  transition('* => *', [
    query(':enter', [
      style({ opacity: 0, transform: 'translateY(8px)' }),
      stagger(STAGGER_STEP_MS, [
        animate(`${DUR_SLOW_MS}ms ${EASE_OUT}`, style({ opacity: 1, transform: 'none' })),
      ]),
    ], { optional: true }),
  ]),
]);

/**
 * Llama a `ready` (una vez) cuando `el` se ve en pantalla. dx-tab-panel crea todas sus pestañas al cargar y las
 * deja ocultas: una lista con listStagger que pinta sus ítems recién entonces anima cuando el usuario la abre,
 * y no a escondidas. Devuelve la función que deja de observar (para ngOnDestroy).
 */
export function whenVisible(el: Element, ready: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    queueMicrotask(ready);
    return () => undefined;
  }
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      ready();
    }
  });
  observer.observe(el);
  return () => observer.disconnect();
}
