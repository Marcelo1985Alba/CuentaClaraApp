import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject, Observable, distinctUntilChanged } from 'rxjs';
import { AnalyticsService } from '../analytics/analytics.service';
import { avisar } from '../avisos/avisos';

/** El evento que Chrome y Edge disparan cuando la app se puede instalar (no está en los tipos de TypeScript). */
interface EventoInstalacion extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

/** Resultado de `instalar()`: `no-disponible` si el navegador no ofreció instalar (o ya se usó el aviso). */
export type ResultadoInstalacion = 'aceptada' | 'rechazada' | 'no-disponible';

const instalableSujeto = new BehaviorSubject<boolean>(false);

let aviso: EventoInstalacion | null = null;

let escuchando = false;

/**
 * El navegador ofrece instalar la app (SPEC 11, P6). Emite fuera de la zona de Angular (los eventos se escuchan antes
 * del bootstrap): los componentes usan `InstalacionService.instalable$`, que vuelve a entrar a la zona.
 */
export const instalable$: Observable<boolean> = instalableSujeto.pipe(distinctUntilChanged());

/**
 * Escucha la instalación (SPEC 11, P6). La llama `main.ts` antes del bootstrap: `beforeinstallprompt` puede llegar
 * apenas carga la página, antes de que Angular esté listo.
 * - Guarda `beforeinstallprompt` (con `preventDefault()`, así el navegador no muestra su propio cartel) para que
 *   "Instalar app" lo use después.
 * - Con `appinstalled`, la app ya no es instalable.
 */
export function escucharInstalacion(): void {
  if (escuchando || typeof window === 'undefined') {
    return;
  }
  escuchando = true;
  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    aviso = evento as EventoInstalacion;
    instalableSujeto.next(true);
  });
  window.addEventListener('appinstalled', () => {
    aviso = null;
    instalableSujeto.next(false);
  });
}

/** La app se está usando instalada: `display-mode: standalone` o, en Safari de iPhone y iPad, `navigator.standalone`. */
export function instalada(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const standalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return standalone || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone o iPad (también el iPad que se presenta como Mac, con pantalla táctil). */
export function esIos(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (/macintosh/i.test(navigator.userAgent) && (navigator.maxTouchPoints ?? 0) > 1);
}

/** Safari de iPhone o iPad (no Chrome, Firefox ni Edge de iOS, que no ofrecen "Agregar a inicio" igual). */
export function esSafariIos(): boolean {
  return esIos() && !/crios|fxios|edgios/i.test(navigator.userAgent);
}

/**
 * Muestra el aviso de instalación del navegador con el evento guardado. El evento sirve una sola vez: después, la app
 * deja de ser instalable hasta que el navegador vuelva a dispararlo.
 */
export async function instalar(): Promise<ResultadoInstalacion> {
  const evento = aviso;
  if (!evento) {
    return 'no-disponible';
  }
  aviso = null;
  instalableSujeto.next(false);
  try {
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    return outcome === 'accepted' ? 'aceptada' : 'rechazada';
  } catch {
    return 'rechazada';
  }
}

/**
 * Instalación para los componentes (SPEC 11, P6): `instalable$` dentro de la zona de Angular, e `instalar()` con el
 * aviso de éxito y el evento `pwa_instalar`. Lo usan el menú de usuario y la tarjeta App de Mi cuenta.
 */
@Injectable({ providedIn: 'root' })
export class InstalacionService {
  readonly instalable$: Observable<boolean>;

  constructor(private zone: NgZone, private analytics: AnalyticsService) {
    this.instalable$ = new Observable<boolean>((suscriptor) => {
      const suscripcion = instalable$.subscribe((valor) => this.zone.run(() => suscriptor.next(valor)));
      return () => suscripcion.unsubscribe();
    });
  }

  get instalada(): boolean {
    return instalada();
  }

  async instalar(): Promise<ResultadoInstalacion> {
    const resultado = await instalar();
    if (resultado === 'no-disponible') {
      return resultado;
    }
    this.zone.run(() => {
      this.analytics.track('pwa_instalar', { resultado });
      if (resultado === 'aceptada') {
        avisar($localize`CuentaClara quedó instalada.`, 'exito');
      }
    });
    return resultado;
  }
}
