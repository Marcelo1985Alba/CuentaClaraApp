import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';
import { saveAs } from 'file-saver-es';
import { environment } from 'src/environments/environment';
import { IApiResponse, IApiResponseData } from 'src/app/core/models/response/response';
import {
  CategoriaConcepto,
  ConceptoDto,
  ConsultaLiquidaciones,
  ConsultaResumenLiquidaciones,
  CorreccionConcepto,
  FormatoEjemplo,
  LiquidacionDto,
  LiquidacionDuplicadaDto,
  LiquidacionGuardadaDto,
  LiquidacionPreviewDto,
  LiquidacionesListaDto,
  Procesadora,
  ResumenLiquidacionesDto,
} from './liquidaciones.models';

/** Lista blanca de `orden` de `GET /api/Liquidaciones` (SPEC 07, B2). */
export const ORDENES_LIQUIDACIONES = [
  'fechaLiquidacion',
  'fechaCarga',
  'procesadora',
  'numeroLiquidacion',
  'importeBruto',
  'totalDeducciones',
  'importeNeto',
  'sinClasificar',
  // Nombre del cliente (SPEC 09, A3): solo tiene sentido con el administrador en "Todos".
  'cliente',
] as const;

export type CampoOrdenLiquidaciones = typeof ORDENES_LIQUIDACIONES[number];

/** `take` máximo que acepta la API (SPEC 07, B1). */
export const TAKE_MAXIMO = 200;

/** Query sin los valores vacíos: `undefined`, `null`, `''` y `false` no se envían. */
function parametros(valores: Record<string, string | number | boolean | null | undefined>): HttpParams {
  return Object.entries(valores).reduce((params, [clave, valor]) => (
    valor === undefined || valor === null || valor === '' || valor === false ? params : params.set(clave, String(valor))
  ), new HttpParams());
}

/**
 * Cliente de `api/Liquidaciones` (SPEC 03): un método por endpoint. Todo pasa por HttpClient, así el
 * AuthInterceptor agrega withCredentials. Las descargas leen el nombre del header Content-Disposition.
 */
@Injectable({ providedIn: 'root' })
export class LiquidacionesService {
  private readonly baseUrl = `${environment.apiUrl}/api/Liquidaciones`;

  constructor(private http: HttpClient) {}

  /** `POST /leer`: lee y clasifica sin guardar. 400 (archivo inválido) o 409 (duplicada). */
  leer(archivo: File, procesadora: Procesadora): Observable<IApiResponseData<LiquidacionPreviewDto>> {
    return this.http.post<IApiResponseData<LiquidacionPreviewDto>>(
      `${this.baseUrl}/leer`,
      this.formData(archivo, procesadora),
    );
  }

  /** `POST /`: vuelve a leer el mismo archivo, aplica las correcciones y guarda. */
  guardar(
    archivo: File,
    procesadora: Procesadora,
    correcciones: CorreccionConcepto[],
  ): Observable<IApiResponseData<LiquidacionGuardadaDto>> {
    const body = this.formData(archivo, procesadora);
    body.append('correcciones', JSON.stringify(correcciones.map(({ orden, categoria }) => ({ orden, categoria }))));
    return this.http.post<IApiResponseData<LiquidacionGuardadaDto>>(this.baseUrl, body);
  }

  /**
   * `GET /` paginado (SPEC 07, B1 y B2): `{ puedeBorrar, items, total }`. `take` se acota a 1..200 y la búsqueda va
   * sin espacios a los costados.
   */
  listar(consulta: ConsultaLiquidaciones): Observable<IApiResponseData<LiquidacionesListaDto>> {
    const params = parametros({
      skip: Math.max(0, Math.floor(consulta.skip)),
      take: Math.min(TAKE_MAXIMO, Math.max(1, Math.floor(consulta.take))),
      orden: consulta.orden,
      busqueda: consulta.busqueda?.trim(),
      desde: consulta.desde,
      hasta: consulta.hasta,
      procesadora: consulta.procesadora,
      conPendientes: consulta.conPendientes,
    });
    return this.http.get<IApiResponseData<LiquidacionesListaDto>>(this.baseUrl, { params });
  }

  /** `GET /resumen` (SPEC 07, B3): cantidad, neto, pendientes, reparto por procesadora y serie mensual. */
  resumen(consulta: ConsultaResumenLiquidaciones): Observable<IApiResponseData<ResumenLiquidacionesDto>> {
    const params = parametros({ desde: consulta.desde, hasta: consulta.hasta, procesadora: consulta.procesadora });
    return this.http.get<IApiResponseData<ResumenLiquidacionesDto>>(`${this.baseUrl}/resumen`, { params });
  }

  obtener(id: string): Observable<IApiResponseData<LiquidacionDto>> {
    return this.http.get<IApiResponseData<LiquidacionDto>>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }

  /** `PUT /{id}/conceptos/{conceptoId}`: devuelve el concepto con `clasificadoManual: true` y su cuenta. */
  recategorizar(id: string, conceptoId: string, categoria: CategoriaConcepto): Observable<IApiResponseData<ConceptoDto>> {
    return this.http.put<IApiResponseData<ConceptoDto>>(
      `${this.baseUrl}/${encodeURIComponent(id)}/conceptos/${encodeURIComponent(conceptoId)}`,
      { categoria },
    );
  }

  /** `DELETE /{id}` (solo Admin). */
  borrar(id: string): Observable<IApiResponse> {
    return this.http.delete<IApiResponse>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }

  /** `GET /{id}/excel`: el nombre por defecto es el del spec (X1). */
  descargarExcel(liquidacion: { id: string; procesadora: Procesadora; numeroLiquidacion: string }): Observable<void> {
    const nombre = nombreArchivoSeguro(`Liquidacion_${liquidacion.procesadora}_${liquidacion.numeroLiquidacion}.xlsx`);
    return this.descargar(`${this.baseUrl}/${encodeURIComponent(liquidacion.id)}/excel`, nombre);
  }

  /** `GET /{id}/original`. */
  descargarOriginal(liquidacion: { id: string; nombreArchivo: string }): Observable<void> {
    return this.descargar(
      `${this.baseUrl}/${encodeURIComponent(liquidacion.id)}/original`,
      nombreArchivoSeguro(liquidacion.nombreArchivo || 'liquidacion'),
    );
  }

  /** `GET /ejemplos/{procesadora}/{pdf|xlsx}`: liquidación de ejemplo sintética (X4). */
  descargarEjemplo(procesadora: Procesadora, formato: FormatoEjemplo): Observable<void> {
    return this.descargar(`${this.baseUrl}/ejemplos/${procesadora}/${formato}`, `Ejemplo_${procesadora}.${formato}`);
  }

  private formData(archivo: File, procesadora: Procesadora): FormData {
    const body = new FormData();
    body.append('archivo', archivo, archivo.name);
    body.append('procesadora', procesadora);
    return body;
  }

  private descargar(url: string, nombrePorDefecto: string): Observable<void> {
    return this.http.get(url, { responseType: 'blob', observe: 'response' }).pipe(
      map((response) => {
        if (!response.body) {
          throw new Error('Respuesta vacía');
        }
        saveAs(response.body, nombreDesdeContentDisposition(response.headers) ?? nombrePorDefecto);
      }),
      // Con responseType 'blob' el cuerpo del error también llega como Blob: se convierte a JSON (ApiResult).
      catchError((error: unknown) => from(errorConCuerpoJson(error)).pipe(switchMap((e) => throwError(() => e)))),
    );
  }
}

/** Mensaje de la API (`ApiResult.message` o `errors`), o null si la respuesta no trae uno. */
export function mensajeApi(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error;
  if (typeof body === 'string') {
    return body.trim() || null;
  }
  if (!body || typeof body !== 'object') {
    return null;
  }
  if (typeof body.message === 'string' && body.message.trim()) {
    return body.message;
  }
  if (Array.isArray(body.errors) && body.errors.length) {
    return body.errors.join(' ');
  }
  // ProblemDetails de ASP.NET (validación del modelo): { title, errors: { campo: [mensajes] } }.
  if (body.errors && typeof body.errors === 'object') {
    const mensajes = Object.values(body.errors as Record<string, unknown>)
      .reduce<unknown[]>((todos, valor) => todos.concat(valor), [])
      .filter((m) => typeof m === 'string');
    if (mensajes.length) {
      return mensajes.join(' ');
    }
  }
  return typeof body.title === 'string' && body.title.trim() ? body.title : null;
}

/** Id de la liquidación existente en un 409 (`data.liquidacionId`). */
export function liquidacionDuplicadaId(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) {
    return null;
  }
  const data = (error.error as IApiResponseData<LiquidacionDuplicadaDto> | null)?.data;
  return data?.liquidacionId ?? null;
}

/** Reemplaza los caracteres no válidos en un nombre de archivo por `-` (como la API, X1). */
export function nombreArchivoSeguro(nombre: string): string {
  // eslint-disable-next-line no-control-regex
  return nombre.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-');
}

/** `attachment; filename=a.xlsx; filename*=UTF-8''a.xlsx` → `a.xlsx` (prioriza filename*). */
function nombreDesdeContentDisposition(headers: HttpHeaders): string | null {
  const header = headers.get('Content-Disposition');
  if (!header) {
    return null;
  }
  const extendido = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(header);
  if (extendido) {
    try {
      return decodeURIComponent(extendido[2].trim().replace(/^"|"$/g, ''));
    } catch {
      // Codificación inválida: se intenta con filename.
    }
  }
  const simple = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(header);
  const nombre = (simple?.[2] ?? simple?.[1])?.trim();
  return nombre || null;
}

async function errorConCuerpoJson(error: unknown): Promise<unknown> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) {
    return error;
  }
  try {
    const texto = await error.error.text();
    return new HttpErrorResponse({
      error: texto ? JSON.parse(texto) : null,
      headers: error.headers,
      status: error.status,
      statusText: error.statusText,
      url: error.url ?? undefined,
    });
  } catch {
    return error;
  }
}
