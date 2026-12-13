import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Observable, Subscription, combineLatest } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';
import { currentTheme as temaGraficos, refreshTheme as refrescarGraficos } from 'devextreme/viz/themes';
import { environment } from 'src/environments/environment';
import { IApiResponseData } from '../models/response/response';
import { IUserDto } from '../models/user/user-dto';
import { SesionService } from '../auth/sesion.service';
import { esAdmin } from '../auth/roles';
import { ClienteSeleccionadoService } from '../clientes/cliente-seleccionado.service';
import { IClienteElegido } from '../clientes/cliente';
import { accionReintentar, avisar } from '../avisos/avisos';
import { ACENTO_PREDETERMINADO, claveAcento } from './acentos';
import {
  APARIENCIA_POR_DEFECTO, AparienciaGuardada, AparienciaResuelta, CLAVE_APARIENCIA, IApariencia, IdAcento,
  guardarAparienciaLocal, leerAparienciaGuardada, mismaApariencia, normalizarApariencia, temaDelModo,
} from './apariencia';

/** Espera antes de mandar un cambio a la cuenta: de varios cambios seguidos solo va el último (P6). */
const ESPERA_GUARDADO_MS = 300;

/** Color de la barra del navegador (T6), por tema y contraste. */
const COLOR_BARRA: Record<string, string> = {
  claro: '#FFFFFF',
  oscuro: '#0F172A',
  'claro-alto': '#FFFFFF',
  'oscuro-alto': '#000000',
};

/** `theme-light`, `theme-dark` y sus variantes `-contrast` (T2). */
type Bundle = 'theme-light' | 'theme-dark' | 'theme-light-contrast' | 'theme-dark-contrast';

/**
 * Nombre del bundle de un `<link>`: `theme-light.css` (desarrollo), `theme-light.<hash>.css` o `theme-light-<hash>.css`
 * (producción) y `theme-light-contrast.css` (los de alto contraste no llevan hash: `inject: false`).
 */
function bundleDe(href: string): Bundle | null {
  const archivo = href.split(/[?#]/)[0].split('/').pop() ?? '';
  const partes = /^theme-(light|dark)(-contrast)?(?:[-.][A-Za-z0-9]+)?\.css$/.exec(archivo);
  return partes ? (`theme-${partes[1]}${partes[2] ?? ''}` as Bundle) : null;
}

function mismaResuelta(a: AparienciaResuelta, b: AparienciaResuelta): boolean {
  return a.tema === b.tema && a.altoContraste === b.altoContraste && a.acento === b.acento;
}

/**
 * Apariencia de la app (SPEC 12): modo, alto contraste y acento. Reemplaza a `ThemeService`.
 *
 * - Preferencias (P1): las del usuario, en la caché `cc-apariencia` (P4) y en la cuenta (P3). Se reconcilian al entrar
 *   y en cada `/me` (P5, `aplicarDeCuenta`); un cambio se aplica al instante y va a la cuenta de fondo (P6).
 * - Resuelta (T4): el modo con `prefers-color-scheme`, el contraste con `prefers-contrast: more` (los dos en vivo) y
 *   el acento efectivo (P2), que depende también del usuario y del cliente que eligió el Admin.
 * - La aplica en `<html>` (`data-tema`, `data-contraste`, `data-acento`), activa uno solo de los 4 bundles sin
 *   parpadeo (T5) y actualiza `<meta name="theme-color">` (T6) y el tema de los gráficos.
 *
 * No la inyecta el interceptor: depende de HttpClient (por el PUT) y de la sesión.
 */
@Injectable({ providedIn: 'root' })
export class AparienciaService implements OnDestroy {
  private readonly preferencias = new BehaviorSubject<IApariencia>(
    normalizarApariencia(leerAparienciaGuardada() ?? APARIENCIA_POR_DEFECTO),
  );

  private readonly sistemaOscuro = new BehaviorSubject<boolean>(false);

  private readonly sistemaContraste = new BehaviorSubject<boolean>(false);

  private readonly resueltaActual: BehaviorSubject<AparienciaResuelta>;

  /** Lo que eligió el usuario (P1). */
  readonly preferencias$: Observable<IApariencia> = this.preferencias.asObservable();

  /** Lo que se aplica (T4). */
  readonly resuelta$: Observable<AparienciaResuelta>;

  /** Si el tema resuelto es oscuro (reemplaza a `ThemeService.isDark`). */
  readonly oscuro$: Observable<boolean>;

  private usuario: IUserDto | null = null;

  private cliente: IClienteElegido | null = null;

  private readonly subs = new Subscription();

  private readonly limpiezas: (() => void)[] = [];

  private esperaGuardado: ReturnType<typeof setTimeout> | null = null;

  /** Cuenta los cambios de bundle: una carga que termina tarde no pisa una elección posterior. */
  private cambioBundle = 0;

  constructor(
    private http: HttpClient,
    private zone: NgZone,
    sesion: SesionService,
    clientes: ClienteSeleccionadoService,
  ) {
    this.escucharSistema();
    // Primero el usuario y el cliente (mientras no hay resuelta, recalcular() no hace nada): así la primera
    // resolución ya trae el acento del cliente.
    this.subs.add(sesion.usuario$.subscribe((usuario) => {
      this.usuario = usuario;
      this.recalcular();
    }));
    this.subs.add(sesion.usuarioDelServidor$.subscribe((usuario) => this.aplicarDeCuenta(usuario)));
    this.subs.add(clientes.elegido$.subscribe((cliente) => {
      this.cliente = cliente;
      this.recalcular();
    }));
    this.resueltaActual = new BehaviorSubject<AparienciaResuelta>(this.resolver());
    this.resuelta$ = this.resueltaActual.asObservable();
    this.oscuro$ = this.resuelta$.pipe(map((resuelta) => resuelta.tema === 'oscuro'), distinctUntilChanged());
    this.subs.add(combineLatest([this.preferencias, this.sistemaOscuro, this.sistemaContraste]).subscribe(() => {
      this.recalcular();
    }));

    this.aplicar(this.resueltaActual.value, true);
  }

  /** Las preferencias de ahora. */
  get actuales(): IApariencia {
    return this.preferencias.value;
  }

  /** La apariencia aplicada ahora. */
  get resuelta(): AparienciaResuelta {
    return this.resueltaActual.value;
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.limpiezas.forEach((limpiar) => limpiar());
    if (this.esperaGuardado) {
      clearTimeout(this.esperaGuardado);
    }
  }

  /**
   * Cambia las preferencias (I1, I2; P6): se aplica al instante y se escribe en la caché con `pendiente`. Con sesión,
   * el PUT sale a los 300 ms (solo el último de varios cambios seguidos) y, si responde bien, se quita `pendiente`.
   * Sin sesión (`#/cookies`), queda pendiente para la cuenta del próximo que entre (P5).
   */
  cambiar(cambio: Partial<IApariencia>): void {
    const nuevas = normalizarApariencia({ ...this.preferencias.value, ...cambio });
    if (mismaApariencia(nuevas, this.preferencias.value)) {
      return;
    }
    guardarAparienciaLocal({ v: 1, ...nuevas, pendiente: { usuarioId: this.usuario?.id ?? null } });
    this.preferencias.next(nuevas);
    if (this.usuario?.id) {
      this.programarGuardado();
    }
  }

  /**
   * Reconciliación al entrar y en cada `/me` (P5).
   * - Si la caché tiene un cambio pendiente de este usuario (o sin usuario: la migración de `app-theme` o un cambio
   *   sin sesión), gana la caché y se manda a la cuenta.
   * - Si no, gana la cuenta. Una cuenta que nunca guardó (`apariencia: null`) da los valores por defecto, sin escribir
   *   en ella.
   * Un usuario sin el campo `apariencia` (una respuesta que no lo trae) no cambia nada.
   */
  aplicarDeCuenta(usuario: IUserDto): void {
    if (!usuario?.id) {
      return;
    }
    this.usuario = usuario;
    const guardada = leerAparienciaGuardada();
    const pendiente = guardada?.pendiente;
    if (guardada && pendiente && (pendiente.usuarioId === null || pendiente.usuarioId === usuario.id)) {
      const propias = normalizarApariencia(guardada);
      guardarAparienciaLocal({ v: 1, ...propias, pendiente: { usuarioId: usuario.id } });
      this.preferencias.next(propias);
      this.programarGuardado(0);
      return;
    }
    if (usuario.apariencia === undefined) {
      this.recalcular();
      return;
    }
    const deCuenta = normalizarApariencia(usuario.apariencia ?? APARIENCIA_POR_DEFECTO);
    guardarAparienciaLocal({ v: 1, ...deCuenta });
    if (!mismaApariencia(deCuenta, this.preferencias.value)) {
      this.preferencias.next(deCuenta);
    } else {
      this.recalcular();
    }
  }

  // ---------- Resolución (P1, P2) ----------

  private resolver(): AparienciaResuelta {
    const preferencias = this.preferencias.value;
    return {
      tema: temaDelModo(preferencias.modo, this.sistemaOscuro.value),
      altoContraste: preferencias.altoContraste ?? this.sistemaContraste.value,
      acento: this.acentoEfectivo(preferencias),
    };
  }

  /** P2: el Admin en un cliente con color, el elegido, el del cliente del usuario o esmeralda. */
  private acentoEfectivo(preferencias: IApariencia): IdAcento {
    if (esAdmin(this.usuario) && this.cliente?.acento) {
      return this.cliente.acento;
    }
    if (preferencias.acento) {
      return preferencias.acento;
    }
    if (!esAdmin(this.usuario) && this.usuario?.clienteAcento) {
      return this.usuario.clienteAcento;
    }
    return ACENTO_PREDETERMINADO;
  }

  private recalcular(): void {
    if (!this.resueltaActual) {
      return;
    }
    const nueva = this.resolver();
    const actual = this.resueltaActual.value;
    if (mismaResuelta(nueva, actual)) {
      return;
    }
    this.aplicar(nueva);
  }

  // ---------- Aplicar en el documento (T4–T6) ----------

  /**
   * Aplica una apariencia resuelta. Si su bundle ya está cargado, todo cambia en el mismo cuadro; si no (alto
   * contraste la primera vez), se crea su `<link>` y se espera el `load` antes de cambiar nada (T5). Si no carga
   * (sin conexión y sin caché), queda el bundle sin contraste del mismo modo.
   */
  private aplicar(resuelta: AparienciaResuelta, inicial = false): void {
    const cambio = ++this.cambioBundle;
    const bundle = this.bundleDe(resuelta);
    const listo = (exito: boolean) => {
      if (cambio !== this.cambioBundle) {
        return;
      }
      const efectiva: AparienciaResuelta = exito ? resuelta : { ...resuelta, altoContraste: false };
      this.activarBundle(exito ? bundle : this.bundleDe(efectiva));
      this.ponerAtributos(efectiva);
      this.refrescarGraficos(efectiva.tema, inicial);
      if (!mismaResuelta(efectiva, this.resueltaActual.value)) {
        this.zone.run(() => this.resueltaActual.next(efectiva));
      }
    };
    const link = this.linkDe(bundle);
    if (link?.sheet) {
      listo(true);
      return;
    }
    // Mientras carga se ve el bundle sin contraste del mismo modo (al arrancar) o el anterior (después).
    if (inicial) {
      this.activarBundle(this.bundleDe({ ...resuelta, altoContraste: false }));
      this.ponerAtributos({ ...resuelta, altoContraste: false });
    }
    this.cargarBundle(bundle, link).then(listo);
  }

  private bundleDe(resuelta: AparienciaResuelta): Bundle {
    return `theme-${resuelta.tema === 'oscuro' ? 'dark' : 'light'}${resuelta.altoContraste ? '-contrast' : ''}` as Bundle;
  }

  private linksDeTema(): HTMLLinkElement[] {
    return Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]'))
      .filter((link) => bundleDe(link.getAttribute('href') ?? '') !== null);
  }

  private linkDe(bundle: Bundle): HTMLLinkElement | null {
    return this.linksDeTema().find((link) => bundleDe(link.getAttribute('href') ?? '') === bundle) ?? null;
  }

  /**
   * Crea el `<link>` de un bundle `inject: false` (o espera el que ya está cargando, por ejemplo el que pidió la
   * pantalla de carga) y resuelve cuando carga. Si en 15 s no cargó ni falló, se da por fallido.
   */
  private cargarBundle(bundle: Bundle, existente: HTMLLinkElement | null): Promise<boolean> {
    return new Promise((resolve) => {
      const link = existente ?? document.createElement('link');
      const limite = setTimeout(() => terminar(false), 15000);
      const terminar = (exito: boolean) => {
        clearTimeout(limite);
        link.removeEventListener('load', alCargar);
        link.removeEventListener('error', alFallar);
        if (!exito) {
          link.remove();
        }
        resolve(exito);
      };
      const alCargar = () => terminar(true);
      const alFallar = () => terminar(false);
      link.addEventListener('load', alCargar);
      link.addEventListener('error', alFallar);
      if (!existente) {
        link.rel = 'stylesheet';
        link.href = `${bundle}.css`;
        link.dataset['ccTema'] = bundle;
        // Después de los otros temas: el mismo lugar de la cascada que los bundles inyectados.
        const ultimo = this.linksDeTema().pop();
        if (ultimo) {
          ultimo.after(link);
        } else {
          document.head.appendChild(link);
        }
      }
    });
  }

  /**
   * Deja activa solo la hoja del bundle (T4). Se usa `CSSStyleSheet.disabled`, como hacía ThemeService: el atributo
   * `disabled` del `<link>` descarta la hoja, y al volver a habilitarlo se recargaría (con un cuadro sin estilos).
   */
  private activarBundle(bundle: Bundle): void {
    for (const link of this.linksDeTema()) {
      if (link.sheet) {
        link.sheet.disabled = bundleDe(link.getAttribute('href') ?? '') !== bundle;
      }
    }
  }

  private ponerAtributos(resuelta: AparienciaResuelta): void {
    const html = document.documentElement;
    html.setAttribute('data-tema', resuelta.tema);
    html.setAttribute('data-acento', claveAcento(resuelta.acento));
    if (resuelta.altoContraste) {
      html.setAttribute('data-contraste', 'alto');
    } else {
      html.removeAttribute('data-contraste');
    }
    const barra = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    barra?.setAttribute('content', COLOR_BARRA[`${resuelta.tema}${resuelta.altoContraste ? '-alto' : ''}`]);
  }

  /** El tema de los gráficos de DevExtreme (`*.light` / `*.dark`), como hacía ThemeService. */
  private refrescarGraficos(tema: 'claro' | 'oscuro', inicial: boolean): void {
    const modo = tema === 'oscuro' ? 'dark' : 'light';
    const actual = temaGraficos();
    const nuevo = actual.replace(/\.(light|dark)/g, `.${modo}`);
    if (nuevo !== actual || inicial) {
      temaGraficos(nuevo);
      refrescarGraficos();
    }
  }

  // ---------- Sistema (P1) y otras pestañas (P4) ----------

  private escucharSistema(): void {
    if (typeof window === 'undefined') {
      return;
    }
    this.escucharConsulta('(prefers-color-scheme: dark)', this.sistemaOscuro);
    this.escucharConsulta('(prefers-contrast: more)', this.sistemaContraste);

    const alCambiarAlmacenamiento = (evento: StorageEvent) => {
      if (evento.key !== CLAVE_APARIENCIA && evento.key !== null) {
        return;
      }
      const guardada = leerAparienciaGuardada();
      const nuevas = normalizarApariencia(guardada ?? APARIENCIA_POR_DEFECTO);
      if (!mismaApariencia(nuevas, this.preferencias.value)) {
        this.zone.run(() => this.preferencias.next(nuevas));
      }
    };
    window.addEventListener('storage', alCambiarAlmacenamiento);
    this.limpiezas.push(() => window.removeEventListener('storage', alCambiarAlmacenamiento));
  }

  private escucharConsulta(consulta: string, destino: BehaviorSubject<boolean>): void {
    const lista = window.matchMedia?.(consulta);
    if (!lista) {
      return;
    }
    destino.next(lista.matches);
    const alCambiar = (evento: MediaQueryListEvent) => this.zone.run(() => destino.next(evento.matches));
    lista.addEventListener('change', alCambiar);
    this.limpiezas.push(() => lista.removeEventListener('change', alCambiar));
  }

  // ---------- Guardado en la cuenta (P6) ----------

  private programarGuardado(espera = ESPERA_GUARDADO_MS): void {
    if (this.esperaGuardado) {
      clearTimeout(this.esperaGuardado);
    }
    this.esperaGuardado = setTimeout(() => {
      this.esperaGuardado = null;
      this.guardarEnCuenta();
    }, espera);
  }

  private guardarEnCuenta(): void {
    const usuarioId = this.usuario?.id;
    if (!usuarioId) {
      return;
    }
    const enviadas = { ...this.preferencias.value };
    this.http.put<IApiResponseData<IApariencia>>(`${environment.apiUrl}/api/Users/me/apariencia`, enviadas).subscribe({
      next: () => {
        // Solo se quita `pendiente` si mientras tanto no hubo otro cambio (ese tiene su propio PUT en camino).
        const guardada = leerAparienciaGuardada();
        if (guardada?.pendiente?.usuarioId === usuarioId && mismaApariencia(normalizarApariencia(guardada), enviadas)) {
          const sinPendiente: AparienciaGuardada = { v: 1, ...enviadas };
          guardarAparienciaLocal(sinPendiente);
        }
      },
      error: (error: HttpErrorResponse) => {
        // Un 401 lo resuelve el interceptor (vuelve al login): el cambio queda pendiente sin avisar.
        if (error?.status !== 401) {
          avisar({
            titulo: $localize`No se pudo guardar la apariencia en tu cuenta.`,
            detalle: $localize`Quedó en este dispositivo.`,
            accion: accionReintentar(() => this.guardarEnCuenta()),
          }, 'aviso');
        }
      },
    });
  }
}
