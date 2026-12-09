import {
  Component, Input, NgModule, OnChanges, SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IUserDto } from 'src/app/core/models/user/user-dto';

/**
 * Avatar. Con `usuario` (SPEC 06, T4) muestra su foto (imageUrl) y, si no tiene o no carga, las iniciales de
 * nombre y apellido en un círculo esmeralda. Con `dataLetters` muestra esas letras (uso de la plantilla).
 */
@Component({
  selector: 'user-avatar',
  templateUrl: './user-avatar.component.html',
  styleUrls: ['./user-avatar.component.scss'],
})
export class UserAvatarComponent implements OnChanges {
  @Input() dataLetters: string | null;

  @Input() usuario: IUserDto | null | undefined;

  /** Diámetro en px cuando se usa con `usuario`. */
  @Input() tamano = 32;

  fotoFallo = false;

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['usuario']) {
      this.fotoFallo = false;
    }
  }

  get foto(): string | null {
    const url = this.usuario?.imageUrl?.trim();
    return url && !this.fotoFallo ? url : null;
  }

  get iniciales(): string {
    const nombre = this.usuario?.firstName?.trim() ?? '';
    const apellido = this.usuario?.lastName?.trim() ?? '';
    const letras = `${nombre.charAt(0)}${apellido.charAt(0)}`;
    return (letras || this.usuario?.userName?.charAt(0) || '?').toUpperCase();
  }
}

@NgModule({
  imports: [CommonModule],
  declarations: [UserAvatarComponent],
  exports: [UserAvatarComponent],
})
export class UserAvatarModule { }
