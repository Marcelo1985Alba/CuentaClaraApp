import {
  ChangeDetectionStrategy, Component, EventEmitter, Input, NgModule, OnChanges, Output, SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { getPalette } from 'devextreme/viz/palette';
import { Procesadora, ResumenLiquidacionesDto } from 'src/app/core/liquidaciones/liquidaciones.models';
import { PROCESADORAS } from 'src/app/core/liquidaciones/categorias';
import { ContadorModule } from 'src/app/core/liquidaciones/contador.directive';
import { SpotlightModule } from 'src/app/core/motion/spotlight.directive';
import { SalidaModule } from 'src/app/core/motion/salida.directive';
import { CUENTACLARA_PALETTE } from 'src/app/theme/viz-palette';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';

/** Barra de "Por procesadora": `escala` (0 a 1) es el neto relativo al mayor de los 3, para un `scaleX`. */
export interface BarraProcesadora {
  codigo: Procesadora;
  nombre: string;
  neto: number;
  cantidad: number;
  escala: number;
  color: string;
}

/** Mini curva del neto mensual (viewBox 0 0 120 36). */
export interface CurvaMensual {
  linea: string;
  area: string;
  /** Un solo mes: un punto en lugar de la línea. */
  punto: { x: number; y: number } | null;
}

const ANCHO_CURVA = 120;
const ALTO_CURVA = 36;
const MARGEN_CURVA = 3;

/**
 * Colores de la paleta viz `cuentaclara` (theme/viz-palette.ts) por procesadora: siempre el mismo color para la
 * misma procesadora (sigue a la entidad, no al orden). Se salta el ámbar (índice 1), que en esta pantalla marca
 * los pendientes. Validado con el validador de la skill dataviz: pasa CVD y visión normal en los 2 temas; el
 * celeste queda bajo 3:1 sobre blanco, así que cada barra lleva su nombre y su valor visibles.
 */
const INDICE_COLOR: Readonly<Record<Procesadora, number>> = { MercadoPago: 0, Payway: 2, Getnet: 4 };

const COLORES_RESPALDO = ['#059669', '#f59e0b', '#0ea5e9', '#34d399', '#6366f1'];

function coloresViz(): string[] {
  try {
    const conjunto = (getPalette(CUENTACLARA_PALETTE) as { simpleSet?: string[] } | undefined)?.simpleSet;
    return conjunto?.length ? conjunto : COLORES_RESPALDO;
  } catch {
    return COLORES_RESPALDO;
  }
}

/** Puntos de la serie mensual en el viewBox; sin datos (o todo igual), una línea plana al medio. */
export function armarCurva(valores: readonly number[]): CurvaMensual | null {
  if (!valores.length) {
    return null;
  }
  const minimo = Math.min(...valores, 0);
  const maximo = Math.max(...valores);
  const rango = maximo - minimo || 1;
  const alto = ALTO_CURVA - MARGEN_CURVA * 2;
  const y = (v: number) => MARGEN_CURVA + alto - ((v - minimo) / rango) * alto;
  if (valores.length === 1) {
    return { linea: '', area: '', punto: { x: ANCHO_CURVA / 2, y: y(valores[0]) } };
  }
  const paso = ANCHO_CURVA / (valores.length - 1);
  const puntos = valores.map((v, i) => `${(i * paso).toFixed(2)} ${y(v).toFixed(2)}`);
  const linea = `M${puntos.join(' L')}`;
  return { linea, area: `${linea} L${ANCHO_CURVA} ${ALTO_CURVA} L0 ${ALTO_CURVA} Z`, punto: null };
}

/**
 * KPIs del historial (SPEC 07, H1): 4 tarjetas con `GET /api/Liquidaciones/resumen` (período y procesadora).
 * - "Liquidaciones": la cantidad.
 * - "Neto acreditado": el total y una mini curva mensual (paleta viz `cuentaclara`).
 * - "Con conceptos sin clasificar": la cantidad, en ámbar si es mayor que 0; el clic activa "Solo con pendientes".
 * - "Por procesadora": 3 mini barras con el neto; el clic en una filtra por esa procesadora (otra vez, vuelve a Todas).
 *
 * Los valores cuentan con `ccContador` (que deja el valor final como texto accesible) y los gráficos son decorativos
 * (`aria-hidden`). Mientras no hay datos, cada tarjeta muestra un skeleton propio que sale con un fundido. Las
 * tarjetas y las barras clicables son `<button>` con `aria-pressed`. Estilos en theme/styles/_liquidaciones.scss.
 */
@Component({
  selector: 'cc-historial-kpis',
  templateUrl: './historial-kpis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistorialKpisComponent implements OnChanges {
  @Input() resumen: ResumenLiquidacionesDto | null = null;

  /** Hay un pedido de `resumen` en curso. */
  @Input() cargando = false;

  /** El último pedido falló. */
  @Input() error = false;

  /** Filtro de procesadora actual (`null`: Todas). */
  @Input() procesadora: Procesadora | null = null;

  /** "Solo con pendientes" activo. */
  @Input() soloPendientes = false;

  /** Período (y procesadora) que resumen las tarjetas, ya traducido. */
  @Input() contexto = '';

  @Output() soloPendientesChange = new EventEmitter<boolean>();

  @Output() procesadoraChange = new EventEmitter<Procesadora | null>();

  @Output() reintentar = new EventEmitter<void>();

  readonly textos = {
    verPendientes: $localize`Ver solo esas`,
    mostrandoPendientes: $localize`Mostrando solo esas`,
  };

  barras: BarraProcesadora[] = [];

  curva: CurvaMensual | null = null;

  colorCurva = COLORES_RESPALDO[0];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resumen']) {
      this.armar();
    }
  }

  get sinDatos(): boolean {
    return !this.resumen;
  }

  alternarPendientes(): void {
    this.soloPendientesChange.emit(!this.soloPendientes);
  }

  elegirProcesadora(codigo: Procesadora): void {
    this.procesadoraChange.emit(this.procesadora === codigo ? null : codigo);
  }

  porCodigo(_: number, barra: BarraProcesadora): Procesadora {
    return barra.codigo;
  }

  private armar(): void {
    const colores = coloresViz();
    this.colorCurva = colores[0] ?? COLORES_RESPALDO[0];
    const reparto = new Map((this.resumen?.porProcesadora ?? []).map((p) => [p.procesadora, p]));
    const netos = PROCESADORAS.map((p) => Math.max(0, reparto.get(p.codigo)?.importeNeto ?? 0));
    const mayor = Math.max(...netos, 0);
    this.barras = PROCESADORAS.map((p, i) => ({
      codigo: p.codigo,
      nombre: p.nombre,
      neto: reparto.get(p.codigo)?.importeNeto ?? 0,
      cantidad: reparto.get(p.codigo)?.cantidad ?? 0,
      escala: mayor > 0 ? netos[i] / mayor : 0,
      color: colores[INDICE_COLOR[p.codigo]] ?? COLORES_RESPALDO[INDICE_COLOR[p.codigo]],
    }));
    this.curva = armarCurva((this.resumen?.porMes ?? []).map((m) => m.importeNeto));
  }
}

@NgModule({
  imports: [AlertaModule, CommonModule, DxButtonModule, ContadorModule, SpotlightModule, SalidaModule],
  declarations: [HistorialKpisComponent],
  exports: [HistorialKpisComponent],
})
export class HistorialKpisModule { }
