import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from 'src/environments/environment';
import { IApiResponse, IApiResponseData } from '../models/response/response';
import { IPagina } from '../models/pagina';
import { ICliente, IClienteResumen, IConsultaClientes, IGuardarCliente } from './cliente';

/** `take` máximo que acepta la API (SPEC 07, B1). */
export const TAKE_MAXIMO_CLIENTES = 200;

/** La página de la respuesta, aunque venga incompleta (un mock sin `total`, o `data: null`). */
function paginaClientes(data: IPagina<IClienteResumen> | IClienteResumen[] | null | undefined): IPagina<IClienteResumen> {
  if (Array.isArray(data)) {
    return { items: data, total: data.length };
  }
  const items = Array.isArray(data?.items) ? data.items : [];
  return { items, total: typeof data?.total === 'number' ? data.total : items.length };
}

/**
 * Cliente de `api/Clientes` (SPEC 09, A5). Todo exige Admin en la API. Las peticiones van por HttpClient: el
 * AuthInterceptor agrega `withCredentials` (y `X-Cliente-Id`, que acá no cambia nada).
 */
@Injectable({ providedIn: 'root' })
export class ClientesService {
  private readonly baseUrl = `${environment.apiUrl}/api/Clientes`;

  constructor(private http: HttpClient) { }

  /** Una página con el total filtrado. `take` se limita a 1..200 y la búsqueda va sin espacios a los costados. */
  listar(consulta: IConsultaClientes): Observable<IPagina<IClienteResumen>> {
    let params = new HttpParams()
      .set('skip', String(Math.max(0, Math.floor(consulta.skip))))
      .set('take', String(Math.min(TAKE_MAXIMO_CLIENTES, Math.max(1, Math.floor(consulta.take)))));
    if (consulta.orden) {
      params = params.set('orden', consulta.orden);
    }
    const busqueda = consulta.busqueda?.trim();
    if (busqueda) {
      params = params.set('busqueda', busqueda);
    }
    if (consulta.estado) {
      params = params.set('estado', consulta.estado);
    }
    return this.http
      .get<IApiResponseData<IPagina<IClienteResumen> | IClienteResumen[]>>(this.baseUrl, { params })
      .pipe(map((respuesta) => paginaClientes(respuesta?.data)));
  }

  obtener(id: string): Observable<IApiResponseData<ICliente>> {
    return this.http.get<IApiResponseData<ICliente>>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }

  /** 200 con el detalle; 400 (validación, con `message`); 409 si el nombre o el CUIT ya existen. */
  crear(cliente: IGuardarCliente): Observable<IApiResponseData<ICliente>> {
    return this.http.post<IApiResponseData<ICliente>>(this.baseUrl, cliente);
  }

  actualizar(id: string, cliente: IGuardarCliente): Observable<IApiResponseData<ICliente>> {
    return this.http.put<IApiResponseData<ICliente>>(`${this.baseUrl}/${encodeURIComponent(id)}`, cliente);
  }

  suspender(id: string): Observable<IApiResponseData<ICliente>> {
    return this.http.put<IApiResponseData<ICliente>>(`${this.baseUrl}/${encodeURIComponent(id)}/suspender`, null);
  }

  reactivar(id: string): Observable<IApiResponseData<ICliente>> {
    return this.http.put<IApiResponseData<ICliente>>(`${this.baseUrl}/${encodeURIComponent(id)}/reactivar`, null);
  }

  /** 200; 409 si tiene usuarios o liquidaciones ("Suspendelo en lugar de borrarlo."). */
  borrar(id: string): Observable<IApiResponse | null> {
    return this.http.delete<IApiResponse | null>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }
}
