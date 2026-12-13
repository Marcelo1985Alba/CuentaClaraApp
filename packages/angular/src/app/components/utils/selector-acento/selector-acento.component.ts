import {
  Component, EventEmitter, Input, NgModule, Output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ACENTOS, claveAcento } from 'src/app/core/apariencia/acentos';
import { IdAcento } from 'src/app/core/apariencia/apariencia';

/** La primera opción (`null`): "Predeterminado (Esmeralda)", "El de tu empresa (Azul)" o "Sin color". */
export interface OpcionAcentoNula {
  nombre: string;
  /** El color que muestra la muestra; `null`: una muestra vacía, tachada ("Sin color"). */
  muestra: IdAcento | null;
}

let siguiente = 0;

/**
 * Muestras de color (SPEC 12, I2 e I3): un `radiogroup` de radios nativos, con el nombre visible debajo de cada muestra
 * (el color no es la única pista). Los usan la sección "Apariencia" de Mi cuenta y el campo "Color" de `cliente-panel`.
 *
 * Son radios nativos y no un widget de DevExtreme (SPEC 11: un widget que cambia `disabled` o `readOnly` pierde el foco):
 * las flechas los recorren y eligen, y mientras se guarda (`soloLectura`) se ignoran los cambios sin deshabilitarlos.
 * Las muestras usan `--cc-muestra-<id>` (variables-mixin.scss), que siguen al modo. Estilos en
 * theme/styles/_apariencia.scss.
 */
@Component({
  selector: 'cc-selector-acento',
  template: `
    <div
      class="cc-acentos"
      role="radiogroup"
      [attr.aria-labelledby]="etiquetaId"
      [attr.aria-describedby]="descripcionId"
      [attr.aria-readonly]="soloLectura || null"
    >
      <label class="cc-acento-opcion" [attr.data-acento]="'ninguno'">
        <input
          type="radio"
          class="cc-acento-radio"
          [name]="nombre"
          value=""
          [checked]="valor === null"
          (change)="elegir(null, $event)"
        />
        <span
          class="cc-acento-muestra"
          [attr.data-vacia]="opcionNula.muestra ? null : 'si'"
          [style.background-color]="opcionNula.muestra ? muestra(opcionNula.muestra) : null"
          aria-hidden="true"
        ></span>
        <span class="cc-acento-nombre">{{ opcionNula.nombre }}</span>
      </label>
      <label *ngFor="let acento of acentos" class="cc-acento-opcion" [attr.data-acento]="clave(acento.id)">
        <input
          type="radio"
          class="cc-acento-radio"
          [name]="nombre"
          [value]="acento.id"
          [checked]="valor === acento.id"
          (change)="elegir(acento.id, $event)"
        />
        <span class="cc-acento-muestra" [style.background-color]="muestra(acento.id)" aria-hidden="true"></span>
        <span class="cc-acento-nombre">{{ acento.nombre }}</span>
      </label>
    </div>
  `,
})
export class SelectorAcentoComponent {
  @Input() valor: IdAcento | null = null;

  @Input() opcionNula: OpcionAcentoNula = { nombre: '', muestra: null };

  /** Id del texto que nombra al grupo (`aria-labelledby`). */
  @Input() etiquetaId: string | null = null;

  /** Id de una nota que lo describe (`aria-describedby`), si hay. */
  @Input() descripcionId: string | null = null;

  /**
   * Mientras un formulario guarda: se ignoran los cambios (el radio vuelve al valor de antes). No se deshabilitan: un
   * radio deshabilitado pierde el foco y cae a <body>.
   */
  @Input() soloLectura = false;

  /** `name` de los radios: uno por grupo. */
  @Input() nombre = `cc-acento-${++siguiente}`;

  @Output() valorChange = new EventEmitter<IdAcento | null>();

  readonly acentos = ACENTOS;

  clave(id: IdAcento): string {
    return claveAcento(id);
  }

  muestra(id: IdAcento): string {
    return `var(--cc-muestra-${claveAcento(id)})`;
  }

  elegir(valor: IdAcento | null, evento: Event): void {
    if (this.soloLectura) {
      const grupo = (evento.target as HTMLElement).closest('.cc-acentos');
      const anterior = grupo?.querySelector<HTMLInputElement>(`input[value="${this.valor ?? ''}"]`);
      if (anterior) {
        anterior.checked = true;
      }
      return;
    }
    if (valor !== this.valor) {
      this.valor = valor;
      this.valorChange.emit(valor);
    }
  }
}

@NgModule({
  imports: [CommonModule],
  declarations: [SelectorAcentoComponent],
  exports: [SelectorAcentoComponent],
})
export class SelectorAcentoModule { }
