import { Component, ElementRef, NgModule, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxDataGridComponent, DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { DxFileUploaderModule, DxFileUploaderTypes } from 'devextreme-angular/ui/file-uploader';
import { DxLoadIndicatorModule } from 'devextreme-angular/ui/load-indicator';
import { DxSwitchModule } from 'devextreme-angular/ui/switch';
import { WizardStepsModule } from 'src/app/components/utils/wizard-steps/wizard-steps.component';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { AnilloModule } from 'src/app/components/utils/anillo/anillo.component';
import { BotonEstadoModule, EstadoBoton } from 'src/app/components/utils/boton-estado/boton-estado.component';
import { animarSalida } from 'src/app/core/motion/salida';
import { DUR_BASE_MS } from 'src/app/core/motion/animations';
import { accionReintentar, avisar } from 'src/app/core/avisos/avisos';
import { confirmar } from 'src/app/core/avisos/confirmar';
import { SpotlightModule } from 'src/app/core/motion/spotlight.directive';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { EstadoVacioModule } from 'src/app/components/utils/estado-vacio/estado-vacio.component';
import { SelectorClienteModule } from 'src/app/components/library/selector-cliente/selector-cliente.component';
import { ClienteSeleccionadoService } from 'src/app/core/clientes/cliente-seleccionado.service';
import { ContextoCliente, ContextoClienteService } from 'src/app/core/clientes/contexto-cliente.service';
import {
  CategoriaConcepto,
  ConceptoDto,
  CuentaContableDto,
  FormatoArchivo,
  FormatoEjemplo,
  LiquidacionPreviewDto,
  Procesadora,
  TotalesLiquidacion,
} from 'src/app/core/liquidaciones/liquidaciones.models';
import {
  CATEGORIAS,
  PROCESADORAS,
  etiquetaTipo,
  nombreProcesadora,
  tipoCategoria,
} from 'src/app/core/liquidaciones/categorias';
import {
  FORMATO_FECHA,
  FORMATO_IMPORTE,
  calcularTotales,
  contarSinClasificar,
  formatTamano,
  parseFecha,
} from 'src/app/core/liquidaciones/liquidaciones.formato';
import { LiquidacionesPipesModule } from 'src/app/core/liquidaciones/liquidaciones.pipes';
import { ContadorModule } from 'src/app/core/liquidaciones/contador.directive';
import {
  LiquidacionesService,
  liquidacionDuplicadaId,
  mensajeApi,
} from 'src/app/core/liquidaciones/liquidaciones.service';
import { PlanCuentasService } from '../plan-cuentas/plan-cuentas.service';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { avisoDeError } from 'src/app/core/avisos/mensaje-error';
import { EDITOR_CATEGORIA, prepararEditorCategoria } from 'src/app/core/combos/combos';

/** Concepto de la revisión: guarda la categoría leída para saber cuáles corrigió el usuario. */
interface ConceptoRevision extends ConceptoDto {
  categoriaOriginal: CategoriaConcepto;
  clasificadoManualOriginal: boolean;
}

type PasoAsistente = 0 | 1 | 2 | 3;

/** Sentido del último cambio de paso: el panel nuevo entra desde ese lado (A1, en theme/styles/_liquidaciones.scss). */
type DireccionPaso = 'adelante' | 'atras';

const EXTENSIONES = ['.pdf', '.xlsx', '.csv'];
const MAX_BYTES = 10 * 1024 * 1024;
const CLASE_SIN_CLASIFICAR = 'cc-row-sin-clasificar';

/** Salida del paso (SPEC 07, I1): clase y keyframes de _motion.scss; la clase de cada panel, en _liquidaciones.scss. */
const SALIDA_PASO: Readonly<Record<DireccionPaso, string>> = {
  adelante: 'cc-paso-sale',
  atras: 'cc-paso-sale-atras',
};

/**
 * Cuánto se ve el check de "Confirmar y guardar" antes de pasar a "Listo": lo que tarda en cerrarse el anillo
 * (`cc-anillo`: los arcos en --dur-slow y el tilde en --dur-base después de --dur-base, 480 ms).
 */
const PAUSA_EXITO_MS = DUR_BASE_MS * 2;

/** Etiqueta del ícono de la ficha del archivo (nombres de formato: no se traducen). */
const ETIQUETA_FORMATO: Readonly<Record<FormatoArchivo, string>> = { Pdf: 'PDF', Xlsx: 'XLSX', Csv: 'CSV' };

/**
 * Asistente de importación de liquidaciones (SPEC 03, P2): procesadora → archivo → revisión → listo.
 * `leer` no guarda nada: al confirmar se reenvía el mismo archivo con las correcciones. Salir antes descarta todo.
 *
 * SPEC 07 (I1): el panel que se va sale (`cc-paso-sale` / `cc-paso-sale-atras`, --dur-fast) antes de montar el
 * nuevo; el archivo aceptado se ve como una ficha; "Confirmar y guardar" es un `cc-boton-estado` (cargando → éxito)
 * y el paso "Listo" cierra el anillo de la marca ("la cuenta que cierra").
 */
@Component({
  selector: 'app-liquidaciones-importar',
  templateUrl: './liquidaciones-importar.component.html',
  styleUrl: './liquidaciones-importar.component.scss',
})
export class LiquidacionesImportarComponent implements OnInit, OnDestroy {
  @ViewChild(DxDataGridComponent) grid?: DxDataGridComponent;

  readonly pasos = [$localize`Procesadora`, $localize`Archivo`, $localize`Revisión`, $localize`Listo`];

  readonly tarjetas = PROCESADORAS.map((p) => ({
    ...p,
    ariaEjemploPdf: $localize`Ejemplo PDF de ${p.nombre}:procesadora:`,
    ariaEjemploXlsx: $localize`Ejemplo Excel de ${p.nombre}:procesadora:`,
  }));

  readonly categorias = CATEGORIAS;

  readonly editorCategoria = EDITOR_CATEGORIA;

  readonly extensiones = EXTENSIONES;

  readonly maxBytes = MAX_BYTES;

  readonly formatoImporte = FORMATO_IMPORTE;

  readonly formatoFecha = FORMATO_FECHA;

  readonly textos = {
    elegirArchivo: $localize`Elegir archivo`,
    arrastrar: $localize`o arrastrá el archivo acá`,
    extensionInvalida: $localize`Formato no admitido. Usá un PDF, un Excel (.xlsx) o un CSV.`,
    muyGrande: $localize`El archivo supera los 10 MB.`,
    gruposProcesadora: $localize`Procesadoras`,
  };

  paso: PasoAsistente = 0;

  /** null hasta el primer cambio de paso: la carga de la página ya tiene su transición. */
  direccion: DireccionPaso | null = null;

  procesadora: Procesadora | null = null;

  archivo: File | null = null;

  leyendo = false;

  arrastrando = false;

  errorArchivo: string | null = null;

  duplicadaId: string | null = null;

  duplicadaMensaje: string | null = null;

  preview: LiquidacionPreviewDto | null = null;

  conceptos: ConceptoRevision[] = [];

  totales: TotalesLiquidacion | null = null;

  sinClasificar = 0;

  soloSinClasificar = false;

  /** filterValue de la grilla: se arma una sola vez por cambio del switch (no en cada detección de cambios). */
  filtro: string[] | null = null;

  guardando = false;

  /** Estado de "Confirmar y guardar" (cc-boton-estado): cargando mientras guarda y éxito antes del paso "Listo". */
  estadoGuardar: EstadoBoton = 'inicial';

  /** Mientras el panel del paso sale: no se aceptan otros cambios de paso. */
  cambiandoPaso = false;

  errorGuardado: string | null = null;

  liquidacionId: string | null = null;

  /** Descarga en curso (para deshabilitar su botón): `<procesadora>-<formato>` o `excel`. */
  /** Botones de descarga con estado (SPEC 13, B2), por clave: `excel` o `<procesadora>-<formato>`. */
  estadosDescarga: Record<string, EstadoBoton> = {};

  /**
   * Con qué cliente se importa (SPEC 09, F4): el administrador en "Todos los clientes" no puede importar y ve un
   * estado vacío; con un cliente elegido, el asistente dice para quién importa. `null` hasta la primera emisión.
   */
  contexto: ContextoCliente | null = null;

  private cuentas = new Map<CategoriaConcepto, CuentaContableDto>();

  private lectura?: Subscription;

  private pedidoPlan?: Subscription;

  private pausaExito = 0;

  private readonly suscripciones = new Subscription();

  /** Quita la guardia del selector de cliente al salir de la pantalla. */
  private quitarGuardia?: () => void;

  constructor(
    private liquidaciones: LiquidacionesService,
    private planCuentas: PlanCuentasService,
    private router: Router,
    private host: ElementRef<HTMLElement>,
    private contextoCliente: ContextoClienteService,
    private seleccion: ClienteSeleccionadoService,
  ) {}

  get puedeAvanzar(): boolean {
    return (this.paso === 0 && !!this.procesadora) || (this.paso === 1 && !!this.preview && !this.leyendo);
  }

  /** Ficha del archivo aceptado: el formato en el ícono y el tamaño. */
  get etiquetaFormato(): string {
    return this.preview ? ETIQUETA_FORMATO[this.preview.formato] ?? this.preview.formato : '';
  }

  get tamanoArchivo(): string {
    return formatTamano(this.archivo?.size);
  }

  ngOnInit(): void {
    // Cada cambio de cliente (SPEC 09, F2) empieza de cero, con el plan de cuentas de ese cliente.
    this.suscripciones.add(this.contextoCliente.contexto$.subscribe((contexto) => {
      const primero = this.contexto === null;
      this.contexto = contexto;
      if (!primero) {
        this.reiniciar();
      }
      this.cargarPlan();
    }));
    this.quitarGuardia = this.seleccion.registrarGuardia(() => this.confirmarCambioCliente());
  }

  ngOnDestroy(): void {
    this.lectura?.unsubscribe();
    this.pedidoPlan?.unsubscribe();
    this.suscripciones.unsubscribe();
    this.quitarGuardia?.();
    window.clearTimeout(this.pausaExito);
  }

  // ---------- Paso 1: procesadora ----------

  elegirProcesadora(procesadora: Procesadora): void {
    if (procesadora !== this.procesadora) {
      // Otra procesadora: la lectura anterior (si la hubo) ya no vale.
      this.descartarLectura();
    }
    this.procesadora = procesadora;
  }

  estadoDescarga(clave: string): EstadoBoton {
    return this.estadosDescarga[clave] ?? 'inicial';
  }

  descargarEjemplo(procesadora: Procesadora, formato: FormatoEjemplo): void {
    const clave = `${procesadora}-${formato}`;
    if (this.estadoDescarga(clave) !== 'inicial') {
      return;
    }
    this.estadosDescarga[clave] = 'cargando';
    this.liquidaciones.descargarEjemplo(procesadora, formato).subscribe({
      complete: () => this.estadosDescarga[clave] = 'exito',
      error: (error) => {
        this.estadosDescarga[clave] = 'inicial';
        avisar({
          ...avisoDeError($localize`No se pudo descargar el ejemplo.`, error),
          accion: accionReintentar(() => this.descargarEjemplo(procesadora, formato)),
        }, 'error');
      },
    });
  }

  // ---------- Navegación ----------

  siguiente(): void {
    if (!this.puedeAvanzar) {
      return;
    }
    this.irAPaso((this.paso + 1) as PasoAsistente);
  }

  anterior(): void {
    if (this.paso === 1) {
      this.irAPaso(0);
    }
  }

  /** "Volver" de la revisión: descarta la lectura y vuelve a elegir el archivo (después de que salga el panel). */
  volver(): void {
    this.irAPaso(1, () => this.descartarLectura());
  }

  abrirExistente(): void {
    if (this.duplicadaId) {
      this.router.navigate(['/liquidaciones/historial'], { queryParams: { id: this.duplicadaId } });
    }
  }

  // ---------- Paso 2: archivo ----------

  onArchivoElegido(e: DxFileUploaderTypes.ValueChangedEvent): void {
    const archivo = e.value?.[0];
    this.arrastrando = false;
    if (!archivo) {
      return;
    }
    // El uploader solo elige: se vacía para poder volver a elegir el mismo archivo. Si la ficha ya lo reemplazó
    // (el uploader se quitó del DOM), no queda nada que vaciar.
    setTimeout(() => {
      try {
        e.component.reset();
      } catch {
        // Componente ya destruido.
      }
    });

    const error = this.validarArchivo(archivo);
    if (error) {
      this.descartarLectura();
      this.errorArchivo = error;
      return;
    }
    this.leerArchivo(archivo);
  }

  /** "Cambiar archivo" de la ficha: vuelve a la zona de arrastre y deja el foco en "Elegir archivo". */
  cambiarArchivo(): void {
    this.descartarLectura();
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.cc-dropzone .dx-fileuploader-button')?.focus());
  }

  // ---------- Paso 3: revisión ----------

  /** Al cambiar la categoría se actualizan también el tipo, la cuenta y la marca de clasificación manual. */
  setCategoria = (newData: Partial<ConceptoRevision>, value: CategoriaConcepto, current: ConceptoRevision): void => {
    const cuenta = this.cuentas.get(value);
    newData.categoria = value;
    newData.tipo = tipoCategoria(value);
    newData.cuentaCodigo = cuenta?.codigo || null;
    newData.cuentaNombre = cuenta?.nombre || null;
    newData.clasificadoManual = value === current.categoriaOriginal ? current.clasificadoManualOriginal : true;
  };

  fechaConcepto = (row: ConceptoRevision): Date | null => parseFecha(row.fecha);

  tipoConcepto = (row: ConceptoRevision): string => etiquetaTipo(tipoCategoria(row.categoria));

  cuentaConcepto = (row: ConceptoRevision): string => [row.cuentaCodigo, row.cuentaNombre].filter(Boolean).join(' · ');

  clasificacionConcepto = (row: ConceptoRevision): string => (row.clasificadoManual ? $localize`Manual` : $localize`Automática`);

  filtrarSinClasificar(valor: boolean): void {
    this.soloSinClasificar = valor;
    this.filtro = valor ? ['categoria', '=', 'SinClasificar'] : null;
  }

  onEditorPreparing(e: DxDataGridTypes.EditorPreparingEvent): void {
    prepararEditorCategoria(e);
  }

  onRowPrepared(e: DxDataGridTypes.RowPreparedEvent): void {
    if (e.rowType === 'data') {
      e.rowElement.classList.toggle(CLASE_SIN_CLASIFICAR, e.data.categoria === 'SinClasificar');
    }
  }

  onRowUpdated(e: DxDataGridTypes.RowUpdatedEvent): void {
    this.actualizarResumen();
    // La fila no siempre se vuelve a pintar (edición en celda): la clase se cambia sobre el mismo elemento.
    const index = e.component.getRowIndexByKey(e.key);
    if (index >= 0) {
      const sinClasificar = e.data.categoria === 'SinClasificar';
      e.component.getRowElement(index)?.forEach((row: Element) => row.classList.toggle(CLASE_SIN_CLASIFICAR, sinClasificar));
    }
  }

  /**
   * "Confirmar y guardar": el botón pasa a `cargando` mientras guarda y, si sale bien, a `exito` (el anillo se cierra
   * con el check); recién después el asistente pasa al paso "Listo". Con un error vuelve a `inicial`.
   */
  async confirmar(): Promise<void> {
    if (!this.archivo || !this.procesadora || this.guardando) {
      return;
    }
    this.guardando = true;
    this.estadoGuardar = 'cargando';
    // Si quedó una celda en edición, se guarda antes de armar las correcciones.
    await this.grid?.instance.saveEditData();

    const correcciones = this.conceptos
      .filter((c) => c.categoria !== c.categoriaOriginal)
      .map(({ orden, categoria }) => ({ orden, categoria }));

    this.errorGuardado = null;
    this.duplicadaId = null;
    this.liquidaciones.guardar(this.archivo, this.procesadora, correcciones)
      .subscribe({
        next: (response) => {
          this.liquidacionId = response.data?.id ?? null;
          this.estadoGuardar = 'exito';
          this.pausaExito = window.setTimeout(() => this.irAPaso(3, () => this.guardando = false), PAUSA_EXITO_MS);
        },
        error: (error: HttpErrorResponse) => {
          this.guardando = false;
          this.estadoGuardar = 'inicial';
          if (error.status === 409) {
            this.mostrarDuplicada(error);
            return;
          }
          this.errorGuardado = mensajeApi(error) ?? $localize`No se pudo guardar la liquidación. Probá de nuevo.`;
        },
      });
  }

  // ---------- Paso 4: listo ----------

  descargarExcel(): void {
    if (!this.liquidacionId || !this.preview || this.estadoDescarga('excel') !== 'inicial') {
      return;
    }
    this.estadosDescarga['excel'] = 'cargando';
    this.liquidaciones.descargarExcel({
      id: this.liquidacionId,
      procesadora: this.preview.procesadora,
      numeroLiquidacion: this.preview.numeroLiquidacion,
    }).subscribe({
      complete: () => this.estadosDescarga['excel'] = 'exito',
      error: (error) => {
        this.estadosDescarga['excel'] = 'inicial';
        avisar({
          ...avisoDeError($localize`No se pudo descargar el Excel.`, error),
          accion: accionReintentar(() => this.descargarExcel()),
        }, 'error');
      },
    });
  }

  verEnHistorial(): void {
    this.router.navigate(['/liquidaciones/historial'], { queryParams: this.liquidacionId ? { id: this.liquidacionId } : {} });
  }

  importarOtra(): void {
    this.irAPaso(0, () => {
      this.descartarLectura();
      this.procesadora = null;
      this.liquidacionId = null;
    });
  }

  nombreProcesadora(procesadora: Procesadora | null): string {
    return nombreProcesadora(procesadora);
  }

  /** La cuenta de cada categoría viene del plan de cuentas: se usa al cambiar una categoría en la revisión. */
  private cargarPlan(): void {
    this.pedidoPlan?.unsubscribe();
    if (this.contexto?.todos) {
      this.cuentas.clear();
      return;
    }
    this.pedidoPlan = this.planCuentas.obtener().subscribe({
      next: (response) => {
        this.cuentas = new Map((response.data?.cuentas ?? []).map((c) => [c.categoria, c]));
      },
      error: () => {
        this.cuentas.clear();
      },
    });
  }

  /**
   * Guardia del selector de cliente (SPEC 09, F2): con una liquidación leída y sin guardar, confirma antes de
   * cambiar de cliente.
   */
  private async confirmarCambioCliente(): Promise<boolean> {
    if (!this.preview || this.liquidacionId || this.estadoGuardar !== 'inicial') {
      return true;
    }
    return confirmar({
      titulo: $localize`Cambiar de cliente`,
      mensaje: $localize`¿Cambiar de cliente?`,
      consecuencia: $localize`Vas a perder la liquidación leída.`,
      accion: $localize`Cambiar de cliente`,
      tono: 'atencion',
    });
  }

  /** Otro cliente: el asistente vuelve al primer paso sin animar (es otra pantalla, no un paso atrás). */
  private reiniciar(): void {
    window.clearTimeout(this.pausaExito);
    this.descartarLectura();
    this.procesadora = null;
    this.liquidacionId = null;
    this.guardando = false;
    this.estadoGuardar = 'inicial';
    this.cambiandoPaso = false;
    this.direccion = null;
    this.paso = 0;
  }

  private leerArchivo(archivo: File): void {
    if (!this.procesadora) {
      return;
    }
    this.descartarLectura();
    this.archivo = archivo;
    this.leyendo = true;
    this.lectura = this.liquidaciones.leer(archivo, this.procesadora)
      .pipe(finalize(() => this.leyendo = false))
      .subscribe({
        next: (response) => {
          if (!response.data) {
            this.archivo = null;
            this.errorArchivo = mensajeApi(response) ?? $localize`No se pudo leer el archivo.`;
            return;
          }
          this.cargarPreview(response.data);
        },
        error: (error: HttpErrorResponse) => {
          this.archivo = null;
          if (error.status === 409) {
            this.mostrarDuplicada(error);
            return;
          }
          this.errorArchivo = mensajeApi(error)
            ?? (error.status === 0
              ? $localize`No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.`
              : $localize`No se pudo leer el archivo.`);
        },
      });
  }

  private cargarPreview(preview: LiquidacionPreviewDto): void {
    this.preview = preview;
    this.conceptos = preview.conceptos.map((c) => ({
      ...c,
      tipo: c.tipo ?? tipoCategoria(c.categoria),
      categoriaOriginal: c.categoria,
      clasificadoManualOriginal: c.clasificadoManual,
    }));
    this.actualizarResumen();
  }

  private actualizarResumen(): void {
    if (!this.preview) {
      this.totales = null;
      this.sinClasificar = 0;
      return;
    }
    this.totales = calcularTotales(this.preview.importeBruto, this.preview.importeNeto, this.conceptos);
    this.sinClasificar = contarSinClasificar(this.conceptos);
  }

  private mostrarDuplicada(error: HttpErrorResponse): void {
    this.duplicadaId = liquidacionDuplicadaId(error);
    this.duplicadaMensaje = mensajeApi(error) ?? $localize`Esta liquidación ya fue importada.`;
  }

  private descartarLectura(): void {
    this.lectura?.unsubscribe();
    this.lectura = undefined;
    this.leyendo = false;
    this.archivo = null;
    this.preview = null;
    this.conceptos = [];
    this.totales = null;
    this.sinClasificar = 0;
    this.soloSinClasificar = false;
    this.filtro = null;
    this.errorArchivo = null;
    this.errorGuardado = null;
    this.duplicadaId = null;
    this.duplicadaMensaje = null;
  }

  private validarArchivo(archivo: File): string | null {
    const nombre = archivo.name.toLowerCase();
    if (!EXTENSIONES.some((ext) => nombre.endsWith(ext))) {
      return this.textos.extensionInvalida;
    }
    if (archivo.size > MAX_BYTES) {
      return this.textos.muyGrande;
    }
    return null;
  }

  /**
   * Cambia de paso: primero sale el panel actual (`cc-paso-sale` / `cc-paso-sale-atras`, --dur-fast; con movimiento
   * reducido, 0 s), después corre `antes` (lo que vacía el paso que se fue, para que no cambie mientras sale), se monta
   * el nuevo con `cc-paso-entra*` y el foco va a su título (lectores de pantalla y teclado).
   */
  private async irAPaso(paso: PasoAsistente, antes?: () => void): Promise<void> {
    if (this.cambiandoPaso) {
      return;
    }
    // Mismo paso: no hay panel que salga (el mismo <section> seguiría en pantalla con la salida aplicada).
    if (paso === this.paso) {
      antes?.();
      return;
    }
    const direccion: DireccionPaso = paso < this.paso ? 'atras' : 'adelante';
    this.cambiandoPaso = true;
    try {
      await animarSalida(this.host.nativeElement.querySelector('.cc-wizard-panel'), SALIDA_PASO[direccion]);
    } finally {
      this.cambiandoPaso = false;
    }
    antes?.();
    this.direccion = direccion;
    this.paso = paso;
    this.estadoGuardar = 'inicial';
    this.volverArriba();
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.cc-wizard-title')?.focus());
  }

  /**
   * El paso nuevo arranca arriba, con el encabezado expandido: si no, "Listo" llegaba con el desplazamiento de
   * "Revisión" (para llegar a "Confirmar y guardar" hay que bajar) y el encabezado a medio compactar (Impeccable,
   * SPEC 07). Sin animación de scroll: el paso ya entra con la suya.
   */
  private volverArriba(): void {
    for (let el: HTMLElement | null = this.host.nativeElement.parentElement; el; el = el.parentElement) {
      if (el.scrollTop > 0) {
        el.scrollTop = 0;
      }
    }
  }
}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    DxFileUploaderModule,
    DxLoadIndicatorModule,
    DxSwitchModule,
    GridSkeletonModule,
    EstadoVacioModule,
    SelectorClienteModule,
    LiquidacionesPipesModule,
    WizardStepsModule,
    ContadorModule,
    EncabezadoPaginaModule,
    SpotlightModule,
    AnilloModule,
    BotonEstadoModule,
  ],
  declarations: [LiquidacionesImportarComponent],
  exports: [LiquidacionesImportarComponent],
})
export class LiquidacionesImportarModule { }
