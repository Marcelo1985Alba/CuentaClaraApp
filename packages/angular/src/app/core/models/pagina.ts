/**
 * Contrato de paginado en el servidor (SPEC 07, B1). Los listados responden `ApiResult` con `data: IPagina<T>`:
 * `items` es la página pedida y `total`, la cantidad de filas que cumplen los filtros (sin `skip` ni `take`).
 */
export interface IPagina<T> {
  items: T[];
  total: number;
}

/**
 * Query común de los listados paginados (SPEC 07, B1).
 * - `skip`: 0 o más.
 * - `take`: de 1 a 200 (la API usa 50 si no se envía).
 * - `orden`: `campo` (ascendente) o `-campo` (descendente), de la lista blanca de cada endpoint.
 * - `busqueda`: texto libre; cada endpoint decide sobre qué campos busca.
 */
export interface IConsultaPagina {
  skip: number;
  take: number;
  orden?: string;
  busqueda?: string;
}
