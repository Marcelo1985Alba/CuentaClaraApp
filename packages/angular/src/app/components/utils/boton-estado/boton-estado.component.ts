import {
  ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, NgModule, OnChanges, OnDestroy, Output,
  SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DxButtonModule, DxButtonTypes } from 'devextreme-angular/ui/button';
import { AnilloModule } from '../anillo/anillo.component';

export type EstadoBoton = 'inicial' | 'cargando' | 'exito';

/** Cuánto se ve el check antes de volver a `inicial` (SPEC 07, C4). */
export const EXITO_BOTON_MS = 1200;

/**
 * Botón con estado (SPEC 07, C4): envuelve un `dx-button` y muestra el anillo de la marca mientras guarda.
 * - `inicial`: el ícono y el texto.
 * - `cargando`: `cc-anillo` girando en lugar del ícono; el nombre accesible suma "Guardando…" (texto solo para
 *   lectores de pantalla) y el botón queda `aria-busy`. Sigue habilitado para no perder el foco, pero los clics se
 *   ignoran (también en `exito`).
 * - `exito`: el anillo se cierra con el check (≤ 600 ms) y, a los 1,2 s, el botón vuelve solo a `inicial` y lo
 *   avisa con `estadoChange` (sirve para `[(estado)]`).
 * El anillo es el mismo nodo en `cargando` y en `exito`, para que el giro no se reinicie antes de cerrar.
 * El nombre accesible es el texto visible (sin `aria-label`): por eso el `dx-button` no recibe `text` ni `icon`. Si el
 * texto solo no alcanza (los ejemplos de Importar: "Ejemplo PDF de Getnet"), `etiqueta` lo reemplaza y, en
 * `cargando`, suma el `textoCargando`.
 * Variantes (SPEC 13, B2): los `tipo` / `modo` del SPEC 10 (primario, secundario, terciario y peligro). El anillo toma
 * el color del texto del botón y el éxito es esmeralda (theme/styles/_botones.scss).
 *
 * ```html
 * <cc-boton-estado
 *   class="cc-confirmar"
 *   texto="Confirmar y guardar" i18n-texto icono="save" tipo="default"
 *   [(estado)]="estadoGuardar" [deshabilitado]="!preview"
 *   (pulsar)="confirmar($event)"
 * ></cc-boton-estado>
 * ```
 * `pulsar` emite el `ClickEvent` del `dx-button` (con `e.element`, para un Morph) solo en `inicial`.
 * Enter y Espacio los atiende el componente (`alTeclear`): con `template`, DevExtreme activa el botón con
 * `contentRef.current.click()` sobre un nodo que Angular ya reemplazó, y la tecla no hacía nada (SPEC 11, S11-D1).
 * Estilos en theme/styles/_pantallas.scss.
 */
@Component({
  selector: 'cc-boton-estado',
  template: `
    <dx-button
      [type]="tipo"
      [stylingMode]="modo"
      [disabled]="deshabilitado"
      [width]="ancho"
      [elementAttr]="atributos"
      template="contenido"
      (onClick)="alPulsar($event)"
      (keydown)="alTeclear($event)"
    >
      <div *dxTemplate="let datos of 'contenido'" class="cc-boton-estado-contenido">
        <span *ngIf="icono || estadoActual !== 'inicial'" class="cc-boton-estado-marca" aria-hidden="true">
          <i *ngIf="estadoActual === 'inicial'" class="dx-icon dx-icon-{{ icono }}"></i>
          <cc-anillo
            *ngIf="estadoActual !== 'inicial'"
            [estado]="estadoActual === 'exito' ? 'cerrado' : 'girando'"
            [tamano]="18"
          ></cc-anillo>
        </span>
        <span class="dx-button-text">{{ texto }}</span>
        <span *ngIf="estadoActual === 'cargando'" class="cc-sr-only">{{ textoCargando }}</span>
      </div>
    </dx-button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BotonEstadoComponent implements OnChanges, OnDestroy {
  /** Texto visible y nombre accesible, ya traducido. */
  @Input() texto = '';

  /** Ícono de DevExtreme (`save`, `plus`, …) en `inicial`. Opcional. */
  @Input() icono = '';

  /** `type` del `dx-button`. */
  @Input() tipo: DxButtonTypes.ButtonType = 'default';

  @Input() estado: EstadoBoton = 'inicial';

  /** `stylingMode` del `dx-button`. */
  @Input() modo: DxButtonTypes.ButtonStyle = 'contained';

  @Input() deshabilitado = false;

  /** `width` del `dx-button` (por ejemplo, `'100%'`). */
  @Input() ancho: number | string | undefined = undefined;

  /** Nombre accesible, si el texto visible no alcanza (SPEC 13, B2). Vacío: el texto visible. */
  @Input() etiqueta = '';

  /** Id de una nota que explica el botón (`aria-describedby`), como la de "Borrar" deshabilitado. */
  @Input() descripcion = '';

  /** Lo que anuncia el lector de pantalla en `cargando` ("Enviando…" en un anuncio, SPEC 11). */
  @Input() textoCargando = $localize`Guardando…`;

  /** Clic en `inicial` (en `cargando` y `exito` se ignora). */
  @Output() pulsar = new EventEmitter<DxButtonTypes.ClickEvent>();

  /** Vuelta automática a `inicial` después del éxito. */
  @Output() estadoChange = new EventEmitter<EstadoBoton>();

  estadoActual: EstadoBoton = 'inicial';

  atributos: Record<string, string | null> = BotonEstadoComponent.atributosPara('inicial', false, '', '', '');

  private vuelta = 0;

  /**
   * `true` durante la tarea en la que se emitió `pulsar`: si DevExtreme también llegara a disparar el clic por la misma
   * tecla, no se emite dos veces. Se libera con un `setTimeout(0)`, así cada clic o tecla nueva cuenta.
   */
  private pulsoEnCurso = false;

  constructor(private cambios: ChangeDetectorRef) { }

  /**
   * Clases y ARIA del `dx-button`: van por `elementAttr` porque DevExtreme repinta las clases del botón en cada
   * cambio. Sin `text` ni `icon`, DevExtreme no pone `dx-button-has-text` / `dx-button-has-icon`: se agregan acá para
   * conservar los rellenos de Fluent. No se toca `aria-disabled` (lo maneja DevExtreme con `disabled`).
   */
  private static atributosPara(
    estado: EstadoBoton, conIcono: boolean, etiqueta: string, textoCargando: string, descripcion: string,
  ): Record<string, string | null> {
    const clases = ['cc-boton-estado-boton', 'dx-button-has-text'];
    if (conIcono || estado !== 'inicial') {
      clases.push('dx-button-has-icon');
    }
    // `aria-busy` va siempre: DevExtreme no borra los atributos que dejan de estar en `elementAttr`, solo los que
    // llegan en null (si no, el botón quedaba `aria-busy="true"` para siempre después de la primera espera).
    const atributos: Record<string, string | null> = {
      class: clases.join(' '), 'data-estado': estado, 'aria-busy': estado === 'cargando' ? 'true' : null,
    };
    if (descripcion) {
      atributos['aria-describedby'] = descripcion;
    }
    if (etiqueta) {
      atributos['aria-label'] = estado === 'cargando' ? `${etiqueta} ${textoCargando}` : etiqueta;
    }
    return atributos;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['estado'] || changes['icono'] || changes['etiqueta'] || changes['descripcion']) {
      this.aplicar(this.estado);
    }
  }

  ngOnDestroy(): void {
    window.clearTimeout(this.vuelta);
  }

  alPulsar(e: DxButtonTypes.ClickEvent): void {
    if (this.estadoActual === 'inicial' && !this.deshabilitado && !this.pulsoEnCurso) {
      this.pulsoEnCurso = true;
      window.setTimeout(() => { this.pulsoEnCurso = false; });
      this.pulsar.emit(e);
    }
  }

  /** Enter y Espacio activan el botón, como en un `<button>` (ver la nota de la clase). */
  alTeclear(evento: KeyboardEvent): void {
    if ((evento.key !== 'Enter' && evento.key !== ' ') || evento.repeat || evento.altKey || evento.ctrlKey || evento.metaKey) {
      return;
    }
    evento.preventDefault();
    const elemento = evento.currentTarget as HTMLElement;
    this.alPulsar({ element: elemento, event: evento } as unknown as DxButtonTypes.ClickEvent);
  }

  private aplicar(estado: EstadoBoton): void {
    window.clearTimeout(this.vuelta);
    this.estadoActual = estado;
    this.atributos = BotonEstadoComponent.atributosPara(
      estado, !!this.icono, this.etiqueta, this.textoCargando, this.descripcion,
    );
    if (estado === 'exito') {
      this.vuelta = window.setTimeout(() => {
        this.estado = 'inicial';
        this.aplicar('inicial');
        this.estadoChange.emit('inicial');
        this.cambios.markForCheck();
      }, EXITO_BOTON_MS);
    }
  }
}

@NgModule({
  imports: [CommonModule, DxButtonModule, AnilloModule],
  declarations: [BotonEstadoComponent],
  exports: [BotonEstadoComponent],
})
export class BotonEstadoModule { }
