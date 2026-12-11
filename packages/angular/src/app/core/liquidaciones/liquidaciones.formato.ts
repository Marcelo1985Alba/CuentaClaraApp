import { ConceptoDto, TotalesLiquidacion } from './liquidaciones.models';

/* Importes con Intl en el idioma del build. En `es` Intl agrupa los miles recién desde 5 dígitos
   ("-4000,00" junto a "100.000,00"); con `useGrouping: 'always'` (ES2023, TS 5.2 todavía no lo tipa)
   todos llevan separador, como el Excel. */
const importeIntl = new Intl.NumberFormat($localize.locale || 'es', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always' as unknown as boolean,
});

// Cantidades (KPIs del historial): enteros con el mismo separador de miles que los importes.
const enteroIntl = new Intl.NumberFormat($localize.locale || 'es', {
  maximumFractionDigits: 0,
  useGrouping: 'always' as unknown as boolean,
});

// Tamaño de archivo (ficha del asistente): "245 kB", "1,2 MB" en el idioma del build.
const kilobytesIntl = new Intl.NumberFormat($localize.locale || 'es', {
  style: 'unit',
  unit: 'kilobyte',
  unitDisplay: 'short',
  maximumFractionDigits: 0,
});
const megabytesIntl = new Intl.NumberFormat($localize.locale || 'es', {
  style: 'unit',
  unit: 'megabyte',
  unitDisplay: 'short',
  maximumFractionDigits: 1,
});

/* Fechas con Intl en el idioma del build, con día, mes y hora de dos dígitos en toda la zona interna (grillas, paneles
   y fichas): en las grillas la columna alinea con las cifras tabulares ("01/12/2026, 07:00" debajo de
   "10/11/2026, 16:30"), y el mismo dato no aparece con dos formatos en la grilla y en su panel (SPEC 10, G8). */
const fechaIntl = new Intl.DateTimeFormat($localize.locale || 'es', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const fechaHoraIntl = new Intl.DateTimeFormat($localize.locale || 'es', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Formatos de columna de DevExtreme (`[format]`) con las mismas fechas que `formatFecha` / `formatFechaHora`. */
export const FORMATO_FECHA = {
  formatter: (value: number | Date): string => fechaIntl.format(new Date(value)),
};

export const FORMATO_FECHA_HORA = {
  formatter: (value: number | Date): string => fechaHoraIntl.format(new Date(value)),
};

export const FORMATO_IMPORTE = {
  formatter: (value: number | Date): string => importeIntl.format(Number(value)),
};

/** Tolerancia del control de cuadre (SPEC 03, L4). */
export const TOLERANCIA_CUADRE = 0.01;

const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIENE_ZONA = /(Z|[+-]\d{2}:?\d{2})$/i;

/** `yyyy-MM-dd` → fecha local (sin corrimiento por zona horaria). */
export function parseFecha(iso: string | null | undefined): Date | null {
  if (!iso) {
    return null;
  }
  const match = FECHA_ISO.exec(iso.slice(0, 10));
  if (!match) {
    return null;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Fecha y hora UTC de la API. Si no trae zona (DateTime sin Kind), se interpreta como UTC. */
export function parseFechaHoraUtc(iso: string | null | undefined): Date | null {
  if (!iso) {
    return null;
  }
  const date = new Date(TIENE_ZONA.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatFecha(iso: string | null | undefined): string {
  const date = parseFecha(iso);
  return date ? fechaIntl.format(date) : '';
}

export function formatFechaHora(iso: string | null | undefined): string {
  const date = parseFechaHoraUtc(iso);
  return date ? fechaHoraIntl.format(date) : '';
}

export function formatImporte(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : importeIntl.format(value);
}

export function formatEntero(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : enteroIntl.format(Math.round(value));
}

/** Bytes → kB (hasta 1000 kB) o MB, con base 1024 como el límite de 10 MB del asistente. */
export function formatTamano(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes < 0) {
    return '';
  }
  const kb = bytes / 1024;
  return kb < 1000 ? kilobytesIntl.format(Math.max(1, Math.round(kb))) : megabytesIntl.format(kb / 1024);
}

/** "desde – hasta", o la única fecha informada. */
export function formatPeriodo(desde: string | null | undefined, hasta: string | null | undefined): string {
  return [formatFecha(desde), formatFecha(hasta)].filter(Boolean).join(' – ');
}

function redondear(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Valores derivados del SPEC 03: neto calculado, diferencia y deducciones. Se recalculan en el front
 * porque en la revisión el usuario puede cambiar categorías (las deducciones dependen de VentasBrutas).
 */
export function calcularTotales(
  importeBruto: number,
  importeNeto: number,
  conceptos: readonly Pick<ConceptoDto, 'importe' | 'categoria'>[],
): TotalesLiquidacion {
  const netoCalculado = redondear(conceptos.reduce((total, c) => total + c.importe, 0));
  const totalDeducciones = redondear(conceptos
    .filter((c) => c.categoria !== 'VentasBrutas')
    .reduce((total, c) => total + c.importe, 0));
  const diferencia = redondear(importeNeto - netoCalculado);
  return {
    importeBruto,
    totalDeducciones,
    importeNeto,
    netoCalculado,
    diferencia,
    descuadrada: Math.abs(diferencia) > TOLERANCIA_CUADRE,
  };
}

export function contarSinClasificar(conceptos: readonly Pick<ConceptoDto, 'categoria'>[]): number {
  return conceptos.filter((c) => c.categoria === 'SinClasificar').length;
}
