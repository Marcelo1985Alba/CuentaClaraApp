import { Component, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { ConsentService, CONSENT_MAX_AGE_DAYS } from 'src/app/core/consent/consent.service';
import { LanguageSwitcherModule } from 'src/app/components/utils/language-switcher/language-switcher.component';
import { ThemeSwitcherModule } from 'src/app/components/library/theme-switcher/theme-switcher.component';
import { LogoModule } from 'src/app/components/utils/logo/logo.component';

/**
 * Política de cookies (SPEC 02, P3). Ruta pública #/cookies, igual en los tres idiomas.
 * Los datos legales quedan como marcadores visibles hasta completarlos con un asesor legal.
 */
@Component({
  selector: 'app-cookie-policy',
  templateUrl: './cookie-policy.component.html',
  styleUrls: ['./cookie-policy.component.scss'],
})
export class CookiePolicyComponent {
  // Marcadores: van como interpolaciones para que las traducciones no los modifiquen.
  readonly companyName = '[RAZÓN SOCIAL]';

  readonly taxId = '[CUIT]';

  readonly contactEmail = '[EMAIL DE CONTACTO]';

  readonly consentMonths = Math.round(CONSENT_MAX_AGE_DAYS / 30.4);

  readonly lastUpdated = new Date(2026, 11, 8);

  constructor(public consent: ConsentService) {}

  openPreferences(): void {
    this.consent.openPreferences();
  }
}

@NgModule({
  imports: [CommonModule, RouterModule, DxButtonModule, LanguageSwitcherModule, LogoModule, ThemeSwitcherModule],
  declarations: [CookiePolicyComponent],
  exports: [CookiePolicyComponent],
})
export class CookiePolicyModule { }
