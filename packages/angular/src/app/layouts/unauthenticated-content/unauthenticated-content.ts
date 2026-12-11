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
    return '';
  }

  get title() {
    const path = this.ruta;
    switch (path) {
      case 'login': return $localize`Iniciar sesión`;
      // Informativa (SPEC 09, K3): las claves las da y las restablece el administrador.
      case 'reset-password': return $localize`¿Olvidaste tu contraseña?`;
      default: return '';
    }
  }

  /** Segmento que sigue a /auth. */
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
