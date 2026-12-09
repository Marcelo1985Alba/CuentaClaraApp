import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { IApiResponseData } from 'src/app/core/models/response/response';
import {
  ActualizarCuentaContableDto,
  CategoriaConcepto,
  CuentaContableDto,
  PlanCuentasDto,
} from 'src/app/core/liquidaciones/liquidaciones.models';

/** Cliente de `api/PlanCuentas` (SPEC 03, C4). También lo usa el asistente para la cuenta de cada categoría. */
@Injectable({ providedIn: 'root' })
export class PlanCuentasService {
  private readonly baseUrl = `${environment.apiUrl}/api/PlanCuentas`;

  constructor(private http: HttpClient) {}

  obtener(): Observable<IApiResponseData<PlanCuentasDto>> {
    return this.http.get<IApiResponseData<PlanCuentasDto>>(this.baseUrl);
  }

  /** Solo Admin (403 para el resto). */
  actualizar(categoria: CategoriaConcepto, cuenta: ActualizarCuentaContableDto): Observable<IApiResponseData<CuentaContableDto>> {
    return this.http.put<IApiResponseData<CuentaContableDto>>(`${this.baseUrl}/${categoria}`, cuenta);
  }
}
