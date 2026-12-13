/** Modo de la apariencia (SPEC 12, P1): `Sistema` sigue a `prefers-color-scheme`. */
export type ModoApariencia = 'Claro' | 'Oscuro' | 'Sistema';

/** Ids de los acentos (SPEC 12, A1), iguales al enum `Acento` de la API. */
export type IdAcento = 'Esmeralda' | 'Cian' | 'Azul' | 'Indigo' | 'Violeta' | 'Grafito';

/** Lo que elige el usuario (y guarda la cuenta). `null` en el acento es "predeterminado"; en el contraste, "según el sistema". */
export interface IApariencia {
  modo: ModoApariencia;
  acento: IdAcento | null;
  altoContraste: boolean | null;
}

/** `localStorage['cc-apariencia']`: las preferencias del último usuario del dispositivo (SPEC 12, P4). */
export interface AparienciaGuardada extends IApariencia {
  v: 1;
  /** Cambios que no llegaron a la cuenta (P5, P6). `usuarioId: null`: vienen de la migración de `app-theme`. */
  pendiente?: { usuarioId: string | null };
}

/** Lo que se aplica en `<html>` (T4). */
export interface AparienciaResuelta {
  tema: 'claro' | 'oscuro';
  altoContraste: boolean;
  /** El acento efectivo (P2); con alto contraste, el que había antes (el tema de alto contraste usa el suyo). */
  acento: IdAcento;
}

/** Quien nunca eligió (P1). */
export const APARIENCIA_POR_DEFECTO: IApariencia = { modo: 'Sistema', acento: null, altoContraste: null };

export const CLAVE_APARIENCIA = 'cc-apariencia';

/** Clave del tema anterior al SPEC 12 (`light` | `dark`): se migra una vez y se borra. */
export const CLAVE_TEMA_VIEJO = 'app-theme';

const MODOS: readonly ModoApariencia[] = ['Claro', 'Oscuro', 'Sistema'];
const IDS_ACENTO: readonly IdAcento[] = ['Esmeralda', 'Cian', 'Azul', 'Indigo', 'Violeta', 'Grafito'];

export function esModo(valor: unknown): valor is ModoApariencia {
  return typeof valor === 'string' && (MODOS as readonly string[]).includes(valor);
}

export function esAcento(valor: unknown): valor is IdAcento {
  return typeof valor === 'string' && (IDS_ACENTO as readonly string[]).includes(valor);
}

/** Normaliza lo que venga de la API o del almacenamiento; un valor desconocido vuelve al de por defecto. */
export function normalizarApariencia(valor: Partial<IApariencia> | null | undefined): IApariencia {
  return {
    modo: esModo(valor?.modo) ? valor!.modo! : APARIENCIA_POR_DEFECTO.modo,
    acento: esAcento(valor?.acento) ? valor!.acento! : null,
    altoContraste: typeof valor?.altoContraste === 'boolean' ? valor.altoContraste : null,
  };
}

/** El tema de un modo: `Sistema` sigue a `prefers-color-scheme`. */
export function temaDelModo(modo: ModoApariencia, sistemaOscuro: boolean): 'claro' | 'oscuro' {
  if (modo === 'Sistema') {
    return sistemaOscuro ? 'oscuro' : 'claro';
  }
  return modo === 'Oscuro' ? 'oscuro' : 'claro';
}

/**
 * Tema y contraste de la caché, resueltos con el sistema: lo mismo que el script inline de la pantalla de carga
 * (`index.html`, I5), que no puede esperar a Angular. Sin caché, `app-theme` de antes del SPEC 12.
 */
export function temaInicial(ventana: Window = window): { tema: 'claro' | 'oscuro'; altoContraste: boolean } {
  const consulta = (texto: string) => {
    try {
      return ventana.matchMedia?.(texto).matches ?? false;
    } catch {
      return false;
    }
  };
  let apariencia: IApariencia = APARIENCIA_POR_DEFECTO;
  try {
    const texto = ventana.localStorage.getItem(CLAVE_APARIENCIA);
    const viejo = ventana.localStorage.getItem(CLAVE_TEMA_VIEJO);
    if (texto) {
      apariencia = normalizarApariencia(JSON.parse(texto));
    } else if (viejo === 'dark' || viejo === 'light') {
      apariencia = { ...APARIENCIA_POR_DEFECTO, modo: viejo === 'dark' ? 'Oscuro' : 'Claro' };
    }
  } catch {
    // Sin acceso al almacenamiento: los valores por defecto.
  }
  return {
    tema: temaDelModo(apariencia.modo, consulta('(prefers-color-scheme: dark)')),
    altoContraste: apariencia.altoContraste ?? consulta('(prefers-contrast: more)'),
  };
}

export function mismaApariencia(a: IApariencia, b: IApariencia): boolean {
  return a.modo === b.modo && a.acento === b.acento && a.altoContraste === b.altoContraste;
}

/**
 * Lee la caché (P4). Si no existe y hay un `app-theme` de antes del SPEC 12, lo migra: `Oscuro` o `Claro`, con
 * `pendiente` sin usuario (se sube a la cuenta del próximo que entre, P5), y borra `app-theme`.
 */
export function leerAparienciaGuardada(): AparienciaGuardada | null {
  try {
    const texto = localStorage.getItem(CLAVE_APARIENCIA);
    if (texto) {
      const valor = JSON.parse(texto) as Partial<AparienciaGuardada>;
      const pendiente = valor.pendiente && typeof valor.pendiente === 'object'
        ? { usuarioId: typeof valor.pendiente.usuarioId === 'string' ? valor.pendiente.usuarioId : null }
        : undefined;
      return { v: 1, ...normalizarApariencia(valor), ...(pendiente ? { pendiente } : {}) };
    }
    const viejo = localStorage.getItem(CLAVE_TEMA_VIEJO);
    if (viejo === 'dark' || viejo === 'light') {
      const migrada: AparienciaGuardada = {
        v: 1,
        modo: viejo === 'dark' ? 'Oscuro' : 'Claro',
        acento: null,
        altoContraste: null,
        pendiente: { usuarioId: null },
      };
      guardarAparienciaLocal(migrada);
      localStorage.removeItem(CLAVE_TEMA_VIEJO);
      return migrada;
    }
  } catch {
    // Sin acceso al almacenamiento (modo privado estricto): se usa la de por defecto.
  }
  return null;
}

export function guardarAparienciaLocal(valor: AparienciaGuardada): void {
  try {
    localStorage.setItem(CLAVE_APARIENCIA, JSON.stringify(valor));
  } catch {
    // Sin almacenamiento, la apariencia vale solo para esta carga.
  }
}
