import { Component, NgModule, Input, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';

import { DxListModule } from 'devextreme-angular/ui/list';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { esAdmin, nombreRol } from 'src/app/core/auth/roles';
import { UserAvatarModule } from '../user-avatar/user-avatar.component';

@Component({
  selector: 'user-menu-section',
  templateUrl: 'user-menu-section.component.html',
  styleUrls: ['./user-menu-section.component.scss'],
})

export class UserMenuSectionComponent {
  @Input()
  menuItems: any;

  @Input()
  showAvatar!: boolean;

  @Input()
  user!: IUserDto | null;

  @ViewChild('userInfoList', { read: ElementRef }) userInfoList: ElementRef<HTMLElement>;

  constructor() {}

  get nombre(): string {
    const completo = `${this.user?.firstName ?? ''} ${this.user?.lastName ?? ''}`.trim();
    return completo || this.user?.userName || '';
  }

  /** Rol visible (SPEC 06, T4): "Administrador" o "Cliente". */
  get rol(): string {
    return nombreRol(this.user);
  }

  get admin(): boolean {
    return esAdmin(this.user);
  }

  /** Nombre de la empresa del usuario cliente (SPEC 09, F4); vacío para un administrador. */
  get empresa(): string {
    return this.admin ? '' : (this.user?.clienteNombre ?? '');
  }

}

@NgModule({
  imports: [
    DxListModule,
    CommonModule,
    UserAvatarModule,
  ],
  declarations: [UserMenuSectionComponent],
  exports: [UserMenuSectionComponent],
})
export class UserMenuSectionModule { }
