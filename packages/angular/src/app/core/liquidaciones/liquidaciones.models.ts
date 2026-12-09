// Modelos de liquidaciones de procesadoras de pago (SPEC 03). Espejan los DTOs de la API:
// los enums viajan como string (JsonStringEnumConverter) y las fechas como ISO.

export type Procesadora = 'MercadoPago' | 'Payway' | 'Getnet';

export type FormatoArchivo = 'Pdf' | 'Xlsx' | 'Csv';

/** Formato de las liquidaciones de ejemplo que genera la API (segmento de la URL). */
export type FormatoEjemplo = 'pdf' | 'xlsx';

export type TipoCategoria = 'SinClasificar' | 'Venta' | 'Ajuste' | 'Gasto' | 'Impuesto';

export type CategoriaConcepto =
  | 'SinClasificar'
  | 'VentasBrutas'
  | 'DevolucionesContracargos'
  | 'Arancel'
  | 'CostoFinanciero'
  | 'OtrosCargos'
  | 'IvaCreditoFiscal'
  | 'PercepcionIva'
  | 'RetencionIva'
  | 'RetencionGanancias'
  | 'RetencionIibb'
  | 'PercepcionIibb'
  | 'ImpuestoDebitosCreditos'
  | 'ImpuestoSellos';

export interface ConceptoDto {
  id: string | null; // null en la vista previa
  orden: number;
  fecha: string | null; // ISO yyyy-MM-dd
  conceptoOriginal: string;
  referencia: string | null;
  importe: number;
  categoria: CategoriaConcepto;
  tipo: TipoCategoria;
  clasificadoManual: boolean;
  cuentaCodigo: string | null;
  cuentaNombre: string | null;
}

export interface LiquidacionPreviewDto {
  procesadora: Procesadora;
  formato: FormatoArchivo;
  numeroLiquidacion: string;
  fechaLiquidacion: string;
  periodoDesde: string | null;
  periodoHasta: string | null;
  numeroComercio: string | null;
  importeBruto: number;
  importeNeto: number;
  netoCalculado: number;
  diferencia: number;
  totalDeducciones: number;
  conceptos: ConceptoDto[];
}

export interface LiquidacionDto extends LiquidacionPreviewDto {
  id: string;
  nombreArchivo: string;
  subidoPor: string;
  fechaCarga: string;
}

export interface LiquidacionResumenDto {
  id: string;
  procesadora: Procesadora;
  numeroLiquidacion: string;
  fechaLiquidacion: string;
  numeroComercio: string | null;
  importeBruto: number;
  totalDeducciones: number;
  importeNeto: number;
  sinClasificar: number;
  subidoPor: string;
  fechaCarga: string;
}

/** `GET /api/Liquidaciones`. */
export interface LiquidacionesListaDto {
  puedeBorrar: boolean;
  items: LiquidacionResumenDto[];
}

/** Corrección manual de la revisión: se envía en `correcciones` al guardar. */
export interface CorreccionConcepto {
  orden: number;
  categoria: CategoriaConcepto;
}

/** `data` del 200 de `POST /api/Liquidaciones`. */
export interface LiquidacionGuardadaDto {
  id: string;
}

/** `data` del 409 (duplicado por hash, o por procesadora y número). */
export interface LiquidacionDuplicadaDto {
  liquidacionId: string;
}

export interface CuentaContableDto {
  categoria: CategoriaConcepto;
  // El front lo calcula a partir de la categoría (categorias.ts); la API puede o no enviarlo.
  tipo?: TipoCategoria;
  codigo: string;
  nombre: string;
}

/** `GET /api/PlanCuentas`. */
export interface PlanCuentasDto {
  puedeEditar: boolean;
  cuentas: CuentaContableDto[];
}

/** Body de `PUT /api/PlanCuentas/{categoria}`. */
export interface ActualizarCuentaContableDto {
  codigo: string;
  nombre: string;
}

/** Totales derivados (no se guardan): ver "Valores derivados" en el SPEC 03. */
export interface TotalesLiquidacion {
  importeBruto: number;
  totalDeducciones: number;
  importeNeto: number;
  netoCalculado: number;
  diferencia: number;
  /** |diferencia| > 0,01: la suma de los conceptos no da el neto informado (L4). */
  descuadrada: boolean;
}
