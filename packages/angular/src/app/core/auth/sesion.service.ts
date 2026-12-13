import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { IApiResponseData } from '../models/response/response';
import { IActualizarPerfilDto, IUserDto } from '../models/user/user-dto';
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

  private readonly delServidor = new Subject<IUserDto>();

  /**
   * El usuario recién llegado de la API: el del login y el de cada GET /api/Users/me (no el guardado en el
   * navegador). La apariencia se reconcilia con él (SPEC 12, P5).
   */
  readonly usuarioDelServidor$: Observable<IUserDto> = this.delServidor.asObservable();

  private pedido: Observable<IUserDto | null> | null = null;

  constructor(private http: HttpClient) {}

  /**
   * Lo llaman el login (usuario nuevo, `delServidor`) y el logout (null). Permite volver a pedir /me.
   */
  establecer(usuario: IUserDto | null, delServidor = false): void {
    this.pedido = null;
    this.usuario.next(usuario);
    if (usuario && delServidor) {
      this.delServidor.next(usuario);
    }
  }

  /**
   * Guarda el perfil del usuario de la sesión (PUT /api/Users/me, SPEC 11 M3) y lo establece: el avatar y el nombre
   * del toolbar se actualizan sin recargar. Lo que la respuesta no trae (roles, empresa) queda como estaba.
   */
  guardarPerfil(perfil: IActualizarPerfilDto): Observable<IUserDto> {
    return this.http.put<IApiResponseData<IUserDto>>(`${environment.apiUrl}/api/Users/me`, perfil).pipe(
      map((respuesta) => {
        const actual = this.usuario.value ?? leerUsuarioGuardado();
        const datos = respuesta?.data;
        const usuario: IUserDto = {
          ...(actual as IUserDto),
          ...(datos ?? {}),
          firstName: datos?.firstName ?? perfil.firstName,
          lastName: datos?.lastName ?? perfil.lastName,
          phoneNumber: datos?.phoneNumber ?? perfil.phoneNumber,
          imageUrl: datos ? datos.imageUrl ?? null : perfil.imageUrl,
          roles: datos?.roles ?? actual?.roles,
          clienteId: datos?.clienteId !== undefined ? datos.clienteId : actual?.clienteId,
          clienteNombre: datos?.clienteNombre ?? actual?.clienteNombre,
        };
        actualizarUsuarioGuardado(usuario);
        this.establecer(usuario);
        return usuario;
      }),
    );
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
          this.delServidor.next(datos);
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
