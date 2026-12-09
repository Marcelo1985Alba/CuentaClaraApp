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
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { UserPanelModule } from '../user-panel/user-panel.component';

/**
 * Toolbar de la app (SPEC 06, T1–T4): solo sobre el contenido. Sigue el tema (data-tema), muestra la ubicación
 * de la pantalla y, en el tramo cajón, el botón de menú y el símbolo del logo. Estilos en _navegacion.scss.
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

  // "Cerrar sesión" es el primer ítem de la lista: lo usa consent-analytics.spec.ts.
  userMenuItems = [
    {
      text: $localize`Cerrar sesión`,
      icon: 'runner',
      onClick: () => {
        this.authService.logOut();
      },
    }];

  private subs = new Subscription();

  constructor(private authService: AuthService, private sesion: SesionService, private theme: ThemeService) { }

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
  ],
  declarations: [AppHeaderComponent],
  exports: [AppHeaderComponent],
})
export class AppHeaderModule { }
