import { IPagina } from '../models/pagina';

/**
 * Notificaciones de CuentaClara (SPEC 11, N1–N3 y E4): modelos de `api/Notificaciones`. Los enums viajan como string.
 */
export type TipoNotificacion =
  'LiquidacionNueva' | 'ConceptosSinClasificar' | 'LiquidacionBorrada' | 'ClienteReactivado' | 'ClaveCambiada' | 'Anuncio';

/** Los 6 tipos, en el orden de la tabla N2. */
export const TIPOS_NOTIFICACION: readonly TipoNotificacion[] = [
  'LiquidacionNueva', 'ConceptosSinClasificar', 'LiquidacionBorrada', 'ClienteReactivado', 'ClaveCambiada', 'Anuncio',
];

/** Aviso de seguridad: siempre llega como push (la API responde 400 si se intenta silenciar). */
export const TIPO_SIEMPRE_AVISADO: TipoNotificacion = 'ClaveCambiada';

/** Lo que usa el texto de cada tipo. Todo es opcional: cada tipo trae solo lo suyo. */
export interface IDatosNotificacion {
  liquidacionId?: string | null;
  /** Código de la procesadora (`MercadoPago`, `Payway`, `Getnet`). */
  procesadora?: string | null;
  numero?: string | null;
  /** Conceptos sin clasificar de la liquidación. */
  pendientes?: number | null;
  /** Nombre de quien guardó la liquidación. */
  autor?: string | null;
  clienteId?: string | null;
  /** Nombre del cliente. */
  cliente?: string | null;
  porAdmin?: boolean | null;
  /** Anuncio: título (hasta 80) y mensaje (hasta 500), tal como los escribió el administrador. */
  titulo?: string | null;
  mensaje?: string | null;
}

/** Ítem de `GET /api/Notificaciones`. `enlace` es una ruta del front sin `#` (`/liquidaciones/historial?id=…`). */
export interface INotificacion {
  id: number;
  tipo: TipoNotificacion;
  datos: IDatosNotificacion;
  enlace: string | null;
  /** UTC (ISO 8601). */
  fecha: string;
  leida: boolean;
}

/** `GET /api/Notificaciones?skip&take`: de la más nueva a la más vieja, con el total y las no leídas. */
export interface IPaginaNotificaciones extends IPagina<INotificacion> {
  noLeidas: number;
}

/** Cuántas trae cada página del panel (la API acepta de 1 a 50). */
export const TAKE_NOTIFICACIONES = 20;

/** `GET /api/Notificaciones/preferencias`. */
export interface IPreferenciasNotificacion {
  /** El servidor tiene las claves VAPID configuradas. */
  pushHabilitado: boolean;
  /** Clave pública VAPID (base64url), para `requestSubscription`. */
  clavePublica: string | null;
  /** Tipos que no llegan como push (en la campana se ven igual). */
  silenciadas: TipoNotificacion[];
}

/** Body de `PUT /api/Notificaciones/suscripciones`. */
export interface ISuscripcionPush {
  endpoint: string;
  p256dh: string;
  auth: string;
  idioma: string;
}

/** Body de `POST /api/Notificaciones/anuncios`: `clienteId` `null` es "todos los clientes activos". */
export interface INuevoAnuncio {
  titulo: string;
  mensaje: string;
  clienteId: string | null;
}

/** Largo máximo del título y del mensaje de un anuncio (la API responde 400 si se pasan). */
export const LARGO_TITULO_ANUNCIO = 80;
export const LARGO_MENSAJE_ANUNCIO = 500;
