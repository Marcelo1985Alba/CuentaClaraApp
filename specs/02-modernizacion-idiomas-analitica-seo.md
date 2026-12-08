# SPEC 02 — Modernización visual, tres idiomas, analítica con consentimiento y SEO

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-12-08
> **Objetivo:** Modernizar la interfaz de CuentaClara (tipografía, paleta, efectos y animaciones), ofrecerla en español, inglés y portugués, y agregar analítica de producto bloqueada hasta el consentimiento de cookies junto con OpenGraph, robots.txt y sitemap.

## Por qué existe este spec

La interfaz sigue siendo la de la plantilla DevExtreme:
- Usa el azul Fluent y fuentes de Google que se piden sin consentimiento.
- No tiene movimiento y la mayoría de los textos están en inglés.
- `index.html` carga un tracker Matomo de DevExpress que envía datos apenas se abre la app.

Además:
- No hay forma de saber dónde se atascan los usuarios.
- Compartir el enlace no muestra ninguna vista previa.
- Los buscadores no tienen robots.txt ni sitemap.

Por decisión explícita del usuario todo va en un solo spec. La recomendación había sido dividirlo en diseño, privacidad/analítica, SEO e idiomas.

## Alcance

**Incluido:**

Diseño
- **D1 — Tipografía autoalojada:** Plus Jakarta Sans para títulos e Inter para texto, tablas y números, con `@fontsource-variable/plus-jakarta-sans` y `@fontsource-variable/inter`. Se eliminan de `index.html` los links a Google Fonts y el truco `body::after { font-family: 'Inter' }`.
- **D2 — Paleta "Esmeralda + azul marino":** se aplica al tema DevExtreme Fluent (claro y oscuro), a los tokens propios de `variables-mixin.scss` y a los gráficos (paleta viz registrada).
- **D3 — Restyling de toda la app:** las 18 rutas existentes cambian de estilo **sin cambiar estructura, componentes ni funcionalidad**:
  - radios, sombras, espaciado y encabezados de página;
  - header y menú lateral en azul marino, con el ítem activo en esmeralda;
  - footer propio: "© CuentaClara" más los links "Política de cookies" y "Preferencias de cookies", en lugar de "Developer Express Inc.".
- **D4 — Pantallas de autenticación** (login, registro, recuperar y cambiar contraseña):
  - fondo con degradado azul marino → esmeralda animado en bucle lento;
  - tarjeta con efecto vidrio (`backdrop-filter: blur`, con fondo opaco si no hay soporte);
  - logotipo tipográfico "CuentaClara" y el tagline "Conciliación bancaria para empresas" (traducido).

Movimiento (nativo, sin librerías de animación; todo respeta `prefers-reduced-motion`)
- **M1 — Easing:** tokens de curva y duración, y toda transición nueva los usa. La curva principal "sale rápido y frena suave" es `cubic-bezier(0.22, 1, 0.36, 1)`.
- **M2 — Stagger:** entrada en cascada, 40 ms por elemento.
  - Con la animación Angular `listStagger`, en las listas `*ngFor` de `task-list-kanban`, `card-opportunities`, `card-notes`, `card-messages`, `profile-card`, `contact-panel` y `user-panel-edit`.
  - Con la clase CSS `.cc-stagger`, en los grupos estáticos: tarjetas de Analytics (dashboard, sales report, geography), campos de las pantallas de autenticación y bloques de los detalles de CRM y Planning.
- **M3 — Spring:** curva de resorte con CSS `linear()`, y `cubic-bezier(0.34, 1.56, 0.64, 1)` donde no hay soporte. Se aplica a:
  - hover y presión de tarjetas y botones;
  - entrada del cartel de cookies;
  - apertura de los paneles laterales (`user-panel-edit`, `contact-panel`, `right-side-panel`);
  - cierre de cada Morph.
- **M4 — Morph** con la View Transitions API. Sin soporte, el destino se abre sin animación. Son cuatro puntos:
  - **(a)** El botón de `right-side-panel` en Planning → Scheduler se estira hasta convertirse en el panel de la agenda.
  - **(b)** "Add Role" → popup "Nuevo rol" (`form-popup`).
  - **(c)** "Add User" → popup "El alta de usuarios estará disponible próximamente". Reemplaza el `throw new Error('Method not implemented.')` de `addUser()`.
  - **(d)** Fila → panel de detalle, en la grilla de usuarios (`user-panel-edit`) y en la de contactos de CRM (`contact-panel`).
- **M5 — Transiciones entre páginas:** se agrega `enableViewTransitions: true` en `RouterModule.forRoot`. Solo se anima el área de contenido (`view-transition-name: cc-page`): fundido más desplazamiento de 8 px.
- **M6 — Microinteracciones:**
  - elevación al pasar el mouse en tarjetas y tiles;
  - presión con resorte en botones;
  - hover suave en filas de grilla;
  - anillo de foco visible animado en esmeralda.
- **M7 — Skeleton loaders:** en las grillas de usuarios y roles, mientras el `DataSource` está cargando (`loadingChanged`). El load panel de DevExtreme se desactiva en esas grillas.

Idiomas
- **I1 — `@angular/localize`:**
  - El idioma fuente es el español: los textos en inglés de la plantilla se reescriben en español en el código.
  - Las traducciones `en` y `pt` (portugués de Brasil) las genera Claude y el equipo las revisa.
- **I2 — Se traduce toda la UI del front:** las 18 rutas (incluidas las etiquetas de CRM, Planning y Analytics), el menú, los `notify`, el cartel y la política de cookies, y la imagen OpenGraph. También los mensajes, fechas y números de DevExtreme (`loadMessages` y `locale`).
- **I3 — Un build por idioma** en `/es/`, `/en/` y `/pt/`. La raíz `/` es una página mínima que redirige: primero a `cc-lang`, si no al idioma del navegador y si no a `es`.
- **I4 — Selector de idioma** en el header y en las pantallas de autenticación. Guarda la elección en `localStorage['cc-lang']` y navega a `/<idioma>/#<misma ruta>`, conservando la sesión.

Privacidad y analítica
- **P1 — Se elimina el script de Matomo de DevExpress** de `index.html`.
- **P2 — Cartel de cookies:**
  - Botones "Aceptar" y "Rechazar" con el mismo peso visual.
  - La elección se recuerda 12 meses.
  - Se vuelve a abrir con "Preferencias de cookies" desde el footer y desde las pantallas de autenticación.
- **P3 — Página pública "Política de cookies"** en `#/cookies`, sin sesión:
  - Lista la cookie `AuthToken`, las cookies `_ga*` y las claves de localStorage.
  - Lleva los marcadores `[RAZÓN SOCIAL]`, `[CUIT]` y `[EMAIL DE CONTACTO]` y una nota de "revisar con asesor legal".
- **P4 — Google Analytics 4:**
  - `gtag.js` **no se descarga** hasta que el usuario acepta.
  - El Measurement ID se configura en `environment.gaMeasurementId`. Si está vacío, la analítica queda desactivada aunque se acepte.
- **P5 — Eventos de producto:** se envían los de la tabla del Modelo de datos. Los eventos ocurridos antes del consentimiento se descartan, no se encolan.
- **P6 — Sin identificación:**
  - Sin `user_id`, nombres, emails, valores de campos ni ids en las URLs.
  - `allow_google_signals` y `allow_ad_personalization_signals` en `false`.
- **P7 — Logout:** conserva el consentimiento, el idioma y el tema. Hoy `AuthService.clearSessionData()` hace `localStorage.clear()`; pasa a borrar solo `currentUser` y `token`.

SEO
- **S1 — Metadatos por idioma:**
  - `title`, `description` y `theme-color` (`#0F172A`).
  - Favicon nuevo: `favicon.svg`, `favicon.ico` y `apple-touch-icon.png`.
  - OpenGraph, Twitter card (`summary_large_image`) y `hreflang`.
- **S2 — Imagen OpenGraph** de 1200×630 por idioma, con la paleta, el logotipo tipográfico y el tagline. Se diseña en HTML y se exporta con Playwright.
- **S3 — `robots.txt` y `sitemap.xml`** en la raíz del sitio, generados en el build a partir de `SITE_URL`.
- **S4 — Google Search Console:** los pasos para verificar la propiedad y enviar el sitemap quedan documentados en el README. Se hacen a mano cuando exista el dominio.

Calidad y documentación
- **Q1 — Tests e2e permanentes** con Playwright en `packages/angular/e2e`, para el consentimiento y la analítica (`npm run e2e`). La API va mockeada y `gtag.js` stubeado.
- **Q2 — Documentación:**
  - `README.md` y `README.en.md` actualizados, con nuevas capturas de login, usuarios y roles.
  - `CLAUDE.md` actualizado.

**Fuera de alcance (para specs futuros):**

- Alta real de usuarios: "Add User" solo muestra el aviso de próximamente.
- Reorganizar layouts o cambiar componentes de las páginas (el D3 es solo estilo y movimiento).
- Panel de detalle de roles: hoy la fila de roles no abre nada y sigue igual.
- Traducir los mensajes de la API (siguen en español) y los datos demo de DevExpress.
- Guardar el idioma en el perfil del usuario (BD).
- Grabaciones de sesión y mapas de calor: GA4 no los ofrece.
- Validar tamaño o tipo de la foto en `form-photo`.
- Landing pública, quitar el hash routing, SSR o prerender.
- Meta de verificación de Search Console en `index.html`. Se verifica por DNS o por archivo, a mano.
- Deploy, dominio y alta real en Search Console.
- Revisión legal de la política de cookies.
- Tests e2e permanentes de animaciones e idiomas: se verifican con scripts temporales.
- Corregir el ítem del menú "Contact Details" (`/admin-user-details`, una ruta que no existe): solo se traduce.

## Modelo de datos

```ts
// localStorage['cc-consent']
interface ConsentRecord {
  version: 1;                        // si cambia, se vuelve a preguntar
  analytics: 'granted' | 'denied';
  decidedAt: string;                 // ISO 8601; vence a los 365 días → se vuelve a preguntar
}

// localStorage['cc-lang']
type AppLang = 'es' | 'en' | 'pt';
```

```ts
// src/environments/environment.ts y environment.prod.ts
export const environment = {
  production: false,                 // true en .prod.ts
  apiUrl: 'https://localhost:7062',
  gaMeasurementId: '',               // 'G-XXXXXXXXXX'; vacío = analítica desactivada
};
// src/environments/environment.e2e.ts (solo tests): igual que desarrollo + gaMeasurementId: 'G-TEST000000'
```

Eventos de GA4 (nombres y valores en inglés `snake_case`; ningún parámetro lleva datos personales):

| Evento | Parámetros | Dónde se emite |
| --- | --- | --- |
| `page_view` | `page_location` (origen + `/<idioma>` + plantilla de la ruta, sin `#` ni ids, p. ej. `/es/auth/change-password/:recoveryCode`), `page_title` (plantilla de la ruta), `app_locale` | `AnalyticsService`, en cada `NavigationEnd` |
| `login_attempt` | — | `login-form` |
| `login_success` | — | `login-form` |
| `login_error` | `reason`: `invalid_credentials` \| `server` \| `network` | `login-form` |
| `api_error` | `endpoint` (ruta relativa a `apiUrl`, GUIDs y números → `:id`, sin query), `method`, `status` | `AuthInterceptor` (excluye la API demo de DevExpress) |
| `user_save` | `result`: `ok` \| `error` | `user-panel-edit` |
| `role_create` | `result`: `ok` \| `error` | `admin-roles-list` |
| `form_validation_error` | `form`: `login` \| `user` \| `role`, `field` (nombre del campo, nunca su valor) | formularios de login, usuario y rol |
| `photo_upload` | `result`: `ok` \| `error`, `reason`: `server` \| `network` | `form-photo` |

Configuración de gtag: `send_page_view: false`, `allow_google_signals: false`, `allow_ad_personalization_signals: false`.

i18n (`angular.json`):

```json
"i18n": {
  "sourceLocale": "es",
  "locales": {
    "en": { "translation": "src/locale/messages.en.json" },
    "pt": { "translation": "src/locale/messages.pt.json" }
  }
}
```

- `build.options`: `"localize": true` y `"i18nMissingTranslation": "error"`. Durante los pasos 4–5 vale `"warning"`.
- Configuraciones `development` (`localize: ["es"]`), `en` y `pt` para servir un idioma por vez.
- Origen extraído en `src/locale/messages.json`; formato JSON.
- `pt` es el locale CLDR de Angular, que corresponde al portugués de Brasil.

Paleta (`src/app/theme/styles/_palette.scss`):

| Token | Claro | Oscuro |
| --- | --- | --- |
| Primario (acento DevExtreme) | `#059669` (hover `#047857`) | `#34D399` |
| Estructura (header y menú) | `#0F172A` | `#0F172A` |
| Acento, alertas y diferencias (`warning`) | `#F59E0B` | `#F59E0B` |
| Éxito / Error | `#16A34A` / `#DC2626` | `#16A34A` / `#DC2626` |
| Fondo / Superficie | `#F1F5F9` / `#FFFFFF` | `#020617` / `#0F172A` |
| Texto | `#0F172A` | `#E2E8F0` |

Tokens de movimiento (`src/app/theme/styles/_motion.scss`, como custom properties en `:root`):

```scss
--ease-out: cubic-bezier(0.22, 1, 0.36, 1);       // sale rápido y frena suave
--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1); // fallback
@supports (transition-timing-function: linear(0, 1)) { :root { --ease-spring: linear(/* resorte */); } }
--dur-fast: 150ms; --dur-base: 240ms; --dur-slow: 420ms; --stagger-step: 40ms;
```

Plantillas de SEO y de build (`packages/angular/tools/`):
- `seo/meta.json`: `title`, `description`, `ogLocale` (`es_AR` / `en_US` / `pt_BR`) y `ogImageAlt` por idioma.
- `seo/robots.txt`, `seo/sitemap.xml` y `seo/root-index.html` (página de redirección de la raíz), con los marcadores `__SITE_URL__` y `__BUILD_DATE__`.
- `postbuild.mjs`:
  - exige `SITE_URL` (URL absoluta; se le quita la barra final);
  - completa `__SITE_URL__` y `__LOCALE__` en cada `build/<idioma>/index.html` y reemplaza los metadatos en inglés y portugués;
  - escribe `build/index.html`, `build/robots.txt` y `build/sitemap.xml`.
- `brand/og-image.html` y `brand/generate.mjs`: generan `src/assets/og/og-image-{es,en,pt}.png`, `src/favicon.ico` y `src/assets/icons/apple-touch-icon.png` a partir de `src/favicon.svg`.
- `i18n/check-translations.mjs`: compara las claves de `messages.json` con las de `en` y `pt`.

Archivos nuevos principales:
- `core/consent/consent.service.ts`
- `core/analytics/analytics.service.ts` y `core/analytics/normalize.ts`
- `core/motion/morph.service.ts`, `core/motion/animations.ts` y `core/motion/reduced-motion.ts`
- `components/utils/cookie-consent/`, `components/utils/language-switcher/` y `components/utils/grid-skeleton/`
- `pages/cookie-policy/cookie-policy.component.ts`
- `theme/viz-palette.ts`, `theme/styles/dx-theme-light.scss` y `theme/styles/dx-theme-dark.scss`

Todos siguen el patrón del repo: NgModule en el mismo `.ts` y reexportado desde `components/index.ts`.

Dependencias nuevas:
- `@fontsource-variable/inter`, `@fontsource-variable/plus-jakarta-sans` y `@angular/localize@^17`.
- De desarrollo: `@playwright/test` y `http-server`.

Scripts npm nuevos en `packages/angular`: `start:en`, `start:pt`, `extract-i18n`, `i18n:check`, `brand`, `serve:build`, `e2e` y `postbuild` (lo ejecuta `npm run build` automáticamente).

## Plan de implementación

**A. Base visual**

1. **Limpieza de `index.html` y fuentes (D1, P1):**
   - Quitar Matomo, los links de Google Fonts y el truco `body::after`.
   - Instalar los dos paquetes `@fontsource-variable` e importarlos en `styles.scss`.
   - Crear los tokens `--font-sans` (Inter) y `--font-display` (Plus Jakarta Sans), y reemplazar `'Roboto'`/`'Inter'` de `variables.scss` y `styles.scss`.
   - Pasar la fuente al tema Fluent (`$base-font-family`).
2. **Paleta y tema (D2):**
   - Crear `_palette.scss` y los bundles propios `dx-theme-light.scss` y `dx-theme-dark.scss`, que usan los módulos Fluent con `with ($base-accent, …)`.
   - En `angular.json`, reemplazar `dx.fluent.blue.*.compact.scss` manteniendo los `bundleName` `theme-light` y `theme-dark`, de los que depende `ThemeService`.
   - Hacer que `variables-mixin.scss` use la misma paleta.
   - Registrar la paleta viz `cuentaclara` en `theme/viz-palette.ts` y aplicarla.
3. **Tokens de movimiento y microinteracciones (M1, M6):**
   - Crear `_motion.scss` con los tokens, los keyframes (`cc-fade-up`, `cc-shimmer`, `cc-gradient`) y las utilidades (`.cc-hover-lift`, `.cc-press`, `.cc-stagger`).
   - Agregar el foco visible animado.
   - Agregar la regla global `@media (prefers-reduced-motion: reduce)`, que anula animaciones y transiciones e incluye `::view-transition-*`.
   - Aplicar las microinteracciones a tarjetas, tiles, botones y filas de grilla.

**B. Idiomas**

4. **Infraestructura i18n (I1, I3):**
   - `ng add @angular/localize`, más la configuración `i18n` y `localize` de `angular.json` con `i18nMissingTranslation: "warning"`.
   - Scripts `start` (es), `start:en`, `start:pt` y `extract-i18n`.
   - En `main.ts`: `loadMessages` de DevExtreme (`es.json`, `pt.json`) y `locale($localize.locale)`.
   - La app sigue funcionando en `es`.
5. **Textos en español y marcados (I2):**
   - Reescribir en español todos los textos en inglés de templates y TS: menú, `notify`, labels de `dx-form`, toolbars y títulos de gráficos.
   - Marcarlos con `i18n`, `i18n-<atributo>` y `$localize`.
   - Ejecutar `npm run extract-i18n` para generar `messages.json`.
6. **Traducciones (I1, I2):**
   - Crear `messages.en.json` y `messages.pt.json` completos.
   - Pasar a `i18nMissingTranslation: "error"`.
   - Agregar `i18n:check`.
   - `npm run build` genera los tres idiomas.
7. **Selector y redirección de la raíz (I3, I4):**
   - Crear `LanguageSwitcherComponent`, en el header junto al `theme-switcher` y en la tarjeta de auth. Guarda `cc-lang` y navega conservando el hash. En desarrollo avisa con un `notify` que cada idioma se sirve con `start:<idioma>`.
   - Crear `tools/postbuild.mjs` (por ahora solo copia `seo/root-index.html` a `build/index.html`) y el script `serve:build`.

**C. Movimiento**

8. **Transiciones de página (M5):** `enableViewTransitions: true` en `app-routing.module.ts`, `view-transition-name: cc-page` en `.content` y las animaciones `::view-transition-old/new(cc-page)` con los tokens.
9. **Stagger (M2):**
   - Importar `BrowserAnimationsModule` en `AppModule`.
   - Crear `listStagger` en `core/motion/animations.ts` y aplicarla a las 7 listas `*ngFor` listadas en el Alcance.
   - Aplicar `.cc-stagger` a los grupos estáticos.
   - Agregar `@.disabled` en la raíz cuando hay reduced motion.
10. **Spring y skeleton (M3, M7):**
    - Aplicar `--ease-spring` en los puntos del M3.
    - Crear `GridSkeletonComponent` y conectarlo a `loadingChanged` de los `DataSource` de usuarios y roles, con `<dxo-load-panel [enabled]="false">`.
11. **Morph (M4):**
    - Crear `MorphService`:
      - asigna `view-transition-name: cc-morph` al origen;
      - ejecuta `document.startViewTransition`;
      - espera a que el destino esté visible (con `onShown` en los `dx-popup`, cuya animación propia se desactiva durante el Morph) y le pasa el nombre;
      - limpia al terminar.
    - Sin API o con reduced motion, solo ejecuta la actualización.
    - Conectar los 4 puntos (a)–(d). `addUser()` abre el popup de "próximamente".

**D. Pantallas**

12. **Autenticación (D4):** fondo degradado animado (pausado con reduced motion), tarjeta de vidrio con fallback opaco, logotipo tipográfico y tagline en `card-auth`/`single-card`, para las 4 rutas `/auth/*`.
13. **Layout (D3):** header y menú en azul marino con el ítem activo esmeralda, footer propio con los dos links (el de "Preferencias de cookies" queda inerte hasta el paso 15) y encabezados de página.
14. **Resto de páginas (D3):** pasar el estilo por las 14 rutas con layout lateral (radios, sombras, espaciado, tarjetas y gráficos con la paleta de marca), sin cambiar la estructura.

**E. Privacidad y analítica**

15. **Consentimiento (P2, P7):**
    - Crear `ConsentService`, con `cc-consent`, versión y vencimiento de 365 días.
    - Crear `CookieConsentComponent` en `app.component.html`, para que aparezca en todas las rutas, con entrada en resorte.
    - Conectar los links "Preferencias de cookies" del footer y de auth.
    - En `AuthService.clearSessionData()`, borrar solo `currentUser` y `token`.
16. **Política de cookies (P3):** `CookiePolicyComponent` en la ruta `cookies`, sin guard, con layout simple propio (logotipo, contenido y "volver") y el texto base traducido con los marcadores.
17. **GA4 (P4, P6):**
    - Agregar `gaMeasurementId` en los environments y crear `environment.e2e.ts` más la configuración `e2e` de `angular.json` (build y serve, solo `es`).
    - Crear `AnalyticsService`:
      - inyecta `gtag.js` solo con consentimiento e ID;
      - configura gtag según el Modelo de datos y emite `page_view` normalizado;
      - si se revoca, borra las cookies `_ga*` y recarga;
      - si el script falla (por ejemplo, por un bloqueador), queda inactivo sin errores.
18. **Eventos (P5):** emitir los eventos de la tabla desde `login-form`, `AuthInterceptor`, `user-panel-edit`, `admin-roles-list`, los formularios (`form_validation_error`) y `form-photo`, con la normalización de `core/analytics/normalize.ts`.

**F. SEO**

19. **Marca (S1, S2):** crear `src/favicon.svg` y `tools/brand/og-image.html`. Con `npm run brand` se generan las 3 imágenes OpenGraph de 1200×630, `favicon.ico` y `apple-touch-icon.png`.
20. **Metadatos, robots y sitemap (S1, S3):**
    - En `src/index.html`: `title`, `description`, `theme-color`, favicons, OpenGraph, Twitter y `hreflang`, con los valores en español y los marcadores `__SITE_URL__` y `__LOCALE__`.
    - Completar `postbuild.mjs`:
      - exige `SITE_URL`;
      - completa los metadatos por idioma desde `meta.json`;
      - genera `robots.txt` y `sitemap.xml` (3 `<url>` con `xhtml:link` a `es`, `en`, `pt` y `x-default` = `/`) en `build/`.

**G. Tests y documentación**

21. **e2e (Q1):**
    - Instalar `@playwright/test` y crear `e2e/playwright.config.ts` (`webServer`: `ng serve --configuration e2e --port 4300`) y `e2e/consent-analytics.spec.ts`.
    - Los tests mockean la API con `page.route` y stubean `googletagmanager.com/gtag/js`.
    - Cubren los criterios de "Privacidad y analítica".
    - Agregar el script `e2e`.
22. **Documentación (Q2, S4):**
    - En `README.md` y `README.en.md`:
      - Configuración: `gaMeasurementId` y `SITE_URL`.
      - Idiomas: extracción, `start:<idioma>` y `serve:build`.
      - Analítica y privacidad, y tests e2e.
      - SEO y Search Console: verificar la propiedad por DNS o archivo y enviar `<SITE_URL>/sitemap.xml`.
      - Estado del proyecto.
      - Nuevas capturas en español de login, usuarios y roles.
    - Actualizar `CLAUDE.md` con lo mismo.

## Criterios de aceptación

Build y calidad
- [x] `SITE_URL=https://cuentaclara.example npm run build` (en `packages/angular`) termina sin errores, incluidos los de budget. Genera `build/es/`, `build/en/`, `build/pt/`, `build/index.html`, `build/robots.txt` y `build/sitemap.xml`.
- [x] `npm run build` sin `SITE_URL` falla con un mensaje que nombra la variable.
- [x] `npx tsc --noEmit -p tsconfig.app.json` termina sin errores, y `npm run lint-angular` no reporta más errores que `main` antes del cambio.
- [x] `npm run e2e` pasa completo.

Diseño
- [x] Al abrir `/es/#/auth/login` sin consentimiento, todas las requests van al origen de la app. Ninguna va a `fonts.googleapis.com`, `fonts.gstatic.com`, `matomo.devexpress.com` ni a dominios de Google.
- [x] `document.fonts.check('16px "Inter Variable"')` y `document.fonts.check('600 24px "Plus Jakarta Sans Variable"')` devuelven `true`. El `font-family` computado de los títulos de página es Plus Jakarta Sans y el de las celdas de grilla es Inter.
- [x] `--dx-color-primary` computado vale `#059669` en tema claro y `#34d399` en oscuro, y el header y el menú lateral tienen fondo `#0F172A` en ambos temas.
- [x] Los gráficos de las 3 páginas de Analytics usan la paleta `cuentaclara`.
- [x] Las 18 rutas y `#/cookies` cargan sin errores de consola nuevos en los 3 idiomas y en ambos temas. Se revisa con una captura por ruta, idioma y tema.
- [x] El footer no menciona Developer Express y muestra "© CuentaClara", "Política de cookies" y "Preferencias de cookies".

Movimiento
- [x] `git diff main -- '*.scss' | grep -E '^\+.*(transition|animation)\s*:' | grep -v 'var(--ease-'` no devuelve líneas.
- [x] En Chromium, navegar entre dos rutas del menú crea una View Transition con el grupo `cc-page`.
- [x] En Chromium, los cuatro Morph llaman a `document.startViewTransition` y terminan con el destino visible: scheduler → agenda, "Add Role" → popup, "Add User" → aviso, y fila → panel en usuarios y en contactos.
- [x] Hacer clic en "Add User" ya no lanza ninguna excepción.
- [x] En las listas con stagger, el `animation-delay` (o el retardo de Angular) crece de a 40 ms por elemento.
- [x] Con la respuesta de `GET /api/Users` (y de roles) demorada 2 s con `page.route`, se ve el skeleton y no el load panel de DevExtreme.
- [x] Con `page.emulateMedia({ reducedMotion: 'reduce' })`:
  - `MorphService` no llama a `startViewTransition`;
  - los `::view-transition-*` tienen `animation: none`;
  - el fondo del login no se anima;
  - el stagger y el shimmer tienen duración 0.
- [x] Con `document.startViewTransition` eliminado (navegador sin soporte simulado), la navegación y los cuatro Morph funcionan sin animación.

Idiomas
- [x] `build/es/index.html`, `build/en/index.html` y `build/pt/index.html` tienen `<html lang="es">`, `lang="en"` y `lang="pt"` respectivamente.
- [x] `angular.json` tiene `"i18nMissingTranslation": "error"` y `npm run i18n:check` no reporta claves faltantes ni sobrantes.
- [x] Con `npm run serve:build`:
  - `/` sin `cc-lang` y con el navegador en `pt-BR` redirige a `/pt/`;
  - con `cc-lang=en` redirige a `/en/`;
  - con el navegador en `fr` redirige a `/es/`.
- [x] Elegir "English" en el selector desde `/es/#/admin-users-list` lleva a `/en/#/admin-users-list`, guarda `cc-lang=en` y mantiene la sesión.
- [x] En `/pt/` la grilla muestra los textos de DevExtreme en portugués (el buscador dice "Pesquisar...") y las fechas en `dd/MM/yyyy`. En `/en/` las fechas van en `M/d/yyyy`.
- [x] Recorriendo las 18 rutas y `#/cookies` en `/en/` y `/pt/`, no aparece ninguna etiqueta de UI en otro idioma. Quedan exentos los datos demo de DevExpress y los mensajes de la API.

Privacidad y analítica (cubiertos por `e2e/consent-analytics.spec.ts`)
- [x] **Sin decisión:** el cartel es visible, no hay requests a dominios de Google ni cookies `_ga*`, y `window.dataLayer` es `undefined`.
- [x] **Rechazar:** el cartel se cierra y `cc-consent.analytics` vale `denied`. Después de recargar no reaparece y sigue sin haber requests a Google.
- [x] **Aceptar:**
  - se pide `gtag/js?id=G-TEST000000`;
  - `dataLayer` contiene `config` con `send_page_view: false`, `allow_google_signals: false` y `allow_ad_personalization_signals: false`;
  - contiene un `page_view` cuyo `page_location` no tiene `#`.
- [x] **Login fallido** (login mockeado a 401): se emiten `login_attempt` y `login_error` con `reason: 'invalid_credentials'`, y ningún valor de `dataLayer` contiene el usuario ni la contraseña tipeados.
- [x] **Error de API:** un endpoint mockeado a 500 con un GUID en la URL emite `api_error`, cuyo `endpoint` contiene `:id` y no el GUID.
- [x] **Revocar** desde "Preferencias de cookies" después de aceptar: se borran las cookies `_ga*`, la página se recarga y no hay más requests a Google.
- [x] **Logout:** después del logout, `cc-consent` y `cc-lang` siguen en localStorage.
- [x] **Vencimiento:** con `decidedAt` de hace 366 días, o con otra `version`, el cartel vuelve a aparecer y `gtag.js` no se pide.
- [x] Con `gaMeasurementId` vacío (configuración `development`), aceptar no genera ninguna request a Google.
- [x] "Aceptar" y "Rechazar" tienen el mismo `type`, `stylingMode` y ancho.
- [x] `#/cookies` se abre sin sesión en los 3 idiomas, contiene `[RAZÓN SOCIAL]`, `[CUIT]` y `[EMAIL DE CONTACTO]`, y el cartel y el footer enlazan a ella.

SEO
- [x] `build/robots.txt` contiene exactamente `User-agent: *`, `Allow: /` y `Sitemap: <SITE_URL>/sitemap.xml`.
- [x] `build/sitemap.xml` es XML válido, con 3 `<url>` (`/es/`, `/en/`, `/pt/`). Cada uno tiene `xhtml:link` `hreflang` a `es`, `en`, `pt` y `x-default` (= `/`).
- [x] Cada `build/<idioma>/index.html` tiene:
  - `title`, `description`, `og:title`, `og:description` y `og:url`;
  - `og:locale` (`es_AR` / `en_US` / `pt_BR`);
  - `og:image` absoluta, con `og:image:width=1200` y `og:image:height=630`;
  - `twitter:card=summary_large_image` y alternates `hreflang`.

  Ninguno contiene `__SITE_URL__` ni `__LOCALE__`.
- [x] `src/assets/og/og-image-es.png`, `og-image-en.png` y `og-image-pt.png` existen y miden 1200×630.
- [x] `src/favicon.svg`, `src/favicon.ico` y `src/assets/icons/apple-touch-icon.png` son nuevos y están referenciados en `index.html`.

Documentación
- [x] `README.md` y `README.en.md` documentan `gaMeasurementId`, `SITE_URL`, idiomas, analítica y consentimiento, e2e y los pasos de Search Console, y tienen nuevas capturas de login, usuarios y roles.
- [x] `CLAUDE.md` documenta:
  - i18n: idioma fuente `es`, extracción y un build por idioma;
  - fuentes, paleta y tokens de movimiento;
  - consentimiento y analítica;
  - `postbuild` con `SITE_URL`;
  - e2e.

## Decisiones

- **Sí:** un solo spec con diseño, movimiento, idiomas, privacidad, analítica y SEO. Lo decidió el usuario.
- **No:** dividirlo en tres o cuatro specs, que era la recomendación.
- **Sí:** estilo y movimiento en **toda** la app, sin cambiar la estructura de las páginas.
- **No:** reorganizar layouts, que merece su propio spec.
- **Sí:** Plus Jakarta Sans + Inter autoalojadas con `@fontsource-variable`. No se piden fuentes a Google antes del consentimiento (ni después).
- **No:** Google Fonts, Geist ni Manrope.
- **Sí:** paleta "Esmeralda + azul marino" aplicada con los módulos SCSS de Fluent (`with (...)`), que es el mecanismo de ThemeBuilder sin pasos externos.
- **No:** mantener el azul Fluent, ni la paleta verde azulado o índigo.
- **Sí:** movimiento nativo:
  - View Transitions para Morph **y para el cambio de página**;
  - animaciones Angular para el stagger de listas dinámicas;
  - CSS `linear()` para el resorte.

  En la pregunta, las transiciones de ruta figuraban con animaciones Angular. Se cambia a `enableViewTransitions` del router, que es una línea, anima por snapshot sin pelear con el layout de las grillas DevExtreme y se degrada sin animación.
- **No:** Motion ni GSAP.
- **Sí:** Morph "Add User" → aviso "próximamente", porque no existe el alta de usuarios.
- **No:** implementar el alta en este spec.
- **Sí:** GA4, gratuito, elegido por el usuario.
- **No:** Microsoft Clarity (recomendado por sus grabaciones y mapas de calor), PostHog ni Clarity + GA4.

  Como GA4 no graba sesiones, "enmascarado estricto, sin identificar" se traduce en: sin `user_id`, sin datos personales en los eventos, sin señales de Google y con rutas normalizadas.
- **Sí:** `gtag.js` no se carga hasta aceptar, y los eventos previos se descartan.
- **No:** Consent Mode v2 cargando gtag de entrada (envía pings sin cookies antes de aceptar), ni encolar eventos previos al consentimiento.
- **Sí:** `page_location` armado con la plantilla de la ruta, sin `#` ni ids, para que GA4 distinga las páginas del hash routing y no reciba el código de recuperación de contraseña.
- **Sí:** cartel con Aceptar y Rechazar del mismo peso, recordado 12 meses, con preferencias en el footer.
- **No:** categorías ni solo un botón "Aceptar".
- **Sí:** quitar Matomo de DevExpress.
- **No:** dejarlo, ni siquiera detrás del consentimiento.
- **Sí:** política de cookies con marcadores visibles para los datos legales, en la ruta neutra `#/cookies`, que es la misma en los 3 idiomas.
- **Sí:** el logout ya no hace `localStorage.clear()`, para que el consentimiento, el idioma y el tema sobrevivan.
- **Sí:** `@angular/localize`, elegido por el usuario: un build por idioma en `/es/`, `/en/` y `/pt/`, y el selector recarga en la otra carpeta.
- **No:** Transloco (recomendado, cambia de idioma en caliente) ni ngx-translate.
- **Sí:** español como idioma fuente (convención del proyecto), los ids de locale `es`, `en` y `pt` (`pt` = Brasil) y JSON como formato de traducción.
- **Sí:** el idioma se elige con el navegador y un selector, guardado en localStorage.
- **No:** fijo en español, ni guardado en la BD.
- **Sí:** traducir toda la UI del front, incluidos los mensajes y formatos de DevExtreme.
- **No:** traducir los mensajes de la API, que tocaría el backend.
- **Sí:** las traducciones `en` y `pt` las genera Claude, el equipo las revisa y el build falla si falta una clave.
- **Sí:** la raíz `/` redirige y el sitemap lista `/es/`, `/en/` y `/pt/` con `hreflang` y `x-default` = `/`. Es la "raíz del sitio" elegida por el usuario, aplicada a cada idioma.
- **No:** landing pública ni quitar el hash.
- **Sí:** `SITE_URL` inyectado por `postbuild` con marcadores, y el build falla si falta.
- **No:** reemplazar un placeholder a mano.
- **Sí:** imagen OpenGraph generada con la marca, una por idioma porque lleva texto.
- **No:** una captura de la app, ni una imagen aportada por el equipo.
- **Sí:** `html lang`, metadatos en el idioma de cada build, `theme-color` y favicon nuevo.
- **No:** meta de verificación de Search Console; se verifica por DNS o archivo.
- **Sí:** tests e2e permanentes solo para el consentimiento y la analítica, con la API mockeada y gtag stubeado (no dependen del backend ni de Google).
- **No:** e2e permanentes de animaciones e idiomas, ni guardar capturas antes/después en el repo.
- **Sí:** el evento `photo_upload` usa `reason` `server` o `network`, porque `form-photo` no valida tamaño ni tipo (solo `accept="image/*"`). Agregar esa validación queda fuera de alcance.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El spec es muy grande (22 pasos en 7 bloques) y una revisión puede quedar a medias | Cada paso deja la app funcionando. Se puede cortar al final de cualquier bloque (A–G). |
| Quedan textos sin marcar para traducir, que aparecen en español en `/en/` o `/pt/` | Recorrer las 18 rutas por idioma con capturas (criterio de aceptación) y correr `i18n:check`. |
| Con `@angular/localize`, `ng serve` sirve un solo idioma y el selector no puede cambiarlo en desarrollo | `start:en` y `start:pt`, aviso con `notify` en desarrollo, y `serve:build` para probar el sitio completo. |
| El build tarda unas 3 veces más (un bundle por idioma) | Aceptado. En desarrollo se compila un solo idioma. |
| View Transitions o `linear()` no están disponibles en navegadores viejos | Fallback sin animación y `cubic-bezier`; ya hay criterios que lo verifican. |
| `dx-popup` y los paneles de DevExtreme tienen animaciones propias que chocan con el Morph | Desactivarlas durante el Morph y esperar `onShown` antes de nombrar el destino. |
| El budget `anyComponentStyle` (error a 10 kB) se rompe con estilos de animación | Los tokens, keyframes y utilidades van en estilos globales (`_motion.scss`), no por componente. |
| Un bloqueador de anuncios impide cargar `gtag.js` | `AnalyticsService` queda inactivo sin errores ni reintentos. |
| `npm run build` desde la raíz (`--workspaces`) ahora exige `SITE_URL` | Documentarlo. Para pruebas locales se usa `SITE_URL=http://localhost:8080`. |
| La política de cookies se publica con los marcadores sin completar | Los marcadores quedan resaltados y el README lo lista como pendiente antes de publicar. |
| Las traducciones automáticas tienen errores de tono o de dominio contable | El equipo las revisa antes de publicar. Los JSON son fáciles de revisar. |
| La configuración `e2e` y Playwright necesitan descargar un navegador | Documentar `npx playwright install chromium` en el README. |

## Lo que **no** está en este spec

- Alta real de usuarios y panel de detalle de roles.
- Reorganizar layouts o componentes de las páginas.
- Traducir los mensajes de la API y los datos demo; guardar el idioma en la BD.
- Grabaciones de sesión y mapas de calor; validar tamaño o tipo de la foto.
- Landing pública, quitar el hash routing, SSR o prerender.
- Meta de verificación, deploy, dominio y alta real en Search Console.
- Revisión legal de la política de cookies.
- Tests e2e permanentes de animaciones e idiomas.
- Corregir el ítem de menú "Contact Details".

Cada uno de esos puntos, si se hace, va en su propio spec.
