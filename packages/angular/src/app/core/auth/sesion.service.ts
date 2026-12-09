import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { IApiResponseData } from '../models/response/response';
import { IUserDto } from '../models/user/user-dto';
import { actualizarUsuarioGuardado, leerUsuarioGuardado } from './usuario-guardado';

/**
 * Usuario de la sesión (SPEC 06, R2). El menú y el toolbar se suscriben a `usuario$` y se actualizan
 * solos cuando el login, el logout o GET /api/Users/me cambian el usuario.
 *
 * El interceptor no inyecta este servicio (HttpClient → interceptor → SesionService → HttpClient sería un
 * ciclo): ante un 401 borra currentUser con borrarUsuarioGuardado() y navega al login, que desmonta el layout.
 */
@Injectable({ providedIn: 'root' })
export class SesionService {
  private readonly usuario = new BehaviorSubject<IUserDto | null>(leerUsuarioGuardado());

  readonly usuario$: Observable<IUserDto | null> = this.usuario.asObservable();

  private pedido: Observable<IUserDto | null> | null = null;

  constructor(private http: HttpClient) {}

  /** Lo llaman el login (usuario nuevo) y el logout (null). Permite volver a pedir /me. */
  establecer(usuario: IUserDto | null): void {
    this.pedido = null;
    this.usuario.next(usuario);
  }

  /**
   * Pide GET /api/Users/me una vez por sesión (el layout al montarse y, si hace falta, el guard por rol
   * comparten el mismo pedido).
   * - 200 con datos: actualiza currentUser donde ya estaba guardado.
   * - 401: el interceptor ya cerró la sesión; devuelve null.
   * - Status 0, 5xx o respuesta vacía: conserva el usuario guardado.
   */
  refrescar(): Observable<IUserDto | null> {
    if (!this.pedido) {
      this.usuario.next(leerUsuarioGuardado());
      this.pedido = this.http.get<IApiResponseData<IUserDto>>(`${environment.apiUrl}/api/Users/me`).pipe(
        map((respuesta) => {
          const datos = respuesta?.data;
          if (!datos?.id) {
            return leerUsuarioGuardado();
          }
          actualizarUsuarioGuardado(datos);
          this.usuario.next(datos);
          return datos;
        }),
        catchError((error: HttpErrorResponse) => {
          const guardado = error?.status === 401 ? null : leerUsuarioGuardado();
          if (guardado) {
            this.usuario.next(guardado);
          }
          return of(guardado);
        }),
        shareReplay(1),
      );
    }
    return this.pedido;
  }
}
