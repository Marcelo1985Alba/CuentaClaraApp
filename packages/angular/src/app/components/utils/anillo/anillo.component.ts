import {
  ChangeDetectionStrategy, Component, ElementRef, HostBinding, Input, NgModule, OnChanges, SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ANILLO, SIMBOLO } from '../logo/logo-paths';
import { prefersReducedMotion } from 'src/app/core/motion/reduced-motion';

export type EstadoAnillo = 'girando' | 'cerrado';

/** La C del logo: el arco A empieza en `desde` y el B termina en `desde + largo` (logo-paths.ts). */
const FINAL_A = ANILLO.desde;
const FINAL_B = ANILLO.desde + ANILLO.largo - ANILLO.arco;

/** El arco A avanza al menos esto al cerrar: frena hacia adelante aunque ya esté cerca (como splash.ts). */
const GIRO_MINIMO = 30;

/** Si se monta ya `cerrado`, los dos arcos arrancan juntos este tanto antes de A y se abren hasta la C. */
const BARRIDO_INICIAL = 90;

/** Caja del anillo completo, con el trazo (la misma que el botón del login). */
const CAJA = [
  ANILLO.cx - ANILLO.radio - ANILLO.trazo / 2,
  ANILLO.cy - ANILLO.radio - ANILLO.trazo / 2,
  ANILLO.radio * 2 + ANILLO.trazo,
  ANILLO.radio * 2 + ANILLO.trazo,
].join(' ');

/** El tilde del símbolo: la forma "neutra" (en la misma geometría de 100 unidades que el anillo). */
const TILDE = SIMBOLO.formas.find((forma) => forma.rol === 'neutro') ?? SIMBOLO.formas[SIMBOLO.formas.length - 1];

/** Ángulo (grados) según la transformación calculada: `matrix(a, b, c, d, e, f)` → atan2(b, a). */
function anguloDe(elemento: Element | null): number | null {
  if (!elemento || typeof getComputedStyle !== 'function') {
    return null;
  }
  const valores = /matrix\(([^)]+)\)/.exec(getComputedStyle(elemento).transform)?.[1].split(',').map(Number);
  return valores ? (Math.atan2(valores[1], valores[0]) * 180) / Math.PI : null;
}

/** Diferencia angular llevada a (-180°, 180°]. */
function diferencia(grados: number): number {
  return grados - 360 * Math.ceil((grados - 180) / 360);
}

/**
 * Anillo de la marca (SPEC 07, C5): la C del logo armada con dos arcos de `ANILLO.arco` grados que giran con
 * `transform` sobre `<span>` (los compone la GPU), con los keyframes `cc-anillo-giro` de _brand.scss, igual que el
 * botón del login (que conserva su propio marcado).
 *
 * - `girando`: los dos arcos giran mientras dura la carga (uno parejo y el otro acelerando y frenando).
 * - `cerrado`: "la cuenta que cierra". Los arcos frenan hacia adelante hasta la C (--dur-slow) y se traza el tilde
 *   (--dur-base, después de --dur-base): termina en 480 ms. El componente solo calcula desde dónde frena cada arco
 *   (`--cc-anillo-desde-*` / `--cc-anillo-hasta-*`); las animaciones son CSS (`cc-anillo-cierre`, `cc-anillo-tilde`).
 * - `tamano`: lado en px (por defecto 24).
 * - Colores: los arcos usan `--cc-anillo-color` y el tilde `--cc-anillo-tilde-color` (los dos, `currentColor` por
 *   defecto: en un botón toman el color del texto).
 * - Es decorativo (`aria-hidden`): el estado lo anuncia quien lo usa. Con movimiento reducido queda quieto en la C
 *   y, al cerrar, el tilde aparece sin trazo.
 * Estilos en theme/styles/_pantallas.scss.
 *
 * ```html
 * <cc-anillo [estado]="guardado ? 'cerrado' : 'girando'" [tamano]="72"></cc-anillo>
 * ```
 */
@Component({
  selector: 'cc-anillo',
  template: `
    <span class="cc-anillo-arco cc-anillo-arco-a">
      <svg [attr.viewBox]="caja" focusable="false"><circle [attr.cx]="anillo.cx" [attr.cy]="anillo.cy" [attr.r]="anillo.radio" [attr.stroke-width]="anillo.trazo" pathLength="360"></circle></svg>
    </span>
    <span class="cc-anillo-arco cc-anillo-arco-b">
      <svg [attr.viewBox]="caja" focusable="false"><circle [attr.cx]="anillo.cx" [attr.cy]="anillo.cy" [attr.r]="anillo.radio" [attr.stroke-width]="anillo.trazo" pathLength="360"></circle></svg>
    </span>
    <svg class="cc-anillo-tilde-svg" [attr.viewBox]="caja" focusable="false">
      <path class="cc-anillo-tilde" [attr.d]="tilde.d" [attr.stroke-width]="tilde.anchoTrazo" pathLength="1"></path>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnilloComponent implements OnChanges {
  @Input() estado: EstadoAnillo = 'girando';

  /** Lado en px. */
  @Input() tamano = 24;

  @HostBinding('attr.aria-hidden') readonly oculto = 'true';

  @HostBinding('attr.data-estado') estadoActual: EstadoAnillo = 'girando';

  @HostBinding('style.--cc-anillo-a') readonly anguloA = `${FINAL_A}deg`;

  @HostBinding('style.--cc-anillo-b') readonly anguloB = `${FINAL_B}deg`;

  @HostBinding('style.--cc-anillo-arco') readonly largoArco = `${ANILLO.arco}`;

  @HostBinding('style.width.px')
  @HostBinding('style.height.px')
  lado = 24;

  readonly anillo = ANILLO;

  readonly caja = CAJA;

  readonly tilde = TILDE;

  constructor(private host: ElementRef<HTMLElement>) { }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tamano']) {
      this.lado = this.tamano;
    }
    if (changes['estado'] && this.estado !== this.estadoActual) {
      if (this.estado === 'cerrado') {
        this.prepararCierre(changes['estado'].firstChange);
      }
      this.estadoActual = this.estado;
    }
  }

  /**
   * Antes de pasar a `cerrado`: desde dónde y hasta dónde frena cada arco, siempre hacia adelante, superpuestos en
   * la C (mismo criterio que la pantalla de carga, core/brand/splash.ts).
   */
  private prepararCierre(primeraVez: boolean): void {
    const host = this.host.nativeElement;
    const a = primeraVez ? null : anguloDe(host.querySelector('.cc-anillo-arco-a'));
    const b = primeraVez ? null : anguloDe(host.querySelector('.cc-anillo-arco-b'));
    const a0 = a ?? FINAL_A - BARRIDO_INICIAL;
    const b0 = b === null ? a0 : a0 - diferencia(a0 - b);
    let aF = prefersReducedMotion() ? FINAL_A : FINAL_A + 360 * Math.ceil((a0 + GIRO_MINIMO - FINAL_A) / 360);
    if (aF + (FINAL_B - FINAL_A) <= b0) {
      aF += 360;
    }
    const bF = aF + (FINAL_B - FINAL_A);
    host.style.setProperty('--cc-anillo-desde-a', `${a0}deg`);
    host.style.setProperty('--cc-anillo-desde-b', `${b0}deg`);
    host.style.setProperty('--cc-anillo-hasta-a', `${aF}deg`);
    host.style.setProperty('--cc-anillo-hasta-b', `${bF}deg`);
  }
}

@NgModule({
  imports: [CommonModule],
  declarations: [AnilloComponent],
  exports: [AnilloComponent],
})
export class AnilloModule { }
