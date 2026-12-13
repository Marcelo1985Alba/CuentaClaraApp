import { Component, NgModule, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, debounceTime, lastValueFrom } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxDataGridComponent, DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { DxSelectBoxModule, DxSelectBoxTypes } from 'devextreme-angular/ui/select-box';
import { DxTextBoxModule, DxTextBoxTypes } from 'devextreme-angular/ui/text-box';
import CustomStore from 'devextreme/data/custom_store';
import DataSource from 'devextreme/data/data_source';
import type { LoadOptions } from 'devextreme/common/data';
import { ClientesService } from 'src/app/core/clientes/clientes.service';
import { OpcionCliente, crearFuenteClientes, textoOpcionCliente } from 'src/app/core/clientes/fuente-clientes';
import { PeriodoHistorial } from 'src/app/core/liquidaciones/liquidaciones.models';
import { PERIODOS, esPeriodoHistorial, rangoPeriodo } from 'src/app/core/liquidaciones/periodos';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { formatFechaHora } from 'src/app/core/liquidaciones/liquidaciones.formato';
import { Cascada } from 'src/app/core/motion/cascada';
import { SalidaModule } from 'src/app/core/motion/salida.directive';
import {
  ACCIONES, IRegistroAccion, TipoAccion, esTipoAccion, etiquetaAccion, grupoAccion,
} from 'src/app/core/registro/registro';
import { RegistroService, TAKE_MAXIMO_REGISTRO } from 'src/app/core/registro/registro.service';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { EstadoVacioModule, medirFilasGrilla } from 'src/app/components/utils/estado-vacio/estado-vacio.component';
import { botonesFiltro } from 'src/app/core/combos/combos';

const PAGINA_GRILLA = 50;

const ESPERA_BUSQUEDA_MS = 300;

/** Valor de los filtros que no filtran (el select no acepta `null` como valor elegido). */
const TODOS = 'todos';

/** El registro arranca sin límite de fechas: lo último primero. */
const PERIODO_INICIAL: PeriodoHistorial = 'todo';

/**
 * Registro de acciones (SPEC 09, R2): quién hizo qué y cuándo. Solo lectura y solo Admin.
 * - Grilla remota (`GET /api/Registro`) con scroll virtual, de la más nueva a la más vieja (orden por fecha).
 * - Columnas: fecha y hora (hora local), usuario (con la marca "Admin" si lo hizo un administrador), cliente, acción y
 *   detalle.
 * - Filtros en el encabezado: período, cliente, acción y búsqueda (usuario y detalle). `?cliente=<id>` preselecciona
 *   el cliente (lo usa "Ver registro" de Clientes).
 * Estilos en theme/styles/_clientes.scss.
 */
@Component({
  selector: 'app-admin-registro',
  templateUrl: './admin-registro.component.html',
  styleUrl: './admin-registro.component.scss',
})
export class AdminRegistroComponent implements OnInit, OnDestroy {
  @ViewChild(DxDataGridComponent) grilla?: DxDataGridComponent;

  readonly textos = {
    actualizar: $localize`Actualizar`,
    buscar: $localize`Buscar en el registro`,
    periodo: $localize`Período`,
    cliente: $localize`Filtrar por cliente`,
    accion: $localize`Filtrar por acción`,
    sinClientes: $localize`Ningún cliente coincide.`,
    admin: $localize`Admin`,
    porAdmin: $localize`Lo hizo un administrador`,
    filtroCliente: $localize`Cliente`,
    filtroAccion: $localize`Acción`,
  };

  // Sin etiqueta flotante, "Todo" solo no dice de qué: acá es "Todo el período".
  readonly periodos = PERIODOS.map((p) => (p.valor === 'todo' ? { ...p, etiqueta: $localize`Todo el período` } : p));

  readonly opcionesAccion: { valor: TipoAccion | typeof TODOS; texto: string }[] = [
    { valor: TODOS, texto: $localize`Todas las acciones` },
    ...ACCIONES.map((a) => ({ valor: a.valor, texto: a.etiqueta })),
  ];

  readonly textoCliente = textoOpcionCliente;

  readonly fuenteClientes: DataSource<OpcionCliente, string>;

  readonly tamanoPaginaGrilla = PAGINA_GRILLA;

  readonly cascada = new Cascada();

  readonly periodoInicial = PERIODO_INICIAL;

  /** La cruz de los filtros (SPEC 13, C4): vuelve cada uno al valor de "Limpiar filtros". */
  readonly botonesPeriodo = botonesFiltro(this.textos.periodo, () => this.quitarFiltro('periodo'));

  readonly botonesCliente = botonesFiltro(this.textos.filtroCliente, () => this.quitarFiltro('cliente'));

  readonly botonesAccion = botonesFiltro(this.textos.filtroAccion, () => this.quitarFiltro('accion'));

  periodo: PeriodoHistorial = PERIODO_INICIAL;

  cliente = TODOS;

  accion: TipoAccion | typeof TODOS = TODOS;

  textoBusqueda = '';

  busqueda = '';

  fuenteGrilla: CustomStore<IRegistroAccion, number> | null = null;

  cargando = true;

  error: string | null = null;

  total = -1;

  private turno = 0;

  private readonly busquedas = new Subject<string>();

  private readonly suscripciones: Subscription[] = [];

  constructor(
    private registro: RegistroService,
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    clientes: ClientesService,
  ) {
    this.fuenteClientes = crearFuenteClientes(clientes, {
      extras: [{ id: TODOS, nombre: $localize`Todos los clientes`, especial: true }],
    });
  }

  get estado(): 'vacio' | 'sin-resultados' | null {
    if (this.cargando || this.error !== null || this.total !== 0) {
      return null;
    }
    return this.hayFiltros ? 'sin-resultados' : 'vacio';
  }

  get hayFiltros(): boolean {
    return !!this.busqueda || this.cliente !== TODOS || this.accion !== TODOS || this.periodo !== PERIODO_INICIAL;
  }

  ngOnInit(): void {
    this.suscripciones.push(
      this.busquedas.pipe(debounceTime(ESPERA_BUSQUEDA_MS)).subscribe(() => this.aplicarBusqueda()),
      // `?cliente=<id>` (desde "Ver registro" de Clientes) y `?accion=`. La primera emisión arranca la carga.
      this.route.queryParamMap.subscribe((parametros) => {
        const cliente = parametros.get('cliente')?.trim() || TODOS;
        const accionParametro = parametros.get('accion');
        const accion = esTipoAccion(accionParametro) ? accionParametro : TODOS;
        if (cliente !== this.cliente || accion !== this.accion || this.turno === 0) {
          this.cliente = cliente;
          this.accion = accion;
          this.recargar();
        }
      }),
    );
  }

  ngOnDestroy(): void {
    this.suscripciones.forEach((s) => s.unsubscribe());
    this.fuenteClientes.dispose();
  }

  fechaHora(valor: string): string {
    return formatFechaHora(valor);
  }

  etiqueta(accion: string): string {
    return etiquetaAccion(accion);
  }

  grupo(accion: string): string | null {
    return grupoAccion(accion);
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

  alCambiarPeriodo(e: DxSelectBoxTypes.ValueChangedEvent): void {
    const valor = e.value as unknown;
    if (!esPeriodoHistorial(valor) || valor === this.periodo) {
      return;
    }
    this.periodo = valor;
    this.recargar();
  }

  alCambiarCliente(e: DxSelectBoxTypes.ValueChangedEvent): void {
    const cliente = (e.value as string | null) ?? TODOS;
    if (cliente === this.cliente) {
      return;
    }
    this.cliente = cliente;
    this.sincronizarUrl();
    this.recargar();
  }

  alCambiarAccion(e: DxSelectBoxTypes.ValueChangedEvent): void {
    const valor = e.value as unknown;
    const accion = esTipoAccion(valor) ? valor : TODOS;
    if (accion === this.accion) {
      return;
    }
    this.accion = accion;
    this.sincronizarUrl();
    this.recargar();
  }

  quitarFiltro(filtro: 'periodo' | 'cliente' | 'accion'): void {
    if (filtro === 'periodo') {
      if (this.periodo === PERIODO_INICIAL) {
        return;
      }
      this.periodo = PERIODO_INICIAL;
    } else if (filtro === 'cliente') {
      if (this.cliente === TODOS) {
        return;
      }
      this.cliente = TODOS;
    } else {
      if (this.accion === TODOS) {
        return;
      }
      this.accion = TODOS;
    }
    this.sincronizarUrl();
    this.recargar();
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.busqueda = '';
    this.periodo = PERIODO_INICIAL;
    this.cliente = TODOS;
    this.accion = TODOS;
    this.sincronizarUrl();
    this.recargar();
  }

  actualizar(): void {
    this.recargar();
  }

  // ---------- Grilla ----------

  onRowPrepared(e: DxDataGridTypes.RowPreparedEvent): void {
    if (e.rowType === 'data') {
      this.cascada.preparar(e.rowElement);
    }
  }

  onContentReady(): void {
    this.cascada.listo();
    medirFilasGrilla(this.grilla?.instance.element());
  }

  // ---------- Privados ----------

  private recargar(): void {
    this.turno += 1;
    this.cascada.armar();
    this.error = null;
    this.total = -1;
    this.cargando = true;
    this.fuenteGrilla = this.crearFuenteGrilla(this.turno);
  }

  private crearFuenteGrilla(turno: number): CustomStore<IRegistroAccion, number> {
    return new CustomStore<IRegistroAccion, number>({
      key: 'id',
      load: (opciones: LoadOptions<IRegistroAccion>) => {
        const take = Math.min(TAKE_MAXIMO_REGISTRO, opciones.take && opciones.take > 0 ? opciones.take : PAGINA_GRILLA);
        return lastValueFrom(this.registro.listar({
          skip: opciones.skip ?? 0,
          take,
          orden: this.ordenDe(opciones.sort),
          busqueda: this.busqueda,
          ...rangoPeriodo(this.periodo),
          cliente: this.cliente === TODOS ? undefined : this.cliente,
          accion: this.accion === TODOS ? undefined : this.accion,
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

  /** Solo se ordena por fecha: `fecha` o `-fecha` (sin orden, la API usa `-fecha`). */
  private ordenDe(orden: LoadOptions<IRegistroAccion>['sort']): string | undefined {
    const primero = Array.isArray(orden) ? orden[0] : orden;
    if (!primero) {
      return undefined;
    }
    const descriptor = primero as { selector?: unknown; desc?: boolean } | string;
    const selector = typeof descriptor === 'string' ? descriptor : descriptor.selector;
    if (selector !== 'fechaUtc') {
      return undefined;
    }
    return typeof descriptor === 'object' && descriptor.desc ? '-fecha' : 'fecha';
  }

  /** La URL refleja el cliente y la acción sin navegar. */
  private sincronizarUrl(): void {
    const url = this.router.serializeUrl(this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: {
        cliente: this.cliente === TODOS ? null : this.cliente,
        accion: this.accion === TODOS ? null : this.accion,
      },
      queryParamsHandling: 'merge',
    }));
    this.location.replaceState(url);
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
  ],
  declarations: [AdminRegistroComponent],
})
export class AdminRegistroModule { }
