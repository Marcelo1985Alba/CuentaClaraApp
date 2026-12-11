import { CommonModule } from '@angular/common';
import { Component, NgModule, Input } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { DxButtonModule } from 'devextreme-angular/ui/button';

/**
 * "¿Olvidaste tu contraseña?" (SPEC 09, K3): informativa. No hay envío de correo: las claves las da el administrador,
 * que las restablece desde Usuarios. Antes era el formulario de la plantilla, que respondía "ok" sin hacer nada.
 */
@Component({
  selector: 'reset-password-form',
  templateUrl: './reset-password-form.component.html',
  styleUrls: ['./reset-password-form.component.scss'],
})
export class ResetPasswordFormComponent {
  @Input() signInLink = '/auth/login';

  constructor(private router: Router) { }

  volver(): void {
    this.router.navigateByUrl(this.signInLink);
  }
}

@NgModule({
  imports: [
    CommonModule,
    RouterModule,
    DxButtonModule,
  ],
  declarations: [ResetPasswordFormComponent],
  exports: [ResetPasswordFormComponent],
})
export class ResetPasswordFormModule { }
