import {
  ChangeDetectionStrategy, ChangeDetectorRef, Component, NgModule, OnDestroy, OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { ConexionService } from 'src/app/core/pwa/conexion.service';
import { ActualizacionesService, EstadoActualizacion } from 'src/app/core/pwa/actualizaciones.service';
import { BotonEstadoModule } from '../boton-estado/boton-estado.component';

/**
 * Banda de estado de la app (SPEC 11, P5), entre el toolbar y el contenido del layout interno (no aparece en
 * `/auth/*` ni en `#/cookies`).
 * - Sin conexión (`ConexionService`): se va sola al volver la conexión.
 * - Versión nueva (`ActualizacionesService`, `VERSION_READY`): "Actualizar" activa la versión y recarga. No recarga
 *   sola, para no perder una importación a medio revisar.
 * - Irrecuperable (`unrecoverable`): "Recargar".
 * Cada banda lleva el nivel de los mensajes (SPEC 13, M5): "Sin conexión" es `aviso`, la versión nueva `info` e
 * irrecuperable `error`, con sus íconos y colores (`data-nivel`). Si están las dos, "Sin conexión" va primero. El contenedor es una región `role="status"` que existe siempre, así los
 * lectores de pantalla anuncian cada aviso cuando aparece. Estilos en theme/styles/_notificaciones.scss.
 */
@Component({
  selector: 'cc-banda-app',
  template: `
    <div class="cc-banda-app" role="status">
      <div *ngIf="!enLinea" class="cc-banda" data-tipo="sin-conexion" data-nivel="aviso">
        <svg class="cc-banda-icono" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path d="M8.6 3.6 2.4 14.4a1.6 1.6 0 0 0 1.4 2.4h12.4a1.6 1.6 0 0 0 1.4-2.4L11.4 3.6a1.6 1.6 0 0 0-2.8 0z" /><path d="M10 7.75v3.75" /><path d="M10 14v.01" />
        </svg>
        <!-- En celulares va el texto corto (theme/styles/_notificaciones.scss): la banda ocupa un renglón a 390 px. -->
        <p class="cc-banda-texto">
          <span class="cc-banda-largo" i18n>Sin conexión. Podés recorrer la app, pero nada se guarda hasta que vuelva.</span>
          <span class="cc-banda-corto" i18n>Sin conexión. Nada se guarda hasta que vuelva.</span>
        </p>
      </div>
      <div *ngIf="actualizacion === 'version-nueva'" class="cc-banda" data-tipo="version-nueva" data-nivel="info">
        <svg class="cc-banda-icono" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="10" cy="10" r="7.75" /><path d="M10 9.25v4.5" /><path d="M10 6.5v.01" />
        </svg>
        <p class="cc-banda-texto" i18n>Hay una versión nueva de CuentaClara.</p>
        <!-- Con estado (SPEC 13, B2): el anillo gira hasta que la página se recarga. -->
        <cc-boton-estado
          class="cc-banda-accion"
          texto="Actualizar"
          i18n-texto
          tipo="normal"
          modo="outlined"
          textoCargando="Actualizando…"
          i18n-textoCargando
          [estado]="actualizando ? 'cargando' : 'inicial'"
          (pulsar)="actualizar()"
        ></cc-boton-estado>
      </div>
      <div *ngIf="actualizacion === 'irrecuperable'" class="cc-banda" data-tipo="irrecuperable" data-nivel="error">
        <svg class="cc-banda-icono" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="10" cy="10" r="7.75" /><path d="M7.5 7.5l5 5M12.5 7.5l-5 5" />
        </svg>
        <p class="cc-banda-texto" i18n>La app necesita recargarse para seguir funcionando.</p>
        <dx-button
          class="cc-banda-accion"
          text="Recargar"
          i18n-text
          stylingMode="outlined"
          (onClick)="recargar()"
        ></dx-button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BandaAppComponent implements OnInit, OnDestroy {
  enLinea = true;

  actualizacion: EstadoActualizacion = 'al-dia';

  actualizando = false;

  private readonly suscripciones = new Subscription();

  constructor(
    private conexion: ConexionService,
    private actualizaciones: ActualizacionesService,
    private cambios: ChangeDetectorRef,
  ) { }

  ngOnInit(): void {
    this.suscripciones.add(this.conexion.enLinea$.subscribe((enLinea) => {
      this.enLinea = enLinea;
      this.cambios.markForCheck();
    }));
    this.suscripciones.add(this.actualizaciones.estado$.subscribe((estado) => {
      this.actualizacion = estado;
      this.cambios.markForCheck();
    }));
  }

  ngOnDestroy(): void {
    this.suscripciones.unsubscribe();
  }

  actualizar(): void {
    if (this.actualizando) {
      return;
    }
    this.actualizando = true;
    this.actualizaciones.actualizar();
  }

  recargar(): void {
    this.actualizaciones.recargar();
  }
}

@NgModule({
  imports: [BotonEstadoModule, CommonModule, DxButtonModule],
  declarations: [BandaAppComponent],
  exports: [BandaAppComponent],
})
export class BandaAppModule { }
