import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { SwPush } from '@angular/service-worker';
import {
  Observable, firstValueFrom, map, of, take, timeout,
} from 'rxjs';
import { environment } from 'src/environments/environment';
import { IApiResponse, IApiResponseData } from '../models/response/response';
import { AnalyticsService } from '../analytics/analytics.service';
import { currentLang } from '../i18n/languages';
import {
  IPreferenciasNotificacion, ISuscripcionPush, TIPOS_NOTIFICACION, TipoNotificacion,
} from './notificaciones.models';

/** `localStorage['cc-push']`: `'1'` si este dispositivo tiene el push activo (M4). Se borra al cerrar sesión. */
export const CLAVE_PUSH = 'cc-push';

/** Lo más que espera el logout a la baja de la suscripción (M4). */
export const ESPERA_BAJA_MS = 2000;

/** Lo más que se espera a que el service worker responda si hay una suscripción (sin control, no responde). */
const ESPERA_SUSCRIPCION_MS = 5000;

/** Resultado de activar el push (evento `push_activar`). */
export type ResultadoPush = 'activado' | 'denegado' | 'error';

function leerPush(): boolean {
  try {
    return localStorage.getItem(CLAVE_PUSH) === '1';
  } catch {
    return false;
  }
}

function guardarPush(activo: boolean): void {
  try {
    if (activo) {
      localStorage.setItem(CLAVE_PUSH, '1');
    } else {
      localStorage.removeItem(CLAVE_PUSH);
    }
  } catch {
    // Sin almacenamiento: la suscripción del navegador sigue siendo la fuente de verdad.
  }
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => { window.setTimeout(resolver, ms); });
}

/** Preferencias completas aunque la respuesta venga incompleta (un mock o `data: null`). */
function normalizarPreferencias(data: Partial<IPreferenciasNotificacion> | null | undefined): IPreferenciasNotificacion {
  const silenciadas = Array.isArray(data?.silenciadas)
    ? data.silenciadas.filter((t): t is TipoNotificacion => TIPOS_NOTIFICACION.includes(t))
    : [];
  return {
    pushHabilitado: data?.pushHabilitado === true,
    clavePublica: typeof data?.clavePublica === 'string' && data.clavePublica ? data.clavePublica : null,
    silenciadas,
  };
}

/** El body de `PUT suscripciones` a partir de la suscripción del navegador. */
function cuerpoSuscripcion(suscripcion: PushSubscription): ISuscripcionPush | null {
  const json = suscripcion.toJSON();
  const p256dh = json.keys?.['p256dh'];
  const auth = json.keys?.['auth'];
  if (!json.endpoint || !p256dh || !auth) {
    return null;
  }
  return {
    endpoint: json.endpoint, p256dh, auth, idioma: currentLang(),
  };
}

/**
 * Push en el front (SPEC 11, M4), sobre `SwPush` (el service worker de Angular de este idioma).
 *
 * - Activar: `requestSubscription({ serverPublicKey })` (pide el permiso) y `PUT suscripciones` con el idioma de la
 *   app; guarda `cc-push`.
 * - Desactivar: `unsubscribe()`, `suscripciones/baja` y borra `cc-push`.
 * - `renovar()` (al cargar la app con sesión, una vez por carga): si este service worker tiene una suscripción, la
 *   renueva. La suscripción sigue al idioma: con `cc-push` y sin suscripción en el service worker de este idioma, da
 *   de baja las de los otros idiomas (`navigator.serviceWorker.getRegistrations()`) y se suscribe con este.
 * - `bajaAlSalir()`: antes del logout da de baja la suscripción del dispositivo (2 s como máximo, sin frenar el
 *   logout si falla) y borra `cc-push`. Con la sesión vencida (401) no se llama: la API deja de enviar a los 30 días.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly base = `${environment.apiUrl}/api/Notificaciones`;

  /** La renovación de esta carga (`renovar()`): Mi cuenta la espera antes de mirar la suscripción. */
  private renovacion: Promise<void> | null = null;

  constructor(private swPush: SwPush, private http: HttpClient, private analytics: AnalyticsService) { }

  /** Hay service worker (solo en el build de producción) y Push API. */
  get soportado(): boolean {
    return this.swPush.isEnabled
      && typeof window !== 'undefined'
      && 'PushManager' in window
      && typeof Notification !== 'undefined';
  }

  /** El usuario bloqueó las notificaciones de CuentaClara en el navegador. */
  get bloqueado(): boolean {
    return typeof Notification !== 'undefined' && Notification.permission === 'denied';
  }

  /** Este dispositivo tiene el push activo según `cc-push`. */
  get activoGuardado(): boolean {
    return leerPush();
  }

  preferencias(): Observable<IPreferenciasNotificacion> {
    return this.http.get<IApiResponseData<IPreferenciasNotificacion | null>>(`${this.base}/preferencias`)
      .pipe(map((respuesta) => normalizarPreferencias(respuesta?.data)));
  }

  /** `PUT preferencias` con los tipos que no llegan como push. */
  guardarSilenciadas(silenciadas: TipoNotificacion[]): Observable<IApiResponse> {
    return this.http.put<IApiResponse>(`${this.base}/preferencias`, { silenciadas });
  }

  /** La suscripción del service worker de este idioma (`null` si no hay o si el service worker no responde). */
  async suscripcionActual(): Promise<PushSubscription | null> {
    if (!this.soportado) {
      return null;
    }
    return firstValueFrom(this.swPush.subscription.pipe(
      take(1),
      timeout({ first: ESPERA_SUSCRIPCION_MS, with: () => of(null) }),
    )).catch(() => null);
  }

  /** Pide el permiso, se suscribe y registra la suscripción en la API. */
  async activar(clavePublica: string): Promise<ResultadoPush> {
    let resultado: ResultadoPush;
    try {
      const suscripcion = await this.swPush.requestSubscription({ serverPublicKey: clavePublica });
      await this.registrar(suscripcion);
      guardarPush(true);
      resultado = 'activado';
    } catch {
      resultado = this.bloqueado ? 'denegado' : 'error';
    }
    this.analytics.track('push_activar', { resultado });
    return resultado;
  }

  /** Da de baja la suscripción del navegador y de la API, y borra `cc-push`. */
  async desactivar(): Promise<void> {
    const suscripcion = await this.suscripcionActual();
    const endpoint = suscripcion?.endpoint ?? null;
    await this.swPush.unsubscribe().catch(() => undefined);
    if (endpoint) {
      await this.darDeBajaEnApi(endpoint);
    }
    guardarPush(false);
  }

  /** "Enviar una de prueba": la API la manda en el momento a la suscripción de este dispositivo. */
  async enviarPrueba(): Promise<void> {
    const suscripcion = await this.suscripcionActual();
    if (!suscripcion) {
      throw new Error('Sin suscripción');
    }
    await firstValueFrom(this.http.post<IApiResponse>(`${this.base}/suscripciones/prueba`, { endpoint: suscripcion.endpoint }));
  }

  /**
   * Al cargar la app con sesión (layout interno), una vez por carga: renueva la suscripción de este idioma o, con
   * `cc-push` y sin ella, la trae de otro idioma. Nunca pide el permiso: si no está concedido, no hace nada.
   */
  renovar(): Promise<void> {
    if (!this.soportado) {
      return Promise.resolve();
    }
    this.renovacion ??= this.renovarAhora();
    return this.renovacion;
  }

  /**
   * Espera a que termine `renovar()` (si se llamó en esta carga). Al cambiar de idioma estando en Mi cuenta, la
   * suscripción se está moviendo al service worker del idioma nuevo: sin esperar, el switch quedaba apagado.
   */
  async renovacionTerminada(): Promise<void> {
    await this.renovacion?.catch(() => undefined);
  }

  private async renovarAhora(): Promise<void> {
    try {
      const suscripcion = await this.suscripcionActual();
      if (suscripcion) {
        await this.registrar(suscripcion);
        guardarPush(true);
        return;
      }
      if (leerPush()) {
        await this.seguirAlIdioma();
      }
    } catch {
      // Sin red o sin sesión: se reintenta en la próxima carga.
    }
  }

  /** Antes del logout: baja del dispositivo con 2 s como máximo. Nunca falla. */
  async bajaAlSalir(): Promise<void> {
    const baja = (async () => {
      const suscripcion = await this.suscripcionActual();
      if (!suscripcion) {
        return;
      }
      const endpoint = suscripcion.endpoint;
      await Promise.allSettled([this.darDeBajaEnApi(endpoint), suscripcion.unsubscribe()]);
    })();
    await Promise.race([baja.catch(() => undefined), esperar(ESPERA_BAJA_MS)]);
    guardarPush(false);
  }

  /**
   * La suscripción sigue al idioma: da de baja las de los service workers de los otros idiomas (en el navegador y en
   * la API) y se suscribe con el de este idioma. Así llega una sola notificación por evento, en el idioma que se usa.
   */
  private async seguirAlIdioma(): Promise<void> {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !navigator.serviceWorker) {
      return;
    }
    const propio = await navigator.serviceWorker.getRegistration();
    const registros = await navigator.serviceWorker.getRegistrations();
    for (const registro of registros) {
      if (propio && registro.scope === propio.scope) {
        continue;
      }
      const otra = await registro.pushManager?.getSubscription().catch(() => null);
      if (otra) {
        const endpoint = otra.endpoint;
        await otra.unsubscribe().catch(() => false);
        await this.darDeBajaEnApi(endpoint);
      }
    }
    const preferencias = await firstValueFrom(this.preferencias());
    if (!preferencias.pushHabilitado || !preferencias.clavePublica) {
      return;
    }
    const suscripcion = await this.swPush.requestSubscription({ serverPublicKey: preferencias.clavePublica });
    await this.registrar(suscripcion);
    guardarPush(true);
  }

  private async registrar(suscripcion: PushSubscription): Promise<void> {
    const cuerpo = cuerpoSuscripcion(suscripcion);
    if (!cuerpo) {
      throw new Error('Suscripción incompleta');
    }
    await firstValueFrom(this.http.put<IApiResponse>(`${this.base}/suscripciones`, cuerpo));
  }

  private async darDeBajaEnApi(endpoint: string): Promise<void> {
    await firstValueFrom(this.http.post<IApiResponse>(`${this.base}/suscripciones/baja`, { endpoint })).catch(() => undefined);
  }
}
