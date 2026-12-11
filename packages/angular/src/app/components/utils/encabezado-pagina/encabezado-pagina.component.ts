import { ChangeDetectionStrategy, Component, Input, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Encabezado común de las pantallas (SPEC 07, C1): el único `h1` de la pantalla, una línea de descripción, las
 * acciones principales a la derecha y una fila de filtros opcional debajo. Entra con `.cc-stagger`.
 *
 * ```html
 * <cc-encabezado-pagina titulo="Historial" i18n-titulo descripcion="…" i18n-descripcion>
 *   <dx-button acciones type="default" stylingMode="contained" text="Importar liquidación" …></dx-button>
 *   <dx-button acciones [elementAttr]="{ class: cargando ? 'cc-actualizar cc-girando' : 'cc-actualizar' }" …></dx-button>
 *   <div filtros>…</div>
 * </cc-encabezado-pagina>
 * ```
 *
 * Se compacta al desplazar (el título baja de tamaño y la descripción se funde y se pliega) con scroll-driven
 * animations, sin JS:
 * - en una pantalla con scroll propio (Importar), se ata al scroll de la página (`scroll(nearest block)`) y el
 *   encabezado queda pegado arriba (`position: sticky`);
 * - en una pantalla de grilla, el contenedor lleva `.cc-pantalla-grilla` (declara `timeline-scope`) y la grilla va
 *   dentro de `.cc-grilla-zona`: el scroll de sus filas (`scroll-timeline: --cc-encabezado-scroll`) mueve el encabezado.
 * Sin soporte (`@supports not (animation-timeline: scroll())`) queda fijo, sin compactar.
 * Estilos en theme/styles/_pantallas.scss.
 */
@Component({
  selector: 'cc-encabezado-pagina',
  template: `
    <header class="cc-encabezado cc-stagger">
      <div class="cc-encabezado-texto">
        <h1 class="cc-encabezado-titulo">{{ titulo }}</h1>
        <div *ngIf="descripcion" class="cc-encabezado-bajada">
          <p class="cc-encabezado-descripcion">{{ descripcion }}</p>
        </div>
      </div>
      <div class="cc-encabezado-acciones"><ng-content select="[acciones]"></ng-content></div>
      <div class="cc-encabezado-filtros"><ng-content select="[filtros]"></ng-content></div>
    </header>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EncabezadoPaginaComponent {
  /** Título de la pantalla, ya traducido (el `h1`). */
  @Input() titulo = '';

  /** Una línea que explica la pantalla. Opcional. */
  @Input() descripcion = '';
}

@NgModule({
  imports: [CommonModule],
  declarations: [EncabezadoPaginaComponent],
  exports: [EncabezadoPaginaComponent],
})
export class EncabezadoPaginaModule { }
