import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { IApiResponse, IApiResponseData } from 'src/app/core/models/response/response';
import { IRoleDTO } from 'src/app/core/models/role/role-dto';
import { IRolResumen } from 'src/app/core/models/user/user-dto';
import { rolResumen } from 'src/app/core/models/user/usuarios';
import { environment } from 'src/environments/environment';

/**
 * Roles (SPEC 07, B8 y B9). Todo exige Admin en la API. `Admin` y `Cliente` son roles del sistema: no se borran ni
 * se renombran (409).
 */
@Injectable({
  providedIn: 'root'
})
export class RolesService {
  private readonly apiUrl = `${environment.apiUrl}/api/Roles`;

  constructor(private http: HttpClient) { }

  /** Los roles con su cantidad de usuarios, hasta 5 usuarios y `delSistema`. */
  listar(): Observable<IRolResumen[]> {
    return this.http.get<IApiResponseData<IRolResumen[]>>(this.apiUrl).pipe(
      map((respuesta) => (Array.isArray(respuesta?.data) ? respuesta.data : [])
        .filter((rol) => rol?.id && rol?.name)
        .map(rolResumen)),
    );
  }

  /** 201 con el rol; 409 "Ya existe un rol con ese nombre.". */
  crear(rol: IRoleDTO): Observable<IApiResponseData<IRoleDTO>> {
    return this.http.post<IApiResponseData<IRoleDTO>>(this.apiUrl, rol);
  }

  /** 200 con el rol; 409 al renombrar `Admin` o `Cliente`, o con un nombre repetido; 404 si no existe. */
  actualizar(id: string, rol: IRoleDTO): Observable<IApiResponseData<IRoleDTO>> {
    return this.http.put<IApiResponseData<IRoleDTO>>(`${this.apiUrl}/${encodeURIComponent(id)}`, rol);
  }

  /** 204; 404 si no existe; 409 en un rol del sistema o con usuarios. */
  borrar(id: string): Observable<IApiResponse | null> {
    return this.http.delete<IApiResponse | null>(`${this.apiUrl}/${encodeURIComponent(id)}`);
  }
}
