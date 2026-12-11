import { Injectable } from '@angular/core';
import { Observable, combineLatest, distinctUntilChanged, map, shareReplay } from 'rxjs';
import { esAdmin } from '../auth/roles';
import { SesionService } from '../auth/sesion.service';
import { IClienteElegido } from './cliente';
import { ClienteSeleccionadoService } from './cliente-seleccionado.service';

/** Con qué datos trabaja la pantalla (SPEC 09, F4). */
export interface ContextoCliente {
  /** El usuario de la sesión es administrador. */
  admin: boolean;
  /** Cliente elegido en el selector (solo Admin; `null` en "Todos los clientes" o para el resto). */
  cliente: IClienteElegido | null;
  /** Administrador en "Todos los clientes": ve los datos de todos y no puede importar. */
  todos: boolean;
}

function mismoContexto(a: ContextoCliente, b: ContextoCliente): boolean {
  return a.admin === b.admin && (a.cliente?.id ?? null) === (b.cliente?.id ?? null);
}

/**
 * Contexto de cliente de las pantallas (SPEC 09, F4): junta el rol de la sesión con el cliente elegido en el selector.
 * `contexto$` emite cuando cambia el rol o el id del cliente; las pantallas que dependen del cliente recargan con cada
 * emisión después de la primera.
 *
 * Va aparte de `ClienteSeleccionadoService` porque depende de la sesión (y la sesión, de HttpClient): el interceptor
 * solo inyecta aquel.
 */
@Injectable({ providedIn: 'root' })
export class ContextoClienteService {
  readonly contexto$: Observable<ContextoCliente>;

  constructor(sesion: SesionService, private seleccion: ClienteSeleccionadoService) {
    this.contexto$ = combineLatest([sesion.usuario$, seleccion.elegido$]).pipe(
      map(([usuario, cliente]) => {
        const admin = esAdmin(usuario);
        return { admin, cliente: admin ? cliente : null, todos: admin && !cliente };
      }),
      distinctUntilChanged(mismoContexto),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
  }

  /** El cliente elegido ahora (`null`: "Todos los clientes"). */
  get clienteActual(): IClienteElegido | null {
    return this.seleccion.actual;
  }
}
