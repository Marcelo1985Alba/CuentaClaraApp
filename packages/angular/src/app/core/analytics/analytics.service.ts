import { Injectable, NgZone } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { ConsentDecision, ConsentService } from '../consent/consent.service';
import { AnalyticsEventName, AnalyticsEvents } from './analytics-events';
import { routeTemplate } from './normalize';

type Gtag = (...args: unknown[]) => void;

/** Regla rota de una validación de DevExtreme (solo lo que se usa). */
interface BrokenRuleLike {
  validator?: { element?: () => Element | undefined };
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

const GTAG_HOST = 'https://www.googletagmanager.com';

/** Carpeta del build sin barra final, asegurando el idioma: /es, /app/en… */
function basePath(locale: string): string {
  const path = window.location.pathname.replace(/index\.html$/, '').replace(/\/+$/, '');
  return path.endsWith(`/${locale}`) ? path : `${path}/${locale}`;
}

/** Borra _ga, _ga_* y _gid en el host y en cada dominio padre. */
function deleteGaCookies(): void {
  const names = document.cookie
    .split(';')
    .map((cookie) => cookie.split('=')[0].trim())
    .filter((name) => name === '_ga' || name.startsWith('_ga_') || name === '_gid');

  const hostParts = window.location.hostname.split('.');
  const domains = [''];
  for (let i = 0; i < hostParts.length - 1; i++) {
    domains.push(`.${hostParts.slice(i).join('.')}`);
  }
  domains.push(window.location.hostname);

  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
    }
  }
}

/**
 * Google Analytics 4 (SPEC 02, P4–P6).
 * - gtag.js NO se descarga hasta que el usuario acepta el cartel de cookies.
 * - Sin `environment.gaMeasurementId` la analítica queda desactivada aunque se acepte.
 * - Los eventos ocurridos antes del consentimiento se descartan (no se encolan).
 * - Sin user_id, sin señales de Google ni personalización de anuncios.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private active = false;

  private loaded = false;

  private initialized = false;

  constructor(private consent: ConsentService, private router: Router, private zone: NgZone) {}

  get measurementId(): string {
    return (environment as { gaMeasurementId?: string }).gaMeasurementId?.trim() ?? '';
  }

  /** Se llama una sola vez al arrancar la app (AppComponent). */
  init(): void {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    let previous: ConsentDecision | null = this.consent.decision;
    this.consent.record$.subscribe((record) => {
      const decision = record?.analytics ?? null;
      if (decision === 'granted') {
        this.activate();
      } else if (decision === 'denied' && previous === 'granted') {
        this.revoke();
      }
      previous = decision;
    });

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.trackPageView());
  }

  track<K extends AnalyticsEventName>(name: K, params?: AnalyticsEvents[K]): void {
    if (!this.active || !window.gtag) {
      return;
    }
    window.gtag('event', name, { ...(params ?? {}) });
  }

  /**
   * form_validation_error por cada campo inválido. Se envía el nombre del campo, nunca su valor:
   * sale del atributo data-field (form-textbox) o del name del input (dx-form usa el dataField).
   */
  trackValidation(form: AnalyticsEvents['form_validation_error']['form'], brokenRules: readonly unknown[] | undefined): void {
    const fields = new Set<string>();
    for (const rule of (brokenRules ?? []) as BrokenRuleLike[]) {
      const element = rule.validator?.element?.();
      const field = element?.closest('[data-field]')?.getAttribute('data-field')
        || element?.querySelector('input[name]')?.getAttribute('name')
        || 'unknown';
      fields.add(field);
    }
    fields.forEach((field) => this.track('form_validation_error', { form, field }));
  }

  private activate(): void {
    if (this.loaded || !this.measurementId) {
      return;
    }
    this.loaded = true;

    this.zone.runOutsideAngular(() => {
      window.dataLayer = window.dataLayer || [];
      // gtag tiene que empujar el objeto `arguments`, no un array (así lo espera gtag.js).
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('config', this.measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });

      const script = document.createElement('script');
      script.async = true;
      script.src = `${GTAG_HOST}/gtag/js?id=${encodeURIComponent(this.measurementId)}`;
      // Bloqueador de anuncios o sin red: la analítica queda inactiva, sin errores ni reintentos.
      script.onerror = () => {
        this.active = false;
      };
      document.head.appendChild(script);
    });

    this.active = true;
    this.trackPageView();
  }

  /** El usuario retiró el consentimiento: se borran las cookies de GA y se recarga sin gtag. */
  private revoke(): void {
    this.active = false;
    deleteGaCookies();
    if (this.loaded) {
      window.location.reload();
    }
  }

  private trackPageView(): void {
    if (!this.active || !window.gtag) {
      return;
    }
    const template = routeTemplate(this.router.routerState.snapshot.root);
    const locale = $localize.locale || 'es';
    window.gtag('event', 'page_view', {
      page_location: `${window.location.origin}${basePath(locale)}${template}`,
      page_title: template,
      app_locale: locale,
    });
  }
}
