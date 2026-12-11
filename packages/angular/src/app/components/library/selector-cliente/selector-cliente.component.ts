import {
  Component, HostBinding, Input, NgModule, OnDestroy, OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { DxSelectBoxModule, DxSelectBoxTypes } from 'devextreme-angular/ui/select-box';
import DataSource from 'devextreme/data/data_source';
import { IClienteElegido } from 'src/app/core/clientes/cliente';
import { ClienteSeleccionadoService } from 'src/app/core/clientes/cliente-seleccionado.service';
import { ClientesService } from 'src/app/core/clientes/clientes.service';
import { OpcionCliente, crearFuenteClientes, textoOpcionCliente } from 'src/app/core/clientes/fuente-clientes';

/** Valor de "Todos los clientes" (el select no muestra un texto para `null`). */
export const OPCION_TODOS = 'todos';

/**
 * Selector de cliente del administrador (SPEC 09, F2). En escritorio va en el toolbar y en el tramo cajón (<1024 px),
 * arriba del menú del sidebar; quien lo usa decide si se muestra (solo Admin).
 *
 * - `dx-select-box` con búsqueda remota (`GET /api/Clientes?busqueda=...&take=20&orden=nombre`); la primera opción es
 *   "Todos los clientes" y los suspendidos dicen "(suspendido)".
 * - La elección la guarda `ClienteSeleccionadoService` (`localStorage['cc-admin-cliente']`) y el interceptor la manda
 *   en `X-Cliente-Id`. Antes de cambiar pregunta a las guardias (Importar con una liquidación leída sin guardar).
 * - Con un cliente elegido se pinta con el acento de "operando" (`data-operando="si"`) y su nombre accesible es
 *   "Operando como {nombre}".
 * Estilos en theme/styles/_navegacion.scss.
 */
@Component({
  selector: 'selector-cliente',
  templateUrl: './selector-cliente.component.html',
})
export class SelectorClienteComponent implements OnInit, OnDestroy {
  /** `toolbar` sigue el tema; `sidebar` va sobre el azul marino del cajón. */
  @Input() variante: 'toolbar' | 'sidebar' = 'toolbar';

  readonly todos = OPCION_TODOS;

  readonly texto = textoOpcionCliente;

  readonly fuente: DataSource<OpcionCliente, string>;

  readonly textos = {
    todos: $localize`Todos los clientes`,
    sinResultados: $localize`Ningún cliente coincide.`,
    buscar: $localize`Buscar cliente`,
  };

  valor = OPCION_TODOS;

  elegido: IClienteElegido | null = null;

  /** Mientras se vuelve al valor anterior (cambio cancelado), el cambio del select no cuenta. */
  private revirtiendo = false;

  /** El cliente elegido se resuelve sin pedirlo (también si lo eligió otra pantalla, como "Operar como este cliente"). */
  private readonly conocidos = new Map<string, OpcionCliente>();

  private readonly suscripciones = new Subscription();

  constructor(private seleccion: ClienteSeleccionadoService, clientes: ClientesService) {
    this.fuente = crearFuenteClientes(clientes, {
      extras: [{ id: OPCION_TODOS, nombre: this.textos.todos, especial: true }],
      conocidos: this.conocidos,
    });
  }

  @HostBinding('attr.data-operando') get operando(): string {
    return this.elegido ? 'si' : 'no';
  }

  @HostBinding('attr.data-variante') get atributoVariante(): string {
    return this.variante;
  }

  /** Nombre accesible del campo: con un cliente elegido, "Operando como {nombre}". */
  get etiqueta(): string {
    const nombre = this.elegido?.nombre ?? '';
    return this.elegido ? $localize`Operando como ${nombre}:nombre:` : $localize`Cliente: todos los clientes`;
  }

  ngOnInit(): void {
    this.suscripciones.add(this.seleccion.elegido$.subscribe((cliente) => {
      if (cliente && !this.conocidos.has(cliente.id)) {
        this.conocidos.set(cliente.id, { id: cliente.id, nombre: cliente.nombre });
      }
      this.elegido = cliente;
      this.valor = cliente?.id ?? OPCION_TODOS;
    }));
  }

  ngOnDestroy(): void {
    this.suscripciones.unsubscribe();
    this.fuente.dispose();
  }

  async alCambiar(e: DxSelectBoxTypes.ValueChangedEvent): Promise<void> {
    if (this.revirtiendo) {
      return;
    }
    const id = (e.value as string | null) ?? OPCION_TODOS;
    const anterior = this.elegido?.id ?? OPCION_TODOS;
    if (id === anterior) {
      return;
    }
    const opcion = e.component.option('selectedItem') as OpcionCliente | null;
    if (!(await this.seleccion.confirmarCambio())) {
      this.revirtiendo = true;
      e.component.option('value', anterior);
      this.revirtiendo = false;
      return;
    }
    this.seleccion.elegir(id === OPCION_TODOS ? null : { id, nombre: opcion?.nombre ?? '' });
  }
}

@NgModule({
  imports: [CommonModule, DxSelectBoxModule],
  declarations: [SelectorClienteComponent],
  exports: [SelectorClienteComponent],
})
export class SelectorClienteModule { }
