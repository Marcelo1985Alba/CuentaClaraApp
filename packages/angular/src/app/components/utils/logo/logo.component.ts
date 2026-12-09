import {
  ChangeDetectionStrategy, Component, HostBinding, Input, NgModule, OnChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LOCKUPS, SIMBOLO, WORDMARK } from './logo-paths';

export type LogoVariante = 'horizontal' | 'vertical' | 'simbolo';
export type LogoTono = 'fondo-oscuro' | 'fondo-claro' | 'mono';
export type LogoMovimiento = 'ninguno' | 'entrada' | 'hover';

const REMATES = { recto: 'butt', redondo: 'round' } as const;

/** Las formas del símbolo, listas para el template (la geometría sale de logo-paths.ts). */
const FORMAS = SIMBOLO.formas.map((forma, indice) => ({
  d: forma.d,
  indice,
  anchoTrazo: forma.anchoTrazo ?? null,
  remate: forma.anchoTrazo ? REMATES[forma.remate ?? 'redondo'] : null,
  clase: `cc-logo-forma cc-logo-forma-${forma.animacion} cc-logo-${forma.rol}`,
}));

const medidas = (viewBox: string): [number, number] => {
  const [, , ancho, alto] = viewBox.split(' ').map(Number);
  return [ancho, alto];
};

/**
 * Logo de CuentaClara (SPEC 04, A1): SVG inline generado por `npm run brand` desde tools/brand/logo.mjs.
 * - `variante`: horizontal (símbolo + nombre), vertical o solo el símbolo;
 * - `tono`: según el fondo; `mono` toma el color del texto (currentColor);
 * - `movimiento`: `entrada` (se dibuja al montarse) o `hover` (el tilde se marca al pasar el mouse);
 * - `alto`: en px; el ancho sale del viewBox.
 * Los colores, las animaciones y el movimiento reducido están en theme/styles/_brand.scss.
 * El nombre accesible ("CuentaClara") no se traduce: es un nombre propio.
 */
@Component({
  selector: 'cc-logo',
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      [attr.viewBox]="viewBox"
      [attr.width]="ancho"
      [attr.height]="alto"
      aria-hidden="true"
      focusable="false"
    >
      <g [attr.transform]="transformSimbolo">
        <path
          *ngFor="let forma of formas"
          [attr.class]="forma.clase"
          [attr.d]="forma.d"
          [attr.fill]="forma.anchoTrazo ? 'none' : 'currentColor'"
          [attr.stroke]="forma.anchoTrazo ? 'currentColor' : null"
          [attr.stroke-width]="forma.anchoTrazo"
          [attr.stroke-linecap]="forma.remate"
          [attr.stroke-linejoin]="forma.anchoTrazo ? 'round' : null"
          [attr.pathLength]="forma.anchoTrazo ? 1 : null"
          [style.--i]="forma.indice"
        ></path>
      </g>
      <g *ngIf="transformWordmark" [attr.transform]="transformWordmark">
        <g class="cc-logo-wordmark">
          <path class="cc-logo-texto" fill="currentColor" [attr.d]="wordmark"></path>
        </g>
      </g>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LogoComponent implements OnChanges {
  @Input() variante: LogoVariante = 'horizontal';

  @Input() tono: LogoTono = 'fondo-oscuro';

  @Input() movimiento: LogoMovimiento = 'ninguno';

  @Input() alto = 32;

  @HostBinding('attr.role') readonly rol = 'img';

  @HostBinding('attr.aria-label') readonly nombre = 'CuentaClara';

  @HostBinding('class') clases = '';

  readonly formas = FORMAS;

  readonly wordmark = WORDMARK.d;

  viewBox = '';

  ancho = 0;

  transformSimbolo: string | null = null;

  transformWordmark: string | null = null;

  constructor() {
    this.actualizar();
  }

  ngOnChanges(): void {
    this.actualizar();
  }

  private actualizar(): void {
    const lockup = this.variante === 'simbolo' ? null : LOCKUPS[this.variante];
    this.viewBox = lockup?.viewBox ?? SIMBOLO.viewBox;
    this.transformSimbolo = lockup?.simbolo ?? null;
    this.transformWordmark = lockup?.wordmark ?? null;
    const [ancho, alto] = medidas(this.viewBox);
    this.ancho = Math.round((ancho / alto) * this.alto * 100) / 100;
    this.clases = `cc-logo cc-logo-${this.variante} cc-logo-${this.tono} cc-logo-${this.movimiento}`;
  }
}

@NgModule({
  imports: [CommonModule],
  declarations: [LogoComponent],
  exports: [LogoComponent],
})
export class LogoModule { }
