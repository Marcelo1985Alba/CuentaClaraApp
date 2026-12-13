import { Component, NgModule, Input, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { LanguageSwitcherModule } from '../../components/utils/language-switcher/language-switcher.component';
import { LogoModule } from '../../components/utils/logo/logo.component';
import { AuthEscenaModule } from '../../components/utils/auth-escena/auth-escena.component';
import { ConsentService } from '../../core/consent/consent.service';
import { SpotlightModule } from '../../core/motion/spotlight.directive';
import { AparienciaService } from '../../core/apariencia/apariencia.service';

/**
 * Marco de las 4 rutas /auth/* (SPEC 05): pantalla dividida en escritorio, franja de marca en tablet
 * y solo el formulario en celular. Los estilos están en theme/styles/_auth.scss (globales, por el budget).
 */
@Component({
  selector: 'app-single-card',
  templateUrl: './single-card.component.html',
  styleUrls: ['./single-card.component.scss'],
})
export class SingleCardComponent implements OnDestroy {
  @Input()
  title!: string;

  @Input()
  description!: string;

  /** El panel del formulario sigue el tema resuelto (SPEC 12); el de marca es siempre azul marino. */
  oscuro = false;

  private temaSub: Subscription;

  constructor(private consent: ConsentService, apariencia: AparienciaService) {
    this.temaSub = apariencia.oscuro$.subscribe((oscuro) => {
      this.oscuro = oscuro;
    });
  }

  openCookiePreferences(): void {
    this.consent.openPreferences();
  }

  ngOnDestroy(): void {
    this.temaSub.unsubscribe();
  }
}

@NgModule({
  imports: [CommonModule, RouterModule, LanguageSwitcherModule, LogoModule, AuthEscenaModule, SpotlightModule],
  exports: [SingleCardComponent],
  declarations: [SingleCardComponent],
})
export class SingleCardModule {

}
