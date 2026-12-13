import { HttpErrorResponse } from '@angular/common/http';
import { mensajeApi } from '../liquidaciones/liquidaciones.service';
import { ContenidoAviso } from './avisos';

/**
 * El texto para mostrar un error de la API (SPEC 11, S11-E2):
 * - sin conexión (status 0) y error del servidor (5xx): un mensaje propio. Un 500 nunca muestra lo que mande la
 *   respuesta (antes podía llegar el mensaje de la excepción, en inglés);
 * - el resto (400 con la validación, 404, 409): el `message` de la API o, si no trae, `generico`.
 */
export function mensajeError(error: unknown, generico: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return $localize`No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.`;
    }
    if (error.status >= 500) {
      return $localize`El servidor tuvo un problema. Intentá de nuevo en unos minutos.`;
    }
  }
  return mensajeApi(error) ?? generico;
}

/**
 * El aviso de un error (SPEC 13, M2): el genérico como título ("No se pudo descargar el Excel.") y, como detalle, el
 * mensaje específico (el de la API, el de sin conexión o el del servidor), si es distinto del título.
 */
export function avisoDeError(generico: string, error: unknown): ContenidoAviso {
  const especifico = mensajeError(error, generico);
  return { titulo: generico, detalle: especifico !== generico ? especifico : null };
}
