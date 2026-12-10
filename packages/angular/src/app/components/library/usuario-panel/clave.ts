/**
 * Contraseña inicial del alta de usuarios (SPEC 07, U2). Las reglas son las de Identity en la API
 * (`Program.cs`: RequiredLength 8, RequireUppercase, RequireLowercase, RequireDigit y RequireNonAlphanumeric), con
 * el mismo criterio: Identity solo cuenta como letra o número los caracteres ASCII (A–Z, a–z y 0–9), así que una
 * "ñ" o una vocal con tilde cuenta como símbolo.
 */
export interface ReglaClave {
  id: 'largo' | 'mayuscula' | 'minuscula' | 'numero' | 'simbolo';
  /** Texto visible, ya traducido. */
  texto: string;
  cumple: (clave: string) => boolean;
}

export const LARGO_MINIMO_CLAVE = 8;

/** Largo de la contraseña que arma "Generar". */
export const LARGO_CLAVE_GENERADA = 16;

export function reglasClave(): ReglaClave[] {
  return [
    { id: 'largo', texto: $localize`8 caracteres o más`, cumple: (clave) => clave.length >= LARGO_MINIMO_CLAVE },
    { id: 'mayuscula', texto: $localize`Una mayúscula`, cumple: (clave) => /[A-Z]/.test(clave) },
    { id: 'minuscula', texto: $localize`Una minúscula`, cumple: (clave) => /[a-z]/.test(clave) },
    { id: 'numero', texto: $localize`Un número`, cumple: (clave) => /[0-9]/.test(clave) },
    { id: 'simbolo', texto: $localize`Un símbolo`, cumple: (clave) => /[^A-Za-z0-9]/.test(clave) },
  ];
}

// Sin caracteres que se confunden al dictarla o copiarla a mano (I, O, l, 0, 1) ni comillas o espacios.
const MAYUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MINUSCULAS = 'abcdefghijkmnopqrstuvwxyz';
const NUMEROS = '23456789';
const SIMBOLOS = '!#$%&*+-=?@_';
const TODOS = MAYUSCULAS + MINUSCULAS + NUMEROS + SIMBOLOS;

/** Un entero al azar en [0, tope), sin sesgo (descarta los valores que no entran parejo en 2^32). */
function azar(tope: number): number {
  const limite = Math.floor(0x100000000 / tope) * tope;
  const valor = new Uint32Array(1);
  do {
    crypto.getRandomValues(valor);
  } while (valor[0] >= limite);
  return valor[0] % tope;
}

function caracterDe(conjunto: string): string {
  return conjunto.charAt(azar(conjunto.length));
}

/**
 * Una contraseña de 16 caracteres que cumple las 5 reglas, con `crypto.getRandomValues`: uno de cada grupo y el
 * resto de todos, mezclados con Fisher–Yates.
 */
export function generarClave(largo = LARGO_CLAVE_GENERADA): string {
  const caracteres = [MAYUSCULAS, MINUSCULAS, NUMEROS, SIMBOLOS].map(caracterDe);
  while (caracteres.length < Math.max(largo, LARGO_MINIMO_CLAVE)) {
    caracteres.push(caracterDe(TODOS));
  }
  for (let i = caracteres.length - 1; i > 0; i -= 1) {
    const j = azar(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join('');
}
