# SPEC 04 — Logo de CuentaClara y kit de marca

> **Estado:** Implementado
> **Depende de:** SPEC 02, SPEC 03
> **Fecha:** 2026-12-09
> **Objetivo:** Diseñar el logo de CuentaClara (símbolo elegido entre 3 conceptos y wordmark en trazos), generarlo como kit de archivos desde una única fuente y aplicarlo en la app, los íconos, la pantalla de carga, el web manifest y el README.

## Por qué existe este spec

Hoy la marca dentro de la app es solo tipográfica:
- El texto vivo `.cc-wordmark` ("Cuenta" en blanco y "Clara" en esmeralda) aparece en el header, en las pantallas de autenticación y en la política de cookies.
- El único símbolo (una C esmeralda con un check blanco sobre un cuadrado azul marino) vive en `src/favicon.svg`. `npm run brand` lo reutiliza para el `.ico`, el ícono de iOS y las imágenes OpenGraph, pero dentro de la app nunca aparece.
- No hay archivos de logo para usar afuera (README o documentos), ni versión para fondo claro, ni reglas de uso.

El usuario pidió un logo moderno y profesional, con excelente diseño, integrado en la webapp. Como un logo se decide mejor viéndolo, el spec arranca con una exploración de 3 conceptos y una elección explícita del usuario antes de integrar nada.

## Alcance

**Incluido:**

Diseño
- **D1 — Exploración de 3 conceptos de símbolo**, con la paleta existente (esmeralda `#059669` / `#34D399`, azul marino `#0F172A`):
  - **A — "C con check":** el símbolo actual redibujado, con mejor geometría, grosor y balance óptico.
  - **B — "Columnas que cuadran":** dos barras (extracto y registros) que se alinean.
  - **C — "Cruce":** dos formas redondeadas superpuestas, con la intersección en esmeralda (lo conciliado).

  La página `docs/marca/conceptos.html`, capturada en `docs/marca/conceptos.png`, muestra cada concepto:
  - a 16, 32, 64 y 180 px;
  - en el lockup horizontal sobre `#0F172A` y sobre `#FFFFFF`;
  - en el lockup vertical;
  - dentro de una maqueta del header.
- **D2 — Elección:**
  - Antes de mostrar la página, se le pasa `/impeccable critique` y se corrigen sus hallazgos.
  - **El usuario elige un concepto.**
  - Se permiten hasta 2 rondas de ajustes sobre el más cercano.
  - Si después de la segunda ronda ninguno convence, la implementación se detiene en ese paso y no se integra nada.
- **D3 — Wordmark "CuentaClara" en trazos:**
  - Plus Jakarta Sans 800 estática (`@fontsource/plus-jakarta-sans`), pasada a paths SVG con `opentype.js`.
  - Tracking −0,03 em, como el `.cc-wordmark` actual, y kerning ajustado a mano por pares.
  - **Un solo color:** blanco sobre fondo oscuro y `#0F172A` sobre fondo claro. El esmeralda queda solo en el símbolo.
- **D4 — Kit de 9 SVG** en `src/assets/brand/`: 3 composiciones (horizontal, vertical y símbolo) × 3 tonos (fondo oscuro, fondo claro y mono).
- **D5 — Reglas de uso** en `docs/marca/logo.md`.

Generación
- **G1 — Única fuente:** `tools/brand/logo.mjs` define la geometría del símbolo elegido y compone los lockups. `npm run brand` (`tools/brand/generate.mjs`) genera a partir de él:
  - los 9 SVG del kit, `src/favicon.svg` y `src/app/components/utils/logo/logo-paths.ts`;
  - `favicon.ico`, `apple-touch-icon.png` y los íconos del manifest;
  - las 3 imágenes OpenGraph;
  - el bloque de la pantalla de carga dentro de `src/index.html`.
- **G2 — Dependencias de desarrollo** en `packages/angular`: `opentype.js` (MIT) y `@fontsource/plus-jakarta-sans` (OFL-1.1, por su `.woff` estático de peso 800).

App
- **A1 — `LogoComponent`** (selector `cc-logo`) en `components/utils/logo/`:
  - dibuja el SVG inline a partir de `logo-paths.ts`;
  - se configura con los inputs `variante`, `tono`, `movimiento` y `alto`;
  - es accesible con `role="img"` y `aria-label="CuentaClara"`.
- **A2 — Header:** logo horizontal en tono fondo oscuro. Por debajo de 600 px (XSmall de `ScreenService`) muestra solo el símbolo.
- **A3 — Autenticación** (login, registro, recuperar y cambiar contraseña): logo vertical en tono fondo oscuro, con el tagline debajo como hoy.
- **A4 — Política de cookies:** logo horizontal en tono fondo oscuro dentro de `.policy-header`. Sigue siendo un link a `/`.
- **A5 — Limpieza:** se eliminan los estilos `.cc-wordmark` de `_layout.scss` y `cookie-policy.component.scss`. El footer conserva el texto "© CuentaClara".

Movimiento (todo con `var(--ease-...)` y `var(--dur-...)`; con `prefers-reduced-motion: reduce` no se anima nada)
- **M1 — Entrada en auth:**
  - el símbolo se dibuja: los trazos con `stroke-dashoffset` y las formas rellenas con un revelado de escala y opacidad;
  - después aparece el wordmark, con un fundido y un ascenso de 4 px;
  - en total dura como máximo 700 ms y corre una sola vez al montarse, sin bucle.
- **M2 — Hover en el header:** microinteracción del símbolo al pasar el mouse sobre el logo, de hasta 240 ms (`--dur-base`) con `--ease-spring`. Su forma depende del concepto elegido y se documenta en `logo.md`.
- **M3 — Pantalla de carga:** pulso o trazado sutil del símbolo en bucle (ciclo ≤ 1,2 s). Al arrancar Angular se retira con un fundido de `--dur-base`.

Pantalla de carga y web manifest
- **P1 — Pantalla de carga** en `src/index.html`:
  - Un `#cc-splash` fijo a pantalla completa, hermano de `<app-root>`, con el símbolo de 64 px centrado.
  - Un script inline lee `localStorage['app-theme']`:
    - `dark` → fondo `#020617` y símbolo en tono fondo oscuro;
    - `light`, vacío o con error de acceso → fondo `#F1F5F9` y símbolo en tono fondo claro (el claro es el default de `ThemeService`).
  - `main.ts` lo retira cuando `bootstrapModule` termina, tanto si resuelve como si falla.
  - Tiene `aria-hidden="true"` y `pointer-events: none`, y no lleva texto, porque `index.html` no pasa por i18n.
- **P2 — Web manifest:**
  - La fuente es `src/manifest.webmanifest`, en español.
  - Se enlaza con `<link rel="manifest" href="manifest.webmanifest">` y se agrega a los `assets` de `angular.json` (build y test).
  - `postbuild.mjs` escribe un manifest por idioma con los textos de `tools/seo/meta.json`, sin claves nuevas.
  - Los íconos son `icon-192.png`, `icon-512.png` e `icon-maskable-512.png`, en `src/assets/icons/`.

Íconos y OpenGraph
- **S1 — Favicon:**
  - `src/favicon.svg` es el símbolo sobre un cuadrado azul marino redondeado, como hoy.
  - `favicon.ico` lleva 16, 32 y 48 px.
  - `apple-touch-icon.png` mide 180×180 y va a sangre sobre azul marino.
- **S2 — OpenGraph:** `tools/brand/og-image.html` usa el lockup horizontal en tono fondo oscuro, en lugar del favicon y el wordmark de texto. Las 3 imágenes se regeneran. El texto y la tarjeta de montos no cambian.

Documentación
- **R1 — README:** `README.md` y `README.en.md` reemplazan `# CuentaClara` por un `<picture>`. Muestran la variante clara o la oscura según el tema de GitHub. Además:
  - se actualiza la captura `docs/images/login.png`;
  - se actualiza la descripción de `npm run brand`.
- **R2 — Guía de marca:** `docs/marca/logo.md`, más `docs/marca/conceptos.html` y `docs/marca/conceptos.png`.
- **R3 — `CLAUDE.md`:** documenta el kit, `cc-logo`, qué genera `npm run brand`, la pantalla de carga y el manifest por idioma.

Calidad
- **Q1 — Impeccable:** se pasa `/impeccable critique` dos veces:
  - por la página de conceptos;
  - por el header y el login ya integrados, en ambos temas y a 375 px.

  Los hallazgos se registran en `docs/impeccable/auditoria.md`, sección "SPEC 04".
- **Q2 — e2e permanente:** `e2e/marca.spec.ts`.
- **Q3 — Capturas de control**, fuera del repo y sin versionar, para que las revise el usuario:
  - el símbolo a 16, 32 y 180 px;
  - el header y el login en ambos temas;
  - el header a 375 px.

**Fuera de alcance (para specs futuros):**

- Service worker, uso offline y un aviso propio de instalación. Solo entra el manifest; instalar la app depende del navegador.
- Cambiar el nombre, el tagline, la paleta o las tipografías de la app.
- Convertir el logo del header en un link al inicio.
- Poner el logo en el Excel de liquidaciones, en los PDF de ejemplo o en Swagger.
- Versiones para imprenta (CMYK o Pantone), animaciones en video o Lottie y piezas de merchandising.
- Rediseñar el footer, la tarjeta de login o las imágenes OG más allá del logo.
- Traducir el `aria-label` del logo (es un nombre propio).
- Registro legal de la marca.

## Modelo de datos

Kit (`packages/angular/src/assets/brand/`):

| Archivo | Composición | Uso principal |
| --- | --- | --- |
| `cuentaclara-horizontal-fondo-oscuro.svg` | símbolo + wordmark en línea | OG, README en modo oscuro |
| `cuentaclara-horizontal-fondo-claro.svg` | ídem | README en modo claro, documentos |
| `cuentaclara-horizontal-mono.svg` | ídem | sellos y documentos de un color |
| `cuentaclara-vertical-fondo-oscuro.svg` | símbolo arriba, wordmark abajo | referencia de auth |
| `cuentaclara-vertical-fondo-claro.svg` | ídem | documentos |
| `cuentaclara-vertical-mono.svg` | ídem | documentos de un color |
| `cuentaclara-simbolo-fondo-oscuro.svg` | solo el símbolo | avatares sobre fondo oscuro |
| `cuentaclara-simbolo-fondo-claro.svg` | ídem | avatares sobre fondo claro |
| `cuentaclara-simbolo-mono.svg` | ídem | marcas de agua |

Colores por tono:

| Tono | Acento del símbolo | Detalles neutros del símbolo | Wordmark |
| --- | --- | --- | --- |
| `fondo-oscuro` | `#34D399` | `#FFFFFF` | `#FFFFFF` |
| `fondo-claro` | `#059669` | `#0F172A` | `#0F172A` |
| `mono` | `#0F172A` | `#0F172A` | `#0F172A` |

En el componente, el tono `mono` usa `currentColor` en lugar de `#0F172A`.

Todos los SVG:
- tienen `viewBox` y `<title>CuentaClara</title>`;
- no contienen `<text>`, `font-family` ni referencias externas.

Fuente de generación (`packages/angular/tools/brand/`):
- `wordmark.mjs`: exporta `trazarWordmark()`, que devuelve `{ d, ancho, alto, linea_base }`. Carga `@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-800-normal.woff` con `opentype.js` y aplica `TRACKING_EM = -0.03` y `AJUSTES_KERNING` (por ejemplo `{ 'aC': -12 }`, en unidades de la fuente; los valores se fijan al implementar).
- `conceptos.mjs`: define los 3 símbolos (A, B, C), arma `docs/marca/conceptos.html` y la captura en `docs/marca/conceptos.png`. Se ejecuta con el script `npm run brand:conceptos`.
- `logo.mjs`: define el símbolo elegido y compone las 3 composiciones × 3 tonos.
- `generate.mjs` (ya existe): orquesta todo lo de G1.

Archivo generado `src/app/components/utils/logo/logo-paths.ts` (con la cabecera "Generado por `npm run brand`. No editar a mano."):

```ts
export type LogoRol = 'acento' | 'neutro';            // acento = esmeralda; neutro = blanco o azul marino según el tono
export type LogoAnimacion = 'trazo' | 'revelado';     // trazo: stroke-dashoffset; revelado: escala + opacidad

export interface LogoForma { d: string; rol: LogoRol; animacion: LogoAnimacion; anchoTrazo?: number }

export const SIMBOLO: { viewBox: string; formas: LogoForma[] };
export const WORDMARK: { viewBox: string; d: string };
export const LOCKUPS: Record<'horizontal' | 'vertical', {
  viewBox: string;
  simbolo: string;    // transform del grupo del símbolo
  wordmark: string;   // transform del grupo del wordmark
}>;
```

Componente (`src/app/components/utils/logo/logo.component.ts`, con `LogoModule` en el mismo archivo y reexportado desde `components/index.ts`):

```ts
export type LogoVariante = 'horizontal' | 'vertical' | 'simbolo';
export type LogoTono = 'fondo-oscuro' | 'fondo-claro' | 'mono';
export type LogoMovimiento = 'ninguno' | 'entrada' | 'hover';

@Input() variante: LogoVariante = 'horizontal';
@Input() tono: LogoTono = 'fondo-oscuro';
@Input() movimiento: LogoMovimiento = 'ninguno';
@Input() alto = 32;   // px; el ancho sale del viewBox
```

- El host lleva `role="img"` y `aria-label="CuentaClara"`. El `<svg>` interno lleva `aria-hidden="true"` y `focusable="false"`.
- Los estilos y keyframes van en el archivo global nuevo `src/app/theme/styles/_brand.scss`, importado en `styles.scss`:
  - clases `.cc-logo`, `.cc-logo--entrada` y `.cc-logo--hover`;
  - keyframes `cc-logo-trazo`, `cc-logo-revelado` y `cc-logo-aparecer`.

Pantalla de carga (`src/index.html`):
- `#cc-splash`, entre los comentarios `<!-- cc-splash:inicio -->` y `<!-- cc-splash:fin -->`. `npm run brand` reemplaza ese bloque con el SVG del símbolo.
- Los colores salen de custom properties según `data-tema="claro|oscuro"`.
- El script inline solo lee `localStorage['app-theme']` (`'light' | 'dark'`, la clave que ya usa `ThemeService`). No escribe nada.
- `src/app/core/brand/splash.ts` exporta `ocultarSplash()`:
  - agrega la clase `cc-splash--saliendo`;
  - quita el nodo en `transitionend`, o de inmediato si hay reduced motion;
  - `main.ts` la llama en el `then` y en el `catch` del bootstrap.

Manifest (`src/manifest.webmanifest`; `postbuild` completa los valores marcados en cada `build/<idioma>/`):

```json
{
  "name": "CuentaClara — Conciliación bancaria para empresas",
  "short_name": "CuentaClara",
  "description": "CuentaClara es una plataforma web para la conciliación bancaria de empresas: …",
  "lang": "es-AR",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "theme_color": "#0F172A",
  "background_color": "#0F172A",
  "icons": [
    { "src": "assets/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "assets/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "assets/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

- `name` sale de `meta[idioma].title`.
- `description` sale de `meta[idioma].description`.
- `lang` sale de `meta[idioma].ogLocale`, con guion en lugar de guion bajo (`es-AR`, `en-US`, `pt-BR`).

Reglas de la guía (`docs/marca/logo.md`):
- Área de resguardo: la mitad del alto del símbolo en los 4 lados.
- Tamaños mínimos en pantalla: horizontal 120 px de ancho, vertical 64 px de ancho y símbolo 16 px.
- Ícono maskable: el símbolo entra en el círculo central del 80 % (410 px de diámetro sobre 512).

Dependencias nuevas (devDependencies de `packages/angular`): `opentype.js` y `@fontsource/plus-jakarta-sans`.

Scripts npm nuevos: `brand:conceptos`. `brand` ya existe y amplía lo que genera.

## Plan de implementación

**A. Exploración**

1. **Wordmark en trazos (D3, G2):**
   - Instalar `opentype.js` y `@fontsource/plus-jakarta-sans` como devDependencies.
   - Crear `tools/brand/wordmark.mjs`.
   - Prueba manual: `node tools/brand/wordmark.mjs` escribe por consola un SVG con "CuentaClara" que coincide con Plus Jakarta Sans 800 renderizada en el navegador.
   - La app no cambia.
2. **Página de conceptos (D1):**
   - Crear `tools/brand/conceptos.mjs` y el script `brand:conceptos`.
   - Generar `docs/marca/conceptos.html` y `docs/marca/conceptos.png` con los 3 conceptos, en todos los tamaños y contextos de D1. Se usa Playwright con el mismo `launch()` de `generate.mjs`.
3. **Critique y elección (D2, Q1) — puerta:**
   - Pasar `/impeccable critique` por `docs/marca/conceptos.html`, corregir los hallazgos y registrarlos en `docs/impeccable/auditoria.md` (sección "SPEC 04").
   - Mostrarle la captura al usuario y esperar su elección. Hay hasta 2 rondas de ajustes.
   - Crear `docs/marca/logo.md` con la sección "Conceptos": el elegido, el motivo y las rondas usadas.
   - **No se sigue sin una elección.**

**B. Kit y generación**

4. **Fuente única y SVG (D4, G1, S1):**
   - Crear `tools/brand/logo.mjs` con el símbolo elegido, ya refinado, y las composiciones horizontal, vertical y símbolo.
   - Ampliar `generate.mjs` para escribir:
     - los 9 SVG de `src/assets/brand/`;
     - `src/favicon.svg`;
     - `logo-paths.ts`.
   - Correr `npm run brand`. La app sigue igual, salvo el favicon.
5. **Íconos raster y OpenGraph (S1, S2):**
   - `generate.mjs` genera `favicon.ico` (16, 32 y 48), `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` e `icon-maskable-512.png`.
   - Falla si el símbolo del ícono maskable no entra en el círculo del 80 %.
   - `og-image.html` pasa a usar el lockup horizontal, y se regeneran las 3 imágenes.
6. **Web manifest (P2):**
   - Crear `src/manifest.webmanifest` y agregar el `<link rel="manifest">` en `index.html`.
   - Sumar el manifest a los dos `assets` de `angular.json`.
   - Ampliar `postbuild.mjs` para que escriba el manifest de cada idioma y falle si alguno no es JSON válido.

**C. App**

7. **Componente (A1):**
   - Crear `LogoComponent` / `LogoModule` y `_brand.scss`, sin movimiento todavía.
   - Reexportarlo desde `components/index.ts`.
8. **Integración (A2–A5):**
   - Header: el logo horizontal, que pasa a `variante="simbolo"` con `ScreenService.xSmallScreenChanged`.
   - `single-card`: el logo vertical sobre el tagline.
   - `cookie-policy`: el logo horizontal dentro del link a `/`.
   - Eliminar `.cc-wordmark`.
9. **Movimiento (M1, M2):**
   - Agregar `movimiento="entrada"` en `single-card` y `movimiento="hover"` en el header, con los keyframes de `_brand.scss`.
   - Agregar las reglas de `prefers-reduced-motion`.
10. **Pantalla de carga (P1, M3):**
    - Agregar en `src/index.html` el bloque `cc-splash`, que inyecta `npm run brand`, con su estilo y su script inline.
    - Crear `core/brand/splash.ts` y llamar a `ocultarSplash()` desde `main.ts`.

**D. Calidad y documentación**

11. **Critique de la integración (Q1):**
    - Pasar `/impeccable critique` por el header y el login, en ambos temas y a 375 px.
    - Corregir solo estilo y movimiento del logo, y registrar los hallazgos en `docs/impeccable/auditoria.md`.
12. **e2e (Q2):** crear `e2e/marca.spec.ts` con `setupPage`, `seedStorage` y `signedIn` de `e2e/support.ts`, para los criterios marcados como e2e.
13. **Capturas de control (Q3):**
    - Generarlas con un script temporal fuera del repo: el símbolo a 16, 32 y 180 px, el header y el login en ambos temas y el header a 375 px.
    - Dárselas al usuario para que las revise.
14. **Documentación (R1–R3):**
    - Completar `docs/marca/logo.md`: los archivos y cuándo usar cada uno, los colores por tono, el área de resguardo, los tamaños mínimos, los usos incorrectos y la microinteracción del hover.
    - En `README.md` y `README.en.md`: el `<picture>`, la nueva captura `docs/images/login.png` y la descripción de `npm run brand`.
    - Actualizar `CLAUDE.md`.

## Criterios de aceptación

Exploración
- [ ] `docs/marca/conceptos.html` y `docs/marca/conceptos.png` existen y muestran los conceptos A, B y C. Cada uno aparece:
  - a 16, 32, 64 y 180 px;
  - en horizontal sobre `#0F172A` y sobre `#FFFFFF`;
  - en vertical;
  - en la maqueta del header.
- [ ] `docs/marca/logo.md` registra el concepto elegido por el usuario, el motivo y la cantidad de rondas de ajuste (de 0 a 2).
- [ ] `docs/impeccable/auditoria.md` tiene la sección "SPEC 04" con los hallazgos de los dos critiques. Cada hallazgo tiene el estado "Corregido" o "Descartado" con su motivo.

Kit y generación
- [ ] `npm run brand` termina sin errores y genera:
  - los 9 SVG de `src/assets/brand/`;
  - `src/favicon.svg` y `logo-paths.ts`;
  - `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` e `icon-maskable-512.png`;
  - las 3 imágenes `og-image-*.png`.
- [ ] Correr `npm run brand` dos veces seguidas no deja cambios en `git status` en los SVG, `logo-paths.ts` ni `src/index.html`.
- [ ] Ninguno de los 9 SVG ni `src/favicon.svg` contiene `<text`, `font-family` ni `href="http`. Todos tienen `viewBox` y `<title>CuentaClara</title>`.
- [ ] En los 9 SVG, el wordmark usa un solo color: `#FFFFFF` en `fondo-oscuro` y `#0F172A` en `fondo-claro` y `mono`. Los SVG `mono` no usan otro color que `#0F172A`.
- [ ] `favicon.ico` contiene imágenes de 16, 32 y 48 px. `apple-touch-icon.png` mide 180×180, `icon-192.png` 192×192, e `icon-512.png` e `icon-maskable-512.png` 512×512.
- [ ] En `icon-maskable-512.png`, todos los píxeles fuera del círculo central de 410 px de diámetro son `#0F172A`.
- [ ] `tools/brand/og-image.html` ya no contiene `Cuenta<span>Clara</span>`, y las 3 imágenes OG miden 1200×630.

App
- [ ] `SITE_URL=http://localhost:8080 npm run build` termina sin errores, incluidos los de budget.
- [ ] `npx tsc --noEmit -p tsconfig.app.json` termina sin errores, y `npm run lint-angular` no reporta más errores que `main` antes del cambio.
- [ ] `git grep -n "cc-wordmark" -- packages/angular/src` no devuelve resultados.
- [ ] (e2e) Con sesión y ventana de 1280 px, el header contiene un `cc-logo` con `role="img"`, nombre accesible "CuentaClara" y variante horizontal. Con 375 px, la variante es `simbolo`.
- [ ] (e2e) `#/auth/login` muestra el `cc-logo` vertical y el tagline debajo.
- [ ] (e2e) En `#/cookies`, el logo está dentro de un link a `/` con nombre accesible "CuentaClara".
- [ ] Las 4 rutas `/auth/*`, `#/cookies` y una ruta con layout lateral cargan sin errores de consola nuevos, en los 3 idiomas y en ambos temas.
- [ ] `npm run i18n:check` no reporta claves faltantes ni sobrantes.

Movimiento
- [ ] `git diff main -- '*.scss' | grep -E '^\+.*(transition|animation)\s*:' | grep -v 'var(--ease-'` no devuelve líneas.
- [ ] (e2e) En `#/auth/login`, el logo tiene animaciones al cargar (`getAnimations()` no vacío), y la suma de `delay` más `duration` de cada una es de 700 ms o menos.
- [ ] (e2e) Al pasar el mouse sobre el logo del header se ejecuta una animación o transición de 240 ms o menos.
- [ ] (e2e) Con `page.emulateMedia({ reducedMotion: 'reduce' })`:
  - el logo del login no tiene animaciones en curso;
  - el hover del header no anima;
  - la pantalla de carga no pulsa y se retira sin fundido.

Pantalla de carga
- [ ] Cada `build/<idioma>/index.html` contiene `#cc-splash` con el SVG inline y sin referencias externas.
- [ ] (e2e) Con el `main*.js` demorado 1,5 s con `page.route`:
  - `#cc-splash` es visible;
  - con `app-theme=dark`, su fondo es `rgb(2, 6, 23)`;
  - sin `app-theme`, su fondo es `rgb(241, 245, 249)`.
- [ ] (e2e) Cuando `app-root` ya tiene contenido, `#cc-splash` desaparece del DOM en menos de 1 s.

Web manifest
- [ ] Después del build, cada `build/<idioma>/manifest.webmanifest` es JSON válido y cumple:
  - `lang` vale `es-AR`, `en-US` o `pt-BR`;
  - `name` y `description` coinciden con `meta.json` de su idioma;
  - `start_url` es `"./"` y `display` es `"standalone"`;
  - tiene 3 íconos que existen en `build/<idioma>/assets/icons/`.
- [ ] Cada `build/<idioma>/index.html` tiene `<link rel="manifest" href="manifest.webmanifest">`.
- [ ] (e2e) `Page.getAppManifest` (CDP) devuelve `errors` vacío.

e2e
- [ ] `npm run e2e` pasa completo, incluido `e2e/marca.spec.ts`.

Documentación
- [ ] `README.md` y `README.en.md` empiezan con un `<picture>` con `alt="CuentaClara"`:
  - usa `cuentaclara-horizontal-fondo-oscuro.svg` para `prefers-color-scheme: dark`;
  - usa `cuentaclara-horizontal-fondo-claro.svg` en el resto de los casos.
- [ ] `docs/images/login.png` muestra el logo nuevo.
- [ ] `docs/marca/logo.md` documenta:
  - los 9 archivos y cuándo usar cada uno;
  - los colores por tono;
  - el área de resguardo y los tamaños mínimos;
  - al menos 4 usos incorrectos;
  - el concepto elegido;
  - la microinteracción del hover.
- [ ] `CLAUDE.md` documenta:
  - `cc-logo` y sus inputs;
  - `src/assets/brand/`;
  - qué genera `npm run brand`, con `tools/brand/logo.mjs` como fuente;
  - `brand:conceptos`;
  - la pantalla de carga y el manifest por idioma.
- [ ] El usuario revisó las capturas de control: el símbolo a 16, 32 y 180 px, el header y el login en ambos temas y el header a 375 px.

## Decisiones

- **Sí:** explorar 3 conceptos (A "C con check", B "Columnas que cuadran" y C "Cruce") y elegir viéndolos. Lo eligió el usuario.
- **No:** decidir el símbolo a ciegas, ni el monograma "CC", que es más genérico y dice poco del producto.
- **Sí:** hasta 2 rondas de ajustes. Si ninguno convence, el spec se corta antes de tocar la app.
- **No:** rondas sin límite, ni elegir sin poder ajustar.
- **Sí:** wordmark en trazos con Plus Jakarta Sans 800, la fuente de los títulos. Se ve igual en GitHub, en las imágenes y en la app, sin depender de que cargue la fuente.
- **No:** texto vivo con `--font-display` (en GitHub se vería con otra fuente), ni lettering propio, que es más costoso.
- **Sí:** wordmark de un solo color, con el esmeralda solo en el símbolo.
- **No:** el bicolor actual, que suma demasiado verde junto al símbolo.
- **Sí:** componente `cc-logo` con SVG inline más 9 SVG estáticos. El componente adapta el color al fondo, se anima por partes y es accesible.
- **No:** solo archivos con `<img>`.
- **Sí:** kit completo de 9 archivos. Lo eligió el usuario; el vertical se usa en auth.
- **No:** kit estándar de 6 ni mínimo de 3.
- **Sí:** `npm run brand` como única fuente: `logo.mjs` genera los SVG, `logo-paths.ts`, el bloque de la pantalla de carga, los íconos y las imágenes OG.
- **No:** un script descartable con los SVG versionados a mano, porque se desincronizarían.
- **Sí:** `opentype.js` (MIT) y `@fontsource/plus-jakarta-sans` (OFL-1.1). El paquete `@fontsource-variable` solo trae `woff2` variable, y `opentype.js` necesita una instancia estática en `.woff`.
- **No:** fontTools de Python, que suma otra cadena de herramientas.
- **Sí:** entrada animada en auth y hover en el header, con los tokens de `_motion.scss` y con reduced motion. Lo eligió el usuario.
- **No:** dejar el logo estático, ni animarlo al cargar cualquier pantalla con sesión.
- **Sí:** el header muestra solo el símbolo por debajo de 600 px (XSmall), porque ya está cargado de controles.
- **No:** el horizontal en todos los tamaños.
- **Sí:** la pantalla de carga sigue el tema guardado en `app-theme`, con claro por defecto como `ThemeService`. Lo eligió el usuario.
- **No:** siempre azul marino, que era la recomendación.
- **Sí:** pantalla de carga fuera de `<app-root>`, retirada desde `main.ts` con fundido, también si el bootstrap falla.
- **No:** ponerla dentro de `<app-root>`, porque Angular la reemplaza de golpe y sin fundido.
- **Sí:** pantalla de carga sin texto y con `aria-hidden`, porque `index.html` no pasa por i18n.
- **Sí:** un manifest por idioma completado por `postbuild` con los textos de `meta.json`, sin claves nuevas.
- **No:** un manifest fijo en español.
- **Sí:** solo el manifest, sin service worker.
- **No:** una PWA offline, que va en otro spec si hace falta.
- **Sí:** `aria-label="CuentaClara"` sin traducir, porque es un nombre propio.
- **Sí:** el logo del header sigue sin ser un link.
- **No:** cambiar la navegación en este spec.
- **Sí:** el favicon sigue siendo el símbolo sobre un cuadrado azul marino redondeado, y el `.ico` suma 48 px.
- **Sí:** se eliminan los estilos `.cc-wordmark`.
- **No:** dejar estilos muertos.
- **Sí:** calidad con dos critiques de Impeccable, un e2e permanente (`marca.spec.ts`) y capturas de control sin versionar. Lo eligió el usuario.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Ningún concepto convence después de 2 rondas | El spec se corta en el paso 3 sin tocar la app, y queda registrado en `logo.md`. |
| El símbolo no se lee a 16 px | Los conceptos se muestran a 16 y 32 px desde el principio, y hay capturas de control. |
| Android recorta el ícono maskable | El símbolo entra en el 80 % central: el generador lo valida y hay un criterio de píxeles. |
| La pantalla de carga queda pegada si el bootstrap falla | `ocultarSplash()` también corre en el `catch`, y el splash tiene `pointer-events: none` siempre. |
| Hay un salto de color entre la pantalla de carga clara y el login con degradado oscuro | Aceptado: el usuario eligió seguir el tema guardado. El fundido es corto. |
| `opentype.js` 2.x lee mal el WOFF o el kerning | El wordmark se compara con la fuente renderizada en la página de conceptos. Si falla, se usa `opentype.js` 1.3.x. |
| `logo-paths.ts` se edita a mano y queda distinto de `logo.mjs` | Lleva una cabecera de "no editar" y hay un criterio de determinismo (dos corridas sin cambios). |
| Los estilos del logo rompen el budget de 10 kB por componente | Estilos y keyframes en `theme/styles/_brand.scss` (global), como en los SPEC 02 y 03. |
| Una CSP futura bloquea el script inline de la pantalla de carga | Hoy no hay CSP. Queda anotado en `CLAUDE.md`. |
| Los navegadores y las redes sociales cachean el favicon y las imágenes OG viejas | Aceptado: todavía no hay dominio publicado. Se verifica con recarga forzada. |

## Lo que **no** está en este spec

- Service worker, uso offline y aviso propio de instalación.
- Cambios de nombre, tagline, paleta o tipografías.
- El logo del header como link al inicio.
- El logo en el Excel, en los PDF de ejemplo o en Swagger.
- Versiones para imprenta, video o Lottie, y merchandising.
- Rediseño del footer, de la tarjeta de login o de las imágenes OG más allá del logo.
- Traducir el nombre de la marca.
- Registro legal de la marca.

Cada uno de esos puntos, si se hace, va en su propio spec.
