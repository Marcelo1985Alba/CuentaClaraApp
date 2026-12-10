import { Component, HostBinding, OnDestroy, } from '@angular/core';
import { AppInfoService, AuthService, ScreenService, ThemeService } from './services';
import config from "devextreme/core/config";
import { licenseKey } from '../devextreme-license';
import { AnalyticsService } from './core/analytics/analytics.service';
import { prefersReducedMotion } from './core/motion/reduced-motion';
import { configurarPopups } from './core/motion/popups';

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
              private themeService: ThemeService,
              private screen: ScreenService,
              public appInfo: AppInfoService,
              analytics: AnalyticsService) {
    config({ licenseKey });
    // Animación común de los popups y de los diálogos de confirm() (SPEC 07, C7).
    configurarPopups();
    themeService.setAppTheme();
    // GA4 espera al consentimiento del cartel de cookies (SPEC 02, P4).
    analytics.init();

  }

  isAuthenticated() {
    return this.authService.loggedIn;
  }

  ngOnDestroy(): void {
    this.screen.breakpointSubscription.unsubscribe();
  }
}
