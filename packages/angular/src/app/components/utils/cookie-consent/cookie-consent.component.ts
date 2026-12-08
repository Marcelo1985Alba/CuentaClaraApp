import { Component, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { ConsentService } from 'src/app/core/consent/consent.service';

/**
 * Cartel de cookies (SPEC 02, P2): "Aceptar" y "Rechazar" con el mismo peso visual.
 * Hasta que el usuario acepta, la analítica no se carga.
 */
@Component({
  selector: 'cookie-consent',
  templateUrl: './cookie-consent.component.html',
  styleUrls: ['./cookie-consent.component.scss'],
})
export class CookieConsentComponent {
  constructor(public consent: ConsentService) {}

  accept(): void {
    this.consent.accept();
  }

  reject(): void {
    this.consent.reject();
  }

  close(): void {
    this.consent.closePreferences();
  }
}

@NgModule({
  imports: [CommonModule, RouterModule, DxButtonModule],
  declarations: [CookieConsentComponent],
  exports: [CookieConsentComponent],
})
export class CookieConsentModule { }
