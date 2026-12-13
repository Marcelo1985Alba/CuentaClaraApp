import { Component, HostBinding, NgZone, OnDestroy, } from '@angular/core';
import { AppInfoService, AuthService, ScreenService } from './services';
import config from "devextreme/core/config";
import { licenseKey } from '../devextreme-license';
import { AnalyticsService } from './core/analytics/analytics.service';
import { prefersReducedMotion } from './core/motion/reduced-motion';
import { configurarPopups } from './core/motion/popups';
import { configurarCombos } from './core/combos/combos';
import { configurarValidacion } from './core/avisos/validacion';
import { ActualizacionesService } from './core/pwa/actualizaciones.service';
import { AparienciaService } from './core/apariencia/apariencia.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
})
export class AppComponent implements OnDestroy {
  @HostBinding('class') get getClass() {
    return Object.keys(this.screen.sizes).filter((cl) => this.screen.sizes[cl]).join(' ');
  }

  // Con prefers-reduced-motion se apagan las animaciones de Angular (stagger) en toda la app (SPEC 02).
  @HostBinding('@.disabled') animationsDisabled = prefersReducedMotion();

  constructor(private authService: AuthService,
              private screen: ScreenService,
              public appInfo: AppInfoService,
              analytics: AnalyticsService,
              actualizaciones: ActualizacionesService,
              // Desde el arranque (SPEC 12): aplica la apariencia guardada y sigue al sistema.
              apariencia: AparienciaService,
              zone: NgZone) {
    config({ licenseKey });
    // Animación común de los popups y de los diálogos de confirm() (SPEC 07, C7).
    configurarPopups();
    // Combos y validación de la zona interna (SPEC 13, C2–C5 y M4). La validación observa el DOM: fuera de Angular, para
    // que cada cambio no dispare la detección de cambios.
    configurarCombos();
    zone.runOutsideAngular(() => configurarValidacion());
    // GA4 espera al consentimiento del cartel de cookies (SPEC 02, P4).
    analytics.init();
    // Versiones nuevas de la app (SPEC 11, P5): desde el arranque, así no se pierde una que llegue en el login.
    actualizaciones.iniciar();

  }

  isAuthenticated() {
    return this.authService.loggedIn;
  }

  ngOnDestroy(): void {
    this.screen.breakpointSubscription.unsubscribe();
  }
}
