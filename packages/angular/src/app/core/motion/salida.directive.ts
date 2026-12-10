import {
  Directive, EmbeddedViewRef, Input, NgModule, OnDestroy, TemplateRef, ViewContainerRef,
} from '@angular/core';
import { CLASE_SKELETON_SALE, animarSalida, cancelarSalida } from './salida';

/**
 * `*ccSalida` (SPEC 07, C6): como `*ngIf`, pero al pasar a `false` el contenido sale con una animación antes de
 * quitarse del DOM. Pensada para los skeletons: `grid-skeleton` y los que vengan (KPIs, tarjetas).
 *
 * ```html
 * <grid-skeleton *ccSalida="loading" [columns]="8"></grid-skeleton>
 * <div *ccSalida="cargandoKpis; clase: 'cc-sale'" class="cc-kpi-skeleton">…</div>
 * ```
 * - Por defecto usa `cc-skeleton-sale` (fundido en --dur-fast, 150 ms); `clase` acepta otra clase de salida.
 * - Si la condición vuelve a `true` mientras sale, la salida se cancela y el mismo contenido sigue visible.
 * - Con movimiento reducido la animación dura 0 s y el contenido se quita enseguida.
 */
@Directive({ selector: '[ccSalida]' })
export class SalidaDirective implements OnDestroy {
  /** Clase de salida (`*ccSalida="x; clase: 'cc-sale'"`). */
  @Input() ccSalidaClase: string = CLASE_SKELETON_SALE;

  private vista: EmbeddedViewRef<unknown> | null = null;

  /** Cambia en cada show/hide: una salida vieja que termina tarde no quita una vista que se volvió a mostrar. */
  private turno = 0;

  constructor(private plantilla: TemplateRef<unknown>, private contenedor: ViewContainerRef) { }

  @Input() set ccSalida(mostrar: boolean | null | undefined) {
    this.turno += 1;
    if (mostrar) {
      if (this.vista) {
        cancelarSalida(this.elementos(this.vista), this.ccSalidaClase);
      } else {
        this.vista = this.contenedor.createEmbeddedView(this.plantilla);
      }
      return;
    }
    const vista = this.vista;
    if (!vista) {
      return;
    }
    const turno = this.turno;
    animarSalida(this.elementos(vista), this.ccSalidaClase).then(() => {
      if (turno !== this.turno || this.vista !== vista) {
        return;
      }
      this.contenedor.clear();
      this.vista = null;
    });
  }

  ngOnDestroy(): void {
    this.turno += 1;
  }

  private elementos(vista: EmbeddedViewRef<unknown>): Element[] {
    return vista.rootNodes.filter((nodo): nodo is Element => nodo instanceof Element);
  }
}

@NgModule({
  declarations: [SalidaDirective],
  exports: [SalidaDirective],
})
export class SalidaModule { }
