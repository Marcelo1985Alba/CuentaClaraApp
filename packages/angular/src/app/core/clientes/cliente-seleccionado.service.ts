import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, distinctUntilChanged } from 'rxjs';
import { CLAVE_ADMIN_CLIENTE, IClienteElegido, guardarClienteElegido, leerClienteElegido } from './cliente';

/** Lo que una pantalla responde antes de cambiar de cliente: `false` cancela el cambio. */
export type GuardiaCambioCliente = () => boolean | Promise<boolean>;

/**
 * Cliente en el que opera el administrador (SPEC 09, F2). `null` es "Todos los clientes".
 *
 * - La elección vive en `localStorage['cc-admin-cliente']`: la escribe este servicio y la lee el interceptor para
 *   mandar `X-Cliente-Id` (sin inyectar nada, por el ciclo con HttpClient). El logout la borra.
 * - `seleccion$` emite solo cuando cambia el id (un cambio de nombre no recarga las pantallas): Importar, Historial y
 *   Plan de cuentas se suscriben y recargan. `elegido$` emite también los cambios de nombre (para el selector).
 * - Antes de cambiar, el selector pregunta a las guardias registradas (Importar confirma si hay una liquidación leída
 *   sin guardar).
 * - Si otra pestaña cambia la elección, esta se entera por el evento `storage`: las dos mandan el mismo encabezado.
 *
 * No depende de HttpClient ni de la sesión: así el interceptor lo puede inyectar sin ciclos.
 */
@Injectable({ providedIn: 'root' })
export class ClienteSeleccionadoService implements OnDestroy {
  private readonly elegido = new BehaviorSubject<IClienteElegido | null>(leerClienteElegido());

  /** Cada elección, también si solo cambió el nombre. */
  readonly elegido$: Observable<IClienteElegido | null> = this.elegido.asObservable();

  /** El cliente elegido; emite cuando cambia el id. */
  readonly seleccion$: Observable<IClienteElegido | null> = this.elegido.pipe(
    distinctUntilChanged((a, b) => (a?.id ?? null) === (b?.id ?? null)),
  );

  private readonly guardias = new Set<GuardiaCambioCliente>();

  private readonly alCambiarAlmacenamiento: (evento: StorageEvent) => void;

  constructor(private zone: NgZone) {
    this.alCambiarAlmacenamiento = (evento: StorageEvent) => {
      if (evento.key === CLAVE_ADMIN_CLIENTE || evento.key === null) {
        this.zone.run(() => this.elegido.next(leerClienteElegido()));
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.alCambiarAlmacenamiento);
    }
  }

  /** El cliente elegido ahora (`null`: "Todos los clientes"). */
  get actual(): IClienteElegido | null {
    return this.elegido.value;
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', this.alCambiarAlmacenamiento);
    }
  }

  /**
   * Elige un cliente (`null`: "Todos los clientes") sin preguntar a las guardias. Devuelve si cambió el id. Con el
   * mismo id y otro nombre o color, actualiza lo guardado (el color lo aplica AparienciaService, SPEC 12 I3).
   */
  elegir(cliente: IClienteElegido | null): boolean {
    const nuevo = cliente ? { id: cliente.id, nombre: cliente.nombre, acento: cliente.acento ?? null } : null;
    const anterior = this.elegido.value;
    const cambia = (anterior?.id ?? null) !== (nuevo?.id ?? null);
    if (!cambia && (anterior?.nombre ?? '') === (nuevo?.nombre ?? '') && (anterior?.acento ?? null) === (nuevo?.acento ?? null)) {
      return false;
    }
    guardarClienteElegido(nuevo);
    this.elegido.next(nuevo);
    return cambia;
  }

  /** Si el cliente elegido es este, actualiza su nombre y su color (después de editarlo en Clientes). */
  renombrar(cliente: IClienteElegido): void {
    if (this.elegido.value?.id === cliente.id) {
      this.elegir(cliente);
    }
  }

  /**
   * Registra una guardia (por ejemplo, Importar con una liquidación leída). Devuelve la función que la quita: la
   * pantalla la llama al destruirse.
   */
  registrarGuardia(guardia: GuardiaCambioCliente): () => void {
    this.guardias.add(guardia);
    return () => this.guardias.delete(guardia);
  }

  /** Pregunta a las guardias, en orden; la primera que responde `false` cancela el cambio. */
  async confirmarCambio(): Promise<boolean> {
    for (const guardia of Array.from(this.guardias)) {
      if (!(await guardia())) {
        return false;
      }
    }
    return true;
  }
}
