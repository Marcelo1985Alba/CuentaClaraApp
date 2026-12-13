import {
  Component, EventEmitter, Input, NgModule, OnChanges, OnDestroy, Output, SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription, finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { DxLoadIndicatorModule } from 'devextreme-angular/ui/load-indicator';
import {
  CategoriaConcepto,
  ConceptoDto,
  LiquidacionDto,
  LiquidacionResumenDto,
  TotalesLiquidacion,
} from 'src/app/core/liquidaciones/liquidaciones.models';
import {
  CATEGORIAS,
  etiquetaTipo,
  tipoCategoria,
} from 'src/app/core/liquidaciones/categorias';
import {
  FORMATO_FECHA,
  FORMATO_IMPORTE,
  calcularTotales,
  contarSinClasificar,
  parseFecha,
} from 'src/app/core/liquidaciones/liquidaciones.formato';
import { LiquidacionesPipesModule } from 'src/app/core/liquidaciones/liquidaciones.pipes';
import { ContadorModule } from 'src/app/core/liquidaciones/contador.directive';
import { destacarFilaGuardada } from 'src/app/core/liquidaciones/filas';
import { accionReintentar, avisar } from 'src/app/core/avisos/avisos';
import { confirmar, escaparHtml } from 'src/app/core/avisos/confirmar';
import { LiquidacionesService, mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { avisoDeError } from 'src/app/core/avisos/mensaje-error';
import { EDITOR_CATEGORIA, prepararEditorCategoria } from 'src/app/core/combos/combos';
import { BotonEstadoModule, EstadoBoton } from 'src/app/components/utils/boton-estado/boton-estado.component';

/** Lo que el historial necesita para actualizar su fila sin volver a pedir la lista. */
export type ResumenActualizado = Pick<LiquidacionResumenDto, 'id' | 'sinClasificar' | 'totalDeducciones'>;

type CamposClasificacion = Pick<ConceptoDto, 'categoria' | 'tipo' | 'clasificadoManual' | 'cuentaCodigo' | 'cuentaNombre'>;

const CLASE_SIN_CLASIFICAR = 'cc-row-sin-clasificar';

function camposClasificacion(concepto: CamposClasificacion): CamposClasificacion {
  return {
    categoria: concepto.categoria,
    tipo: concepto.tipo ?? tipoCategoria(concepto.categoria),
    clasificadoManual: concepto.clasificadoManual,
    cuentaCodigo: concepto.cuentaCodigo,
    cuentaNombre: concepto.cuentaNombre,
  };
}

/**
 * Panel de detalle de una liquidación del historial (SPEC 03, P3 y H4). Se abre con Morph desde la fila
 * (patrón M4 d del SPEC 02). La categoría de cada concepto se guarda al cambiarla.
 *
 * SPEC 07 (H1): con el panel abierto, el contenido de otra liquidación entra con un fundido; los totales cuentan con
 * `ccContador`; al borrar, el historial hace salir la fila antes de recargar.
 */
@Component({
  selector: 'liquidacion-panel',
  templateUrl: './liquidacion-panel.component.html',
  styleUrl: './liquidacion-panel.component.scss',
})
export class LiquidacionPanelComponent implements OnChanges, OnDestroy {
  @Input() liquidacionId: string | null = null;

  @Input() isOpened = false;

  /** Lo informa la API (`puedeBorrar`, rol Admin). */
  @Input() puedeBorrar = false;

  @Output() isOpenedChange = new EventEmitter<boolean>();

  @Output() actualizada = new EventEmitter<ResumenActualizado>();

  @Output() borrada = new EventEmitter<string>();

  readonly categorias = CATEGORIAS;

  readonly editorCategoria = EDITOR_CATEGORIA;

  readonly formatoImporte = FORMATO_IMPORTE;

  readonly formatoFecha = FORMATO_FECHA;

  readonly textos = {
    cerrar: $localize`Cerrar el detalle`,
  };

  detalle: LiquidacionDto | null = null;

  totales: TotalesLiquidacion | null = null;

  sinClasificar = 0;

  isLoading = false;

  errorCarga: string | null = null;

  /** Botones con estado (SPEC 13, B2). */
  estadoExcel: EstadoBoton = 'inicial';

  estadoOriginal: EstadoBoton = 'inicial';

  estadoBorrar: EstadoBoton = 'inicial';

  /** La liquidación borrada mientras el botón muestra el éxito: el panel se cierra al terminar (B2). */
  private borradaId: string | null = null;

  /**
   * El contenido entra con un fundido (`cc-liq-panel-fundido`, SPEC 07, H1) cuando se cambia de liquidación con el
   * panel abierto. Al abrirlo no: la apertura ya es el Morph desde la fila.
   */
  fundir = false;

  private carga?: Subscription;

  /** Conceptos cuya categoría la API acaba de guardar (para el feedback de la fila en onRowUpdated). */
  private guardados = new Set<string>();

  constructor(private liquidaciones: LiquidacionesService) {}

  ngOnChanges(changes: SimpleChanges): void {
    // Se recarga en cada apertura (el historial vuelve el id a null al cerrar). Con null se conserva el detalle
    // para que el panel no se vacíe mientras se cierra.
    if (changes['liquidacionId'] && this.liquidacionId) {
      this.fundir = !changes['isOpened'] && this.isOpened && !!this.detalle;
      this.cargar(this.liquidacionId);
    }
  }

  ngOnDestroy(): void {
    this.carga?.unsubscribe();
  }

  cerrar(): void {
    this.isOpened = false;
    this.isOpenedChange.emit(false);
  }

  /** Escape cierra el panel, salvo dentro de la grilla (ahí cancela la edición de la celda). */
  onEscape(event: Event): void {
    if ((event.target as Element | null)?.closest?.('.dx-datagrid')) {
      return;
    }
    this.cerrar();
  }

  fechaConcepto = (row: ConceptoDto): Date | null => parseFecha(row.fecha);

  tipoConcepto = (row: ConceptoDto): string => etiquetaTipo(tipoCategoria(row.categoria));

  cuentaConcepto = (row: ConceptoDto): string => [row.cuentaCodigo, row.cuentaNombre].filter(Boolean).join(' · ');

  clasificacionConcepto = (row: ConceptoDto): string => (row.clasificadoManual ? $localize`Manual` : $localize`Automática`);

  onEditorPreparing(e: DxDataGridTypes.EditorPreparingEvent): void {
    prepararEditorCategoria(e);
  }

  onRowPrepared(e: DxDataGridTypes.RowPreparedEvent<ConceptoDto, string>): void {
    if (e.rowType === 'data') {
      e.rowElement.classList.toggle(CLASE_SIN_CLASIFICAR, e.data.categoria === 'SinClasificar');
    }
  }

  /**
   * Guarda la categoría con `PUT .../conceptos/{conceptoId}` antes de aplicar el cambio en la grilla.
   * Con la respuesta se completan tipo, cuenta y `clasificadoManual`; si falla, la fila vuelve a su valor anterior.
   */
  onRowUpdating(e: DxDataGridTypes.RowUpdatingEvent<ConceptoDto, string>): void {
    const categoria = e.newData.categoria as CategoriaConcepto | undefined;
    const detalle = this.detalle;
    if (!detalle || !e.key || !categoria || categoria === e.oldData.categoria) {
      return;
    }
    e.cancel = new Promise<boolean>((resolve) => {
      this.liquidaciones.recategorizar(detalle.id, e.key, categoria).subscribe({
        next: (response) => {
          const concepto = response.data;
          Object.assign(e.newData, concepto
            ? camposClasificacion(concepto)
            : { categoria, tipo: tipoCategoria(categoria), clasificadoManual: true });
          this.guardados.add(e.key);
          avisar($localize`Categoría actualizada`, 'exito');
          resolve(false);
        },
        error: (error) => {
          Object.assign(e.newData, camposClasificacion(e.oldData));
          avisar(avisoDeError($localize`No se pudo cambiar la categoría.`, error), 'error');
          resolve(false);
        },
      });
    });
  }

  onRowUpdated(e: DxDataGridTypes.RowUpdatedEvent<ConceptoDto, string>): void {
    this.actualizarResumen();
    const guardado = this.guardados.delete(e.key);
    const index = e.component.getRowIndexByKey(e.key);
    if (index >= 0) {
      const sinClasificar = e.data.categoria === 'SinClasificar';
      e.component.getRowElement(index)?.forEach((row: Element) => {
        const eraSinClasificar = row.classList.contains(CLASE_SIN_CLASIFICAR);
        row.classList.toggle(CLASE_SIN_CLASIFICAR, sinClasificar);
        // Una fila que deja de estar sin clasificar ya tiene su transición de ámbar a neutra (A6).
        if (guardado && !eraSinClasificar && !sinClasificar) {
          destacarFilaGuardada([row]);
        }
      });
    }
    if (this.detalle && this.totales) {
      this.actualizada.emit({
        id: this.detalle.id,
        sinClasificar: this.sinClasificar,
        totalDeducciones: this.totales.totalDeducciones,
      });
    }
  }

  descargarExcel(): void {
    const detalle = this.detalle;
    if (!detalle || this.estadoExcel !== 'inicial') {
      return;
    }
    this.estadoExcel = 'cargando';
    this.liquidaciones.descargarExcel(detalle).subscribe({
      complete: () => this.terminarDescarga(detalle.id, 'estadoExcel', 'exito'),
      error: (error) => {
        this.terminarDescarga(detalle.id, 'estadoExcel', 'inicial');
        avisar({
          ...avisoDeError($localize`No se pudo descargar el Excel.`, error),
          accion: accionReintentar(() => this.descargarExcel()),
        }, 'error');
      },
    });
  }

  descargarOriginal(): void {
    const detalle = this.detalle;
    if (!detalle || this.estadoOriginal !== 'inicial') {
      return;
    }
    this.estadoOriginal = 'cargando';
    this.liquidaciones.descargarOriginal(detalle).subscribe({
      complete: () => this.terminarDescarga(detalle.id, 'estadoOriginal', 'exito'),
      error: (error) => {
        this.terminarDescarga(detalle.id, 'estadoOriginal', 'inicial');
        avisar({
          ...avisoDeError($localize`No se pudo descargar el archivo original.`, error),
          accion: accionReintentar(() => this.descargarOriginal()),
        }, 'error');
      },
    });
  }

  /** Al volver a `inicial` después del éxito de "Borrar", el panel se cierra (como `cambiar-clave-popup`). */
  alTerminarBorrado(estado: EstadoBoton): void {
    this.estadoBorrar = estado;
    const id = this.borradaId;
    if (estado !== 'inicial' || !id) {
      return;
    }
    this.borradaId = null;
    if (this.detalle?.id === id) {
      this.detalle = null;
      this.cerrar();
    }
  }

  async borrar(): Promise<void> {
    const detalle = this.detalle;
    if (!detalle || !this.puedeBorrar || this.estadoBorrar !== 'inicial') {
      return;
    }
    const numero = escaparHtml(detalle.numeroLiquidacion);
    const cantidad = detalle.conceptos?.length ?? 0;
    const confirmado = await confirmar({
      titulo: $localize`Borrar liquidación`,
      mensaje: $localize`¿Borrar la liquidación ${numero}:numero:?`,
      consecuencia: cantidad === 1
        ? $localize`Se borran su concepto y el archivo original. Esta acción no se puede deshacer.`
        : $localize`Se borran sus ${cantidad}:cantidad: conceptos y el archivo original. Esta acción no se puede deshacer.`,
      accion: $localize`Borrar`,
      tono: 'peligro',
    });
    if (!confirmado) {
      return;
    }
    this.estadoBorrar = 'cargando';
    this.liquidaciones.borrar(detalle.id).subscribe({
      next: () => {
        avisar($localize`Liquidación borrada`, 'exito');
        // La fila sale de la lista ya; el panel muestra el check y se cierra al terminar (alTerminarBorrado).
        this.borrada.emit(detalle.id);
        if (this.detalle?.id === detalle.id) {
          this.borradaId = detalle.id;
          this.estadoBorrar = 'exito';
        }
      },
      error: (error) => {
        if (this.detalle?.id === detalle.id) {
          this.estadoBorrar = 'inicial';
        }
        avisar(avisoDeError($localize`No se pudo borrar la liquidación.`, error), 'error');
      },
    });
  }

  /** Termina una descarga, salvo que el panel ya muestre otra liquidación (ahí los botones ya volvieron a `inicial`). */
  private terminarDescarga(id: string, boton: 'estadoExcel' | 'estadoOriginal', estado: EstadoBoton): void {
    if (this.detalle?.id === id) {
      this[boton] = estado;
    }
  }

  private cargar(id: string): void {
    this.carga?.unsubscribe();
    this.estadoExcel = 'inicial';
    this.estadoOriginal = 'inicial';
    this.estadoBorrar = 'inicial';
    this.borradaId = null;
    this.isLoading = true;
    this.errorCarga = null;
    this.detalle = null;
    this.carga = this.liquidaciones.obtener(id)
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: (response) => {
          if (!response.data) {
            this.errorCarga = mensajeApi(response) ?? $localize`No se encontró la liquidación.`;
            return;
          }
          this.detalle = response.data;
          this.actualizarResumen();
        },
        error: (error) => {
          this.errorCarga = mensajeApi(error)
            ?? (error?.status === 404 ? $localize`No se encontró la liquidación.` : $localize`No se pudo cargar la liquidación.`);
        },
      });
  }

  private actualizarResumen(): void {
    if (!this.detalle) {
      this.totales = null;
      this.sinClasificar = 0;
      return;
    }
    this.totales = calcularTotales(this.detalle.importeBruto, this.detalle.importeNeto, this.detalle.conceptos);
    this.sinClasificar = contarSinClasificar(this.detalle.conceptos);
  }
}

@NgModule({
  imports: [
    AlertaModule,
    BotonEstadoModule,
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    DxLoadIndicatorModule,
    LiquidacionesPipesModule,
    ContadorModule,
  ],
  declarations: [LiquidacionPanelComponent],
  exports: [LiquidacionPanelComponent],
})
export class LiquidacionPanelModule { }
