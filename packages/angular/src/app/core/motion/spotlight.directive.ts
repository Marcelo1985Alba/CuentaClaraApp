import {
  Directive, ElementRef, NgModule, NgZone, OnDestroy, OnInit,
} from '@angular/core';

/**
 * Spotlight (SPEC 05, M2): escribe --cc-spot-x / --cc-spot-y (px) sobre el host al mover el puntero, una vez por
 * cuadro, y marca el host con .cc-spot-activo mientras el puntero está adentro. El brillo lo pinta _auth.scss.
 * No hace nada con reduced motion ni sin un puntero fino con hover (táctil). Corre fuera de Angular: no dispara
 * detección de cambios.
 */
@Directive({ selector: '[ccSpotlight]' })
export class SpotlightDirective implements OnInit, OnDestroy {
  private cuadro = 0;

  private x = 0;

  private y = 0;

  private quitar: (() => void) | null = null;

  constructor(private host: ElementRef<HTMLElement>, private zone: NgZone) { }

  ngOnInit(): void {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const punteroFino = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!punteroFino || reducido) {
      return;
    }

    const el = this.host.nativeElement;
    const mover = (evento: PointerEvent) => {
      const caja = el.getBoundingClientRect();
      this.x = evento.clientX - caja.left;
      this.y = evento.clientY - caja.top;
      if (!this.cuadro) {
        this.cuadro = requestAnimationFrame(() => {
          this.cuadro = 0;
          el.style.setProperty('--cc-spot-x', `${Math.round(this.x)}px`);
          el.style.setProperty('--cc-spot-y', `${Math.round(this.y)}px`);
        });
      }
    };
    const entrar = () => el.classList.add('cc-spot-activo');
    const salir = () => el.classList.remove('cc-spot-activo');

    this.zone.runOutsideAngular(() => {
      el.addEventListener('pointermove', mover, { passive: true });
      el.addEventListener('pointerenter', entrar);
      el.addEventListener('pointerleave', salir);
    });
    this.quitar = () => {
      el.removeEventListener('pointermove', mover);
      el.removeEventListener('pointerenter', entrar);
      el.removeEventListener('pointerleave', salir);
    };
  }

  ngOnDestroy(): void {
    this.quitar?.();
    if (this.cuadro) {
      cancelAnimationFrame(this.cuadro);
    }
  }
}

@NgModule({
  declarations: [SpotlightDirective],
  exports: [SpotlightDirective],
})
export class SpotlightModule { }
