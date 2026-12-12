import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import {
  BehaviorSubject, Observable, Subscription, distinctUntilChanged, filter, firstValueFrom, map, skip, tap,
} from 'rxjs';
import { environment } from 'src/environments/environment';
import { IApiResponseData } from '../models/response/response';
import { ConexionService } from '../pwa/conexion.service';
import { instalada } from '../pwa/instalacion';
import { esAdmin } from '../auth/roles';
import { leerUsuarioGuardado } from '../auth/usuario-guardado';
import { ClienteSeleccionadoService } from '../clientes/cliente-seleccionado.service';
import { ClientesService } from '../clientes/clientes.service';
import { avisar } from '../avisos/avisos';
import {
  INotificacion, INuevoAnuncio, IPaginaNotificaciones, TAKE_NOTIFICACIONES,
} from './notificaciones.models';
import {
  ESPACIO_MINIMO_CONSULTAS_MS, ESPERA_MOVIMIENTO_MS, EVENTOS_ACTIVIDAD, INACTIVIDAD_MAXIMA_MS, INTERVALO_SONDEO_MS,
} from './sondeo';

export {
  ESPACIO_MINIMO_CONSULTAS_MS, ESPERA_MOVIMIENTO_MS, INACTIVIDAD_MAXIMA_MS, INTERVALO_SONDEO_MS,
} from './sondeo';

/** Parámetro con el que la notificación del sistema abre la app (E3): la marca como leída. */
export const PARAMETRO_NOTIFICACION = 'notificacion';

/** Parámetro del enlace de `ConceptosSinClasificar`: el cliente de la liquidación (para el administrador). */
export const PARAMETRO_CLIENTE = 'cliente';

/** La página de la respuesta, aunque venga incompleta (un mock sin `total` o `data: null`). */
function paginaNotificaciones(data: Partial<IPaginaNotificaciones> | null | undefined): IPaginaNotificaciones {
  const items = Array.isArray(data?.items) ? data.items : [];
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    noLeidas: typeof data?.noLeidas === 'number' ? data.noLeidas : items.filter((n) => !n.leida).length,
  };
}

type NavegadorConInsignia = Navigator & {
  setAppBadge?: (cantidad?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * Centro de notificaciones (SPEC 11, F1–F2): `api/Notificaciones` y la cantidad sin leer (`noLeidas$`).
 *
 * - `iniciar()` / `detener()` los llama el layout interno: la consulta de `no-leidas` corre solo con sesión y se corta
 *   al cerrar sesión (el logout y el 401 desmontan el layout).
 * - Consulta `no-leidas` cada 60 s solo con la pestaña visible **y** actividad del usuario en los últimos 10 minutos
 *   (`sondeo.ts`: la base gratis de Azure se pausa sin consultas y tiene una cuota mensual). Consulta enseguida al
 *   volver la actividad después de estar quieto, al volver a la pestaña, al volver la conexión y con cada push que llega
 *   con la app abierta (`SwPush.messages`), con 15 s como mínimo entre esas consultas (un push que llega antes deja una
 *   consulta para cuando se cumplan). Sin actividad, la insignia queda
 *   con el último valor. El intervalo y los listeners de actividad (pasivos) corren fuera de la zona de Angular: así la
 *   app queda estable y el service worker se registra (`registerWhenStable`).
 * - Con la app instalada, la cantidad va en el ícono (`navigator.setAppBadge`), donde el navegador lo permite.
 * - Una ruta con `?notificacion={id}` (la abre la notificación del sistema) la marca como leída y quita el parámetro
 *   con `replaceUrl`. En Liquidaciones, si además trae `cliente` y es un administrador, antes opera en ese cliente.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesService implements OnDestroy {
  private readonly base = `${environment.apiUrl}/api/Notificaciones`;

  private readonly noLeidas = new BehaviorSubject<number>(0);

  /** Cantidad sin leer; emite solo cuando cambia. */
  readonly noLeidas$: Observable<number> = this.noLeidas.pipe(distinctUntilChanged());

  private activo = false;

  private intervalo = 0;

  private suscripciones = new Subscription();

  /** Turno de la última consulta: una respuesta vieja no pisa una más nueva (ni una marca optimista). */
  private turno = 0;

  /** Última actividad del usuario (`Date.now()`). Cargar la app con sesión cuenta como actividad. */
  private ultimaActividad = 0;

  /** Último `pointermove` que contó como actividad. */
  private ultimoMovimiento = 0;

  /** Cuándo salió la última consulta de `no-leidas`. */
  private ultimaConsulta = 0;

  /** Consulta diferida de un push que llegó antes de `ESPACIO_MINIMO_CONSULTAS_MS` (`setTimeout`, 0 si no hay). */
  private diferida = 0;

  constructor(
    private http: HttpClient,
    private zone: NgZone,
    private router: Router,
    private conexion: ConexionService,
    private swPush: SwPush,
    private seleccion: ClienteSeleccionadoService,
    private clientes: ClientesService,
  ) { }

  /** Volver a la pestaña cuenta como actividad y consulta enseguida. */
  private readonly alCambiarVisibilidad = (): void => {
    if (document.visibilityState === 'visible') {
      this.ultimaActividad = Date.now();
      this.consultarEnseguida();
    }
  };

  /** Actividad del usuario (fuera de la zona). Si venía quieto, consulta enseguida. */
  private readonly alActuar = (evento: Event): void => {
    const ahora = Date.now();
    if (evento.type === 'pointermove') {
      if (ahora - this.ultimoMovimiento < ESPERA_MOVIMIENTO_MS) {
        return;
      }
      this.ultimoMovimiento = ahora;
    }
    const estabaQuieto = !this.conActividad(ahora);
    this.ultimaActividad = ahora;
    if (estabaQuieto && document.visibilityState === 'visible') {
      this.consultarEnseguida();
    }
  };

  /** Cada `INTERVALO_SONDEO_MS` (fuera de la zona): solo con la pestaña visible y actividad reciente. */
  private readonly alSondear = (): void => {
    if (document.visibilityState === 'visible' && this.conActividad(Date.now())) {
      this.zone.run(() => this.consultar());
    }
  };

  /** La cantidad sin leer ahora. */
  get cantidad(): number {
    return this.noLeidas.value;
  }

  ngOnDestroy(): void {
    this.detener();
  }

  /** Empieza a consultar (layout interno con sesión). Repetirlo no hace nada. */
  iniciar(): void {
    if (this.activo) {
      return;
    }
    this.activo = true;
    this.suscripciones = new Subscription();
    this.ultimaActividad = Date.now();
    this.ultimaConsulta = 0;
    this.consultar();
    this.zone.runOutsideAngular(() => {
      this.intervalo = window.setInterval(this.alSondear, INTERVALO_SONDEO_MS);
      document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
      for (const tipo of EVENTOS_ACTIVIDAD) {
        window.addEventListener(tipo, this.alActuar, { capture: true, passive: true });
      }
    });
    this.suscripciones.add(this.conexion.enLinea$.pipe(skip(1), filter(Boolean)).subscribe(() => this.consultarEnseguida()));
    if (this.swPush.isEnabled) {
      this.suscripciones.add(this.swPush.messages.subscribe(() => this.consultarEnseguida(true)));
    }
    this.suscripciones.add(this.router.events
      .pipe(filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd))
      .subscribe((evento) => this.revisarParametro(evento.urlAfterRedirects)));
    if (this.router.navigated) {
      this.revisarParametro(this.router.url);
    }
  }

  /** Corta la consulta y vacía la cantidad (logout o sesión vencida). */
  detener(): void {
    if (!this.activo) {
      return;
    }
    this.activo = false;
    this.turno += 1;
    window.clearInterval(this.intervalo);
    window.clearTimeout(this.diferida);
    this.diferida = 0;
    document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
    for (const tipo of EVENTOS_ACTIVIDAD) {
      window.removeEventListener(tipo, this.alActuar, { capture: true });
    }
    this.suscripciones.unsubscribe();
    this.establecer(0);
  }

  /** `GET /api/Notificaciones/no-leidas`. Un error deja la cantidad que había. */
  consultar(): void {
    if (!this.activo) {
      return;
    }
    const turno = ++this.turno;
    this.ultimaConsulta = Date.now();
    // Esta consulta ya incluye lo que traía un push anterior.
    window.clearTimeout(this.diferida);
    this.diferida = 0;
    this.http.get<IApiResponseData<{ cantidad?: number } | null>>(`${this.base}/no-leidas`).subscribe({
      next: (respuesta) => {
        const cantidad = respuesta?.data?.cantidad;
        if (turno === this.turno && typeof cantidad === 'number') {
          this.establecer(cantidad);
        }
      },
      error: () => undefined,
    });
  }

  /** Una página del panel (de la más nueva a la más vieja). Actualiza la cantidad sin leer. */
  listar(skip: number, take = TAKE_NOTIFICACIONES): Observable<IPaginaNotificaciones> {
    const params = new HttpParams().set('skip', String(Math.max(0, skip))).set('take', String(take));
    const turno = ++this.turno;
    return this.http.get<IApiResponseData<IPaginaNotificaciones | null>>(this.base, { params }).pipe(
      map((respuesta) => paginaNotificaciones(respuesta?.data)),
      tap((pagina) => {
        if (turno === this.turno) {
          this.establecer(pagina.noLeidas);
        }
      }),
    );
  }

  /** Marca una como leída, de forma optimista (la cantidad baja enseguida; si falla, la próxima consulta la corrige). */
  marcarLeida(notificacion: Pick<INotificacion, 'id' | 'leida'>): void {
    if (!notificacion.leida) {
      this.turno += 1;
      this.establecer(Math.max(0, this.noLeidas.value - 1));
    }
    this.http.post(`${this.base}/${encodeURIComponent(String(notificacion.id))}/leida`, null).subscribe({
      error: () => this.consultar(),
    });
  }

  /** `POST /api/Notificaciones/leidas`: deja la insignia en 0. */
  marcarTodas(): Observable<number> {
    return this.http.post<IApiResponseData<{ marcadas?: number } | null>>(`${this.base}/leidas`, null).pipe(
      map((respuesta) => respuesta?.data?.marcadas ?? 0),
      tap(() => {
        this.turno += 1;
        this.establecer(0);
      }),
    );
  }

  /** `POST /api/Notificaciones/anuncios` (Admin). Devuelve a cuántos usuarios llegó. */
  enviarAnuncio(anuncio: INuevoAnuncio): Observable<number> {
    return this.http.post<IApiResponseData<{ destinatarios?: number } | null>>(`${this.base}/anuncios`, anuncio).pipe(
      map((respuesta) => respuesta?.data?.destinatarios ?? 0),
    );
  }

  /** Hubo actividad del usuario en los últimos `INACTIVIDAD_MAXIMA_MS`. */
  private conActividad(ahora: number): boolean {
    return ahora - this.ultimaActividad <= INACTIVIDAD_MAXIMA_MS;
  }

  /**
   * Consulta inmediata (volvió la actividad, la pestaña o la conexión, o llegó un push), con
   * `ESPACIO_MINIMO_CONSULTAS_MS` como mínimo desde la anterior para no duplicar. Antes de ese mínimo no consulta; con
   * `diferir` (un push, que trae una notificación nueva) deja una sola consulta para cuando se cumpla, así la insignia
   * la cuenta aunque el usuario esté quieto.
   */
  private consultarEnseguida(diferir = false): void {
    const espera = ESPACIO_MINIMO_CONSULTAS_MS - (Date.now() - this.ultimaConsulta);
    if (espera <= 0) {
      this.zone.run(() => this.consultar());
    } else if (diferir && !this.diferida) {
      this.zone.runOutsideAngular(() => {
        this.diferida = window.setTimeout(() => {
          this.diferida = 0;
          this.consultarEnseguida();
        }, espera);
      });
    }
  }

  private establecer(cantidad: number): void {
    this.noLeidas.next(cantidad);
    this.ponerInsignia(cantidad);
  }

  /** Cantidad en el ícono de la app instalada (Badging API), donde el navegador lo permite. */
  private ponerInsignia(cantidad: number): void {
    const nav = (typeof navigator === 'undefined' ? null : navigator) as NavegadorConInsignia | null;
    if (!nav?.setAppBadge || !instalada()) {
      return;
    }
    const pedido = cantidad > 0 ? nav.setAppBadge(cantidad) : nav.clearAppBadge?.();
    pedido?.catch(() => undefined);
  }

  /**
   * `?notificacion={id}` en la ruta (la notificación del sistema abre la app así): la marca como leída y quita el
   * parámetro con `replaceUrl`. En Liquidaciones, con `cliente` y un administrador, antes opera en ese cliente (si una
   * guardia frena el cambio, la ruta queda como está).
   */
  private async revisarParametro(url: string): Promise<void> {
    const arbol = this.router.parseUrl(url);
    const valor = arbol.queryParams[PARAMETRO_NOTIFICACION];
    const id = Number(valor);
    if (valor === undefined) {
      return;
    }
    if (Number.isInteger(id) && id > 0) {
      this.marcarLeida({ id, leida: false });
    }
    delete arbol.queryParams[PARAMETRO_NOTIFICACION];
    const cliente = arbol.queryParams[PARAMETRO_CLIENTE];
    if (typeof cliente === 'string' && cliente && url.startsWith('/liquidaciones/')) {
      delete arbol.queryParams[PARAMETRO_CLIENTE];
      if (esAdmin(leerUsuarioGuardado()) && this.seleccion.actual?.id !== cliente) {
        if (!(await this.seleccion.confirmarCambio())) {
          return;
        }
        // El enlace no trae el nombre (el selector lo muestra): si el cliente ya no existe, no se cambia.
        const nombre = await firstValueFrom(this.clientes.obtener(cliente))
          .then((respuesta) => respuesta?.data?.nombre ?? '')
          .catch(() => '');
        if (nombre) {
          this.operarEn(cliente, nombre);
        }
      }
    }
    this.router.navigateByUrl(arbol, { replaceUrl: true });
  }

  /** El administrador pasa a operar en el cliente del enlace (mismo aviso que "Operar como este cliente"). */
  operarEn(clienteId: string, nombre: string): void {
    this.seleccion.elegir({ id: clienteId, nombre });
    if (nombre) {
      avisar($localize`Operando como ${nombre}:nombre:.`, 'info');
    }
  }
}
