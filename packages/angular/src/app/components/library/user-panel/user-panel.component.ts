import { Component, NgModule, Input, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

import { DxDropDownButtonComponent, DxDropDownButtonModule } from 'devextreme-angular/ui/drop-down-button';
import { UserMenuSectionModule, UserMenuSectionComponent } from '../user-menu-section/user-menu-section.component';
import { UserAvatarModule } from '../user-avatar/user-avatar.component';
import { IUserDto } from 'src/app/core/models/user/user-dto';
@Component({
  selector: 'user-panel',
  templateUrl: 'user-panel.component.html',
  styleUrls: ['./user-panel.component.scss'],
})

export class UserPanelComponent {
  @Input()
  menuItems: any;

  @Input()
  menuMode!: string;

  @Input()
  user!: IUserDto | null;

  @ViewChild(UserMenuSectionComponent) userMenuSection: UserMenuSectionComponent;

  @ViewChild(DxDropDownButtonComponent) botonMenu?: DxDropDownButtonComponent;

  /** Nombre accesible del botón (SPEC 06, T4): el botón solo muestra el avatar. */
  readonly etiquetaMenu = $localize`Menú de usuario`;

  constructor() {}

  /** Cierra el menú (después de elegir un ítem: "Mi cuenta" navega y el toolbar sigue en pantalla). */
  cerrar(): void {
    this.botonMenu?.instance.close();
  }

  handleDropDownButtonContentReady({ component, element }) {
    // DevExtreme le pone aria-label="dropdownbutton" al botón, que pisa el texto para lectores de pantalla.
    (element as HTMLElement).querySelector('.dx-button')?.setAttribute('aria-label', this.etiquetaMenu);
    component.registerKeyHandler('downArrow', () => {
      this.userMenuSection.userInfoList.nativeElement.focus();
    });
  }
}

@NgModule({
  imports: [
    DxDropDownButtonModule,
    UserMenuSectionModule,
    UserAvatarModule,
    CommonModule,
  ],
  declarations: [UserPanelComponent],
  exports: [UserPanelComponent],
})
export class UserPanelModule { }
