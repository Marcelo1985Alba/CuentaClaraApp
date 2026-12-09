import { CommonModule } from '@angular/common';
import { Component, NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { SingleCardModule } from 'src/app/layouts';
import { Router } from '@angular/router';

@Component({
  selector: 'app-unauthenticated-content',
  template: `
    <app-single-card [title]="title" [description]="description">
      <router-outlet></router-outlet>
    </app-single-card>
  `,
  styles: [`
    :host {
      width: 100%;
      height: 100%;
    }
  `],
})
export class UnauthenticatedContentComponent {
  constructor(private router: Router) { }

  get description() {
    const path = this.ruta;
    switch (path) {
      case 'reset-password': return $localize`Ingresá el correo electrónico con el que te registraste y te enviaremos por correo un enlace para restablecer tu contraseña.`;
      default: return '';
    }
  }

  get title() {
    const path = this.ruta;
    switch (path) {
      case 'login': return $localize`Iniciar sesión`;
      case 'reset-password': return $localize`Restablecer contraseña`;
      case 'create-account': return $localize`Crear una cuenta`;
      case 'change-password': return $localize`Cambiar contraseña`;
      default: return '';
    }
  }

  /** Segmento que sigue a /auth (change-password lleva además el código de recuperación al final). */
  private get ruta(): string {
    return this.router.url.split(/[?#]/)[0].split('/')[2] ?? '';
  }
}
@NgModule({
  imports: [
    CommonModule,
    RouterModule,
    SingleCardModule,
  ],
  declarations: [UnauthenticatedContentComponent],
  exports: [UnauthenticatedContentComponent],
})
export class UnauthenticatedContentModule { }
