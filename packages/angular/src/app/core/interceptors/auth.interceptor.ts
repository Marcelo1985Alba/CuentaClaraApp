import { Injectable } from '@angular/core';
import { HttpRequest, HttpHandler, HttpEvent, HttpInterceptor, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { environment } from 'src/environments/environment';
import { AnalyticsService } from '../analytics/analytics.service';
import { normalizeApiEndpoint } from '../analytics/normalize';
import { borrarUsuarioGuardado } from '../auth/usuario-guardado';
import { avisar } from '../avisos/avisos';
import {
  ENCABEZADO_CLIENTE,
  ERROR_CLIENTE_INEXISTENTE,
  ERROR_CLIENTE_SUSPENDIDO,
  ERROR_SIN_CLIENTE,
  MotivoSesionCortada,
  leerClienteElegido,
} from '../clientes/cliente';
import { ClienteSeleccionadoService } from '../clientes/cliente-seleccionado.service';

/** Encabezado que el service worker de Angular reconoce para no interceptar un pedido (SPEC 11, P2). */
export const ENCABEZADO_SW_BYPASS = 'ngsw-bypass';

/** Códigos de `errors` de la respuesta (ApiResult), si el cuerpo es JSON. */
function codigosDeError(error: HttpErrorResponse): string[] {
  const cuerpo = error.error as { errors?: unknown } | null;
  return Array.isArray(cuerpo?.errors) ? cuerpo.errors.filter((e): e is string => typeof e === 'string') : [];
}

/**
 * Interceptor de la API:
 * - agrega `withCredentials` (la cookie HttpOnly `AuthToken`) a todo salvo la API demo de DevExpress;
 * - con un cliente elegido por el administrador (`localStorage['cc-admin-cliente']`, SPEC 09 F2), agrega
 *   `X-Cliente-Id` a los pedidos a la API. Lo lee directo del almacenamiento: inyectar la sesión sería un ciclo con
 *   HttpClient. `ClienteSeleccionadoService` no depende de HttpClient, así que se puede inyectar;
 * - 401: borra el usuario guardado y vuelve al login;
 * - 403 con `sin-cliente` o `cliente-suspendido` (SPEC 09, F5): lo mismo que un 401, con el motivo en la URL del login
 *   (salvo en el propio login, que muestra el mensaje de la API);
 * - 404 con `cliente-inexistente`: vuelve a "Todos los clientes" y avisa;
 * - con el service worker (solo `environment.production`), agrega `ngsw-bypass` a los pedidos a la API (SPEC 11, P2).
 */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(
    private router: Router,
    private analytics: AnalyticsService,
    private clienteSeleccionado: ClienteSeleccionadoService,
  ) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const excludedBaseUrl = 'https://js.devexpress.com/Demos/RwaService/api';

    if (request.url.startsWith(excludedBaseUrl)) {
      // No modificar esta petición, dejarla pasar tal cual
      return next.handle(request);
    }
    // Obtener token del localStorage
    const token = localStorage.getItem('token');

    // Clonar la petición para añadir withCredentials y/o el token
    request = request.clone({
      withCredentials: true, // Esto permite enviar cookies en peticiones cross-origin
    });

    // Si también hay token en localStorage, añadirlo al header
    if (token) {
      request = request.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        },
        withCredentials: true
      });
    }

    // Cliente elegido por el administrador (SPEC 09, F2). La API lo ignora para el resto de los usuarios.
    const deLaApi = this.esDeLaApi(request.url);
    const cliente = deLaApi ? leerClienteElegido() : null;
    if (cliente) {
      request = request.clone({ setHeaders: { [ENCABEZADO_CLIENTE]: cliente.id } });
    }

    // La API no pasa por el service worker (SPEC 11, P2): solo existe en el build de producción, y con este encabezado
    // deja pasar el pedido sin tocarlo (no se cachea nada de /api).
    if (deLaApi && environment.production) {
      request = request.clone({ setHeaders: { [ENCABEZADO_SW_BYPASS]: 'true' } });
    }

    // Continuar con la solicitud y manejar errores
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {
        // Analítica (SPEC 02, P5): ruta normalizada (ids → :id, sin query), método y status. Nunca el cuerpo.
        this.analytics.track('api_error', {
          endpoint: normalizeApiEndpoint(request.url, environment.apiUrl),
          method: request.method,
          status: error.status,
        });
        // Si el error es 401 (no autorizado), redirigir al login
        if (error.status === 401) {
          // Sesión inválida o expirada: limpiar el estado local para que AuthGuardService no la considere activa
          localStorage.removeItem('token');
          borrarUsuarioGuardado();
          this.router.navigate(['/auth/login']);
        } else if (error.status === 403) {
          this.alCortarseLaSesion(request, error);
        } else if (error.status === 404 && codigosDeError(error).includes(ERROR_CLIENTE_INEXISTENTE)) {
          if (this.clienteSeleccionado.elegir(null)) {
            avisar($localize`El cliente elegido ya no existe.`, 'aviso');
          }
        }
        return throwError(() => error);
      })
    );
  }

  /** Pedido a la API propia (en producción `apiUrl` es '' y las URLs empiezan con /api/). */
  private esDeLaApi(url: string): boolean {
    return url.startsWith(`${environment.apiUrl}/api/`);
  }

  /**
   * 403 por el cliente (SPEC 09, F5): la empresa se suspendió o el usuario se quedó sin empresa. Se cierra la sesión
   * local y el login muestra el motivo. El 403 del propio login lo muestra el formulario (ya está en el login).
   */
  private alCortarseLaSesion(request: HttpRequest<unknown>, error: HttpErrorResponse): void {
    if (/\/api\/Users\/login$/i.test(request.url.split('?')[0])) {
      return;
    }
    const codigos = codigosDeError(error);
    const motivo: MotivoSesionCortada | null = codigos.includes(ERROR_CLIENTE_SUSPENDIDO)
      ? ERROR_CLIENTE_SUSPENDIDO
      : codigos.includes(ERROR_SIN_CLIENTE) ? ERROR_SIN_CLIENTE : null;
    if (!motivo) {
      return;
    }
    localStorage.removeItem('token');
    borrarUsuarioGuardado();
    this.router.navigate(['/auth/login'], { queryParams: { motivo } });
  }
}
