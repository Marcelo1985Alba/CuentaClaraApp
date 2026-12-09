import { Component, NgModule, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import notify from 'devextreme/ui/notify';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { CuentaContableDto } from 'src/app/core/liquidaciones/liquidaciones.models';
import { etiquetaCategoria, etiquetaTipo, ordenCategoria, tipoCategoria } from 'src/app/core/liquidaciones/categorias';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { destacarFilaGuardada } from 'src/app/core/liquidaciones/filas';
import { PlanCuentasService } from './plan-cuentas.service';

/**
 * Plan de cuentas (SPEC 03, C4 y P4): la cuenta contable de cada categoría. Se edita en la celda solo si la API
 * informa `puedeEditar` (rol Admin); para el resto es de solo lectura.
 */
@Component({
  selector: 'app-plan-cuentas',
  templateUrl: './plan-cuentas.component.html',
  styleUrl: './plan-cuentas.component.scss',
})
export class PlanCuentasComponent implements OnInit {
  readonly refreshText = $localize`Actualizar`;

  cuentas: CuentaContableDto[] = [];

  puedeEditar = false;

  loading = true;

  /** Cuentas que la API acaba de guardar (para el feedback de la fila en onRowUpdated). */
  private guardadas = new Set<string>();

  constructor(private planCuentas: PlanCuentasService) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar = (): void => {
    this.loading = true;
    this.planCuentas.obtener()
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (response) => {
          this.cuentas = (response.data?.cuentas ?? [])
            .map((c) => ({ ...c, tipo: tipoCategoria(c.categoria) }))
            .sort((a, b) => ordenCategoria(a.categoria) - ordenCategoria(b.categoria));
          this.puedeEditar = !!response.data?.puedeEditar;
        },
        error: (error) => notify(mensajeApi(error) ?? $localize`No se pudo cargar el plan de cuentas.`, 'error', 4000),
      });
  };

  categoriaTexto = (row: CuentaContableDto): string => etiquetaCategoria(row.categoria);

  tipoTexto = (row: CuentaContableDto): string => etiquetaTipo(tipoCategoria(row.categoria));

  ordenFila = (row: CuentaContableDto): number => ordenCategoria(row.categoria);

  /** Guarda con `PUT /api/PlanCuentas/{categoria}`; si falla, la fila vuelve a su valor anterior. */
  onRowUpdating(e: DxDataGridTypes.RowUpdatingEvent<CuentaContableDto, string>): void {
    if (!this.puedeEditar) {
      e.cancel = true;
      return;
    }
    const codigo = (e.newData.codigo ?? e.oldData.codigo ?? '').trim();
    const nombre = (e.newData.nombre ?? e.oldData.nombre ?? '').trim();
    e.cancel = new Promise<boolean>((resolve) => {
      this.planCuentas.actualizar(e.oldData.categoria, { codigo, nombre }).subscribe({
        next: (response) => {
          Object.assign(e.newData, {
            codigo: response.data?.codigo ?? codigo,
            nombre: response.data?.nombre ?? nombre,
          });
          this.guardadas.add(e.key);
          notify($localize`Cuenta actualizada`, 'success', 2000);
          resolve(false);
        },
        error: (error) => {
          Object.assign(e.newData, { codigo: e.oldData.codigo, nombre: e.oldData.nombre });
          notify(mensajeApi(error) ?? $localize`No se pudo guardar la cuenta.`, 'error', 4000);
          resolve(false);
        },
      });
    });
  }

  /** La fila guardada se ilumina un instante (feedback en la misma celda, además del aviso). */
  onRowUpdated(e: DxDataGridTypes.RowUpdatedEvent<CuentaContableDto, string>): void {
    if (!this.guardadas.delete(e.key)) {
      return;
    }
    destacarFilaGuardada(e.component.getRowElement(e.component.getRowIndexByKey(e.key)));
  }
}

@NgModule({
  imports: [
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    GridSkeletonModule,
  ],
  declarations: [PlanCuentasComponent],
  exports: [PlanCuentasComponent],
})
export class PlanCuentasModule { }
