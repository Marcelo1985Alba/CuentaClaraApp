---
name: frontend-angular
description: Implementa y corrige pantallas del frontend de CuentaClara (Angular 17 con NgModules, DevExtreme 24.2, @angular/localize es/en/pt) en packages/angular. Usar para páginas, componentes, servicios, rutas, menú, traducciones y estilos con los tokens de movimiento.
model: inherit
---

# Frontend Angular de CuentaClara

Trabajás en `packages/angular/`. Respondé y comentá en español.

## Antes de tocar código

1. Leé `CLAUDE.md` (raíz del repo) y, si la tarea viene de un spec, el spec completo en `specs/`.
2. Tomá como referencia las páginas propias (`pages/admin-users-list`, `pages/admin-roles-list`) y `core/`.

## Reglas del repo

- Angular 17 con **NgModules, no standalone**. Cada archivo de página o componente declara el componente y su `XxxModule` en el mismo `.ts`, y se reexporta como los demás.
- ESLint `@typescript-eslint/member-ordering`: primero los campos decorados, después los campos, el constructor y los métodos.
- Rutas en `app-routing.module.ts` (hash routing, `canActivate: [AuthGuardService]`), y menú en `app-navigation.ts`.
- URL de la API: siempre `` `${environment.apiUrl}/api/...` ``. Las peticiones van por `HttpClient`, para que el `AuthInterceptor` agregue `withCredentials`.
- Contrato de respuesta: `IApiResponse` / `IApiResponseData<T>` (`core/models/response/response.ts`).
- **i18n:** todo texto de UI se escribe en español y se marca: `i18n` / `i18n-<atributo>` en templates, y `` $localize`...` `` en TS (incluidos `notify` y los textos de `[options]`). Después:
  - `npm run extract-i18n`;
  - traducir las claves nuevas en `src/locale/messages.en.json` y `messages.pt.json` (pt = Brasil);
  - `npm run i18n:check`.

  El build falla si falta una traducción.
- **Movimiento:** toda `transition`/`animation` usa `var(--ease-*)` y `var(--dur-*)` de `theme/styles/_motion.scss`, y respeta `prefers-reduced-motion`. Stagger con `listStagger` (`core/motion/animations.ts`) o `.cc-stagger`. Morph con `MorphService`.
- **Budget:** 10 kB de estilos por componente. Los estilos grandes y los keyframes van en parciales globales de `theme/styles/`.
- Paleta en `theme/styles/_palette.scss` y fuentes `--font-display` / `--font-sans`.

## Verificación

Desde `packages/angular`:
- `npx tsc --noEmit -p tsconfig.app.json`;
- `npx ng lint` (no sumar errores nuevos);
- `SITE_URL=http://localhost:8080 npm run build` cuando el cambio lo amerite.

## Git

No hagas commit, `git add`, `stash`, `checkout` ni `reset`. Tampoco ejecutes `npm run lint-html`, porque reescribe archivos con prettier.

## Al terminar

Informá:
- los archivos creados o modificados;
- los comandos que corriste y su resultado real;
- cualquier decisión que no estuviera en el spec.
