import { IdAcento } from './apariencia';

/** Un color de acento (SPEC 12, A1): el id de la API y su nombre visible. */
export interface OpcionAcento {
  id: IdAcento;
  nombre: string;
}

/**
 * Los 6 acentos, en el orden de `$cc-acentos` (`theme/styles/_palette.scss`) y del enum `Acento` de la API:
 * `npm run temas` falla si no coinciden. El primero es el de la marca y el predeterminado.
 * Los colores no están acá: las muestras usan `--cc-muestra-<id>` (variables-mixin.scss).
 */
export const ACENTOS: readonly OpcionAcento[] = [
  { id: 'Esmeralda', nombre: $localize`Esmeralda` },
  { id: 'Cian', nombre: $localize`Cian` },
  { id: 'Azul', nombre: $localize`Azul` },
  { id: 'Indigo', nombre: $localize`Índigo` },
  { id: 'Violeta', nombre: $localize`Violeta` },
  { id: 'Grafito', nombre: $localize`Grafito` },
];

/** El acento de la marca: el de quien no eligió ninguno y no tiene el color de un cliente. */
export const ACENTO_PREDETERMINADO: IdAcento = 'Esmeralda';

/** Nombre visible de un acento. */
export function nombreAcento(id: IdAcento): string {
  return ACENTOS.find((acento) => acento.id === id)?.nombre ?? id;
}

/** El valor de `data-acento` y el sufijo de `--cc-muestra-<id>`: el id en minúsculas. */
export function claveAcento(id: IdAcento): string {
  return id.toLowerCase();
}
