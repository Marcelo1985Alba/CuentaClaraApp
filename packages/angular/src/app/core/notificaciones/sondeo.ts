/**
 * Sondeo de la campana (SPEC 11, F1), sin dependencias: lo usan `NotificacionesService` y los e2e (con `page.clock`).
 *
 * La base de Azure SQL gratis es serverless: se pausa después de 60 minutos sin consultas y tiene una cuota mensual de
 * vCore-segundos. Una pestaña visible pero quieta que consulta cada minuto la mantendría despierta todo el día, así que
 * el sondeo pide además actividad reciente del usuario. Sin actividad, la insignia queda con el último valor y el push
 * cubre el aviso inmediato.
 */

/** Cada cuánto se consulta `no-leidas` con la pestaña visible y actividad reciente. */
export const INTERVALO_SONDEO_MS = 60_000;

/** Sin actividad del usuario durante este tiempo, el sondeo no consulta. */
export const INACTIVIDAD_MAXIMA_MS = 10 * 60_000;

/** Lo mínimo entre dos consultas inmediatas (al volver la actividad, la pestaña, la conexión o con un push). */
export const ESPACIO_MINIMO_CONSULTAS_MS = 15_000;

/** `pointermove` cuenta como actividad como mucho una vez cada este tiempo. */
export const ESPERA_MOVIMIENTO_MS = 5_000;

/** Eventos que cuentan como actividad del usuario (listeners pasivos, fuera de la zona de Angular). */
export const EVENTOS_ACTIVIDAD = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'pointermove'] as const;
