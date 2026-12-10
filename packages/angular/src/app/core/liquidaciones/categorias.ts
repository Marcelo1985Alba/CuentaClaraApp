import { CategoriaConcepto, FormatoArchivo, Procesadora, TipoCategoria } from './liquidaciones.models';

// Etiquetas y tipo de cada categoría (SPEC 03, C1 y P5). La API envía el código y el front lo traduce;
// el Excel y los mensajes de la API quedan en español.

export interface CategoriaInfo {
  codigo: CategoriaConcepto;
  etiqueta: string;
  tipo: TipoCategoria;
}

export interface TipoCategoriaInfo {
  codigo: TipoCategoria;
  etiqueta: string;
}

export interface ProcesadoraInfo {
  codigo: Procesadora;
  // Nombre de marca: no se traduce.
  nombre: string;
}

/** Las 14 categorías en el orden de la tabla del spec (agrupadas por tipo). */
export const CATEGORIAS: readonly CategoriaInfo[] = [
  { codigo: 'SinClasificar', etiqueta: $localize`Sin clasificar`, tipo: 'SinClasificar' },
  { codigo: 'VentasBrutas', etiqueta: $localize`Ventas brutas`, tipo: 'Venta' },
  { codigo: 'DevolucionesContracargos', etiqueta: $localize`Devoluciones y contracargos`, tipo: 'Ajuste' },
  { codigo: 'Arancel', etiqueta: $localize`Arancel / comisión`, tipo: 'Gasto' },
  { codigo: 'CostoFinanciero', etiqueta: $localize`Costo financiero`, tipo: 'Gasto' },
  { codigo: 'OtrosCargos', etiqueta: $localize`Otros cargos`, tipo: 'Gasto' },
  { codigo: 'IvaCreditoFiscal', etiqueta: $localize`IVA crédito fiscal`, tipo: 'Impuesto' },
  { codigo: 'PercepcionIva', etiqueta: $localize`Percepción de IVA`, tipo: 'Impuesto' },
  { codigo: 'RetencionIva', etiqueta: $localize`Retención de IVA`, tipo: 'Impuesto' },
  { codigo: 'RetencionGanancias', etiqueta: $localize`Retención de Ganancias`, tipo: 'Impuesto' },
  { codigo: 'RetencionIibb', etiqueta: $localize`Retención de Ingresos Brutos`, tipo: 'Impuesto' },
  { codigo: 'PercepcionIibb', etiqueta: $localize`Percepción de Ingresos Brutos`, tipo: 'Impuesto' },
  { codigo: 'ImpuestoDebitosCreditos', etiqueta: $localize`Impuesto a los débitos y créditos`, tipo: 'Impuesto' },
  { codigo: 'ImpuestoSellos', etiqueta: $localize`Impuesto de sellos`, tipo: 'Impuesto' },
];

/** Las que el usuario puede asignar en la revisión y en el historial (todas salvo SinClasificar). */
export const CATEGORIAS_ASIGNABLES: readonly CategoriaInfo[] = CATEGORIAS.filter((c) => c.codigo !== 'SinClasificar');

export const TIPOS_CATEGORIA: readonly TipoCategoriaInfo[] = [
  { codigo: 'SinClasificar', etiqueta: $localize`Sin clasificar` },
  { codigo: 'Venta', etiqueta: $localize`Venta` },
  { codigo: 'Ajuste', etiqueta: $localize`Ajuste` },
  { codigo: 'Gasto', etiqueta: $localize`Gasto` },
  { codigo: 'Impuesto', etiqueta: $localize`Impuesto` },
];

/**
 * Grupos del plan de cuentas (SPEC 07, P1), en este orden: el título del grupo va en plural y el chip usa el token
 * `--cc-tipo-<clave>` de cada tema (variables-mixin.scss).
 */
export interface GrupoTipoInfo {
  codigo: Exclude<TipoCategoria, 'SinClasificar'>;
  orden: number;
  plural: string;
  /** Sufijo del token de color: `--cc-tipo-venta`, `--cc-tipo-ajuste`, … */
  clave: 'venta' | 'ajuste' | 'gasto' | 'impuesto';
}

export const GRUPOS_TIPO: readonly GrupoTipoInfo[] = [
  { codigo: 'Venta', orden: 1, plural: $localize`Ventas`, clave: 'venta' },
  { codigo: 'Ajuste', orden: 2, plural: $localize`Ajustes`, clave: 'ajuste' },
  { codigo: 'Gasto', orden: 3, plural: $localize`Gastos`, clave: 'gasto' },
  { codigo: 'Impuesto', orden: 4, plural: $localize`Impuestos`, clave: 'impuesto' },
];

/** Grupo de una categoría en el plan de cuentas (SinClasificar no tiene cuenta: queda al final). */
export function grupoTipo(categoria: CategoriaConcepto | null | undefined): GrupoTipoInfo | null {
  const tipo = tipoCategoria(categoria);
  return GRUPOS_TIPO.find((g) => g.codigo === tipo) ?? null;
}

export function grupoTipoPorOrden(orden: number | null | undefined): GrupoTipoInfo | null {
  return GRUPOS_TIPO.find((g) => g.orden === orden) ?? null;
}

export const PROCESADORAS: readonly ProcesadoraInfo[] = [
  { codigo: 'MercadoPago', nombre: 'Mercado Pago' },
  { codigo: 'Payway', nombre: 'Payway' },
  { codigo: 'Getnet', nombre: 'Getnet' },
];

const FORMATOS: Record<FormatoArchivo, string> = {
  Pdf: 'PDF',
  Xlsx: 'Excel (.xlsx)',
  Csv: 'CSV',
};

const porCodigo = new Map<CategoriaConcepto, CategoriaInfo>(CATEGORIAS.map((c) => [c.codigo, c]));
const tiposPorCodigo = new Map<TipoCategoria, TipoCategoriaInfo>(TIPOS_CATEGORIA.map((t) => [t.codigo, t]));
const procesadorasPorCodigo = new Map<Procesadora, ProcesadoraInfo>(PROCESADORAS.map((p) => [p.codigo, p]));

/** Etiqueta traducida; si la API envía un código desconocido se muestra tal cual. */
export function etiquetaCategoria(categoria: CategoriaConcepto | null | undefined): string {
  return categoria ? porCodigo.get(categoria)?.etiqueta ?? categoria : '';
}

export function tipoCategoria(categoria: CategoriaConcepto | null | undefined): TipoCategoria {
  return (categoria && porCodigo.get(categoria)?.tipo) || 'SinClasificar';
}

export function etiquetaTipo(tipo: TipoCategoria | null | undefined): string {
  return tipo ? tiposPorCodigo.get(tipo)?.etiqueta ?? tipo : '';
}

export function nombreProcesadora(procesadora: Procesadora | null | undefined): string {
  return procesadora ? procesadorasPorCodigo.get(procesadora)?.nombre ?? procesadora : '';
}

export function etiquetaFormato(formato: FormatoArchivo | null | undefined): string {
  return formato ? FORMATOS[formato] ?? formato : '';
}

/** Posición de la categoría en la tabla del spec: para ordenar el plan de cuentas. */
export function ordenCategoria(categoria: CategoriaConcepto): number {
  const index = CATEGORIAS.findIndex((c) => c.codigo === categoria);
  return index < 0 ? CATEGORIAS.length : index;
}
