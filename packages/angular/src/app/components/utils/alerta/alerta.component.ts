import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgModule,
} from '@angular/core';
import { CommonModule } from '@angular/common';

export type TipoAlerta = 'info' | 'exito' | 'aviso' | 'error';

/**
 * Alerta en línea (SPEC 13, M5): un mensaje que convive con el contenido de la pantalla (un error de carga, una
 * diferencia de cuadre, "solo lectura"). Reemplaza a `cc-admin-alerta`, `cc-alerta-error` / `-aviso` / `-ok`,
 * `cc-usuarios-mas-error`, `cc-kpis-error`, `cc-notificaciones-error`, `cc-cuenta-error` y `cc-banda-lectura`.
 *
 * - `tipo` elige el ícono y el tinte (superficie al 6 % y borde al 35 % del color del tipo); `icono` pone un ícono
 *   de DevExtreme en lugar del del tipo (el candado del Plan de cuentas).
 * - `rol`: `alert` para `error` y `aviso`, `status` para `info` y `exito`, salvo que se pase otro (el Plan usa
 *   `note`).
 * - El texto va como contenido, y las acciones en el slot `[acciones]`.
 * - `aLaVista`: al aparecer, se desplaza su contenedor para que se vea (los errores de los paneles, que van arriba de
 *   un cuerpo con scroll: a 390 px quedaban fuera de la vista; S13-D11).
 * - Estilos globales en theme/styles/_mensajes.scss (`.cc-alerta`). Los íconos son los de core/avisos/iconos.ts
 *   (repetidos acá, porque Angular no deja pasar `<svg>` por `[innerHTML]`).
 */
@Component({
  selector: 'cc-alerta',
  template: `
    <div class="cc-alerta" [attr.data-tipo]="tipo" [attr.role]="rolEfectivo">
      <span class="cc-alerta-icono" aria-hidden="true">
        <i *ngIf="icono; else iconoDelTipo" class="dx-icon dx-icon-{{ icono }}"></i>
        <ng-template #iconoDelTipo>
          <ng-container [ngSwitch]="tipo">
            <svg *ngSwitchCase="'exito'" viewBox="0 0 20 20" width="20" height="20" focusable="false" fill="none" stroke="currentColor"
              stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10" cy="10" r="7.75" /><path d="M6.75 10.25l2.25 2.25 4.25-4.75" />
            </svg>
            <svg *ngSwitchCase="'aviso'" viewBox="0 0 20 20" width="20" height="20" focusable="false" fill="none" stroke="currentColor"
              stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <path d="M8.6 3.6 2.4 14.4a1.6 1.6 0 0 0 1.4 2.4h12.4a1.6 1.6 0 0 0 1.4-2.4L11.4 3.6a1.6 1.6 0 0 0-2.8 0z" />
              <path d="M10 7.75v3.75" /><path d="M10 14v.01" stroke-width="2.25" />
            </svg>
            <svg *ngSwitchCase="'error'" viewBox="0 0 20 20" width="20" height="20" focusable="false" fill="none" stroke="currentColor"
              stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10" cy="10" r="7.75" /><path d="M7.5 7.5l5 5M12.5 7.5l-5 5" />
            </svg>
            <svg *ngSwitchDefault viewBox="0 0 20 20" width="20" height="20" focusable="false" fill="none" stroke="currentColor"
              stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10" cy="10" r="7.75" /><path d="M10 9.25v4.5" /><path d="M10 6.5v.01" stroke-width="2.25" />
            </svg>
          </ng-container>
        </ng-template>
      </span>
      <div class="cc-alerta-cuerpo">
        <p *ngIf="titulo" class="cc-alerta-titulo">{{ titulo }}</p>
        <div class="cc-alerta-texto"><ng-content></ng-content></div>
        <div class="cc-alerta-acciones"><ng-content select="[acciones]"></ng-content></div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertaComponent implements AfterViewInit {
  @Input() tipo: TipoAlerta = 'info';

  @Input() titulo = '';

  /** Ícono de DevExtreme en lugar del del tipo (sin el prefijo `dx-icon-`). */
  @Input() icono = '';

  /** `null`: según el tipo (M5). */
  @Input() rol: 'alert' | 'status' | 'note' | null = null;

  /** Al aparecer, se desplaza su contenedor para que se vea. */
  @Input() aLaVista = false;

  constructor(private elemento: ElementRef<HTMLElement>) { }

  get rolEfectivo(): string {
    return this.rol ?? (this.tipo === 'error' || this.tipo === 'aviso' ? 'alert' : 'status');
  }

  ngAfterViewInit(): void {
    if (this.aLaVista) {
      this.elemento.nativeElement.scrollIntoView?.({ block: 'nearest' });
    }
  }
}

@NgModule({
  imports: [CommonModule],
  declarations: [AlertaComponent],
  exports: [AlertaComponent],
})
export class AlertaModule { }
