import {
  ChangeDetectionStrategy, ChangeDetectorRef, Component, NgModule, OnDestroy, OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { ConexionService } from 'src/app/core/pwa/conexion.service';
import { ActualizacionesService, EstadoActualizacion } from 'src/app/core/pwa/actualizaciones.service';

/**
 * Banda de estado de la app (SPEC 11, P5), entre el toolbar y el contenido del layout interno (no aparece en
 * `/auth/*` ni en `#/cookies`).
 * - Sin conexión (`ConexionService`): se va sola al volver la conexión.
 * - Versión nueva (`ActualizacionesService`, `VERSION_READY`): "Actualizar" activa la versión y recarga. No recarga
 *   sola, para no perder una importación a medio revisar.
 * - Irrecuperable (`unrecoverable`): "Recargar".
 * Si están las dos, "Sin conexión" va primero. El contenedor es una región `role="status"` que existe siempre, así los
 * lectores de pantalla anuncian cada aviso cuando aparece. Estilos en theme/styles/_notificaciones.scss.
 */
@Component({
  selector: 'cc-banda-app',
  template: `
    <div class="cc-banda-app" role="status">
      <div *ngIf="!enLinea" class="cc-banda" data-tipo="sin-conexion">
        <svg class="cc-banda-icono" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path d="M2.5 7.6a11 11 0 0 1 4.2-2.4M10 5a11 11 0 0 1 7.5 2.6M5 10.3a7 7 0 0 1 3-1.6M12.4 8.9A7 7 0 0 1 15 10.3M7.6 13a3.5 3.5 0 0 1 4.8 0M10 16.2v.1M3 3l14 14" />
        </svg>
        <!-- En celulares va el texto corto (theme/styles/_notificaciones.scss): la banda ocupa un renglón a 390 px. -->
        <p class="cc-banda-texto">
          <span class="cc-banda-largo" i18n>Sin conexión. Podés recorrer la app, pero nada se guarda hasta que vuelva.</span>
          <span class="cc-banda-corto" i18n>Sin conexión. Nada se guarda hasta que vuelva.</span>
        </p>
      </div>
      <div *ngIf="actualizacion === 'version-nueva'" class="cc-banda" data-tipo="version-nueva">
        <i class="cc-banda-icono dx-icon-refresh" aria-hidden="true"></i>
        <p class="cc-banda-texto" i18n>Hay una versión nueva de CuentaClara.</p>
        <dx-button
          class="cc-banda-accion"
          text="Actualizar"
          i18n-text
          stylingMode="outlined"
          [disabled]="actualizando"
          (onClick)="actualizar()"
        ></dx-button>
      </div>
      <div *ngIf="actualizacion === 'irrecuperable'" class="cc-banda" data-tipo="irrecuperable">
        <i class="cc-banda-icono dx-icon-warning" aria-hidden="true"></i>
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
    this.actualizando = true;
    this.actualizaciones.actualizar();
  }

  recargar(): void {
    this.actualizaciones.recargar();
  }
}

@NgModule({
  imports: [CommonModule, DxButtonModule],
  declarations: [BandaAppComponent],
  exports: [BandaAppComponent],
})
export class BandaAppModule { }
