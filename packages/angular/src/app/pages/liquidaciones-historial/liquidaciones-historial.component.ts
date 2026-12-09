import { Component, NgModule, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxDataGridComponent, DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import notify from 'devextreme/ui/notify';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import {
  LiquidacionPanelModule,
  ResumenActualizado,
} from 'src/app/components/library/liquidacion-panel/liquidacion-panel.component';
import { LiquidacionResumenDto } from 'src/app/core/liquidaciones/liquidaciones.models';
import { PROCESADORAS } from 'src/app/core/liquidaciones/categorias';
import { FORMATO_IMPORTE, parseFecha, parseFechaHoraUtc } from 'src/app/core/liquidaciones/liquidaciones.formato';
import { LiquidacionesService, mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { MorphService } from 'src/app/core/motion/morph.service';

/**
 * Historial compartido de liquidaciones (SPEC 03, P3, H3 y H4). La fila abre el detalle con Morph y
 * `#/liquidaciones/historial?id=<id>` lo abre directamente.
 */
@Component({
  selector: 'app-liquidaciones-historial',
  templateUrl: './liquidaciones-historial.component.html',
  styleUrl: './liquidaciones-historial.component.scss',
})
export class LiquidacionesHistorialComponent implements OnInit, OnDestroy {
  @ViewChild(DxDataGridComponent, { static: true }) dataGrid: DxDataGridComponent;

  readonly procesadoras = PROCESADORAS;

  readonly formatoImporte = FORMATO_IMPORTE;

  readonly refreshText = $localize`Actualizar`;

  items: LiquidacionResumenDto[] = [];

  puedeBorrar = false;

  // Skeleton (SPEC 02, M7) mientras carga la lista.
  loading = true;

  liquidacionId: string | null = null;

  isPanelOpened = false;

  private queryParams?: Subscription;

  constructor(
    private liquidaciones: LiquidacionesService,
    private route: ActivatedRoute,
    private router: Router,
    private morph: MorphService,
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.queryParams = this.route.queryParamMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.abrir(id);
      }
    });
  }

  ngOnDestroy(): void {
    this.queryParams?.unsubscribe();
  }

  cargar = (): void => {
    this.loading = true;
    this.liquidaciones.listar()
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (response) => {
          this.items = response.data?.items ?? [];
          this.puedeBorrar = !!response.data?.puedeBorrar;
        },
        error: (error) => notify(mensajeApi(error) ?? $localize`No se pudo cargar el historial.`, 'error', 4000),
      });
  };

  importar = (): void => {
    this.router.navigate(['/liquidaciones/importar']);
  };

  fechaLiquidacion = (row: LiquidacionResumenDto): Date | null => parseFecha(row.fechaLiquidacion);

  fechaCarga = (row: LiquidacionResumenDto): Date | null => parseFechaHoraUtc(row.fechaCarga);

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
    }
  }

  onOpenedChange(value: boolean): void {
    if (!value) {
      this.liquidacionId = null;
    }
  }

  /** Recategorización en el panel: se actualiza la fila sin volver a pedir la lista. */
  onActualizada(resumen: ResumenActualizado): void {
    this.items = this.items.map((item) => (item.id === resumen.id
      ? { ...item, sinClasificar: resumen.sinClasificar, totalDeducciones: resumen.totalDeducciones }
      : item));
  }

  onBorrada(id: string): void {
    this.items = this.items.filter((item) => item.id !== id);
    this.liquidacionId = null;
    this.cargar();
  }

  private abrir(id: string): void {
    this.liquidacionId = id;
    this.isPanelOpened = true;
  }
}

@NgModule({
  imports: [
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    GridSkeletonModule,
    LiquidacionPanelModule,
  ],
  declarations: [LiquidacionesHistorialComponent],
  exports: [LiquidacionesHistorialComponent],
})
export class LiquidacionesHistorialModule { }
