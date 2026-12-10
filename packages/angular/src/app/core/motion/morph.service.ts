import { ApplicationRef, Injectable, NgZone } from '@angular/core';
import type dxPopup from 'devextreme/ui/popup';
import { prefersReducedMotion } from './reduced-motion';

export const MORPH_NAME = 'cc-morph';

/** Clase en <html> mientras dura un Morph: apaga la transición de página (cc-page) y el fundido de la raíz. */
export const MORPHING_CLASS = 'cc-morphing';

interface ViewTransitionLike {
  finished: Promise<void>;
}

type DocumentWithViewTransitions = Document & {
  startViewTransition?: (update: () => Promise<void> | void) => ViewTransitionLike;
};

/**
 * Morph (SPEC 02, M4): un elemento de origen se estira hasta convertirse en el destino,
 * usando la View Transitions API. Sin soporte o con movimiento reducido solo ejecuta la actualización.
 */
@Injectable({ providedIn: 'root' })
export class MorphService {
  constructor(private zone: NgZone, private appRef: ApplicationRef) {}

  get supported(): boolean {
    return typeof (document as DocumentWithViewTransitions).startViewTransition === 'function'
      && !prefersReducedMotion();
  }

  /**
   * @param source elemento que se transforma (botón, fila…).
   * @param update abre el destino. Debe mostrarlo sin animación propia (con el renderizado suspendido
   *               las animaciones CSS no avanzan); puede devolver una promesa.
   * @param target devuelve el elemento destino una vez abierto.
   */
  async run(
    source: Element | null | undefined,
    update: () => void | Promise<void>,
    target: () => Element | null | undefined,
  ): Promise<void> {
    const doc = document as DocumentWithViewTransitions;

    if (!source || !this.supported || !doc.startViewTransition) {
      await this.zone.run(update);
      return;
    }

    const sourceEl = source as HTMLElement;
    let targetEl: HTMLElement | null = null;
    sourceEl.style.setProperty('view-transition-name', MORPH_NAME);
    document.documentElement.classList.add(MORPHING_CLASS);

    const transition = doc.startViewTransition(async () => {
      sourceEl.style.removeProperty('view-transition-name');
      await this.zone.run(async () => {
        const pending = update();
        this.appRef.tick();
        await pending;
      });
      targetEl = (await this.waitFor(target)) as HTMLElement | null;
      targetEl?.style.setProperty('view-transition-name', MORPH_NAME);
    });

    try {
      await transition.finished;
    } catch {
      // Transición abortada (otra navegación, pestaña oculta…): el destino igual quedó abierto.
    } finally {
      document.documentElement.classList.remove(MORPHING_CLASS);
      sourceEl.style.removeProperty('view-transition-name');
      (targetEl as HTMLElement | null)?.style.removeProperty('view-transition-name');
    }
  }

  /**
   * Morph hacia un dx-popup: apaga la animación propia del popup mientras dura el Morph
   * (si no, el destino se mediría a mitad de su animación) y la restaura al terminar.
   *
   * Sin animación de entrada, DevExtreme no toca la opacidad del contenido, y el fundido del cierre anterior la deja
   * en `opacity: 0` en línea: la segunda apertura quedaba invisible (Impeccable, SPEC 07, F1). Por eso el contenido
   * se vuelve a mostrar al medirlo y al terminar.
   * @param wrapperClass clase del wrapperAttr del popup, para encontrar su contenido.
   */
  async toPopup(source: Element | null | undefined, popup: dxPopup | undefined, open: () => void, wrapperClass: string): Promise<void> {
    if (!popup || !this.supported) {
      await this.zone.run(open);
      return;
    }
    const contenido = () => {
      const el = document.querySelector<HTMLElement>(`.${wrapperClass} .dx-overlay-content`);
      el?.style.removeProperty('opacity');
      return el;
    };
    const animation = popup.option('animation');
    popup.option('animation', null as unknown as typeof animation);
    try {
      await this.run(source, open, contenido);
    } finally {
      popup.option('animation', animation);
      contenido();
    }
  }

  /** Espera (como mucho `timeoutMs`) a que el destino exista y tenga tamaño. */
  private waitFor(target: () => Element | null | undefined, timeoutMs = 800): Promise<Element | null> {
    const start = performance.now();
    return new Promise((resolve) => {
      const check = () => {
        const el = target();
        if (el && el.getBoundingClientRect().width > 0) {
          resolve(el);
        } else if (performance.now() - start > timeoutMs) {
          resolve(el ?? null);
        } else {
          // setTimeout y no requestAnimationFrame: durante la transición el navegador suspende el renderizado.
          setTimeout(check, 16);
        }
      };
      check();
    });
  }
}
