import {
  Component, DoCheck, NgModule, OnDestroy, OnInit, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subject, Subscription, debounceTime, lastValueFrom } from 'rxjs';
import { DxButtonModule, DxButtonTypes } from 'devextreme-angular/ui/button';
import { DxDataGridComponent, DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { DxSelectBoxModule, DxSelectBoxTypes } from 'devextreme-angular/ui/select-box';
import { DxTextBoxModule, DxTextBoxTypes } from 'devextreme-angular/ui/text-box';
import CustomStore from 'devextreme/data/custom_store';
import type { LoadOptions } from 'devextreme/common/data';
import {
  EstadoCliente, IClienteElegido, IClienteResumen, formatoCuit,
} from 'src/app/core/clientes/cliente';
import { ClientesService, TAKE_MAXIMO_CLIENTES } from 'src/app/core/clientes/clientes.service';
import { ClienteSeleccionadoService } from 'src/app/core/clientes/cliente-seleccionado.service';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { claveAcento } from 'src/app/core/apariencia/acentos';
import { IdAcento } from 'src/app/core/apariencia/apariencia';
import { avisar } from 'src/app/core/avisos/avisos';
import { FilaElegida, destacarFilaGuardada } from 'src/app/core/liquidaciones/filas';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { formatFechaHora } from 'src/app/core/liquidaciones/liquidaciones.formato';
import { MorphService } from 'src/app/core/motion/morph.service';
import { Cascada } from 'src/app/core/motion/cascada';
import { SalidaModule } from 'src/app/core/motion/salida.directive';
import { animarSalida } from 'src/app/core/motion/salida';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { EstadoVacioModule, medirFilasGrilla } from 'src/app/components/utils/estado-vacio/estado-vacio.component';
import {
  ClienteGuardado, ClientePanelModule, ModoClientePanel,
} from 'src/app/components/library/cliente-panel/cliente-panel.component';
import {
  ModoUsuarioPanel, UsuarioGuardado, UsuarioPanelModule,
} from 'src/app/components/library/usuario-panel/usuario-panel.component';
import { AnuncioPopupModule } from 'src/app/components/library/anuncio-popup/anuncio-popup.component';
import { botonesFiltro } from 'src/app/core/combos/combos';

/** Página de la grilla con scroll virtual (como mucho 200, el `take` máximo de la API). */
const PAGINA_GRILLA = 50;

const ESPERA_BUSQUEDA_MS = 300;

/** Valor del filtro de estado que no filtra. */
const ESTADO_TODOS = 'todos';

type FiltroEstado = EstadoCliente | typeof ESTADO_TODOS;

/** Orden de la API (`nombre`, `alta`) por columna de la grilla. */
const ORDEN_POR_CAMPO: Readonly<Record<string, string>> = {
  nombre: 'nombre',
  fechaAltaUtc: 'alta',
};

/**
 * Clientes (SPEC 09, F1): las empresas que usan CuentaClara. Como Usuarios (SPEC 07): encabezado común con "Agregar
 * cliente" y los filtros (búsqueda y estado), grilla paginada en el servidor con scroll virtual (orden por nombre y
 * alta) y los estados `cc-estado-vacio`. El detalle, la edición, el alta, la suspensión y el borrado van en
 * `cliente-panel`; "Agregar usuario" abre `usuario-panel` en alta con el cliente elegido.
 * Estilos en theme/styles/_admin.scss y _clientes.scss.
 */
@Component({
  selector: 'app-admin-clientes',
  templateUrl: './admin-clientes.component.html',
  styleUrl: './admin-clientes.component.scss',
})
export class AdminClientesComponent implements OnInit, DoCheck, OnDestroy {
  @ViewChild(DxDataGridComponent) grilla?: DxDataGridComponent;

  readonly textos = {
    actualizar: $localize`Actualizar`,
    buscar: $localize`Buscar clientes`,
    filtroEstado: $localize`Filtrar por estado`,
    estado: $localize`Estado`,
    activo: $localize`Activo`,
    suspendido: $localize`Suspendido`,
    sinCargas: $localize`Sin cargas`,
  };

  readonly opcionesEstado: { valor: FiltroEstado; texto: string }[] = [
    { valor: ESTADO_TODOS, texto: $localize`Todos los estados` },
    { valor: 'activo', texto: $localize`Activos` },
    { valor: 'suspendido', texto: $localize`Suspendidos` },
  ];

  readonly tamanoPaginaGrilla = PAGINA_GRILLA;

  readonly cascada = new Cascada();

  /** La fila del cliente abierto en el panel (SPEC 10, G6). */
  private readonly filaElegida = new FilaElegida();

  textoBusqueda = '';

  busqueda = '';

  estadoFiltro: FiltroEstado = ESTADO_TODOS;

  /** La cruz del filtro (SPEC 13, C4): vuelve a "Todos los estados", como "Limpiar filtros". */
  readonly botonesEstado = botonesFiltro(this.textos.estado, () => this.quitarFiltroEstado());

  fuenteGrilla: CustomStore<IClienteResumen, string> | null = null;

  cargando = true;

  /** Error de carga: `null` sin error; si no, el mensaje de la API ('' si no vino ninguno). */
  error: string | null = null;

  /** Total con los filtros actuales (-1: todavía no se sabe). */
  total = -1;

  panelAbierto = false;

  modoPanel: ModoClientePanel = 'ver';

  clientePanel: IClienteResumen | null = null;

  /** "Agregar usuario" desde un cliente: el panel de usuario, en alta con ese cliente. */
  usuarioAbierto = false;

  modoUsuario: ModoUsuarioPanel = 'alta';

  usuarioPanel: IUserDto | null = null;

  clienteDelUsuario: IClienteElegido | null = null;

  /** Popup "Enviar anuncio" (SPEC 11, F4). */
  anuncioAbierto = false;

  /** "Enviar anuncio": recibe el foco al cerrar el popup. */
  private botonAnuncio: HTMLElement | null = null;

  private turno = 0;

  private readonly busquedas = new Subject<string>();

  private readonly suscripciones: Subscription[] = [];

  /** Quien abrió el panel: recibe el foco al cerrarlo. */
  private disparador: HTMLElement | null = null;

  constructor(
    private clientes: ClientesService,
    private seleccion: ClienteSeleccionadoService,
    private morph: MorphService,
    private router: Router,
  ) { }

  get estado(): 'vacio' | 'sin-resultados' | null {
    if (this.cargando || this.error !== null || this.total !== 0) {
      return null;
    }
    return this.hayFiltros ? 'sin-resultados' : 'vacio';
  }

  get hayFiltros(): boolean {
    return !!this.busqueda || this.estadoFiltro !== ESTADO_TODOS;
  }

  ngOnInit(): void {
    this.suscripciones.push(this.busquedas.pipe(debounceTime(ESPERA_BUSQUEDA_MS)).subscribe(() => this.aplicarBusqueda()));
    this.recargar();
  }

  /** La fila elegida sigue al panel: se marca al abrirlo, cambia con otro cliente y se apaga en el alta o al cerrarlo. */
  ngDoCheck(): void {
    const elegido = this.panelAbierto && this.modoPanel !== 'alta' ? this.clientePanel?.id : null;
    this.filaElegida.revisar(this.grilla?.instance, elegido);
  }

  ngOnDestroy(): void {
    this.suscripciones.forEach((s) => s.unsubscribe());
  }

  /** El punto del color del cliente en la grilla (SPEC 12, I3). */
  muestra(acento: IdAcento | null | undefined): string | null {
    return acento ? `var(--cc-muestra-${claveAcento(acento)})` : null;
  }

  cuit(valor: string | null): string {
    return valor ? formatoCuit(valor) : '';
  }

  fechaHora(valor: string | null): string {
    return formatFechaHora(valor);
  }

  // ---------- Filtros ----------

  alEscribirBusqueda(e: DxTextBoxTypes.ValueChangedEvent): void {
    this.textoBusqueda = e.value ?? '';
    this.busquedas.next(this.textoBusqueda);
  }

  aplicarBusqueda(): void {
    const busqueda = this.textoBusqueda.trim();
    if (busqueda === this.busqueda) {
      return;
    }
    this.busqueda = busqueda;
    this.recargar();
  }

  alCambiarEstado(e: DxSelectBoxTypes.ValueChangedEvent): void {
    const estado = (e.value as FiltroEstado | null) ?? ESTADO_TODOS;
    if (estado === this.estadoFiltro) {
      return;
    }
    this.estadoFiltro = estado;
    this.recargar();
  }

  quitarFiltroEstado(): void {
    if (this.estadoFiltro === ESTADO_TODOS) {
      return;
    }
    this.estadoFiltro = ESTADO_TODOS;
    this.recargar();
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.busqueda = '';
    this.estadoFiltro = ESTADO_TODOS;
    this.recargar();
  }

  actualizar(): void {
    this.recargar();
  }

  // ---------- Grilla ----------

  onRowPrepared(e: DxDataGridTypes.RowPreparedEvent): void {
    if (e.rowType === 'data') {
      this.cascada.preparar(e.rowElement);
      this.filaElegida.preparar(e.rowElement, e.key);
    }
  }

  onContentReady(): void {
    this.cascada.listo();
    medirFilasGrilla(this.grilla?.instance.element());
  }

  alClicFila(e: DxDataGridTypes.RowClickEvent<IClienteResumen, string>): void {
    if (e.rowType !== 'data' || !e.data) {
      return;
    }
    const celda = (e.event?.target as Element | null)?.closest?.('td');
    this.abrirCliente(e.data, e.rowElement, (celda as HTMLElement | null) ?? e.rowElement);
  }

  /** Enter sobre una fila abre su panel, como el clic. */
  alTeclaGrilla(e: DxDataGridTypes.KeyDownEvent): void {
    const evento = e.event as unknown as KeyboardEvent | undefined;
    if (evento?.key !== 'Enter') {
      return;
    }
    const fila = (evento.target as Element | null)?.closest?.('.dx-data-row');
    const visible = fila
      ? e.component.getVisibleRows().find((row) => e.component.getRowElement(row.rowIndex)?.[0] === fila)
      : undefined;
    if (!fila || visible?.rowType !== 'data' || !visible.data) {
      return;
    }
    evento.preventDefault();
    this.abrirCliente(visible.data as IClienteResumen, fila, evento.target as HTMLElement);
  }

  // ---------- Anuncios (SPEC 11, F4) ----------

  abrirAnuncio(e: DxButtonTypes.ClickEvent): void {
    this.botonAnuncio = e.element as HTMLElement;
    this.anuncioAbierto = true;
  }

  alCerrarAnuncio(): void {
    const boton = this.botonAnuncio;
    this.botonAnuncio = null;
    window.setTimeout(() => boton?.focus({ preventScroll: true }));
  }

  // ---------- Panel de cliente ----------

  agregarCliente(e: DxButtonTypes.ClickEvent): void {
    const boton = e.element as HTMLElement;
    this.disparador = boton;
    this.usuarioAbierto = false;
    const abrir = () => {
      this.clientePanel = null;
      this.modoPanel = 'alta';
      this.panelAbierto = true;
    };
    if (this.panelAbierto) {
      abrir();
      return;
    }
    this.morph.run(boton, abrir, () => document.querySelector('cliente-panel .cc-usuario-panel.is-abierto'));
  }

  alCambiarPanel(abierto: boolean): void {
    this.panelAbierto = abierto;
    if (!abierto) {
      this.devolverFoco();
    }
  }

  /** Creado, editado, suspendido o reactivado: aviso (salvo suspender y reactivar, que avisa el panel) y destello. */
  alGuardarCliente({ cliente, creado }: ClienteGuardado): void {
    const anterior = this.clientePanel;
    const editado = !creado && anterior?.id === cliente.id && anterior.activo === cliente.activo;
    if (creado) {
      avisar($localize`Cliente creado.`, 'exito');
    } else if (editado) {
      avisar($localize`Cliente actualizado.`, 'exito');
    }
    if (!this.clientePanel || this.clientePanel.id === cliente.id) {
      this.clientePanel = cliente;
    }
    // Si es el cliente en el que opera el selector, el selector muestra el nombre nuevo.
    this.seleccion.renombrar({ id: cliente.id, nombre: cliente.nombre, acento: cliente.acento ?? null });
    this.refrescar(cliente.id);
  }

  async alBorrarCliente(cliente: IClienteResumen): Promise<void> {
    this.panelAbierto = false;
    this.disparador = null;
    await animarSalida(this.filaDe(cliente.id));
    if (this.seleccion.actual?.id === cliente.id) {
      this.seleccion.elegir(null);
    }
    this.refrescar();
    avisar($localize`Cliente borrado.`, 'exito');
    window.setTimeout(() => document.querySelector<HTMLElement>('.cc-clientes-agregar')?.focus({ preventScroll: true }));
  }

  /** "Agregar usuario": el panel de cliente deja lugar al de usuario, en alta con el cliente elegido. */
  agregarUsuario(cliente: IClienteResumen): void {
    this.clienteDelUsuario = { id: cliente.id, nombre: cliente.nombre };
    this.usuarioPanel = null;
    this.modoUsuario = 'alta';
    this.panelAbierto = false;
    this.usuarioAbierto = true;
  }

  verUsuarios(cliente: IClienteResumen): void {
    this.router.navigate(['/admin-users-list'], { queryParams: { cliente: cliente.id } });
  }

  verRegistro(cliente: IClienteResumen): void {
    this.router.navigate(['/admin-registro'], { queryParams: { cliente: cliente.id } });
  }

  /** "Operar como este cliente": lo elige en el selector y va a Historial. */
  async operar(cliente: IClienteResumen): Promise<void> {
    if (this.seleccion.actual?.id !== cliente.id && !(await this.seleccion.confirmarCambio())) {
      return;
    }
    this.seleccion.elegir({ id: cliente.id, nombre: cliente.nombre, acento: cliente.acento ?? null });
    avisar($localize`Operando como ${cliente.nombre}:nombre:.`, 'info');
    this.router.navigate(['/liquidaciones/historial']);
  }

  // ---------- Panel de usuario ----------

  alCambiarPanelUsuario(abierto: boolean): void {
    this.usuarioAbierto = abierto;
    if (!abierto) {
      // Vuelve al cliente del que salió.
      const cliente = this.clientePanel;
      if (cliente) {
        this.modoPanel = 'ver';
        this.panelAbierto = true;
      } else {
        this.devolverFoco();
      }
    }
  }

  alGuardarUsuario({ usuario, creado }: UsuarioGuardado): void {
    avisar(creado ? $localize`Usuario creado.` : $localize`Usuario actualizado.`, 'exito');
    this.usuarioPanel = usuario;
    this.refrescarCliente(this.clienteDelUsuario?.id);
  }

  alBorrarUsuario(): void {
    this.usuarioAbierto = false;
    avisar($localize`Usuario borrado.`, 'exito');
    this.refrescarCliente(this.clienteDelUsuario?.id);
    if (this.clientePanel) {
      this.modoPanel = 'ver';
      this.panelAbierto = true;
    }
  }

  // ---------- Privados ----------

  private abrirCliente(cliente: IClienteResumen, origen: Element | null, disparador: HTMLElement | null): void {
    this.disparador = disparador;
    this.usuarioAbierto = false;
    const abrir = () => {
      this.clientePanel = cliente;
      this.modoPanel = 'ver';
      this.panelAbierto = true;
    };
    if (this.panelAbierto) {
      abrir();
      return;
    }
    this.morph.run(origen, abrir, () => document.querySelector('cliente-panel .cc-usuario-panel.is-abierto'));
  }

  private recargar(): void {
    this.turno += 1;
    this.cascada.armar();
    this.error = null;
    this.total = -1;
    this.cargando = true;
    this.fuenteGrilla = this.crearFuenteGrilla(this.turno);
  }

  /** Vuelve a pedir lo que se ve, sin skeleton ni cascada, y destella el cliente guardado. */
  private refrescar(destacarId?: string): void {
    const grilla = this.grilla?.instance;
    if (!grilla) {
      return;
    }
    Promise.resolve(grilla.refresh()).then(() => {
      if (destacarId) {
        destacarFilaGuardada(this.filaDe(destacarId));
      }
    });
  }

  /** Después de agregar o borrar un usuario: la fila (cantidad de usuarios) y el panel se actualizan. */
  private refrescarCliente(id: string | undefined): void {
    if (!id) {
      return;
    }
    this.clientes.obtener(id).subscribe({
      next: (respuesta) => {
        if (respuesta?.data && this.clientePanel?.id === id) {
          this.clientePanel = respuesta.data;
        }
      },
      error: () => undefined,
    });
    this.refrescar(id);
  }

  private crearFuenteGrilla(turno: number): CustomStore<IClienteResumen, string> {
    return new CustomStore<IClienteResumen, string>({
      key: 'id',
      load: (opciones: LoadOptions<IClienteResumen>) => {
        const take = Math.min(TAKE_MAXIMO_CLIENTES, opciones.take && opciones.take > 0 ? opciones.take : PAGINA_GRILLA);
        return lastValueFrom(this.clientes.listar({
          skip: opciones.skip ?? 0,
          take,
          orden: this.ordenDe(opciones.sort),
          busqueda: this.busqueda,
          estado: this.estadoFiltro === ESTADO_TODOS ? undefined : this.estadoFiltro,
        })).then(
          (pagina) => {
            if (turno === this.turno) {
              this.total = pagina.total;
              this.error = null;
              this.cargando = false;
            }
            return { data: pagina.items, totalCount: pagina.total };
          },
          (error: unknown) => {
            if (turno === this.turno) {
              this.error = mensajeApi(error) ?? '';
              this.cargando = false;
            }
            throw error;
          },
        );
      },
    });
  }

  /** El orden de la grilla en el formato de la API; sin orden, la API usa `nombre`. */
  private ordenDe(orden: LoadOptions<IClienteResumen>['sort']): string | undefined {
    const primero = Array.isArray(orden) ? orden[0] : orden;
    if (!primero) {
      return undefined;
    }
    const descriptor = primero as { selector?: unknown; desc?: boolean } | string;
    const selector = typeof descriptor === 'string' ? descriptor : descriptor.selector;
    const campo = typeof selector === 'string' ? ORDEN_POR_CAMPO[selector] : undefined;
    if (!campo) {
      return undefined;
    }
    return typeof descriptor === 'object' && descriptor.desc ? `-${campo}` : campo;
  }

  private filaDe(id: string): Element[] {
    const grilla = this.grilla?.instance;
    const indice = grilla ? grilla.getRowIndexByKey(id) : -1;
    return grilla && indice >= 0 ? Array.from(grilla.getRowElement(indice) ?? []) : [];
  }

  private devolverFoco(): void {
    const disparador = this.disparador;
    const id = this.clientePanel?.id;
    this.disparador = null;
    window.setTimeout(() => {
      if (disparador?.isConnected) {
        disparador.focus({ preventScroll: true });
        return;
      }
      const celda = id ? this.filaDe(id)[0]?.querySelector('td') : null;
      if (celda && this.grilla) {
        this.grilla.instance.focus(celda);
      }
    });
  }
}

@NgModule({
  imports: [
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    DxSelectBoxModule,
    DxTextBoxModule,
    GridSkeletonModule,
    EncabezadoPaginaModule,
    EstadoVacioModule,
    SalidaModule,
    ClientePanelModule,
    UsuarioPanelModule,
    AnuncioPopupModule,
  ],
  declarations: [AdminClientesComponent],
})
export class AdminClientesModule { }
