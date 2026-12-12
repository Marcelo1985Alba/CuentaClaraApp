import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, distinctUntilChanged } from 'rxjs';

function leerEnLinea(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/**
 * Conexión del navegador (SPEC 11, P5): `enLinea$` sale de `navigator.onLine` y de los eventos `online` y `offline`.
 * La usan la banda de estado ("Sin conexión") y la campana, que vuelve a consultar al volver la conexión.
 *
 * `navigator.onLine` en `true` no garantiza que la API responda (puede haber red sin internet): solo sirve para avisar
 * que no hay red.
 */
@Injectable({ providedIn: 'root' })
export class ConexionService implements OnDestroy {
  private readonly estado = new BehaviorSubject<boolean>(leerEnLinea());

  /** `true` con conexión; emite solo cuando cambia. */
  readonly enLinea$: Observable<boolean> = this.estado.pipe(distinctUntilChanged());

  private readonly alCambiar: () => void;

  constructor(zone: NgZone) {
    this.alCambiar = () => zone.run(() => this.estado.next(leerEnLinea()));
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.alCambiar);
      window.addEventListener('offline', this.alCambiar);
    }
  }

  /** El estado ahora. */
  get enLinea(): boolean {
    return this.estado.value;
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.alCambiar);
      window.removeEventListener('offline', this.alCambiar);
    }
  }
}
