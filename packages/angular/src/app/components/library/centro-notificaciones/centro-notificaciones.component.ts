import {
  Component, ElementRef, NgModule, OnDestroy, OnInit, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxPopoverModule } from 'devextreme-angular/ui/popover';
import type { PositionConfig } from 'devextreme/common/core/animation';
import { NotificacionesService, PARAMETRO_CLIENTE } from 'src/app/core/notificaciones/notificaciones.service';
import { INotificacion, TAKE_NOTIFICACIONES } from 'src/app/core/notificaciones/notificaciones.models';
import {
  iconoTipoNotificacion, textoNotificacion, tiempoRelativo, tituloNotificacion,
} from 'src/app/core/notificaciones/textos-notificacion';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { esAdmin } from 'src/app/core/auth/roles';
import { ClienteSeleccionadoService } from 'src/app/core/clientes/cliente-seleccionado.service';
import { avisoDeError, mensajeError } from 'src/app/core/avisos/mensaje-error';
import { accionReintentar, avisar } from 'src/app/core/avisos/avisos';
import { formatFechaHora } from 'src/app/core/liquidaciones/liquidaciones.formato';
import { animacionPopup } from 'src/app/core/motion/popups';
import { prefersReducedMotion } from 'src/app/core/motion/reduced-motion';
import { EstadoVacioModule } from '../../utils/estado-vacio/estado-vacio.component';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { BotonEstadoModule, EstadoBoton } from 'src/app/components/utils/boton-estado/boton-estado.component';

/** Cuánto dura el vaivén de la campana (`cc-campana-vaiven` dura --dur-slow, 420 ms; esto le da margen). */
const VAIVEN_MS = 600;

/** Ancho del panel: 380 px, o el de la pantalla menos 16 px. */
const ANCHO_PANEL = 380;

let siguienteId = 0;

/**
 * Centro de notificaciones (SPEC 11, F1–F2): la campana del toolbar y su panel.
 *
 * - Campana: botón terciario de solo ícono (`belloutline`: el glifo `bell` de Fluent trae un punto fijo que parece "hay
 *   novedades"; 32 px) con la insignia de las no leídas (1 a 9 y "9+"; oculta con 0). El nombre accesible dice la
 *   cantidad ("Notificaciones: 3 sin leer"). Cuando llega una nueva se mece una vez.
 * - Panel (`dx-popover`, 380 px y 480 px de alto como máximo, con la cabecera fija y scroll en el cuerpo): "Marcar
 *   todas como leídas" (solo con ítems), la lista de a 20 con "Cargar más", y los estados vacío y de error de
 *   `cc-estado-vacio`.
 * - Tocar un ítem lo marca como leído (optimista), cierra el panel y navega al enlace. Si es un administrador y el
 *   enlace trae otro `cliente`, antes cambia el selector (si una guardia frena el cambio, no navega).
 * - Al abrir, el foco va al primer ítem (sin anillo si se abrió con el puntero). Esc, Tab desde el último control y
 *   Shift+Tab desde el primero cierran y devuelven el foco a la campana; si el foco pasa a otro control de la página,
 *   el panel se cierra.
 * Estilos en theme/styles/_notificaciones.scss.
 */
@Component({
  selector: 'cc-centro-notificaciones',
  templateUrl: './centro-notificaciones.component.html',
})
export class CentroNotificacionesComponent implements OnInit, OnDestroy {
  @ViewChild('ancla', { static: true }) anclaRef!: ElementRef<HTMLElement>;

  @ViewChild('panel') panel?: ElementRef<HTMLElement>;

  readonly idTitulo = `cc-notificaciones-titulo-${siguienteId++}`;

  readonly paginaTamano = TAKE_NOTIFICACIONES;

  readonly textos = {
    lista: $localize`Notificaciones, de la más nueva a la más vieja`,
    sinLeer: $localize`Sin leer`,
  };

  readonly posicion: PositionConfig = {
    my: { x: 'right', y: 'top' },
    at: { x: 'right', y: 'bottom' },
    offset: { x: 0, y: 6 },
    collision: 'fit flip',
  };

  /** DevExtreme evalúa la función en cada apertura: con movimiento reducido, sin escala ni fundido. */
  readonly animacion = animacionPopup as unknown as Record<string, unknown>;

  noLeidas = 0;

  abierto = false;

  items: INotificacion[] = [];

  total = 0;

  cargando = false;

  /** Error de la última carga: `null` sin error; si no, el mensaje de la API ('' si no vino ninguno). */
  error: string | null = null;

  /** "Marcar todas como leídas" con estado (SPEC 13, B2). */
  estadoMarcar: EstadoBoton = 'inicial';

  readonly textoCargarMas = $localize`Cargar más`;

  readonly textoCargandoMas = $localize`Cargando…`;

  /** La campana se mece (llegó una notificación nueva). */
  sonando = false;

  /**
   * La última entrada sobre la campana fue el puntero (`pointerdown`; un `keydown` la apaga). Abierto así, el foco va
   * igual al primer ítem, pero sin el anillo (parecería elegido). La primera tecla dentro del panel lo vuelve a mostrar.
   */
  conPuntero = false;

  atributosBoton: Record<string, string> = {};

  private admin = false;

  /** Al terminar la carga, el foco va al primer ítem (el panel se abrió y todavía no había lista). */
  private enfocarAlCargar = false;

  /** Al ocultarse, el foco vuelve a la campana (Esc, o el foco estaba en el panel). */
  private devolverFoco = false;

  private turno = 0;

  private vaiven = 0;

  private readonly suscripciones = new Subscription();

  constructor(
    private notificaciones: NotificacionesService,
    private sesion: SesionService,
    private seleccion: ClienteSeleccionadoService,
    private router: Router,
  ) {
    this.cerrarAlTocarFuera = this.cerrarAlTocarFuera.bind(this);
    this.actualizarBoton();
  }

  /** Elemento de la campana: el ancla del panel. */
  get ancla(): HTMLElement {
    return this.anclaRef.nativeElement;
  }

  get insignia(): string {
    return this.noLeidas > 9 ? '9+' : String(this.noLeidas);
  }

  ancho = (): number => Math.min(ANCHO_PANEL, window.innerWidth - 16);

  ngOnInit(): void {
    this.suscripciones.add(this.sesion.usuario$.subscribe((usuario) => {
      this.admin = esAdmin(usuario);
    }));
    this.suscripciones.add(this.notificaciones.noLeidas$.subscribe((cantidad) => {
      if (cantidad > this.noLeidas && !prefersReducedMotion()) {
        this.mecer();
      }
      this.noLeidas = cantidad;
      this.actualizarBoton();
    }));
  }

  ngOnDestroy(): void {
    window.clearTimeout(this.vaiven);
    this.suscripciones.unsubscribe();
  }

  /** `hideOnOutsideClick` del popover: un clic en la campana no cuenta (si no, la cierra y la vuelve a abrir). */
  cerrarAlTocarFuera(evento: { target?: unknown }): boolean {
    return !(evento?.target instanceof Element && this.ancla.contains(evento.target));
  }

  /**
   * Con qué se tocó la campana por última vez. Es un método y no una asignación en el template: `(keydown)="x = false"`
   * devuelve `false` y Angular cancela el evento (Tab no salía de la campana).
   */
  registrarEntrada(conPuntero: boolean): void {
    this.conPuntero = conPuntero;
  }

  alternar(): void {
    if (this.abierto) {
      this.cerrar(true);
    } else {
      this.abrirPanel();
    }
  }

  alCambiarVisible(visible: boolean): void {
    if (visible === this.abierto) {
      return;
    }
    this.abierto = visible;
    this.actualizarBoton();
  }

  alMostrar(): void {
    if (!this.cargando) {
      this.enfocarPrimero();
    } else {
      this.enfocarAlCargar = true;
    }
  }

  alOcultar(): void {
    this.enfocarAlCargar = false;
    const activo = document.activeElement;
    const focoAdentro = !!activo && !!this.panel?.nativeElement.contains(activo);
    if (this.devolverFoco || focoAdentro || activo === document.body) {
      this.enfocarCampana();
    }
    this.devolverFoco = false;
  }

  /**
   * Esc cierra el panel y devuelve el foco a la campana. Tab desde el último control y Shift+Tab desde el primero
   * también lo cierran y vuelven a la campana: el orden sigue desde el toolbar (el panel se dibuja al final del
   * documento y si no el foco saltaba al pie o al principio de la página con el panel abierto).
   */
  alTeclear(evento: KeyboardEvent): void {
    this.conPuntero = false;
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      this.cerrar(true);
      return;
    }
    if (evento.key === 'Tab') {
      const enfocables = this.enfocables();
      const activo = document.activeElement;
      const limite = evento.shiftKey ? enfocables[0] : enfocables[enfocables.length - 1];
      if (!enfocables.length || activo === limite || (evento.shiftKey && activo === this.panel?.nativeElement)) {
        evento.preventDefault();
        this.cerrar(true);
      }
    }
  }

  /** El foco pasó a otro control fuera del panel (no a la campana, que lo alterna): se cierra sin moverlo. */
  alSalirFoco(evento: FocusEvent): void {
    const destino = evento.relatedTarget;
    if (!(destino instanceof Node) || !this.abierto) {
      return;
    }
    if (!this.panel?.nativeElement.contains(destino) && !this.ancla.contains(destino)) {
      this.cerrar(false);
    }
  }

  cargar(): void {
    const turno = ++this.turno;
    this.cargando = true;
    this.error = null;
    this.notificaciones.listar(0).subscribe({
      next: (pagina) => {
        if (turno !== this.turno) {
          return;
        }
        this.items = pagina.items;
        this.total = pagina.total;
        this.cargando = false;
        this.alTerminarCarga();
      },
      error: (error: unknown) => {
        if (turno !== this.turno) {
          return;
        }
        this.items = [];
        this.total = 0;
        this.error = mensajeError(error, '');
        this.cargando = false;
        this.alTerminarCarga();
      },
    });
  }

  cargarMas(): void {
    if (this.cargando) {
      return;
    }
    const turno = ++this.turno;
    const desde = this.items.length;
    this.cargando = true;
    this.error = null;
    this.notificaciones.listar(desde).subscribe({
      next: (pagina) => {
        if (turno !== this.turno) {
          return;
        }
        const conocidos = new Set(this.items.map((n) => n.id));
        this.items = [...this.items, ...pagina.items.filter((n) => !conocidos.has(n.id))];
        this.total = pagina.total;
        this.cargando = false;
        // El foco sigue en la lista: pasa a la primera notificación nueva.
        setTimeout(() => this.enfocarItem(desde));
      },
      error: (error: unknown) => {
        if (turno !== this.turno) {
          return;
        }
        this.error = mensajeError(error, '');
        this.cargando = false;
      },
    });
  }

  marcarTodas(): void {
    if (this.estadoMarcar !== 'inicial' || this.noLeidas === 0) {
      return;
    }
    this.estadoMarcar = 'cargando';
    this.notificaciones.marcarTodas().subscribe({
      next: () => {
        this.items = this.items.map((n) => (n.leida ? n : { ...n, leida: true }));
        this.estadoMarcar = 'exito';
      },
      error: (error: unknown) => {
        // El botón no se deshabilita mientras marca (perdía el foco); un error se avisa (S11-D3).
        this.estadoMarcar = 'inicial';
        avisar({
          ...avisoDeError($localize`No se pudieron marcar como leídas.`, error),
          accion: accionReintentar(() => this.marcarTodas()),
        }, 'error');
      },
    });
  }

  /**
   * Al terminar el éxito, "Marcar todas" queda deshabilitado (no hay no leídas) y DevExtreme le quita el `tabindex`:
   * si tenía el foco, pasa a la primera notificación (como antes, al marcar).
   */
  alTerminarMarcar(estado: EstadoBoton): void {
    const boton = this.panel?.nativeElement.querySelector('.cc-notificaciones-todas');
    const teniaFoco = !!boton && boton.contains(document.activeElement);
    this.estadoMarcar = estado;
    if (estado === 'inicial' && teniaFoco) {
      this.enfocarPrimero();
    }
  }

  /** Marca la notificación como leída, cierra el panel y navega al enlace. */
  async abrir(n: INotificacion): Promise<void> {
    if (!n.leida) {
      this.notificaciones.marcarLeida(n);
      this.items = this.items.map((item) => (item.id === n.id ? { ...item, leida: true } : item));
    }
    this.cerrar(!n.enlace);
    if (!n.enlace) {
      return;
    }
    const arbol = this.router.parseUrl(n.enlace);
    const cliente = arbol.queryParams[PARAMETRO_CLIENTE];
    if (typeof cliente === 'string' && cliente) {
      delete arbol.queryParams[PARAMETRO_CLIENTE];
      if (this.admin && this.seleccion.actual?.id !== cliente) {
        if (!(await this.seleccion.confirmarCambio())) {
          return;
        }
        this.notificaciones.operarEn(cliente, n.datos?.cliente ?? '');
      }
    }
    this.router.navigateByUrl(arbol);
  }

  porId(_: number, n: INotificacion): number {
    return n.id;
  }

  icono(n: INotificacion): string {
    return iconoTipoNotificacion(n.tipo);
  }

  texto(n: INotificacion): string {
    return textoNotificacion(n);
  }

  titulo(n: INotificacion): string | null {
    return tituloNotificacion(n);
  }

  relativo(fecha: string): string {
    return tiempoRelativo(fecha);
  }

  fechaHora(fecha: string): string {
    return formatFechaHora(fecha);
  }

  private abrirPanel(): void {
    this.abierto = true;
    this.items = [];
    this.total = 0;
    this.actualizarBoton();
    this.cargar();
  }

  private cerrar(devolverFoco: boolean): void {
    this.devolverFoco = devolverFoco;
    this.abierto = false;
    this.actualizarBoton();
  }

  private alTerminarCarga(): void {
    if (this.enfocarAlCargar && this.abierto) {
      this.enfocarAlCargar = false;
      setTimeout(() => this.enfocarPrimero());
    }
  }

  /** El primer ítem; sin ítems, "Reintentar" (error) o el panel (vacío), así el foco no se queda en la campana. */
  private enfocarPrimero(): void {
    const panel = this.panel?.nativeElement;
    if (!panel || !this.abierto) {
      return;
    }
    const destino = panel.querySelector<HTMLElement>('.cc-notificacion')
      ?? panel.querySelector<HTMLElement>('.cc-notificaciones-reintentar')
      ?? panel;
    destino.focus({ preventScroll: true });
  }

  /** Controles del panel que reciben el foco con Tab, en orden. */
  private enfocables(): HTMLElement[] {
    const panel = this.panel?.nativeElement;
    if (!panel) {
      return [];
    }
    return Array.from(panel.querySelectorAll<HTMLElement>('button, [tabindex]'))
      .filter((el) => el !== panel && el.tabIndex >= 0 && !el.hasAttribute('disabled')
        && el.getAttribute('aria-disabled') !== 'true' && el.getClientRects().length > 0);
  }

  private enfocarItem(indice: number): void {
    const items = this.panel?.nativeElement.querySelectorAll<HTMLElement>('.cc-notificacion');
    (items?.[indice] ?? items?.[items.length - 1])?.focus({ preventScroll: false });
  }

  private enfocarCampana(): void {
    setTimeout(() => this.ancla.querySelector<HTMLElement>('.dx-button')?.focus());
  }

  private mecer(): void {
    window.clearTimeout(this.vaiven);
    this.sonando = false;
    // Un cuadro sin el atributo: así la animación vuelve a empezar si ya se estaba meciendo.
    requestAnimationFrame(() => {
      this.sonando = true;
      this.vaiven = window.setTimeout(() => {
        this.sonando = false;
      }, VAIVEN_MS);
    });
  }

  /** Nombre accesible y estado del botón (van por `elementAttr`: DevExtreme repinta los atributos del botón). */
  private actualizarBoton(): void {
    const n = this.noLeidas;
    this.atributosBoton = {
      class: 'cc-campana-boton',
      'aria-label': n > 0 ? $localize`Notificaciones: ${n}:cantidad: sin leer` : $localize`Notificaciones`,
      'aria-haspopup': 'dialog',
      'aria-expanded': this.abierto ? 'true' : 'false',
    };
  }
}

@NgModule({
  imports: [AlertaModule, BotonEstadoModule, CommonModule, DxButtonModule, DxPopoverModule, EstadoVacioModule],
  declarations: [CentroNotificacionesComponent],
  exports: [CentroNotificacionesComponent],
})
export class CentroNotificacionesModule { }
