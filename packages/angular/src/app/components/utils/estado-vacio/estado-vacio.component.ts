import { ChangeDetectionStrategy, Component, Input, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

export type TipoEstadoVacio = 'vacio' | 'sin-resultados' | 'error';

interface Trazo {
  d: string;
  /** Va en el color de acento (esmeralda; rojo en `error`). */
  acento?: boolean;
}

/**
 * Ilustraciones de línea (viewBox 0 0 160 120). Cada trazo se dibuja una vez, en cascada (`cc-estado-trazo`).
 * - vacio: una liquidación en blanco sobre la bandeja;
 * - sin-resultados: una lista y la lupa que no encuentra nada;
 * - error: el triángulo de advertencia.
 */
const ILUSTRACIONES: Readonly<Record<TipoEstadoVacio, readonly Trazo[]>> = {
  vacio: [
    { d: 'M58 20h34l16 16v56a4 4 0 0 1-4 4H58a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4z' },
    { d: 'M92 20v12a4 4 0 0 0 4 4h12' },
    { d: 'M66 52h28' },
    { d: 'M66 64h34' },
    { d: 'M66 76h20' },
    { d: 'M30 104h100', acento: true },
  ],
  'sin-resultados': [
    { d: 'M26 34h54' },
    { d: 'M26 50h40' },
    { d: 'M26 66h46' },
    { d: 'M104 44a22 22 0 1 1 0 44a22 22 0 1 1 0-44z' },
    { d: 'M120 82l18 18', acento: true },
    { d: 'M97 59l14 14M111 59l-14 14', acento: true },
  ],
  error: [
    { d: 'M80 22l46 78H34z' },
    { d: 'M80 50v24', acento: true },
    { d: 'M80 86v1', acento: true },
  ],
};

/**
 * Para el estado `sin-resultados` sobre una grilla (`.cc-grilla-estado.cc-grilla-estado-filas`): mide dónde empiezan
 * las filas de la `dx-data-grid` y lo escribe en `--cc-grilla-filas-arriba` de su `.cc-grilla-zona`, así el estado
 * tapa solo las filas y deja a mano la búsqueda y los encabezados. Llamarla en `onContentReady`.
 */
export function medirFilasGrilla(grilla: Element | null | undefined): void {
  const zona = grilla?.closest<HTMLElement>('.cc-grilla-zona');
  const filas = grilla?.querySelector('.dx-datagrid-rowsview');
  if (!zona || !filas) {
    return;
  }
  const arriba = Math.max(0, Math.round(filas.getBoundingClientRect().top - zona.getBoundingClientRect().top));
  zona.style.setProperty('--cc-grilla-filas-arriba', `${arriba}px`);
}

/**
 * Estado de una lista sin filas (SPEC 07, C3): `vacio` (no hay nada todavía), `sin-resultados` (los filtros no
 * encuentran nada) o `error` (la carga falló). La acción va por proyección de contenido.
 *
 * ```html
 * <cc-estado-vacio tipo="error" titulo="No pudimos cargar el historial." i18n-titulo [texto]="mensajeError">
 *   <dx-button text="Reintentar" i18n-text icon="refresh" (onClick)="cargar()"></dx-button>
 * </cc-estado-vacio>
 * ```
 * - La ilustración es decorativa (`aria-hidden`) y se traza una sola vez.
 * - El bloque es `role="status"`; en `error`, `role="alert"`.
 * - Estilos en theme/styles/_pantallas.scss (`.cc-estado`). Dentro de una pantalla de grilla, envolverlo en
 *   `.cc-grilla-estado` para que tape la zona de las filas.
 */
@Component({
  selector: 'cc-estado-vacio',
  template: `
    <div class="cc-estado" [attr.data-tipo]="tipo" [attr.role]="tipo === 'error' ? 'alert' : 'status'">
      <svg class="cc-estado-ilustracion" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
        <path
          *ngFor="let trazo of trazos; let i = index"
          class="cc-estado-trazo"
          [class.cc-estado-acento]="trazo.acento"
          [attr.d]="trazo.d"
          [style.--i]="i"
          pathLength="1"
        ></path>
      </svg>
      <h2 class="cc-estado-titulo">{{ titulo }}</h2>
      <p *ngIf="texto" class="cc-estado-texto">{{ texto }}</p>
      <div class="cc-estado-accion"><ng-content></ng-content></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstadoVacioComponent {
  @Input() tipo: TipoEstadoVacio = 'vacio';

  /** Ya traducido. */
  @Input() titulo = '';

  /** Una línea de ayuda, opcional (por ejemplo, el mensaje de la API en `error`). */
  @Input() texto: string | null = '';

  get trazos(): readonly Trazo[] {
    return ILUSTRACIONES[this.tipo] ?? ILUSTRACIONES.vacio;
  }
}

@NgModule({
  imports: [CommonModule],
  declarations: [EstadoVacioComponent],
  exports: [EstadoVacioComponent],
})
export class EstadoVacioModule { }
