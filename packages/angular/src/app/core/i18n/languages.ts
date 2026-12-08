/** Idiomas de la app (SPEC 02, I3/I4). Cada uno es un build propio en /<código>/. */
export type AppLang = 'es' | 'en' | 'pt';

export interface AppLanguage {
  code: AppLang;
  /** Nombre en su propio idioma: no se traduce. */
  label: string;
  short: string;
}

export const LANG_STORAGE_KEY = 'cc-lang';

export const APP_LANGUAGES: AppLanguage[] = [
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'pt', label: 'Português', short: 'PT' },
];

export function currentLang(): AppLang {
  const code = ($localize.locale || 'es').slice(0, 2);
  return (APP_LANGUAGES.some((lang) => lang.code === code) ? code : 'es') as AppLang;
}
