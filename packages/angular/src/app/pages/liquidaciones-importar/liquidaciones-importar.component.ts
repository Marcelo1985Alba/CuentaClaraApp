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
import notify from 'devextreme/ui/notify';
import { WizardStepsModule } from 'src/app/components/utils/wizard-steps/wizard-steps.component';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import {
  CategoriaConcepto,
  ConceptoDto,
  CuentaContableDto,
  FormatoEjemplo,
  LiquidacionPreviewDto,
  Procesadora,
  TotalesLiquidacion,
} from 'src/app/core/liquidaciones/liquidaciones.models';
import {
  CATEGORIAS,
  CATEGORIAS_ASIGNABLES,
  PROCESADORAS,
  etiquetaTipo,
  nombreProcesadora,
  tipoCategoria,
} from 'src/app/core/liquidaciones/categorias';
import {
  FORMATO_IMPORTE,
  calcularTotales,
  contarSinClasificar,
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

/**
 * Asistente de importación de liquidaciones (SPEC 03, P2): procesadora → archivo → revisión → listo.
 * `leer` no guarda nada: al confirmar se reenvía el mismo archivo con las correcciones. Salir antes descarta todo.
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

  readonly extensiones = EXTENSIONES;

  readonly maxBytes = MAX_BYTES;

  readonly formatoImporte = FORMATO_IMPORTE;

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

  errorGuardado: string | null = null;

  liquidacionId: string | null = null;

  /** Descarga en curso (para deshabilitar su botón): `<procesadora>-<formato>` o `excel`. */
  descargando: string | null = null;

  private cuentas = new Map<CategoriaConcepto, CuentaContableDto>();

  private lectura?: Subscription;

  constructor(
    private liquidaciones: LiquidacionesService,
    private planCuentas: PlanCuentasService,
    private router: Router,
    private host: ElementRef<HTMLElement>,
  ) {}

  get puedeAvanzar(): boolean {
    return (this.paso === 0 && !!this.procesadora) || (this.paso === 1 && !!this.preview && !this.leyendo);
  }

  ngOnInit(): void {
    // La cuenta de cada categoría viene del plan de cuentas: se usa al cambiar una categoría en la revisión.
    this.planCuentas.obtener().subscribe({
      next: (response) => {
        this.cuentas = new Map((response.data?.cuentas ?? []).map((c) => [c.categoria, c]));
      },
      error: () => {
        this.cuentas.clear();
      },
    });
  }

  ngOnDestroy(): void {
    this.lectura?.unsubscribe();
  }

  // ---------- Paso 1: procesadora ----------

  elegirProcesadora(procesadora: Procesadora): void {
    if (procesadora !== this.procesadora) {
      // Otra procesadora: la lectura anterior (si la hubo) ya no vale.
      this.descartarLectura();
    }
    this.procesadora = procesadora;
  }

  descargarEjemplo(procesadora: Procesadora, formato: FormatoEjemplo): void {
    const clave = `${procesadora}-${formato}`;
    this.descargando = clave;
    this.liquidaciones.descargarEjemplo(procesadora, formato)
      .pipe(finalize(() => this.descargando = this.descargando === clave ? null : this.descargando))
      .subscribe({
        error: (error) => notify(mensajeApi(error) ?? $localize`No se pudo descargar el ejemplo.`, 'error', 4000),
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

  /** "Volver" de la revisión: descarta la lectura y vuelve a elegir el archivo. */
  volver(): void {
    this.descartarLectura();
    this.irAPaso(1);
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
    // El uploader solo elige: se vacía para poder volver a elegir el mismo archivo.
    setTimeout(() => e.component.reset());

    const error = this.validarArchivo(archivo);
    if (error) {
      this.descartarLectura();
      this.errorArchivo = error;
      return;
    }
    this.leerArchivo(archivo);
  }

  cambiarArchivo(): void {
    this.descartarLectura();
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

  clasificacionConcepto = (row: ConceptoRevision): string => (row.clasificadoManual ? $localize`Manual` : $localize`Automática`);

  filtrarSinClasificar(valor: boolean): void {
    this.soloSinClasificar = valor;
    this.filtro = valor ? ['categoria', '=', 'SinClasificar'] : null;
  }

  onEditorPreparing(e: DxDataGridTypes.EditorPreparingEvent): void {
    // En el editor solo se ofrecen categorías asignables (el lookup de la columna conserva las 14 para mostrar).
    if (e.parentType === 'dataRow' && e.dataField === 'categoria') {
      e.editorOptions.dataSource = CATEGORIAS_ASIGNABLES;
    }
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

  async confirmar(): Promise<void> {
    if (!this.archivo || !this.procesadora || this.guardando) {
      return;
    }
    // Si quedó una celda en edición, se guarda antes de armar las correcciones.
    await this.grid?.instance.saveEditData();

    const correcciones = this.conceptos
      .filter((c) => c.categoria !== c.categoriaOriginal)
      .map(({ orden, categoria }) => ({ orden, categoria }));

    this.guardando = true;
    this.errorGuardado = null;
    this.duplicadaId = null;
    this.liquidaciones.guardar(this.archivo, this.procesadora, correcciones)
      .pipe(finalize(() => this.guardando = false))
      .subscribe({
        next: (response) => {
          this.liquidacionId = response.data?.id ?? null;
          this.irAPaso(3);
        },
        error: (error: HttpErrorResponse) => {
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
    if (!this.liquidacionId || !this.preview) {
      return;
    }
    this.descargando = 'excel';
    this.liquidaciones.descargarExcel({
      id: this.liquidacionId,
      procesadora: this.preview.procesadora,
      numeroLiquidacion: this.preview.numeroLiquidacion,
    })
      .pipe(finalize(() => this.descargando = null))
      .subscribe({
        error: (error) => notify(mensajeApi(error) ?? $localize`No se pudo descargar el Excel.`, 'error', 4000),
      });
  }

  verEnHistorial(): void {
    this.router.navigate(['/liquidaciones/historial'], { queryParams: this.liquidacionId ? { id: this.liquidacionId } : {} });
  }

  importarOtra(): void {
    this.descartarLectura();
    this.procesadora = null;
    this.liquidacionId = null;
    this.irAPaso(0);
  }

  nombreProcesadora(procesadora: Procesadora | null): string {
    return nombreProcesadora(procesadora);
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
              ? $localize`No se pudo conectar con el servidor. Revisá tu conexión y probá de nuevo.`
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

  /** Cambia de paso y lleva el foco al título del paso nuevo (lectores de pantalla y teclado). */
  private irAPaso(paso: PasoAsistente): void {
    this.direccion = paso < this.paso ? 'atras' : 'adelante';
    this.paso = paso;
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.cc-wizard-title')?.focus());
  }
}

@NgModule({
  imports: [
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    DxFileUploaderModule,
    DxLoadIndicatorModule,
    DxSwitchModule,
    GridSkeletonModule,
    LiquidacionesPipesModule,
    WizardStepsModule,
    ContadorModule,
  ],
  declarations: [LiquidacionesImportarComponent],
  exports: [LiquidacionesImportarComponent],
})
export class LiquidacionesImportarModule { }
