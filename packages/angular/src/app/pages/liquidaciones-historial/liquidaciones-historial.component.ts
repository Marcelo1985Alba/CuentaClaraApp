import { Component, NgModule, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Subject, Subscription, catchError, debounceTime, filter, firstValueFrom, map, of, switchMap, tap,
} from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxDataGridComponent, DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { DxSelectBoxModule } from 'devextreme-angular/ui/select-box';
import { DxSwitchModule } from 'devextreme-angular/ui/switch';
import { DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import CustomStore from 'devextreme/data/custom_store';
import DataSource from 'devextreme/data/data_source';
import type { LoadOptions } from 'devextreme/common/data';
import type { PositionConfig } from 'devextreme/common/core/animation';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { EstadoVacioModule, medirFilasGrilla } from 'src/app/components/utils/estado-vacio/estado-vacio.component';
import {
  LiquidacionPanelModule,
  ResumenActualizado,
} from 'src/app/components/library/liquidacion-panel/liquidacion-panel.component';
import {
  ConsultaLiquidaciones,
  FiltrosLiquidaciones,
  LiquidacionResumenDto,
  PeriodoHistorial,
  Procesadora,
  ResumenLiquidacionesDto,
} from 'src/app/core/liquidaciones/liquidaciones.models';
import { PROCESADORAS, nombreProcesadora } from 'src/app/core/liquidaciones/categorias';
import {
  FORMATO_FECHA,
  FORMATO_FECHA_HORA,
  FORMATO_IMPORTE,
  parseFecha,
  parseFechaHoraUtc,
} from 'src/app/core/liquidaciones/liquidaciones.formato';
import {
  CampoOrdenLiquidaciones,
  LiquidacionesService,
  ORDENES_LIQUIDACIONES,
  TAKE_MAXIMO,
  mensajeApi,
} from 'src/app/core/liquidaciones/liquidaciones.service';
import {
  PERIODOS,
  esPeriodoHistorial,
  guardarPeriodo,
  leerPeriodoGuardado,
  rangoPeriodo,
} from 'src/app/core/liquidaciones/periodos';
import { MorphService } from 'src/app/core/motion/morph.service';
import { Cascada } from 'src/app/core/motion/cascada';
import { animarSalida } from 'src/app/core/motion/salida';
import { SalidaModule } from 'src/app/core/motion/salida.directive';
import { HistorialKpisModule } from './historial-kpis/historial-kpis.component';
import { ContextoCliente, ContextoClienteService } from 'src/app/core/clientes/contexto-cliente.service';
import { botonesFiltro } from 'src/app/core/combos/combos';

/** Filas por página de la grilla (virtual): la API acepta hasta 200 (`TAKE_MAXIMO`). */
const TAMANO_PAGINA = 50;

/** Espera de la búsqueda mientras se escribe. */
const DEBOUNCE_BUSQUEDA_MS = 300;

/** Valor de "Todas" en el selector de procesadora (el filtro es `null`). */
const TODAS = 'todas';

type ValorProcesadora = Procesadora | typeof TODAS;

type Pagina = { data: LiquidacionResumenDto[]; totalCount: number };

/** `sort` de la grilla → `orden` de la API (solo el primer criterio y solo de la lista blanca). */
function ordenDesde(sort: LoadOptions<LiquidacionResumenDto>['sort']): string | undefined {
  const primero = (Array.isArray(sort) ? sort[0] : sort) as unknown;
  if (!primero) {
    return undefined;
  }
  const { selector, desc } = typeof primero === 'string'
    ? { selector: primero, desc: false }
    : primero as { selector?: unknown; desc?: boolean };
  return typeof selector === 'string' && (ORDENES_LIQUIDACIONES as readonly string[]).includes(selector)
    ? `${desc ? '-' : ''}${selector as CampoOrdenLiquidaciones}`
    : undefined;
}

/** `resumen` completo aunque la API (o un mock) no traiga algo: las 3 procesadoras en orden y la serie mensual. */
function normalizarResumen(resumen: ResumenLiquidacionesDto | null | undefined): ResumenLiquidacionesDto {
  const reparto = new Map((resumen?.porProcesadora ?? []).map((p) => [p.procesadora, p]));
  return {
    cantidad: resumen?.cantidad ?? 0,
    importeNeto: resumen?.importeNeto ?? 0,
    conPendientes: resumen?.conPendientes ?? 0,
    porProcesadora: PROCESADORAS.map((p) => ({
      procesadora: p.codigo,
      cantidad: reparto.get(p.codigo)?.cantidad ?? 0,
      importeNeto: reparto.get(p.codigo)?.importeNeto ?? 0,
    })),
    porMes: resumen?.porMes ?? [],
  };
}

/**
 * Historial compartido de liquidaciones (SPEC 03, P3, H3 y H4). La fila abre el detalle con Morph y
 * `#/liquidaciones/historial?id=<id>` lo abre directamente.
 *
 * SPEC 07 (H1):
 * - **Filtros** en el encabezado: período (recordado en `localStorage['cc-historial-periodo']`), procesadora,
 *   "Solo con pendientes", búsqueda (con espera) y el selector de columnas. La grilla no tiene barra propia, header
 *   filter ni filtros de columna.
 * - **Grilla** paginada en el servidor: `CustomStore` con `remoteOperations` de paginado y orden, scroll virtual y
 *   `take` de 200 como máximo. `puedeBorrar` llega con cada página.
 * - **KPIs** de `GET /api/Liquidaciones/resumen`, recalculados al cambiar el período o la procesadora.
 * - **Estados:** skeleton que sale con un fundido, cascada de las primeras filas (primera carga, "Actualizar" y
 *   cambio de filtros u orden), `vacio` si no hay ninguna liquidación, `sin-resultados` si los filtros no traen nada
 *   y `error` con "Reintentar". La fila borrada sale antes de recargar.
 */
@Component({
  selector: 'app-liquidaciones-historial',
  templateUrl: './liquidaciones-historial.component.html',
  styleUrl: './liquidaciones-historial.component.scss',
})
export class LiquidacionesHistorialComponent implements OnInit, OnDestroy {
  @ViewChild(DxDataGridComponent, { static: true }) dataGrid: DxDataGridComponent;

  /** Copias mutables: los items de un dx-select-box no aceptan listas readonly. */
  readonly periodos = [...PERIODOS];

  readonly opcionesProcesadora: { valor: ValorProcesadora; nombre: string }[] = [
    { valor: TODAS, nombre: $localize`Todas` },
    ...PROCESADORAS.map((p) => ({ valor: p.codigo, nombre: p.nombre })),
  ];

  readonly formatoImporte = FORMATO_IMPORTE;

  readonly formatoFecha = FORMATO_FECHA;

  readonly formatoFechaHora = FORMATO_FECHA_HORA;

  readonly textos = {
    actualizar: $localize`Actualizar`,
    filtros: $localize`Filtros del historial`,
    periodo: $localize`Período`,
    procesadora: $localize`Procesadora`,
    buscar: $localize`Buscar liquidación`,
    buscarAyuda: $localize`Buscar por número de liquidación, número de comercio o quién la subió`,
    columnas: $localize`Columnas`,
  };

  /** La cruz de los filtros (SPEC 13, C4): vuelve cada uno al valor de "Limpiar filtros". */
  readonly botonesPeriodo = botonesFiltro(this.textos.periodo, () => this.cambiarPeriodo('todo'));

  readonly botonesProcesadora = botonesFiltro(this.textos.procesadora, () => this.cambiarProcesadora(TODAS));

  readonly remoteOperations = { paging: true, sorting: true };

  /** El selector de columnas se abre debajo del botón "Columnas" del encabezado. */
  readonly posicionColumnas: PositionConfig = {
    my: 'right top', at: 'right bottom', of: '.cc-historial-columnas', offset: '0 8', collision: 'fit flipfit',
  };

  /** Cascada de las primeras filas: primera carga, "Actualizar" y cambio de filtros u orden (SPEC 07, C6). */
  readonly cascada = new Cascada();

  readonly origen: DataSource<LiquidacionResumenDto, string>;

  filtros: FiltrosLiquidaciones = {
    periodo: leerPeriodoGuardado(),
    procesadora: null,
    conPendientes: false,
    busqueda: '',
  };

  /** Texto del cuadro de búsqueda (se aplica después de la espera). */
  textoBusqueda = '';

  puedeBorrar = false;

  /** Skeleton (SPEC 02, M7): la primera carga y el reintento después de un error. */
  loading = true;

  /** Hay una primera página en camino (gira "Actualizar"). */
  cargandoLista = false;

  /** Error de carga: `null` sin error; si no, el mensaje de la API ('' si no vino ninguno). */
  error: string | null = null;

  /** Total con los filtros actuales (-1 mientras no se sabe). */
  total = -1;

  /** Si hay alguna liquidación sin filtros (null mientras no se sabe). Distingue `vacio` de `sin-resultados`. */
  hayLiquidaciones: boolean | null = null;

  resumen: ResumenLiquidacionesDto | null = null;

  cargandoResumen = false;

  errorResumen = false;

  liquidacionId: string | null = null;

  isPanelOpened = false;

  /**
   * Contexto de cliente (SPEC 09, F4): con el administrador en "Todos los clientes" se ve la columna Cliente. Cada
   * cambio de cliente recarga la grilla y los KPIs y cierra el detalle.
   */
  contexto: ContextoCliente | null = null;

  private readonly busquedas = new Subject<string>();

  private readonly pedidosResumen = new Subject<void>();

  private readonly suscripciones = new Subscription();

  /** Filas ya cargadas, por id (para `byKey`). Se vacía con cada primera página. */
  private readonly cargadas = new Map<string, LiquidacionResumenDto>();

  /** Cambia en cada primera página: una respuesta vieja no pisa el estado de una más nueva. */
  private turnoLista = 0;

  constructor(
    private liquidaciones: LiquidacionesService,
    private route: ActivatedRoute,
    private router: Router,
    private morph: MorphService,
    private contextoCliente: ContextoClienteService,
  ) {
    this.origen = new DataSource<LiquidacionResumenDto, string>({
      store: new CustomStore<LiquidacionResumenDto, string>({
        key: 'id',
        load: (opciones) => this.cargarPagina(opciones),
        // La grilla puede pedir una fila por clave (fila enfocada): se responde con lo ya cargado.
        byKey: (id) => Promise.resolve(this.cargadas.get(id) as LiquidacionResumenDto),
      }),
      pageSize: TAMANO_PAGINA,
    });
  }

  ngOnInit(): void {
    this.suscripciones.add(this.contextoCliente.contexto$.subscribe((contexto) => {
      const primero = this.contexto === null;
      this.contexto = contexto;
      if (!primero) {
        this.alCambiarCliente();
      }
    }));
    this.suscripciones.add(this.route.queryParamMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.abrir(id);
      }
    }));
    this.suscripciones.add(this.busquedas.pipe(
      debounceTime(DEBOUNCE_BUSQUEDA_MS),
      map((texto) => texto.trim()),
      filter((texto) => texto !== this.filtros.busqueda),
    ).subscribe((busqueda) => {
      this.filtros = { ...this.filtros, busqueda };
      this.recargarGrilla({ arriba: true });
    }));
    this.suscripciones.add(this.pedidosResumen.pipe(
      tap(() => {
        this.cargandoResumen = true;
        this.errorResumen = false;
      }),
      switchMap(() => this.liquidaciones.resumen({
        ...rangoPeriodo(this.filtros.periodo),
        procesadora: this.filtros.procesadora,
      }).pipe(
        map((respuesta) => ({ ok: true, resumen: respuesta.data })),
        catchError(() => of({ ok: false, resumen: null })),
      )),
    ).subscribe(({ ok, resumen }) => {
      this.cargandoResumen = false;
      this.errorResumen = !ok;
      if (ok) {
        this.resumen = normalizarResumen(resumen);
      }
    }));
    this.pedirResumen();
  }

  ngOnDestroy(): void {
    this.suscripciones.unsubscribe();
    this.origen.dispose();
  }

  /** Columna Cliente: solo con el administrador en "Todos los clientes". */
  get conCliente(): boolean {
    return !!this.contexto?.todos;
  }

  /** Estado de la lista sobre la grilla (el de error va aparte, con su mensaje). */
  get estado(): 'vacio' | 'sin-resultados' | null {
    if (this.loading || this.error !== null || this.total !== 0 || this.hayLiquidaciones === null) {
      return null;
    }
    return this.hayLiquidaciones ? 'sin-resultados' : 'vacio';
  }

  /** Algún filtro además del período: el estado sin resultados habla de filtros y no solo del período. */
  get otrosFiltros(): boolean {
    return !!this.filtros.procesadora || this.filtros.conPendientes || !!this.filtros.busqueda;
  }

  get filtrosActivos(): boolean {
    return this.filtros.periodo !== 'todo' || this.otrosFiltros;
  }

  get valorProcesadora(): ValorProcesadora {
    return this.filtros.procesadora ?? TODAS;
  }

  /** Lo que resumen los KPIs: el período y, si hay, la procesadora. */
  get contextoResumen(): string {
    const periodo = PERIODOS.find((p) => p.valor === this.filtros.periodo)?.etiqueta ?? '';
    return [periodo, nombreProcesadora(this.filtros.procesadora)].filter(Boolean).join(' · ');
  }

  get girando(): boolean {
    return this.cargandoLista || this.cargandoResumen;
  }

  // ---------- Filtros ----------

  cambiarPeriodo(valor: PeriodoHistorial | null | undefined): void {
    if (!esPeriodoHistorial(valor) || valor === this.filtros.periodo) {
      return;
    }
    this.filtros = { ...this.filtros, periodo: valor };
    guardarPeriodo(valor);
    this.recargarGrilla({ arriba: true });
    this.pedirResumen();
  }

  cambiarProcesadora(valor: ValorProcesadora | null | undefined): void {
    const procesadora = !valor || valor === TODAS ? null : valor;
    if (procesadora === this.filtros.procesadora) {
      return;
    }
    this.filtros = { ...this.filtros, procesadora };
    this.recargarGrilla({ arriba: true });
    this.pedirResumen();
  }

  cambiarPendientes(valor: boolean | null | undefined): void {
    const conPendientes = !!valor;
    if (conPendientes === this.filtros.conPendientes) {
      return;
    }
    this.filtros = { ...this.filtros, conPendientes };
    this.recargarGrilla({ arriba: true });
  }

  escribirBusqueda(texto: string | null | undefined): void {
    this.textoBusqueda = texto ?? '';
    this.busquedas.next(this.textoBusqueda);
  }

  elegirColumnas(): void {
    this.dataGrid?.instance.showColumnChooser();
  }

  /** "Limpiar filtros" del estado sin resultados: todas las procesadoras, sin búsqueda ni pendientes, y "Todo". */
  limpiarFiltros(): void {
    const periodoCambia = this.filtros.periodo !== 'todo';
    const procesadoraCambia = !!this.filtros.procesadora;
    this.filtros = { periodo: 'todo', procesadora: null, conPendientes: false, busqueda: '' };
    this.textoBusqueda = '';
    guardarPeriodo('todo');
    this.recargarGrilla({ arriba: true });
    if (periodoCambia || procesadoraCambia) {
      this.pedirResumen();
    }
  }

  /** "Actualizar" y "Reintentar": vuelve a pedir la lista (con su cascada) y el resumen. */
  actualizar = (): void => {
    if (this.error !== null) {
      this.loading = true;
    }
    this.recargarGrilla({ arriba: false });
    this.pedirResumen();
  };

  pedirResumen = (): void => {
    this.pedidosResumen.next();
  };

  importar = (): void => {
    this.router.navigate(['/liquidaciones/importar']);
  };

  // ---------- Grilla ----------

  fechaLiquidacion = (row: LiquidacionResumenDto): Date | null => parseFecha(row.fechaLiquidacion);

  fechaCarga = (row: LiquidacionResumenDto): Date | null => parseFechaHoraUtc(row.fechaCarga);

  procesadoraTexto = (row: LiquidacionResumenDto): string => nombreProcesadora(row.procesadora);

  // Morph (SPEC 02, M4 d): la fila se transforma en el panel de detalle.
  rowClick(e: DxDataGridTypes.RowClickEvent<LiquidacionResumenDto, string>): void {
    if (e.rowType !== 'data') {
      return;
    }
    const id = e.data.id;
    if (this.isPanelOpened) {
      this.abrir(id);
      return;
    }
    this.morph.run(e.rowElement, () => this.abrir(id), () => document.querySelector('liquidacion-panel .panel.open'));
  }

  /** Enter sobre una fila enfocada abre su detalle (la grilla no convierte Enter en rowClick). */
  onKeyDown(e: DxDataGridTypes.KeyDownEvent<LiquidacionResumenDto, string>): void {
    // e.event es el evento de DevExtreme; el nativo queda en originalEvent.
    const dxEvent = e.event as unknown as { originalEvent?: KeyboardEvent } & Partial<KeyboardEvent> | undefined;
    const event = dxEvent?.originalEvent ?? dxEvent;
    const target = event?.target as Element | null | undefined;
    if (event?.key !== 'Enter' || !target?.closest?.('.dx-datagrid-rowsview')) {
      return;
    }
    const id = e.component.option('focusedRowKey') as string | undefined;
    if (!id) {
      return;
    }
    const row = e.component.getRowElement(e.component.getRowIndexByKey(id))?.[0];
    if (this.isPanelOpened) {
      this.abrir(id);
      return;
    }
    this.morph.run(row, () => this.abrir(id), () => document.querySelector('liquidacion-panel .panel.open'));
  }

  onRowPrepared(e: DxDataGridTypes.RowPreparedEvent<LiquidacionResumenDto, string>): void {
    if (e.rowType === 'data') {
      e.rowElement.classList.toggle('cc-row-con-pendientes', e.data.sinClasificar > 0);
      this.cascada.preparar(e.rowElement);
    }
  }

  onContentReady(e: DxDataGridTypes.ContentReadyEvent<LiquidacionResumenDto, string>): void {
    this.cascada.listo();
    medirFilasGrilla(e.element);
  }

  /** Ordenar vuelve a armar la cascada de las primeras filas; desplazar no. */
  onOptionChanged(e: DxDataGridTypes.OptionChangedEvent<LiquidacionResumenDto, string>): void {
    if (/\.(sortOrder|sortIndex)$/.test(e.fullName)) {
      this.cascada.armar();
    }
  }

  onOpenedChange(value: boolean): void {
    if (!value) {
      this.liquidacionId = null;
    }
  }

  /** Recategorización en el panel: se actualiza la fila sin volver a pedir la lista. */
  onActualizada(resumen: ResumenActualizado): void {
    const grilla = this.dataGrid?.instance;
    const fila = grilla?.getVisibleRows().find((f) => f.rowType === 'data' && f.key === resumen.id);
    if (!grilla || !fila) {
      return;
    }
    const teniaPendientes = fila.data.sinClasificar > 0;
    Object.assign(fila.data, { sinClasificar: resumen.sinClasificar, totalDeducciones: resumen.totalDeducciones });
    grilla.repaintRows([fila.rowIndex]);
    // "Con conceptos sin clasificar" cuenta liquidaciones: cambia solo si esta dejó de tener (o volvió a tener) pendientes.
    if (teniaPendientes !== resumen.sinClasificar > 0) {
      this.pedirResumen();
    }
  }

  /** La fila borrada sale (fundido y −8 px, `cc-sale`) antes de recargar la lista (SPEC 07, C6). */
  async onBorrada(id: string): Promise<void> {
    const grilla = this.dataGrid?.instance;
    const indice = grilla ? grilla.getRowIndexByKey(id) : -1;
    if (grilla && indice >= 0) {
      await animarSalida(grilla.getRowElement(indice) as ArrayLike<Element> | undefined);
    }
    this.liquidacionId = null;
    this.recargarGrilla({ arriba: false, cascada: false });
    this.pedirResumen();
  }

  /** Otro cliente: el detalle abierto era del anterior, y la lista y los KPIs cambian. */
  private alCambiarCliente(): void {
    this.isPanelOpened = false;
    this.liquidacionId = null;
    this.hayLiquidaciones = null;
    this.recargarGrilla({ arriba: true });
    this.pedirResumen();
  }

  private abrir(id: string): void {
    this.liquidacionId = id;
    this.isPanelOpened = true;
  }

  /**
   * Vuelve a pedir la grilla con los filtros actuales. `arriba`: desde la primera página (cambio de filtros);
   * `cascada`: las primeras filas entran en cascada (no al recargar después de borrar).
   */
  private recargarGrilla({ arriba, cascada = true }: { arriba: boolean; cascada?: boolean }): void {
    const grilla = this.dataGrid?.instance;
    if (!grilla) {
      return;
    }
    if (cascada) {
      this.cascada.armar();
    }
    if (arriba) {
      this.total = -1;
      grilla.getScrollable()?.scrollTo({ top: 0 });
      grilla.getDataSource()?.pageIndex(0);
    }
    grilla.refresh();
  }

  /** `load` del CustomStore: una página de `GET /api/Liquidaciones` con los filtros del encabezado. */
  private async cargarPagina(opciones: LoadOptions<LiquidacionResumenDto>): Promise<Pagina> {
    const skip = Math.max(0, opciones.skip ?? 0);
    const take = Math.min(TAKE_MAXIMO, Math.max(1, opciones.take ?? TAMANO_PAGINA));
    const primera = skip === 0;
    const turno = primera ? ++this.turnoLista : this.turnoLista;
    const consulta: ConsultaLiquidaciones = {
      skip,
      take,
      orden: ordenDesde(opciones.sort),
      busqueda: this.filtros.busqueda,
      ...rangoPeriodo(this.filtros.periodo),
      procesadora: this.filtros.procesadora,
      conPendientes: this.filtros.conPendientes,
    };
    const filtrosActivos = this.filtrosActivos;
    if (primera) {
      // Fuera del ciclo de detección en curso: la grilla puede pedir la página mientras Angular revisa la vista.
      Promise.resolve().then(() => {
        this.cargandoLista = true;
      });
    }
    try {
      const respuesta = await firstValueFrom(this.liquidaciones.listar(consulta));
      const datos = respuesta.data;
      const items = datos?.items ?? [];
      // Respaldo para respuestas sin `total` (contrato anterior al SPEC 07): la lista completa, paginada acá.
      const pagina: Pagina = typeof datos?.total === 'number'
        ? { data: items, totalCount: datos.total }
        : { data: items.slice(skip, skip + take), totalCount: items.length };
      if (turno === this.turnoLista) {
        if (primera) {
          this.cargadas.clear();
        }
        pagina.data.forEach((fila) => this.cargadas.set(fila.id, fila));
        this.puedeBorrar = !!datos?.puedeBorrar;
        if (primera) {
          this.alCargarPrimera(pagina.totalCount, filtrosActivos, turno);
        }
      }
      return pagina;
    } catch (error) {
      if (turno === this.turnoLista) {
        // El error de carga es un estado de la lista con "Reintentar", no un aviso (SPEC 07, C3).
        this.error = mensajeApi(error) ?? '';
        this.loading = false;
        this.cargandoLista = false;
      }
      throw error;
    }
  }

  /** Primera página: sale el skeleton y, si no vino nada, se averigua si es `vacio` o `sin-resultados`. */
  private alCargarPrimera(total: number, filtrosActivos: boolean, turno: number): void {
    this.error = null;
    this.loading = false;
    this.cargandoLista = false;
    this.total = total;
    if (total > 0 || !filtrosActivos) {
      this.hayLiquidaciones = total > 0;
      return;
    }
    // Sin resultados con filtros: una página de 1 sin filtros dice si hay alguna liquidación.
    this.hayLiquidaciones = null;
    this.liquidaciones.listar({ skip: 0, take: 1 }).subscribe({
      next: (respuesta) => {
        if (turno === this.turnoLista) {
          const datos = respuesta.data;
          this.hayLiquidaciones = (typeof datos?.total === 'number' ? datos.total : datos?.items?.length ?? 0) > 0;
        }
      },
      // Si no se puede saber, se ofrece limpiar los filtros (no se afirma que no haya ninguna).
      error: () => {
        if (turno === this.turnoLista) {
          this.hayLiquidaciones = true;
        }
      },
    });
  }
}

@NgModule({
  imports: [
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    DxSelectBoxModule,
    DxSwitchModule,
    DxTextBoxModule,
    GridSkeletonModule,
    LiquidacionPanelModule,
    EncabezadoPaginaModule,
    EstadoVacioModule,
    SalidaModule,
    HistorialKpisModule,
  ],
  declarations: [LiquidacionesHistorialComponent],
  exports: [LiquidacionesHistorialComponent],
})
export class LiquidacionesHistorialModule { }
