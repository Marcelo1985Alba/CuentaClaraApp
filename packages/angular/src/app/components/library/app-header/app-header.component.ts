import {
  Component, ElementRef, EventEmitter, HostBinding, Input, NgModule, OnDestroy, OnInit, Output, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { AuthService } from 'src/app/services';
import { AparienciaService } from 'src/app/core/apariencia/apariencia.service';
import { ThemeSwitcherModule } from 'src/app/components/library/theme-switcher/theme-switcher.component';
import { LanguageSwitcherModule } from 'src/app/components/utils/language-switcher/language-switcher.component';
import { LogoModule } from 'src/app/components/utils/logo/logo.component';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { esAdmin } from 'src/app/core/auth/roles';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { InstalacionService } from 'src/app/core/pwa/instalacion';
import { UserPanelComponent, UserPanelModule } from '../user-panel/user-panel.component';
import { CambiarClavePopupModule } from '../cambiar-clave-popup/cambiar-clave-popup.component';
import { SelectorClienteModule } from '../selector-cliente/selector-cliente.component';
import { CentroNotificacionesModule } from '../centro-notificaciones/centro-notificaciones.component';

/** Ítem del menú de usuario (dx-list: el onClick lo ejecuta la lista). */
interface ItemMenuUsuario {
  text: string;
  icon: string;
  onClick: () => void;
}

/**
 * Toolbar de la app (SPEC 06, T1–T4): solo sobre el contenido. Sigue el tema (data-tema), muestra la ubicación
 * de la pantalla y, en el tramo cajón, el botón de menú y el símbolo del logo. Estilos en _navegacion.scss.
 *
 * SPEC 09: en escritorio, el administrador tiene el selector de cliente (en el cajón va arriba del menú del sidebar),
 * y el menú de usuario suma "Cambiar contraseña" (K1).
 *
 * SPEC 11: la campana de notificaciones va antes del selector de idioma (F1). El menú de usuario empieza con "Mi cuenta"
 * (M1) y suma "Instalar app" cuando el navegador ofrece instalarla (P6).
 */
@Component({
  selector: 'app-header',
  templateUrl: 'app-header.component.html',
  styleUrls: ['./app-header.component.scss'],
})
export class AppHeaderComponent implements OnInit, OnDestroy {
  @ViewChild('botonMenu') botonMenu?: ElementRef<HTMLButtonElement>;

  @ViewChild(UserPanelComponent) panelUsuario?: UserPanelComponent;

  @Input() conMenu = false;

  @Input() menuAbierto = false;

  @Input() ubicacion: { seccion: string; pantalla: string } | null = null;

  @Input() desplazado = false;

  @Output() menuToggle = new EventEmitter<void>();

  user: IUserDto | null = null;

  oscuro = false;

  readonly textoAbrirMenu = $localize`Abrir menú`;

  readonly textoCerrarMenu = $localize`Cerrar menú`;

  readonly etiquetaUbicacion = $localize`Ubicación`;

  /** Popup "Cambiar contraseña" (SPEC 09, K1). */
  cambiandoClave = false;

  /**
   * Menú de usuario (SPEC 11, M1 y P6): "Mi cuenta" primero, "Cambiar contraseña", "Instalar app" (solo si el navegador
   * ofrece instalarla) y "Cerrar sesión" al final.
   */
  userMenuItems: ItemMenuUsuario[] = [];

  private instalable = false;

  private readonly itemMiCuenta: ItemMenuUsuario = {
    text: $localize`Mi cuenta`,
    icon: 'user',
    onClick: () => {
      this.panelUsuario?.cerrar();
      this.router.navigateByUrl('/mi-cuenta');
    },
  };

  private readonly itemClave: ItemMenuUsuario = {
    text: $localize`Cambiar contraseña`,
    icon: 'key',
    onClick: () => {
      this.panelUsuario?.cerrar();
      this.cambiandoClave = true;
    },
  };

  private readonly itemInstalar: ItemMenuUsuario = {
    text: $localize`Instalar app`,
    icon: 'download',
    onClick: () => {
      this.panelUsuario?.cerrar();
      this.instalacion.instalar();
    },
  };

  private readonly itemSalir: ItemMenuUsuario = {
    text: $localize`Cerrar sesión`,
    icon: 'runner',
    onClick: () => {
      this.panelUsuario?.cerrar();
      this.authService.logOut();
    },
  };

  private subs = new Subscription();

  constructor(
    private authService: AuthService,
    private sesion: SesionService,
    private apariencia: AparienciaService,
    private router: Router,
    private instalacion: InstalacionService,
  ) {
    this.armarMenu();
  }

  /** Selector de cliente en el toolbar: administrador en escritorio. */
  get conSelector(): boolean {
    return !this.conMenu && esAdmin(this.user);
  }

  @HostBinding('attr.data-tema') get tema(): string {
    return this.oscuro ? 'oscuro' : 'claro';
  }

  @HostBinding('attr.data-scroll') get scroll(): string {
    return this.desplazado ? 'si' : 'no';
  }

  ngOnInit(): void {
    this.subs.add(this.sesion.usuario$.subscribe((usuario) => {
      this.user = usuario;
    }));
    this.subs.add(this.apariencia.oscuro$.subscribe((oscuro) => {
      this.oscuro = oscuro;
    }));
    this.subs.add(this.instalacion.instalable$.subscribe((instalable) => {
      this.instalable = instalable;
      this.armarMenu();
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  /** Al cerrar "Cambiar contraseña", el foco vuelve al botón del usuario. */
  alCerrarClave(): void {
    setTimeout(() => (document.querySelector<HTMLElement>('.cc-toolbar .user-button .dx-button')
      ?? document.querySelector<HTMLElement>('.cc-toolbar .user-button'))?.focus());
  }

  /** El layout devuelve el foco acá al cerrar el cajón (Esc, tocar fuera o navegar). */
  enfocarBotonMenu(): void {
    setTimeout(() => this.botonMenu?.nativeElement.focus());
  }

  private armarMenu(): void {
    this.userMenuItems = [
      this.itemMiCuenta,
      this.itemClave,
      ...(this.instalable ? [this.itemInstalar] : []),
      this.itemSalir,
    ];
  }
}

@NgModule({
  imports: [
    CommonModule,
    ThemeSwitcherModule,
    LanguageSwitcherModule,
    LogoModule,
    UserPanelModule,
    CambiarClavePopupModule,
    SelectorClienteModule,
    CentroNotificacionesModule,
  ],
  declarations: [AppHeaderComponent],
  exports: [AppHeaderComponent],
})
export class AppHeaderModule { }
