import { Component, Input, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Skeleton de grilla (SPEC 02, M7): filas con brillo mientras el DataSource carga.
 * Reemplaza al load panel de DevExtreme en las grillas.
 *
 * Calca las medidas de `.cc-grilla` (SPEC 10, G12, theme/styles/_grillas.scss): encabezado de 36 px más su línea, filas
 * de 44 px (`alto`, 56 en Usuarios y Clientes) y 16 px a los costados, así la primera fila del skeleton cae donde
 * aparece la primera fila real.
 */
@Component({
  selector: 'grid-skeleton',
  template: `
    <div class="grid-skeleton" role="status" aria-busy="true" [attr.aria-label]="label" [style.--cc-skeleton-alto.px]="alto">
      <div class="grid-skeleton-row grid-skeleton-row-head">
        <span *ngFor="let col of colList" class="grid-skeleton-cell"></span>
      </div>
      <div *ngFor="let row of rowList; let i = index" class="grid-skeleton-row" [style.--row]="i">
        <span *ngFor="let col of colList" class="grid-skeleton-cell"></span>
      </div>
    </div>
  `,
  styleUrls: ['./grid-skeleton.component.scss'],
})
export class GridSkeletonComponent {
  @Input() set rows(value: number) {
    this.rowList = Array.from({ length: value });
  }

  @Input() set columns(value: number) {
    this.colList = Array.from({ length: value });
  }

  /** Alto de cada fila en px: 44 en las grillas de una línea, 56 en las de dos (Usuarios, Clientes). */
  @Input() alto = 44;

  rowList = Array.from({ length: 8 });

  colList = Array.from({ length: 5 });

  readonly label = $localize`Cargando…`;
}

@NgModule({
  imports: [CommonModule],
  declarations: [GridSkeletonComponent],
  exports: [GridSkeletonComponent],
})
export class GridSkeletonModule { }
