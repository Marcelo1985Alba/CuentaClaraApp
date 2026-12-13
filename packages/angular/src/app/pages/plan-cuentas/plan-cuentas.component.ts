import { Component, NgModule, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription, finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { avisar } from 'src/app/core/avisos/avisos';
import { SalidaModule } from 'src/app/core/motion/salida.directive';
import { CuentaContableDto } from 'src/app/core/liquidaciones/liquidaciones.models';
import {
  GrupoTipoInfo,
  etiquetaCategoria,
  grupoTipo,
  grupoTipoPorOrden,
  ordenCategoria,
  tipoCategoria,
} from 'src/app/core/liquidaciones/categorias';
import { destacarFilaGuardada } from 'src/app/core/liquidaciones/filas';
import { PlanCuentasService } from './plan-cuentas.service';
import { ContextoClienteService } from 'src/app/core/clientes/contexto-cliente.service';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { avisoDeError } from 'src/app/core/avisos/mensaje-error';

/** Orden del grupo de una cuenta (1 Ventas … 4 Impuestos; 5 si no tuviera tipo). */
function ordenGrupo(cuenta: CuentaContableDto): number {
  return grupoTipo(cuenta.categoria)?.orden ?? 5;
}

/**
 * Plan de cuentas (SPEC 03, C4 y P4): la cuenta contable de cada categoría. Se edita en la celda solo si la API
 * informa `puedeEditar` (rol Admin); para el resto es de solo lectura.
 *
 * SPEC 07 (P1): la grilla se agrupa por tipo (Ventas, Ajustes, Gastos e Impuestos), con los grupos siempre expandidos
 * y un chip de color por tipo (`--cc-tipo-*`); sin `puedeEditar` se ve una banda de solo lectura (`role="note"`). Al
 * guardar una cuenta, la fila destella y se avisa con `avisar()`. Son 13 filas fijas: sin paginado.
 *
 * SPEC 09 (F4): cada cliente tiene su plan y sus usuarios lo editan. El administrador en "Todos los clientes" edita el
 * plan modelo (`esModelo`), con un aviso; al cambiar de cliente en el selector, el plan se vuelve a pedir.
 */
@Component({
  selector: 'app-plan-cuentas',
  templateUrl: './plan-cuentas.component.html',
  styleUrl: './plan-cuentas.component.scss',
})
export class PlanCuentasComponent implements OnInit, OnDestroy {
  readonly refreshText = $localize`Actualizar`;

  cuentas: CuentaContableDto[] = [];

  puedeEditar = false;

  /** El plan modelo (administrador en "Todos los clientes"): lo copian los clientes nuevos. */
  esModelo = false;

  loading = true;

  /** Cuentas que la API acaba de guardar (para el feedback de la fila en onRowUpdated). */
  private guardadas = new Set<string>();

  private readonly suscripciones = new Subscription();

  private pedido?: Subscription;

  constructor(private planCuentas: PlanCuentasService, private contextoCliente: ContextoClienteService) {}

  /** La primera emisión carga el plan; cada cambio de cliente lo vuelve a pedir. */
  ngOnInit(): void {
    this.suscripciones.add(this.contextoCliente.contexto$.subscribe(() => this.cargar()));
  }

  ngOnDestroy(): void {
    this.suscripciones.unsubscribe();
    this.pedido?.unsubscribe();
  }

  cargar = (): void => {
    this.loading = true;
    this.pedido?.unsubscribe();
    this.pedido = this.planCuentas.obtener()
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (response) => {
          this.cuentas = (response.data?.cuentas ?? [])
            .map((c) => ({ ...c, tipo: tipoCategoria(c.categoria) }))
            .sort((a, b) => ordenCategoria(a.categoria) - ordenCategoria(b.categoria));
          this.puedeEditar = !!response.data?.puedeEditar;
          this.esModelo = !!response.data?.esModelo;
        },
        error: (error) => avisar(avisoDeError($localize`No se pudo cargar el plan de cuentas.`, error), 'error'),
      });
  };

  categoriaTexto = (row: CuentaContableDto): string => etiquetaCategoria(row.categoria);

  ordenFila = (row: CuentaContableDto): number => ordenCategoria(row.categoria);

  /** Valor del grupo: el orden del tipo, así los grupos salen Ventas, Ajustes, Gastos e Impuestos. */
  grupoFila = (row: CuentaContableDto): number => ordenGrupo(row);

  grupo(orden: number | null | undefined): GrupoTipoInfo | null {
    return grupoTipoPorOrden(orden);
  }

  /** Cuentas del grupo (con los grupos siempre expandidos, `items`; si DevExtreme lo colapsara, `collapsedItems`). */
  cantidadGrupo(data: { items?: unknown[] | null; collapsedItems?: unknown[] | null } | null | undefined): number {
    return data?.items?.length ?? data?.collapsedItems?.length ?? 0;
  }

  /** Las filas de grupo llevan `data-tipo` (para los estilos y los e2e). */
  onRowPrepared(e: DxDataGridTypes.RowPreparedEvent<CuentaContableDto, string>): void {
    if (e.rowType === 'group') {
      // En una fila de grupo, la clave es la lista de valores de agrupación (acá, uno solo: el orden del tipo).
      const clave = e.key as unknown;
      const info = grupoTipoPorOrden(Number(Array.isArray(clave) ? clave[clave.length - 1] : clave));
      if (info) {
        e.rowElement.setAttribute('data-tipo', info.codigo);
      }
    }
  }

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
          avisar($localize`Cuenta actualizada`, 'exito');
          resolve(false);
        },
        error: (error) => {
          Object.assign(e.newData, { codigo: e.oldData.codigo, nombre: e.oldData.nombre });
          avisar(avisoDeError($localize`No se pudo guardar la cuenta.`, error), 'error');
          resolve(false);
        },
      });
    });
  }

  /**
   * La fila guardada se ilumina un instante (feedback en la misma celda, además del aviso). Se marca en la tarea
   * siguiente: después de `onRowUpdated` la grilla vuelve a dibujar la fila y la clase del destello se perdía antes de
   * animar.
   */
  onRowUpdated(e: DxDataGridTypes.RowUpdatedEvent<CuentaContableDto, string>): void {
    if (!this.guardadas.delete(e.key)) {
      return;
    }
    const grilla = e.component;
    window.setTimeout(() => destacarFilaGuardada(grilla.getRowElement(grilla.getRowIndexByKey(e.key))));
  }
}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    GridSkeletonModule,
    EncabezadoPaginaModule,
    SalidaModule,
  ],
  declarations: [PlanCuentasComponent],
  exports: [PlanCuentasComponent],
})
export class PlanCuentasModule { }
