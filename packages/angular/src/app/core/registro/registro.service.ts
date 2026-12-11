import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from 'src/environments/environment';
import { IApiResponseData } from '../models/response/response';
import { IPagina } from '../models/pagina';
import { IConsultaRegistro, IRegistroAccion } from './registro';

/** `take` máximo que acepta la API (SPEC 07, B1). */
export const TAKE_MAXIMO_REGISTRO = 200;

/**
 * Cliente de `GET /api/Registro` (SPEC 09, R2): solo lectura y solo Admin. Las peticiones van por HttpClient (el
 * AuthInterceptor agrega `withCredentials`).
 */
@Injectable({ providedIn: 'root' })
export class RegistroService {
  private readonly baseUrl = `${environment.apiUrl}/api/Registro`;

  constructor(private http: HttpClient) { }

  /** Una página con el total filtrado. Los valores vacíos no se envían. */
  listar(consulta: IConsultaRegistro): Observable<IPagina<IRegistroAccion>> {
    const valores: Record<string, string | undefined> = {
      skip: String(Math.max(0, Math.floor(consulta.skip))),
      take: String(Math.min(TAKE_MAXIMO_REGISTRO, Math.max(1, Math.floor(consulta.take)))),
      orden: consulta.orden,
      busqueda: consulta.busqueda?.trim(),
      desde: consulta.desde,
      hasta: consulta.hasta,
      cliente: consulta.cliente,
      accion: consulta.accion,
    };
    const params = Object.entries(valores)
      .reduce((p, [clave, valor]) => (valor ? p.set(clave, valor) : p), new HttpParams());
    return this.http.get<IApiResponseData<IPagina<IRegistroAccion>>>(this.baseUrl, { params }).pipe(
      map((respuesta) => {
        const items = Array.isArray(respuesta?.data?.items) ? respuesta.data.items : [];
        return { items, total: typeof respuesta?.data?.total === 'number' ? respuesta.data.total : items.length };
      }),
    );
  }
}
