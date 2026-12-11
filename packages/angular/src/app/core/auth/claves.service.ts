import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { IApiResponse } from '../models/response/response';

/**
 * Contraseñas (SPEC 09, K1 y K2). Las reglas son las de Identity (ver `components/library/usuario-panel/clave.ts`), y
 * los errores de Identity llegan en español en `errors`.
 */
@Injectable({ providedIn: 'root' })
export class ClavesService {
  private readonly usuariosUrl = `${environment.apiUrl}/api/Users`;

  constructor(private http: HttpClient) { }

  /**
   * `POST /api/Users/me/clave`: cambia la contraseña del usuario de la sesión. 200; 400 "La contraseña actual no es
   * correcta." o 400 con los errores de Identity. Las sesiones abiertas siguen abiertas.
   */
  cambiarMia(claveActual: string, claveNueva: string): Observable<IApiResponse | null> {
    return this.http.post<IApiResponse | null>(`${this.usuariosUrl}/me/clave`, { claveActual, claveNueva });
  }

  /** `POST /api/Users/{id}/clave` (solo Admin): restablece la contraseña de un usuario. 200; 400; 404. */
  restablecer(id: string, claveNueva: string): Observable<IApiResponse | null> {
    return this.http.post<IApiResponse | null>(`${this.usuariosUrl}/${encodeURIComponent(id)}/clave`, { claveNueva });
  }
}
