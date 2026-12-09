import { IUserDto } from './../../../core/models/user/user-dto';
import {
  ChangeDetectorRef, Component, NgModule, Input, Output, EventEmitter, OnDestroy, OnInit, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';

import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxToolbarComponent, DxToolbarModule } from 'devextreme-angular/ui/toolbar';

import { UserPanelModule } from '../user-panel/user-panel.component';
import { AuthService, IUser, ScreenService } from 'src/app/services';
import { ThemeSwitcherModule } from 'src/app/components/library/theme-switcher/theme-switcher.component';
import { LanguageSwitcherModule } from 'src/app/components/utils/language-switcher/language-switcher.component';
import { LogoModule, LogoVariante } from 'src/app/components/utils/logo/logo.component';
import { leerUsuarioGuardado } from 'src/app/core/auth/usuario-guardado';

@Component({
  selector: 'app-header',
  templateUrl: 'app-header.component.html',
  styleUrls: ['./app-header.component.scss'],
})

export class AppHeaderComponent implements OnInit, OnDestroy {
  @Output()
  menuToggle = new EventEmitter<boolean>();

  @Input()
  menuToggleEnabled = false;

  @Input()
  title!: string;

  @ViewChild(DxToolbarComponent)
  toolbar?: DxToolbarComponent;

  user: IUserDto | null = {id: '', userName: '', email: '', firstName:'', lastName:'', imageUrl: '', phoneNumber:'' };

  searchPlaceholder = $localize`Buscar`;

  /** SPEC 04, A2: en pantallas XSmall (ScreenService) el header ya está cargado de controles y queda solo el símbolo. */
  logoVariante: LogoVariante = 'horizontal';

  private pantallaSub?: Subscription;

  userMenuItems = [
  {
    text: $localize`Cerrar sesión`,
    icon: 'runner',
    onClick: () => {
      this.authService.logOut();
    },
  }];

  constructor(private authService: AuthService, private screen: ScreenService, private cdr: ChangeDetectorRef) { }

  ngOnInit() {
    this.pantallaSub = this.screen.xSmallScreenChanged.subscribe((esXSmall) => {
      const variante: LogoVariante = esXSmall ? 'simbolo' : 'horizontal';
      if (variante === this.logoVariante) {
        return;
      }
      this.logoVariante = variante;
      // dx-toolbar midió el ítem con la variante anterior: si no se vuelve a medir, al agrandar la ventana
      // el buscador puede quedar encima del nombre (critique SPEC 04, F1).
      this.cdr.detectChanges();
      this.toolbar?.instance.repaint();
    });
    // this.authService.getUser().subscribe((e) => this.user = e.data);
    // currentUser puede estar en localStorage o en sessionStorage según "Recordarme" (SPEC 05, S1).
    this.user = leerUsuarioGuardado();
    if (this.user) {
      this.user.imageUrl = 'https://js.devexpress.com/Demos/WidgetsGallery/JSDemos/images/employees/01.png';
    }
  }

  ngOnDestroy() {
    this.pantallaSub?.unsubscribe();
  }

  toggleMenu = () => {
    this.menuToggle.emit();
  };
}

@NgModule({
  imports: [
    CommonModule,
    DxButtonModule,
    DxToolbarModule,
    ThemeSwitcherModule,
    LanguageSwitcherModule,
    LogoModule,
    UserPanelModule,
  ],
  declarations: [AppHeaderComponent],
  exports: [AppHeaderComponent],
})
export class AppHeaderModule { }
