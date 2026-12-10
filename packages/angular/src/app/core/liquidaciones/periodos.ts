import { PeriodoHistorial } from './liquidaciones.models';

/**
 * Períodos del historial (SPEC 07, H1 y "Conversión de períodos"). El rango se calcula con la fecha local y viaja
 * como `yyyy-MM-dd` (inclusivo). El elegido se recuerda en `localStorage['cc-historial-periodo']`, que sobrevive al
 * logout (el logout solo borra `currentUser` y `token`).
 */

export const CLAVE_PERIODO_HISTORIAL = 'cc-historial-periodo';

export const PERIODO_POR_DEFECTO: PeriodoHistorial = 'ultimos-3-meses';

export interface PeriodoInfo {
  valor: PeriodoHistorial;
  etiqueta: string;
}

export const PERIODOS: readonly PeriodoInfo[] = [
  { valor: 'este-mes', etiqueta: $localize`Este mes` },
  { valor: 'mes-anterior', etiqueta: $localize`Mes anterior` },
  { valor: 'ultimos-3-meses', etiqueta: $localize`Últimos 3 meses` },
  { valor: 'este-anio', etiqueta: $localize`Este año` },
  { valor: 'todo', etiqueta: $localize`Todo` },
];

export interface RangoFechas {
  desde?: string;
  hasta?: string;
}

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

/** Fecha local → `yyyy-MM-dd` (sin pasar por UTC). */
export function fechaIso(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

/**
 * `desde` / `hasta` del período, según la tabla del spec. `todo` no envía fechas.
 * @param hoy la fecha local de referencia (para los tests).
 */
export function rangoPeriodo(periodo: PeriodoHistorial, hoy: Date = new Date()): RangoFechas {
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth();
  switch (periodo) {
    case 'este-mes':
      return { desde: fechaIso(new Date(anio, mes, 1)), hasta: fechaIso(hoy) };
    case 'mes-anterior':
      // El día 0 del mes actual es el último del anterior.
      return { desde: fechaIso(new Date(anio, mes - 1, 1)), hasta: fechaIso(new Date(anio, mes, 0)) };
    case 'ultimos-3-meses':
      return { desde: fechaIso(new Date(anio, mes - 2, 1)), hasta: fechaIso(hoy) };
    case 'este-anio':
      return { desde: fechaIso(new Date(anio, 0, 1)), hasta: fechaIso(hoy) };
    default:
      return {};
  }
}

export function esPeriodoHistorial(valor: unknown): valor is PeriodoHistorial {
  return PERIODOS.some((p) => p.valor === valor);
}

/** El período guardado; si falta o no es válido, el por defecto. */
export function leerPeriodoGuardado(): PeriodoHistorial {
  try {
    const guardado = localStorage.getItem(CLAVE_PERIODO_HISTORIAL);
    return esPeriodoHistorial(guardado) ? guardado : PERIODO_POR_DEFECTO;
  } catch {
    return PERIODO_POR_DEFECTO;
  }
}

export function guardarPeriodo(periodo: PeriodoHistorial): void {
  try {
    localStorage.setItem(CLAVE_PERIODO_HISTORIAL, periodo);
  } catch {
    // Sin almacenamiento (modo privado estricto): el período vale solo para esta visita.
  }
}
