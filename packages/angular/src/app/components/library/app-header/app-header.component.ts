import {
  Component, ElementRef, EventEmitter, HostBinding, Input, NgModule, OnDestroy, OnInit, Output, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';

import { AuthService, ThemeService } from 'src/app/services';
import { ThemeSwitcherModule } from 'src/app/components/library/theme-switcher/theme-switcher.component';
import { LanguageSwitcherModule } from 'src/app/components/utils/language-switcher/language-switcher.component';
import { LogoModule } from 'src/app/components/utils/logo/logo.component';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { esAdmin } from 'src/app/core/auth/roles';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { UserPanelModule } from '../user-panel/user-panel.component';
import { CambiarClavePopupModule } from '../cambiar-clave-popup/cambiar-clave-popup.component';
import { SelectorClienteModule } from '../selector-cliente/selector-cliente.component';

/**
 * Toolbar de la app (SPEC 06, T1–T4): solo sobre el contenido. Sigue el tema (data-tema), muestra la ubicación
 * de la pantalla y, en el tramo cajón, el botón de menú y el símbolo del logo. Estilos en _navegacion.scss.
 *
 * SPEC 09: en escritorio, el administrador tiene el selector de cliente (en el cajón va arriba del menú del sidebar),
 * y el menú de usuario suma "Cambiar contraseña" (K1).
 */
@Component({
  selector: 'app-header',
  templateUrl: 'app-header.component.html',
  styleUrls: ['./app-header.component.scss'],
})
export class AppHeaderComponent implements OnInit, OnDestroy {
  @ViewChild('botonMenu') botonMenu?: ElementRef<HTMLButtonElement>;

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

  // "Cerrar sesión" es el primer ítem de la lista: lo usan consent-analytics.spec.ts y layout.spec.ts.
  userMenuItems = [
    {
      text: $localize`Cerrar sesión`,
      icon: 'runner',
      onClick: () => {
        this.authService.logOut();
      },
    },
    {
      text: $localize`Cambiar contraseña`,
      icon: 'key',
      onClick: () => {
        this.cambiandoClave = true;
      },
    }];

  private subs = new Subscription();

  constructor(private authService: AuthService, private sesion: SesionService, private theme: ThemeService) { }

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
    this.subs.add(this.theme.isDark.subscribe((oscuro) => {
      this.oscuro = oscuro;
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
  ],
  declarations: [AppHeaderComponent],
  exports: [AppHeaderComponent],
})
export class AppHeaderModule { }
