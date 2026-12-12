import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';

import { ServiceWorkerModule } from '@angular/service-worker';
import { DxHttpModule } from 'devextreme-angular/http';

import { AppComponent } from './app.component';
import { SideNavOuterToolbarModule, SingleCardModule } from './layouts';
import {
  AppFooterModule,
  ResetPasswordFormModule,
  LoginFormModule,
} from './components';

import { AuthService, ScreenService, AppInfoService } from './services';
import { UnauthenticatedContentModule } from './layouts/unauthenticated-content/unauthenticated-content';
import { AppRoutingModule } from './app-routing.module';
import { ThemeService } from './services';
import { HTTP_INTERCEPTORS, HttpClientModule } from '@angular/common/http';
import { AuthInterceptor } from './core/interceptors/auth.interceptor';
import { CookieConsentModule } from './components/utils/cookie-consent/cookie-consent.component';
import { CookiePolicyModule } from './pages/cookie-policy/cookie-policy.component';
import { LiquidacionesImportarModule } from './pages/liquidaciones-importar/liquidaciones-importar.component';
import { LiquidacionesHistorialModule } from './pages/liquidaciones-historial/liquidaciones-historial.component';
import { PlanCuentasModule } from './pages/plan-cuentas/plan-cuentas.component';
import { environment } from '../environments/environment';

@NgModule({
  declarations: [
    AppComponent,
  ],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    // Antes llegaba con los módulos demo (SPEC 06, N3): va en la raíz para que rija el AuthInterceptor.
    HttpClientModule,
    DxHttpModule,
    CookieConsentModule,
    CookiePolicyModule,
    SideNavOuterToolbarModule,
    SingleCardModule,
    AppFooterModule,
    ResetPasswordFormModule,
    LoginFormModule,
    UnauthenticatedContentModule,

    // Las páginas demo de la plantilla ya no se importan: sus rutas se cerraron (SPEC 06, N3).
    LiquidacionesImportarModule,
    LiquidacionesHistorialModule,
    PlanCuentasModule,

    AppRoutingModule,

    // Service worker de Angular (SPEC 11, P1): solo en el build de producción (los 3 idiomas de npm run build). ng serve
    // y la configuración e2e no registran ninguno. Se registra con la app estable (el sondeo de la campana corre fuera
    // de la zona) o, como mucho, a los 30 s.
    ServiceWorkerModule.register('ngsw-worker.js', {
      enabled: environment.production,
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
  providers: [AuthService, ScreenService, AppInfoService, ThemeService, {
    provide: HTTP_INTERCEPTORS,
    useClass: AuthInterceptor,
    multi: true
  }],
  bootstrap: [AppComponent],
})
export class AppModule { }
