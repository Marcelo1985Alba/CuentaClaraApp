import {
  AfterViewInit,
  Component,
  ElementRef,
  HostBinding,
  HostListener,
  NgModule,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { DxDrawerModule } from 'devextreme-angular/ui/drawer';
import {
  Event, NavigationEnd, Router, RouterModule,
} from '@angular/router';
import { Subscription } from 'rxjs';

import { AppInfoService } from '../../services';
import { ConsentService } from '../../core/consent/consent.service';
import { SesionService } from '../../core/auth/sesion.service';
import { esAdmin } from '../../core/auth/roles';
import { NotificacionesService } from '../../core/notificaciones/notificaciones.service';
import { PushService } from '../../core/notificaciones/push.service';
import { navegacionPara, ubicacion } from '../../app-navigation';
import {
  SideNavigationMenuModule, AppHeaderModule, AppFooterModule, AppHeaderComponent,
} from '../../components';
import { ItemMenu } from '../../components/library/side-navigation-menu/side-navigation-menu.component';
import { BandaAppModule } from '../../components/utils/banda-app/banda-app.component';
import { activarTooltips } from 'src/app/core/tooltip/tooltips';

/** Estado del menú lateral en escritorio (SPEC 06, L3). Sobrevive al logout, como el idioma y el tema. */
export const CLAVE_SIDEBAR = 'cc-sidebar';
type EstadoSidebar = 'expandido' | 'rail';

// Tramos y anchos (SPEC 06, L2). El tramo es una media query propia, independiente de ScreenService.
const MEDIA_ESCRITORIO = '(min-width: 1024px)';
const ANCHO_EXPANDIDO = 248;
const ANCHO_RAIL = 68;
const ANCHO_CAJON = 280;

/**
 * El objetivo de un Esc es un desplegable abierto, una hoja (SPEC 13, C5), un popup o un diálogo: ese Esc los cierra a
 * ellos y no al cajón. Se mira en la captura, antes de que DevExtreme los cierre.
 */
function escapeDeOverlay(objetivo: EventTarget | null): boolean {
  return objetivo instanceof Element
    && !!objetivo.closest('.dx-popup-wrapper, .dx-popover-wrapper, .dx-texteditor-input[aria-expanded="true"]');
}

function leerEstadoSidebar(): EstadoSidebar {
  try {
    return localStorage.getItem(CLAVE_SIDEBAR) === 'rail' ? 'rail' : 'expandido';
  } catch {
    return 'expandido';
  }
}

/**
 * Layout con sesión (SPEC 06, L1): dx-drawer de alto completo con el sidebar en el panel y, en el contenido,
 * el toolbar, la pantalla y el footer. Conserva el nombre de la plantilla para no tocar rutas ni e2e.
 */
@Component({
  selector: 'app-side-nav-outer-toolbar',
  templateUrl: './side-nav-outer-toolbar.component.html',
  styleUrls: ['./side-nav-outer-toolbar.component.scss'],
})
export class SideNavOuterToolbarComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild(AppHeaderComponent) header?: AppHeaderComponent;

  @ViewChild('contenido') contenido?: ElementRef<HTMLElement>;

  /** Esc cierra el cajón y devuelve el foco al botón de menú (L2). */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!this.escritorio && this.cajonAbierto && !this.escapeDeOverlay) {
      this.cerrarCajon();
    }
  }

  escritorio = true;

  rail = leerEstadoSidebar() === 'rail';

  /** Solo en el tramo cajón: el cajón está abierto. */
  cajonAbierto = false;

  /** El último Esc iba a un desplegable, una hoja o un popup abierto (ver `escapeDeOverlay`). */
  private escapeDeOverlay = false;

  rutaActual = '';

  items: ItemMenu[] = [];

  /** El usuario es administrador: en el cajón, el selector de cliente va en el sidebar (SPEC 09, F2). */
  admin = false;

  ubicacionActual: { seccion: string; pantalla: string } | null = null;

  /** El contenido de la pantalla está desplazado (borde del toolbar, T3). */
  desplazado = false;

  readonly anchoRail = ANCHO_RAIL;


  private subs = new Subscription();

  constructor(
    private router: Router,
    private breakpoints: BreakpointObserver,
    private sesion: SesionService,
    public appInfo: AppInfoService,
    private consent: ConsentService,
    private zone: NgZone,
    private elemento: ElementRef<HTMLElement>,
    private notificaciones: NotificacionesService,
    private push: PushService,
  ) {
    // El dx-drawer llama a closeOnOutsideClick sin contexto.
    this.cerrarAlTocarFuera = this.cerrarAlTocarFuera.bind(this);
    this.escritorio = this.breakpoints.isMatched(MEDIA_ESCRITORIO);
    this.actualizarRuta(this.router.url);
    this.subs.add(this.router.events.subscribe((evento: Event) => {
      if (evento instanceof NavigationEnd) {
        this.actualizarRuta(evento.urlAfterRedirects);
      }
    }));
  }

  @HostBinding('attr.data-tramo') get tramo(): string {
    return this.escritorio ? 'escritorio' : 'cajon';
  }

  @HostBinding('attr.data-sidebar') get estadoSidebar(): string {
    if (this.escritorio) {
      return this.rail ? 'rail' : 'expandido';
    }
    return this.cajonAbierto ? 'abierto' : 'cerrado';
  }

  /** dx-drawer: en escritorio abierto = expandido (cerrado = rail de 68 px); en cajón, el cajón. */
  get drawerAbierto(): boolean {
    return this.escritorio ? !this.rail : this.cajonAbierto;
  }

  get anchoMaximo(): number {
    if (this.escritorio) {
      return ANCHO_EXPANDIDO;
    }
    return Math.min(ANCHO_CAJON, Math.round(window.innerWidth * 0.85));
  }

  ngOnInit(): void {
    // Zona interna (SPEC 10, B1): los botones y las grillas nuevos cuelgan de html[data-zona="app"]. Va en <html> y no en
    // el layout porque los popups y los diálogos se dibujan en <body>; las pantallas de /auth/* quedan afuera.
    document.documentElement.setAttribute('data-zona', 'app');
    // Tooltips de los botones de solo ícono (SPEC 13, B3): por delegación, fuera de Angular (escuchan el mouse y el foco
    // en todo el documento).
    this.zone.runOutsideAngular(() => this.subs.add(activarTooltips()));
    const alTeclaEnCaptura = (evento: KeyboardEvent) => {
      this.escapeDeOverlay = evento.key === 'Escape' && escapeDeOverlay(evento.target);
    };
    this.zone.runOutsideAngular(() => document.addEventListener('keydown', alTeclaEnCaptura, true));
    this.subs.add(() => document.removeEventListener('keydown', alTeclaEnCaptura, true));
    this.subs.add(this.sesion.usuario$.subscribe((usuario) => {
      this.items = navegacionPara(usuario);
      this.admin = esAdmin(usuario);
    }));
    this.subs.add(this.sesion.refrescar().subscribe());
    // Notificaciones (SPEC 11, F1 y M4): la campana consulta mientras haya sesión (el logout y el 401 desmontan el
    // layout) y el push de este dispositivo se renueva una vez por carga.
    this.notificaciones.iniciar();
    this.push.renovar();
    this.subs.add(this.breakpoints.observe(MEDIA_ESCRITORIO).subscribe(({ matches }) => {
      if (matches !== this.escritorio) {
        this.escritorio = matches;
        this.cajonAbierto = false;
      }
    }));
  }

  ngAfterViewInit(): void {
    const contenido = this.contenido?.nativeElement;
    if (!contenido) {
      return;
    }
    // Las pantallas se desplazan dentro de sí mismas y scroll no burbujea: se escucha en captura y fuera de
    // Angular, y solo se vuelve a entrar cuando cambia el estado.
    const alDesplazar = (evento: globalThis.Event) => this.onScrollContenido(evento);
    this.zone.runOutsideAngular(() => contenido.addEventListener('scroll', alDesplazar, { capture: true, passive: true }));
    this.subs.add(() => contenido.removeEventListener('scroll', alDesplazar, { capture: true }));
  }

  ngOnDestroy(): void {
    document.documentElement.removeAttribute('data-zona');
    this.notificaciones.detener();
    this.subs.unsubscribe();
  }

  /**
   * closeOnOutsideClick del dx-drawer: escucha el clic en todo el contenido, botón de menú incluido. Sin
   * excluirlo, el mismo clic que abre el cajón lo vuelve a cerrar.
   */
  cerrarAlTocarFuera(evento: { target?: unknown }): boolean {
    return !this.escritorio && !(evento?.target instanceof Element && evento.target.closest('.cc-toolbar-menu'));
  }

  openCookiePreferences(): void {
    this.consent.openPreferences();
  }

  /** dx-drawer cerró el cajón al tocar fuera (closeOnOutsideClick). */
  onDrawerOpenedChange(abierto: boolean): void {
    if (this.escritorio) {
      return;
    }
    if (this.cajonAbierto && !abierto) {
      this.cerrarCajon();
    }
  }

  alternarCajon(): void {
    if (this.cajonAbierto) {
      this.cerrarCajon();
    } else {
      this.cajonAbierto = true;
      // El cajón tapa el botón de menú y va antes en el DOM: el foco pasa al menú (la pantalla actual). Cerrado,
      // el sidebar lleva inert para que Tab no entre a un panel que está fuera de la pantalla.
      setTimeout(() => {
        const menu = this.elemento.nativeElement.querySelector<HTMLElement>('.cc-sidebar .menu-container [tabindex="0"]');
        menu?.focus();
      });
    }
  }

  alternarRail(): void {
    this.rail = !this.rail;
    try {
      localStorage.setItem(CLAVE_SIDEBAR, this.rail ? 'rail' : 'expandido');
    } catch {
      // Sin almacenamiento el cambio vale para esta carga.
    }
  }

  navegar(path: string): void {
    if (path !== this.rutaActual) {
      this.router.navigateByUrl(path);
    }
    if (!this.escritorio && this.cajonAbierto) {
      this.cerrarCajon();
    }
  }

  /** Borde del toolbar (T3): el contenido está desplazado si el elemento que se movió no está arriba de todo. */
  private onScrollContenido(evento: globalThis.Event): void {
    const objetivo = evento.target as Element | null;
    const desplazado = !!objetivo && typeof objetivo.scrollTop === 'number' && objetivo.scrollTop > 0;
    if (desplazado !== this.desplazado) {
      this.zone.run(() => {
        this.desplazado = desplazado;
      });
    }
  }

  private cerrarCajon(): void {
    this.cajonAbierto = false;
    this.header?.enfocarBotonMenu();
  }

  private actualizarRuta(url: string): void {
    this.rutaActual = url.split(/[?#;]/)[0];
    this.ubicacionActual = ubicacion(this.rutaActual);
    this.desplazado = false;
  }
}

@NgModule({
  imports: [
    RouterModule,
    SideNavigationMenuModule,
    DxDrawerModule,
    AppHeaderModule,
    CommonModule,
    AppFooterModule,
    BandaAppModule,
  ],
  exports: [SideNavOuterToolbarComponent],
  declarations: [SideNavOuterToolbarComponent],
})
export class SideNavOuterToolbarModule { }
