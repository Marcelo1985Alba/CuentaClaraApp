import { Observable, tap } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot } from '@angular/router';
import { IApiResponseData } from '../core/models/response/response';
import { IUserDto } from '../core/models/user/user-dto';
import { environment } from 'src/environments/environment';
import { borrarUsuarioGuardado, guardarUsuario, leerUsuarioGuardado } from '../core/auth/usuario-guardado';
import { SesionService } from '../core/auth/sesion.service';
import { ClienteSeleccionadoService } from '../core/clientes/cliente-seleccionado.service';
import { CLAVE_PUSH, PushService } from '../core/notificaciones/push.service';

export interface IResponse {
  isOk: boolean;
  data?: IUserDto;
  message?: string;
}

const defaultPath = '/';

@Injectable()
export class AuthService {
  private _user: IUserDto | null = null;

  get loggedIn(): boolean {
    this._user = leerUsuarioGuardado();
    return !!this._user;
  }

  private _lastAuthenticatedPath: string = defaultPath;

  get lastAuthenticatedPath(): string {
    return this._lastAuthenticatedPath;
  }
  set lastAuthenticatedPath(value: string) {
    this._lastAuthenticatedPath = value;
  }

  constructor(
    private http: HttpClient,
    private router: Router,
    private sesion: SesionService,
    private clienteSeleccionado: ClienteSeleccionadoService,
    private push: PushService,
  ) { }

  // async logIn(username: string, password: string) {
  //   try {
  //     // Send request
  //     this.router.navigate([this._lastAuthenticatedPath]);

  //     return {
  //       isOk: true,
  //       data: this._user,
  //     };
  //   } catch {
  //     return {
  //       isOk: false,
  //       message: 'Authentication failed',
  //     };
  //   }
  // }

  // rememberMe (SPEC 05, F6): la API decide si la cookie AuthToken es persistente o de sesión, y el
  // usuario se guarda en localStorage o en sessionStorage según lo mismo.
  // La respuesta trae los roles y la imagen del usuario (SPEC 06, B1); sin imagen, el toolbar muestra las iniciales.
  logIn(username: string, password: string, rememberMe = false) : Observable<IApiResponseData<IUserDto>> {
      const user = { username, password, rememberMe };
      return this.http.post<IApiResponseData<IUserDto>>(`${environment.apiUrl}/api/Users/login`, user)
      .pipe(
        tap(response=> {
          if (response && response.data) {
            this._user = response.data;
            guardarUsuario(response.data, rememberMe);
            this.sesion.establecer(response.data, true);
          }
        })
      );

  }


  /** Usuario de la sesión según la API (SPEC 06, B2): datos de la base y roles del token. */
  getUser() : Observable<IApiResponseData<IUserDto>> {
    return this.http.get<IApiResponseData<IUserDto>>(`${environment.apiUrl}/api/Users/me`);
  }

  async logOut() {
    this.router.navigate(['/auth/login']);

    // Push (SPEC 11, M4): antes del logout (todavía hay sesión) se da de baja la suscripción de este dispositivo, con
    // 2 s como máximo y sin frenar el logout si falla. En una PC compartida, quien entra después no recibe los avisos.
    await this.push.bajaAlSalir();

    try {
    // 1. Llamar al endpoint de logout del servidor (si existe)
      await this.http.post(`${environment.apiUrl}/api/Users/logout`, {}).toPromise();
    } catch (error) {
      console.log('Error en logout del servidor:', error);
    }

    // La cookie AuthToken es HttpOnly: solo la puede borrar el servidor (POST /api/Users/logout)
    this.clearSessionData();
  }

private clearSessionData() {
  // Solo los datos de sesión: el consentimiento de cookies (cc-consent), el idioma (cc-lang),
  // la apariencia (cc-apariencia, SPEC 12 P4) y el estado del menú lateral (cc-sidebar) sobreviven al logout (SPEC 02, P7; SPEC 06, L3).
  // El cliente elegido por el administrador (cc-admin-cliente) no sobrevive (SPEC 09, F2).
  borrarUsuarioGuardado();
  this.sesion.establecer(null);
  this.clienteSeleccionado.elegir(null);
  localStorage.removeItem('token');
  // El push de este dispositivo (SPEC 11, M4) no sobrevive al logout.
  localStorage.removeItem(CLAVE_PUSH);

  // Limpiar sessionStorage
  sessionStorage.clear();

  // Limpiar variables del servicio
  // this.currentUser = null;
  // this.isAuthenticated = false;
  // Agrega otras variables que uses para el estado de autenticación
}
}

@Injectable()
export class AuthGuardService implements CanActivate {
  constructor(private router: Router, private authService: AuthService) { }

    canActivate(route: ActivatedRouteSnapshot): boolean {
      const isLoggedIn = this.authService.loggedIn;
      // Las rutas create-account y change-password/:recoveryCode se quitaron (SPEC 09, K3): caen en el comodín.
      const isAuthForm = [
        'login',
        'reset-password',
      ].includes(route.routeConfig?.path || defaultPath);

      if (!isLoggedIn && !isAuthForm) {
        this.router.navigate(['/auth/login']);
      }

      if (isLoggedIn) {
        this.authService.lastAuthenticatedPath = route.routeConfig?.path || defaultPath;
      }

      return isLoggedIn || isAuthForm;
    }
}
