import { Observable, map } from 'rxjs';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  ICreateUserDto, IConsultaUsuarios, IUpdateUserDto, IUserDto,
} from 'src/app/core/models/user/user-dto';
import { IApiResponse, IApiResponseData } from 'src/app/core/models/response/response';
import { IPagina } from 'src/app/core/models/pagina';
import { paginaUsuarios } from 'src/app/core/models/user/usuarios';
import { environment } from 'src/environments/environment';

/** Cuántos usuarios pide como máximo una página (SPEC 07, B1: `take` de 1 a 200). */
export const TAKE_MAXIMO_USUARIOS = 200;

/**
 * Usuarios (SPEC 07, B5–B7). Todo exige Admin en la API. Las peticiones van por HttpClient: el AuthInterceptor
 * agrega `withCredentials` y resuelve el 401.
 */
@Injectable({
  providedIn: 'root'
})
export class UsersService {
  private readonly apiUrl = `${environment.apiUrl}/api/Users`;

  constructor(private http: HttpClient) { }

  /** Una página de usuarios con el total filtrado. `take` se limita a 200. */
  listar(consulta: IConsultaUsuarios): Observable<IPagina<IUserDto>> {
    let params = new HttpParams()
      .set('skip', String(Math.max(0, Math.floor(consulta.skip))))
      .set('take', String(Math.min(TAKE_MAXIMO_USUARIOS, Math.max(1, Math.floor(consulta.take)))));
    if (consulta.orden) {
      params = params.set('orden', consulta.orden);
    }
    const busqueda = consulta.busqueda?.trim();
    if (busqueda) {
      params = params.set('busqueda', busqueda);
    }
    if (consulta.rol) {
      params = params.set('rol', consulta.rol);
    }
    if (consulta.cliente) {
      params = params.set('cliente', consulta.cliente);
    }
    return this.http
      .get<IApiResponseData<IPagina<IUserDto> | IUserDto[]>>(this.apiUrl, { params })
      .pipe(map((respuesta) => paginaUsuarios(respuesta?.data)));
  }

  obtener(id: string): Observable<IApiResponseData<IUserDto>> {
    return this.http.get<IApiResponseData<IUserDto>>(`${this.apiUrl}/${encodeURIComponent(id)}`);
  }

  /** 200 con el usuario; 400 con `errors` (en español); 409 si el nombre de usuario o el email ya existen. */
  crear(usuario: ICreateUserDto): Observable<IApiResponseData<IUserDto>> {
    return this.http.post<IApiResponseData<IUserDto>>(`${this.apiUrl}/register`, usuario);
  }

  /** 200 con el usuario; 409 si el usuario de la sesión se quita Admin o si no queda ningún Admin. */
  actualizar(id: string, usuario: IUpdateUserDto): Observable<IApiResponseData<IUserDto>> {
    return this.http.put<IApiResponseData<IUserDto>>(`${this.apiUrl}/${encodeURIComponent(id)}`, usuario);
  }

  /** 204; 409 sobre el usuario de la sesión o si no queda ningún Admin; 404 si no existe. */
  borrar(id: string): Observable<IApiResponse | null> {
    return this.http.delete<IApiResponse | null>(`${this.apiUrl}/${encodeURIComponent(id)}`);
  }
}
