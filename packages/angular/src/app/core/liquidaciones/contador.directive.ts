import {
  Directive, ElementRef, Input, NgModule, NgZone, OnChanges, OnDestroy, Renderer2,
} from '@angular/core';
import { prefersReducedMotion } from 'src/app/core/motion/reduced-motion';
import { formatEntero, formatImporte } from './liquidaciones.formato';

/** Cómo se escribe el número: importe con 2 decimales (por defecto) o cantidad entera (KPIs del historial). */
export type FormatoContador = 'importe' | 'entero';

/** Duración del conteo si el token CSS no se puede leer (igual a --dur-slow de _motion.scss). */
const DURACION_POR_DEFECTO_MS = 420;

/** Lee un token de duración de _motion.scss (`420ms`, `0.42s`) en milisegundos. */
function leerDuracionMs(token: string): number {
  if (typeof document === 'undefined') {
    return DURACION_POR_DEFECTO_MS;
  }
  const valor = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const numero = parseFloat(valor);
  if (Number.isNaN(numero)) {
    return DURACION_POR_DEFECTO_MS;
  }
  return valor.endsWith('ms') ? numero : numero * 1000;
}

/** Desaceleración exponencial, como --ease-out: sale rápido y frena suave. */
function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - 2 ** (-10 * t);
}

/**
 * Conteo animado de un importe (SPEC 03, A5): el número sube desde el valor anterior (0 la primera vez) hasta el
 * nuevo, con el mismo formato que el pipe `ccImporte`. Corre fuera de la zona de Angular con requestAnimationFrame.
 *
 * - Con `prefers-reduced-motion: reduce` (o la pestaña oculta) muestra el valor final de inmediato.
 * - Los lectores de pantalla leen siempre el valor final: el número que cambia va en un span `aria-hidden` y el
 *   final, en uno `.cc-sr-only`.
 *
 * Uso: `<span class="cc-total-valor" [ccContador]="totales.importeBruto"></span>`
 * Cantidades: `<span [ccContador]="resumen.cantidad" ccContadorFormato="entero"></span>`
 */
@Directive({ selector: '[ccContador]' })
export class ContadorDirective implements OnChanges, OnDestroy {
  @Input('ccContador') valor: number | null | undefined;

  /** Token de duración de _motion.scss. */
  @Input() ccContadorDuracion = '--dur-slow';

  @Input() ccContadorFormato: FormatoContador = 'importe';

  private visible: HTMLElement;

  private lector: HTMLElement;

  private mostrado: number | null = null;

  private frame = 0;

  constructor(private el: ElementRef<HTMLElement>, private renderer: Renderer2, private zone: NgZone) {
    this.visible = this.renderer.createElement('span');
    this.renderer.setAttribute(this.visible, 'aria-hidden', 'true');
    this.lector = this.renderer.createElement('span');
    this.renderer.addClass(this.lector, 'cc-sr-only');
    this.renderer.appendChild(this.el.nativeElement, this.visible);
    this.renderer.appendChild(this.el.nativeElement, this.lector);
  }

  ngOnChanges(): void {
    const destino = this.valor ?? null;
    this.lector.textContent = this.formatear(destino);
    cancelAnimationFrame(this.frame);

    const desde = this.mostrado ?? 0;
    const sinAnimacion = destino === null
      || destino === desde
      || prefersReducedMotion()
      || (typeof document !== 'undefined' && document.hidden);
    if (sinAnimacion) {
      this.pintar(destino);
      return;
    }

    const duracion = leerDuracionMs(this.ccContadorDuracion);
    this.zone.runOutsideAngular(() => {
      let inicio: number | null = null;
      const paso = (ahora: number) => {
        inicio ??= ahora;
        const t = Math.min(1, (ahora - inicio) / duracion);
        if (t >= 1) {
          this.pintar(destino);
          return;
        }
        this.pintar(desde + (destino - desde) * easeOutExpo(t));
        this.frame = requestAnimationFrame(paso);
      };
      this.frame = requestAnimationFrame(paso);
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private pintar(valor: number | null): void {
    this.mostrado = valor;
    this.visible.textContent = this.formatear(valor === null ? null : Math.round(valor * 100) / 100);
  }

  private formatear(valor: number | null): string {
    return this.ccContadorFormato === 'entero' ? formatEntero(valor) : formatImporte(valor);
  }
}

@NgModule({
  declarations: [ContadorDirective],
  exports: [ContadorDirective],
})
export class ContadorModule { }
