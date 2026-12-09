import { map, Observable, tap } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot } from '@angular/router';
import { IApiResponseData } from '../core/models/response/response';
import { IUserDto } from '../core/models/user/user-dto';
import { environment } from 'src/environments/environment';
import { borrarUsuarioGuardado, guardarUsuario, leerUsuarioGuardado } from '../core/auth/usuario-guardado';

export interface IUser {
  email: string;
  name?: string;
  avatarUrl?: string;
}

export interface IResponse {
  isOk: boolean;
  data?: IUser;
  message?: string;
}

const defaultPath = '/';
export const defaultUser: IUser = {
  email: 'jheart@dx-email.com',
  name: 'John Heart',
  avatarUrl: 'https://js.devexpress.com/Demos/WidgetsGallery/JSDemos/images/employees/01.png',
};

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

  constructor(private http: HttpClient, private router: Router) { }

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
  logIn(username: string, password: string, rememberMe = false) : Observable<IApiResponseData<IUserDto>> {
      const user = { username, password, rememberMe };
      return this.http.post<IApiResponseData<IUserDto>>(`${environment.apiUrl}/api/Users/login`, user)
      .pipe(
        tap(response=> {
          if (response && response.data) {
            this._user = response.data;
            if(!this._user.imageUrl){
              this._user.imageUrl = 'https://js.devexpress.com/Demos/WidgetsGallery/JSDemos/images/employees/01.png'
            }
            guardarUsuario(response.data, rememberMe);
          }
        })
      );

  }


  getUser() : Observable<any> {
    // Send request
    return this.http.get<any>(`${environment.apiUrl}/api/Users/UserLoggedIn`);
    // return this.http.get<any>(`${environment.apiUrl}/api/Users/debug-auth`);
  }

  async createAccount(email: string, password: string) {
    try {
      // Send request

      this.router.navigate(['/auth/create-account']);
      return {
        isOk: true,
      };
    } catch {
      return {
        isOk: false,
        message: $localize`No se pudo crear la cuenta`,
      };
    }
  }

  async changePassword(email: string, recoveryCode: string) {
    try {
      // Send request

      return {
        isOk: true,
      };
    } catch {
      return {
        isOk: false,
        message: $localize`No se pudo cambiar la contraseña`,
      };
    }
  }

  async resetPassword(email: string) {
    try {
      // Send request

      return {
        isOk: true,
      };
    } catch {
      return {
        isOk: false,
        message: $localize`No se pudo restablecer la contraseña`,
      };
    }
  }

  async logOut() {
    this.router.navigate(['/auth/login']);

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
  // Solo los datos de sesión: el consentimiento de cookies (cc-consent), el idioma (cc-lang)
  // y el tema (app-theme) sobreviven al logout (SPEC 02, P7).
  borrarUsuarioGuardado();
  localStorage.removeItem('token');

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
      const isAuthForm = [
        'login',
        'reset-password',
        'create-account',
        'change-password/:recoveryCode',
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
