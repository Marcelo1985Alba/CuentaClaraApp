import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import {
  BehaviorSubject, Observable, Subscription, distinctUntilChanged, filter,
} from 'rxjs';

/**
 * Estado de la versión de la app (SPEC 11, P5):
 * - `al-dia`: nada que avisar;
 * - `version-nueva`: el service worker ya descargó una versión nueva (`VERSION_READY`);
 * - `irrecuperable`: el service worker no puede seguir sirviendo esta versión (`unrecoverable`).
 */
export type EstadoActualizacion = 'al-dia' | 'version-nueva' | 'irrecuperable';

/** Cada cuánto se busca una versión nueva con la pestaña visible. */
export const INTERVALO_ACTUALIZACION_MS = 30 * 60 * 1000;

/**
 * Versiones nuevas de la app (SPEC 11, P5), sobre `SwUpdate`. Si el service worker no está habilitado (`ng serve`, la
 * configuración e2e o un navegador sin service worker), no hace nada y queda en `al-dia`.
 *
 * - Busca una versión nueva cada 30 minutos con la pestaña visible y al volver a la pestaña. El intervalo corre fuera
 *   de la zona de Angular, así la app queda estable.
 * - No recarga sola: la banda de estado ofrece "Actualizar", para no perder una importación a medio revisar.
 * - `unrecoverable` le gana a la versión nueva: hay que recargar.
 *
 * `iniciar()` lo llama `AppComponent` al arrancar, así no se pierde un `VERSION_READY` que llegue en el login.
 */
@Injectable({ providedIn: 'root' })
export class ActualizacionesService implements OnDestroy {
  private readonly estado = new BehaviorSubject<EstadoActualizacion>('al-dia');

  readonly estado$: Observable<EstadoActualizacion> = this.estado.pipe(distinctUntilChanged());

  private iniciado = false;

  private intervalo = 0;

  private readonly suscripciones = new Subscription();

  constructor(private sw: SwUpdate, private zone: NgZone) { }

  private readonly alCambiarVisibilidad = (): void => {
    if (document.visibilityState === 'visible') {
      this.buscar();
    }
  };

  /** El service worker de Angular está activo en este build y en este navegador. */
  get habilitado(): boolean {
    return this.sw.isEnabled;
  }

  iniciar(): void {
    if (this.iniciado || !this.sw.isEnabled) {
      return;
    }
    this.iniciado = true;
    this.suscripciones.add(this.sw.versionUpdates
      .pipe(filter((evento) => evento.type === 'VERSION_READY'))
      .subscribe(() => this.zone.run(() => {
        if (this.estado.value !== 'irrecuperable') {
          this.estado.next('version-nueva');
        }
      })));
    this.suscripciones.add(this.sw.unrecoverable.subscribe(() => this.zone.run(() => this.estado.next('irrecuperable'))));
    this.zone.runOutsideAngular(() => {
      this.intervalo = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          this.buscar();
        }
      }, INTERVALO_ACTUALIZACION_MS);
      document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
    });
  }

  ngOnDestroy(): void {
    window.clearInterval(this.intervalo);
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
    this.suscripciones.unsubscribe();
  }

  /** "Actualizar": activa la versión nueva y recarga la página. */
  async actualizar(): Promise<void> {
    try {
      await this.sw.activateUpdate();
    } catch {
      // Si no se pudo activar, la recarga igual trae la versión que el service worker tenga lista.
    }
    this.recargar();
  }

  /** "Recargar" (estado irrecuperable). */
  recargar(): void {
    document.location.reload();
  }

  private buscar(): void {
    this.sw.checkForUpdate().catch(() => undefined);
  }
}
