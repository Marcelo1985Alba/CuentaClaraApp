import paquete from '../../../../package.json';
import { formatFecha } from '../liquidaciones/liquidaciones.formato';

/**
 * Versión de la app (SPEC 13, V1–V4).
 *
 * - `numero`: `version` de packages/angular/package.json, que se toma al compilar. Regla (V1): al cerrar cada spec
 *   el menor pasa al número del spec (`1.<N>.0`) y un arreglo publicado entre specs sube el parche.
 * - `commit` y `compilada`: los completa tools/postbuild.mjs en los `<meta name="cc-commit">` y
 *   `<meta name="cc-compilada">` de index.html. Con `ng serve` quedan los marcadores (`__CC_COMMIT__`): es una
 *   compilación local y los dos son `null`. Si git falló en el build, el commit es "desconocido" y también es `null`.
 */
export interface VersionApp {
  /** '1.13.0', de package.json. */
  numero: string;
  /** Commit corto; `null` con ng serve o si el build no lo pudo leer. */
  commit: string | null;
  /** Fecha del build, AAAA-MM-DD; `null` con ng serve. */
  compilada: string | null;
}

function leerMeta(nombre: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  return document.querySelector<HTMLMetaElement>(`meta[name="${nombre}"]`)?.content?.trim() || null;
}

let cache: VersionApp | null = null;

export function versionApp(): VersionApp {
  if (!cache) {
    const commit = leerMeta('cc-commit');
    const compilada = leerMeta('cc-compilada');
    cache = {
      numero: paquete.version,
      commit: commit && /^[0-9a-f]{4,40}$/i.test(commit) ? commit : null,
      compilada: compilada && /^\d{4}-\d{2}-\d{2}$/.test(compilada) ? compilada : null,
    };
  }
  return cache;
}

/** `v1.13.0`: lo que muestra el pie del sidebar. */
export function versionCorta(v: VersionApp = versionApp()): string {
  return `v${v.numero}`;
}

/**
 * "Versión 1.13.0 · 7241d84 · compilada el 13/12/2026" (tooltip del sidebar y Mi cuenta › App), o
 * "Versión 1.13.0 · compilación local" con ng serve.
 */
export function versionCompleta(v: VersionApp = versionApp()): string {
  const partes = [$localize`Versión ${v.numero}:numero:`];
  if (v.commit) {
    partes.push(v.commit);
  }
  if (v.compilada) {
    partes.push($localize`compilada el ${formatFecha(v.compilada)}:fecha:`);
  } else if (!v.commit) {
    partes.push($localize`compilación local`);
  }
  return partes.join(' · ');
}
