# SPEC 05 — Login moderno, responsive y sin scroll

> **Estado:** Aprobado
> **Depende de:** SPEC 01, SPEC 02, SPEC 03, SPEC 04
> **Fecha:** 2026-12-09
> **Objetivo:** Rediseñar el login de CuentaClara como una pantalla dividida, responsive y sin scroll, con un panel de marca animado, errores dentro del formulario y un "Recordarme" que funcione, y llevar ese marco a las 4 rutas `/auth/*`.

## Por qué existe este spec

El login actual (`#/auth/login`) es la tarjeta de vidrio del SPEC 02 con el logo vertical del SPEC 04. Tiene estos problemas:
- **Scroll:** todo vive dentro de un `dx-scroll-view`. Con 900 px de alto entra justo, pero en una notebook de 768 px o en un celular aparece scroll.
- **Elementos que no funcionan:**
  - "Recordarme" no se usa en ningún lado;
  - "Crear una cuenta" lleva a un stub de la plantilla;
  - "Iniciar sesión con Google / Microsoft" son botones sin acción, y también están en `#/auth/create-account`.
- **Detalles rotos:**
  - la contraseña viene cargada con `value: 'password'`;
  - el botón para ver la contraseña usa el ícono `info`;
  - quedan `console.log` de depuración.
- **Errores:** cualquier falla muestra el toast "Error en credenciales", incluso si el servidor no responde.

El usuario pidió un login moderno y profesional, como el de las mejores apps del mercado, con animaciones, efectos y transiciones actuales, sin scroll vertical ni horizontal y responsive.

## Alcance

**Incluido:**

Marco de autenticación (las 4 rutas `/auth/*` comparten `SingleCardComponent`)
- **L1 — Pantalla dividida responsive** en 3 tramos de ancho:
  - **1024 px o más (escritorio):**
    - a la izquierda, el panel de marca;
    - a la derecha, el panel del formulario.
  - **600 a 1023 px (tablet):**
    - arriba, una franja de marca con el logo y el titular, sin la escena;
    - debajo, el panel del formulario.
  - **Menos de 600 px (celular):**
    - sin panel de marca;
    - el formulario a pantalla completa, con el logo arriba y una aurora suave de fondo.
- **L2 — Sin scroll en el rango soportado:**
  - **Sin scroll vertical:**
    - desde 600 px de ancho, con 540 px de alto o más;
    - de 360 a 599 px de ancho, con 640 px de alto o más.
    - El techo es 2560×1440.
  - **Sin scroll horizontal nunca**, desde 320 px de ancho (WCAG 1.4.10).
  - **Por debajo del piso** (celular apaisado, zoom del 200 % o más), el marco habilita el scroll vertical como último recurso.
  - Antes de llegar al piso, el contenido se compacta: se oculta la escena, después el titular de la franja y se reducen los espacios.
- **L3 — Tema:**
  - El panel de marca es azul marino en los dos temas.
  - El panel del formulario sigue `localStorage['app-theme']` (`light` | `dark`) a través de `ThemeService.isDark`.
  - En celular, el fondo usa los colores de la pantalla de carga del SPEC 04: `#F1F5F9` en claro y `#020617` en oscuro.
- **L4 — Panel de marca** (escritorio):
  - `cc-logo` horizontal, en tono fondo oscuro y con `movimiento="entrada"`;
  - el titular "Cada acreditación, explicada.";
  - debajo, el tagline actual "Conciliación bancaria para empresas";
  - la escena animada (E1).
- **L5 — Panel del formulario:**
  - el selector de idioma arriba a la derecha, con contraste AA sobre su fondo en los 3 tramos;
  - el título de la ruta y su descripción (los de `UnauthenticatedContentComponent`, sin cambios);
  - el formulario;
  - al pie, los links "Política de cookies" y "Preferencias de cookies".
- **L6 — Los otros 3 formularios** (crear cuenta, recuperar y cambiar contraseña):
  - entran en el marco nuevo;
  - solo cambian lo necesario para entrar sin scroll y verse coherentes: `labelMode="floating"` y espaciado;
  - no cambian sus campos, sus textos ni su lógica (siguen siendo stubs).
  - En crear cuenta se quita `<app-login-oauth>`.

Escena del panel de marca
- **E1 — "La liquidación que cuadra":** mini escena decorativa con `aria-hidden="true"`.
  - 4 renglones de una liquidación ficticia entran uno por uno.
  - Cada renglón recibe el chip de su categoría.
  - El neto acreditado cuenta hasta su valor y termina en "Diferencia $ 0,00 ✓".
  - Se reproduce **una sola vez** al montarse, en 5 s o menos, y queda quieta en el estado final (WCAG 2.2.2 sin botón de pausa).
  - Con reduced motion aparece directo en el estado final.

Formulario de login
- **F1 — Contenido, en este orden:**
  1. Usuario.
  2. Contraseña, con el botón de ojo.
  3. Una fila con "Recordarme" a la izquierda y "¿Olvidaste tu contraseña?" a la derecha.
  4. El botón "Iniciar sesión", a todo el ancho.
- **F2 — Se quitan:**
  - el botón "Crear una cuenta" y `<app-login-oauth>` (con su separador "o");
  - el valor inicial `'password'` de la contraseña;
  - los `console.log` de depuración y el `import { error } from 'console'`.
- **F3 — Campos vivos:**
  - `dx-form` con `labelMode="floating"` (etiquetas flotantes) y el anillo de foco esmeralda del SPEC 02.
  - El ojo es un SVG propio: la barra diagonal se dibuja o se borra con `stroke-dashoffset`.
  - El ojo tiene `aria-label` "Mostrar contraseña" / "Ocultar contraseña" y `aria-pressed`.
- **F4 — Botón con estados:** `inicial` → `cargando` (indicador dentro del botón) → `exito` (check trazado), y recién entonces se navega. Si hay un error, vuelve a `inicial`.
- **F5 — Errores dentro del formulario:**
  - Un mensaje con `role="alert"` entre el título y los campos.
  - Según la respuesta, 4 mensajes: credenciales (401), sin conexión (status 0), servidor (5xx) y otro.
  - El formulario hace una sacudida corta, que no ocurre con reduced motion.
  - Con 401 se vacía la contraseña y recibe el foco.
  - El mensaje desaparece al editar cualquier campo.
  - Se deja de usar `notify` en el login.
  - Los eventos de analítica (`login_attempt`, `login_success`, `login_error`) no cambian.
- **F6 — "Recordarme"** arranca **desmarcado**:
  - **Marcado:**
    - la cookie `AuthToken` dura `JwtSettings:DurationInMinutes`, como hoy;
    - `currentUser` va a `localStorage`.
  - **Desmarcado:**
    - la cookie es de sesión (sin `Expires`) y el navegador la borra al cerrarse;
    - `currentUser` va a `sessionStorage`.
  - La duración del JWT no cambia en ningún caso.

Backend
- **B1 — `LoginDto.RememberMe`** (`bool`, `false` por defecto). `UsersController.Login` solo asigna `Expires` a la cookie si viene en `true`. El logout no cambia: borra la cookie con las mismas opciones, sea persistente o de sesión.

Sesión en el front
- **S1 — Lectura y escritura de `currentUser` centralizadas** en un helper que lee primero `sessionStorage` y después `localStorage`. Lo usan:
  - `AuthService` (`loggedIn`, `logIn` y `clearSessionData`);
  - `auth.interceptor.ts` (ante un 401);
  - `app-header.component.ts`.
- **S2 — Política de cookies:** se actualizan los textos de `AuthToken` (duración) y de `currentUser` (dónde se guarda), traducidos.

Movimiento (todo con `var(--ease-...)` y `var(--dur-...)`, nativo y sin dependencias nuevas; con `prefers-reduced-motion: reduce` no se anima nada)
- **M1 — Aurora con grano:**
  - degradados mesh sobre azul marino, animados con `@property` en un bucle lento (ciclo de 16 s o más);
  - textura de ruido SVG estática con opacidad de 0,06 o menos;
  - reemplaza `.auth-bg` y `cc-gradient`;
  - sin canvas ni WebGL;
  - sin soporte de `@property`, queda el degradado quieto.
- **M2 — Spotlight:** brillo esmeralda que sigue al puntero sobre el panel de marca. Solo con `(hover: hover) and (pointer: fine)`, y las coordenadas se actualizan una vez por cuadro (`requestAnimationFrame`).
- **M3 — Borde vivo:** borde con degradado cónico (`@property --cc-angulo`) en el botón "Iniciar sesión". Gira solo mientras el botón tiene hover o `:focus-visible`: nada gira en bucle sin interacción.
- **M4 — Ojo de la contraseña:** trazo de la barra en `--dur-base`.
- **M5 — Check de éxito** del botón: trazado en 400 ms o menos, con `--ease-spring`.
- **M6 — Sacudida de error:** keyframes `cc-sacudida`, de 400 ms o menos.
- **M7 — Escena:**
  - renglones con stagger;
  - chips con `--ease-spring`;
  - conteo del neto;
  - check final.
  - Dura 5 s o menos en total.
- **M8 — Entrada:**
  - el logo del panel conserva la entrada del SPEC 04 (700 ms o menos);
  - el titular, el tagline y los campos entran en cascada (`.cc-stagger` y el stagger de `dx-box-item`).
- **M9 — View Transitions:**
  - **Login → app:** el logo del panel y el del header comparten `view-transition-name: cc-logo`, así que el logo viaja hasta el header y el resto se funde. Usa el `enableViewTransitions` que ya tiene el router.
  - **Entre rutas `/auth/*`:** solo el contenido del formulario (`cc-auth-form`) se funde con un desplazamiento de 8 px, y el panel de marca (`cc-auth-marca`) queda quieto.
  - Sin soporte, se navega sin animación.

Limpieza
- **C1 — `login-oauth`:** se borra `components/library/login-oauth/` (queda sin uso) y también `src/assets/icons/google-logo.svg` y `microsoft-logo.svg`.
- **C2 — Estilos viejos:**
  - se eliminan de `_layout.scss` las reglas de la tarjeta de vidrio de auth, su `@supports` y el reduced motion de `.auth-bg`;
  - la regla genérica `.cc-form-stagger` se conserva.
- **C3 — `single-card`:** deja de usar `dx-scroll-view` y `app-card-auth`. `CardAuthComponent` queda, porque lo usan las páginas `pages/sign-in-form`, `pages/sign-up-form` y `pages/reset-password-form`, que no están en las rutas.

Calidad y documentación
- **Q1 — e2e:**
  - un archivo nuevo, `e2e/login.spec.ts`;
  - `e2e/marca.spec.ts` actualizado al marco nuevo;
  - `consent-analytics.spec.ts` sigue pasando sin cambios.
- **Q2 — Impeccable:** `/impeccable critique` y `/impeccable audit` del login, en los 3 tramos y en ambos temas. Se registra la sección "SPEC 05" en `docs/impeccable/auditoria.md`.
- **Q3 — Capturas de control**, fuera del repo y sin versionar:
  - el login a 1440×900, 1280×540, 768×1024 y 390×844, en ambos temas;
  - el estado de error 401;
  - la escena en su estado final.
- **Q4 — Documentación:**
  - nueva captura `docs/images/login.png`;
  - en `CLAUDE.md`, el marco de auth, "Recordarme" con `sessionStorage` y el logo de auth.

**Fuera de alcance (para specs futuros):**

- Inicio de sesión con Google, Microsoft u otro SSO real.
- Que crear cuenta, recuperar contraseña y cambiar contraseña funcionen de verdad (hoy son stubs sin backend).
- Rediseñar por dentro esos 3 formularios, más allá de `labelMode` y el espaciado.
- Refresh tokens, sesiones extendidas o cambiar la duración del JWT.
- Un selector de tema en las pantallas de autenticación.
- Borrar las páginas sobrantes de la plantilla (`pages/sign-in-form`, `sign-up-form`, `reset-password-form`) y `CardAuthComponent`.
- Autenticación de dos factores, captcha y bloqueo por intentos fallidos.
- Recordar el nombre de usuario entre sesiones.
- Cambiar la pantalla de carga, el logo o el header más allá del `view-transition-name`.

## Modelo de datos

Backend (`api/CuentaClaraAPI/CuentaClara.Application/DTOs/LoginDto.cs`):

```csharp
public class LoginDto
{
    public string UserName { get; set; } = null!;
    public string Password { get; set; } = null!;
    public bool RememberMe { get; set; }   // false: cookie de sesión; true: Expires = DurationInMinutes
}
```

Contrato de `POST /api/Users/login`. El body es `{ "userName", "password", "rememberMe" }`, y la respuesta no cambia (`ApiResult` con el `UserDto`, o 401 "Credenciales inválidas").

| `rememberMe` | Cookie `AuthToken` | `currentUser` en el front |
| --- | --- | --- |
| `false` (default) | Sin `Expires`: se borra al cerrar el navegador | `sessionStorage` |
| `true` | `Expires` = ahora + `DurationInMinutes` | `localStorage` |

Helper de sesión (`src/app/core/auth/usuario-guardado.ts`):

```ts
export const CLAVE_USUARIO = 'currentUser';
export function leerUsuarioGuardado(): IUserDto | null;                      // sessionStorage primero, después localStorage
export function guardarUsuario(usuario: IUserDto, recordar: boolean): void;  // escribe en uno y borra del otro
export function borrarUsuarioGuardado(): void;                              // borra de los dos
```

Cambian sus firmas:
- `AuthService.logIn(username, password, rememberMe = false)`;
- `LoginService.logIn(userName, password, rememberMe = false)`.

Estado del formulario de login (`login-form.component.ts`):

```ts
type EstadoLogin = 'inicial' | 'cargando' | 'exito';
type ErrorLogin = 'credenciales' | 'sin-conexion' | 'servidor' | 'otro' | null;

formData: { userName: string; password: string; rememberMe: boolean } = { userName: '', password: '', rememberMe: false };
```

| `ErrorLogin` | Cuándo | Mensaje (es) |
| --- | --- | --- |
| `credenciales` | 401, o 200 con `success: false` | Usuario o contraseña incorrectos. |
| `sin-conexion` | status 0 | No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo. |
| `servidor` | 500 o más | El servidor tuvo un problema. Intentá de nuevo en unos minutos. |
| `otro` | cualquier otro status | No se pudo iniciar sesión. Intentá de nuevo. |

Escena (`src/app/components/utils/auth-escena/`, `AuthEscenaComponent` / `AuthEscenaModule`, selector `cc-auth-escena`, reexportado desde `components/index.ts`):

```ts
// Liquidación ficticia: es solo una ilustración. 120.000 − 3.600 − 756 − 1.800 = 113.844.
const RENGLONES: { concepto: string; importe: number; categoria: CategoriaConcepto }[] = [
  { concepto: $localize`Venta con tarjeta`,      importe: 120000, categoria: 'VentasBrutas' },
  { concepto: $localize`Arancel`,                importe: -3600,  categoria: 'Arancel' },
  { concepto: $localize`IVA sobre el arancel`,   importe: -756,   categoria: 'IvaCreditoFiscal' },
  { concepto: $localize`Retención de IIBB`,      importe: -1800,  categoria: 'RetencionIibb' },
];
// Totales: "Neto acreditado" 113.844,00 y "Diferencia" 0,00 ✓ (textos con $localize).
```

- Las etiquetas de los chips salen de `etiquetaCategoria()` (`core/liquidaciones/categorias.ts`, SPEC 03).
- Los importes se formatean con `Intl.NumberFormat($localize.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })` y el prefijo `$ ` en los 3 idiomas (son pesos argentinos).
- El host lleva `data-estado="animando" | "final"`. Pasa a `final` cuando termina la escena, o de inmediato con reduced motion.

Marco (`src/app/layouts/single-card/`; se conservan el selector `app-single-card` y los inputs `title` y `description`):

```html
<div class="auth-shell" [attr.data-tema]="oscuro ? 'oscuro' : 'claro'">
  <aside class="auth-marca" ccSpotlight>…logo, titular, tagline, cc-auth-escena…</aside>
  <main class="auth-panel">…selector de idioma, título, descripción, ng-content, links de cookies…</main>
</div>
```

- `SingleCardComponent` se suscribe a `ThemeService.isDark` para `oscuro`.
- `.auth-shell` mide `height: 100vh; height: 100dvh` y lleva `overflow: hidden`.
- El scroll de respaldo se activa con esta media query:

  ```css
  @media (max-height: 539.98px), (max-width: 599.98px) and (max-height: 639.98px), (max-width: 359.98px)
  ```

  Ahí `.auth-shell` pasa a `overflow-y: auto` y `height: auto` con `min-height: 100dvh`.
- Tramos por CSS: `(min-width: 1024px)` es escritorio, `(min-width: 600px) and (max-width: 1023.98px)` es tablet y `(max-width: 599.98px)` es celular. Son independientes de los breakpoints de `ScreenService`.
- Reglas de compactación:
  - en escritorio con menos de 640 px de alto, la escena se oculta;
  - en tablet con menos de 720 px de alto, la franja muestra solo el logo.
- `view-transition-name`:
  - `cc-auth-marca` en `.auth-marca`;
  - `cc-auth-form` en el contenido del panel del formulario;
  - `cc-logo` en el logo del panel de marca (en celular, en el logo de arriba del formulario) y en el logo del header.

Directiva `SpotlightDirective` (`src/app/core/motion/spotlight.directive.ts`, con `SpotlightModule` en el mismo archivo):
- selector `[ccSpotlight]`;
- escribe `--cc-spot-x` y `--cc-spot-y` (en px) sobre el host con `pointermove`, una vez por cuadro;
- no hace nada con reduced motion ni sin `(hover: hover) and (pointer: fine)`.

Estilos: el archivo global nuevo `src/app/theme/styles/_auth.scss`, importado en `src/styles.scss` después de `brand`. Contiene:
- el marco, los tramos y la compactación;
- la aurora, el grano y el spotlight;
- la escena, el formulario, el ojo, los estados del botón y el borde vivo;
- los keyframes `cc-sacudida`, `cc-aurora`, `cc-escena-renglon` y `cc-check-trazo`;
- las reglas de reduced motion y las de `::view-transition-*`.

`single-card.component.scss` queda solo con `:host`.

Textos nuevos de UI (en español, marcados con `i18n` / `$localize` y traducidos a `en` y `pt`):
- el titular;
- los 4 conceptos, "Neto acreditado" y "Diferencia" de la escena;
- los 4 errores;
- "Mostrar contraseña" y "Ocultar contraseña";
- los 2 textos de la política de cookies:
  - `AuthToken`: "Hasta que cerrás sesión o vence la sesión. Si no marcaste «Recordarme», también al cerrar el navegador."
  - `currentUser`: "Datos básicos del usuario con sesión iniciada. Si no marcaste «Recordarme», se guarda en sessionStorage. Se borra al cerrar sesión."

Dependencias nuevas: ninguna (ni npm ni NuGet).

## Plan de implementación

**A. Sesión y "Recordarme"**

1. **API (B1):**
   - Agregar `RememberMe` a `LoginDto`.
   - En `UsersController.Login`, asignar `Expires` solo si `RememberMe` es `true`.
   - `dotnet build` y `dotnet test` pasan.
   - Prueba manual: con la API real y `qa.usuario`, `curl -i` muestra `Set-Cookie: AuthToken` sin `expires=` cuando `rememberMe` es `false`, y con `expires=` cuando es `true`.
2. **Helper de sesión (S1):**
   - Crear `core/auth/usuario-guardado.ts`.
   - `AuthService.logIn` y `LoginService.logIn` reciben `rememberMe` (`false` por defecto) y lo envían a la API.
   - Reemplazar los accesos a `localStorage['currentUser']` en `AuthService`, `auth.interceptor.ts` y `app-header.component.ts`.
   - El login actual sigue funcionando: sin el checkbox conectado, la sesión queda en `sessionStorage`.
3. **Política de cookies (S2):**
   - Actualizar los 2 textos de `cookie-policy.component.html`.
   - Correr `extract-i18n`, traducir a en y pt y correr `i18n:check`.

**B. Marco nuevo**

4. **Estructura y tramos (L1–L5, C2, C3):**
   - Reescribir `single-card` con `.auth-shell`, `.auth-marca` y `.auth-panel`, sin `dx-scroll-view` ni `app-card-auth`.
   - Crear `_auth.scss` con los 3 tramos, `data-tema`, la compactación y el scroll de respaldo.
   - Poner en el panel de marca el logo horizontal, el titular y el tagline, todavía sin escena.
   - Eliminar de `_layout.scss` las reglas viejas de auth.
   - Las 4 rutas `/auth/*` funcionan con el marco nuevo.
5. **Aurora, grano y spotlight (M1, M2):**
   - Agregar la aurora con `@property` y el ruido SVG en `_auth.scss`.
   - Crear `SpotlightDirective` y aplicarla a `.auth-marca`.
   - Agregar las reglas de reduced motion y de puntero fino.
6. **Escena (E1, M7):**
   - Crear `AuthEscenaComponent` con los renglones, los chips, el conteo y `data-estado`.
   - Montarla en el panel de marca, con su regla de compactación.

**C. Formulario**

7. **Contenido del login (F1, F2, F6, C1):**
   - Reordenar el formulario: los campos con `labelMode="floating"` y la fila "Recordarme" / "¿Olvidaste tu contraseña?".
   - Conectar `rememberMe` al servicio.
   - Quitar "Crear una cuenta", `<app-login-oauth>`, el `value: 'password'` y los `console.log`.
   - Quitar `<app-login-oauth>` de `create-account-form`, y borrar `login-oauth/` y los 2 íconos.
8. **Errores y estados (F3, F4, F5, M3–M6):**
   - Agregar `EstadoLogin` y `ErrorLogin`, el mensaje con `role="alert"` y la sacudida.
   - Ante un 401, vaciar la contraseña y darle el foco.
   - Agregar el ojo SVG con su `aria-label` y `aria-pressed`, los estados del botón con el check, y el borde vivo.
   - Quitar `notify` del login.
9. **Los otros 3 formularios (L6):** pasarlos a `labelMode="floating"` y ajustar el espaciado en `_auth.scss` hasta que entren sin scroll en la matriz de tamaños.
10. **View Transitions (M8, M9):**
    - Agregar los `view-transition-name` (`cc-auth-marca`, `cc-auth-form` y `cc-logo` en el panel y en el header).
    - Agregar las reglas `::view-transition-*`: el formulario se funde con 8 px de desplazamiento y el panel de marca queda sin animación.
    - En el login, el éxito muestra el check y después navega a `/`.
11. **Traducciones:**
    - `npm run extract-i18n`.
    - Traducir las claves nuevas en `messages.en.json` y `messages.pt.json`.
    - `npm run i18n:check`.

**D. Calidad y documentación**

12. **Impeccable (Q2):**
    - Pasar `/impeccable critique` y `/impeccable audit` por `#/auth/login`, a 1440×900, 768×1024 y 390×844, en ambos temas.
    - Corregir en estilo y movimiento.
    - Registrar cada hallazgo en `docs/impeccable/auditoria.md`, sección "SPEC 05", como "Corregido" o "Descartado" con su motivo.
13. **e2e (Q1):**
    - Crear `e2e/login.spec.ts` con `setupPage`, `seedStorage` y `fulfillJson` de `e2e/support.ts`, para los criterios marcados como e2e.
    - Actualizar en `e2e/marca.spec.ts`:
      - el helper `logoAuth`, que pasa a `.auth-marca cc-logo`;
      - el test "logo vertical con el tagline debajo", que pasa a "logo horizontal con el titular y el tagline debajo".
14. **Capturas de control (Q3):** generarlas con un script temporal fuera del repo y dárselas al usuario para que las revise.
15. **Documentación (Q4):**
    - Reemplazar `docs/images/login.png` con el login a 1440×900 en tema claro.
    - Actualizar `CLAUDE.md`:
      - marco de auth y tramos;
      - sin scroll con respaldo;
      - "Recordarme", `sessionStorage` y `usuario-guardado.ts`;
      - logo horizontal en auth;
      - `_auth.scss`;
      - `login-oauth` eliminado.

## Criterios de aceptación

Backend
- [ ] `dotnet build CuentaClaraAPI.sln` y `dotnet test CuentaClaraAPI.sln` pasan.
- [ ] Con la API real, `POST /api/Users/login` con `rememberMe: false` (o sin el campo) devuelve un `Set-Cookie: AuthToken` sin `expires=`.
- [ ] Con `rememberMe: true`, la cookie tiene `expires=` a `DurationInMinutes` de la hora actual. En los dos casos tiene `secure`, `samesite=none`, `httponly` y `path=/`.
- [ ] `POST /api/Users/logout` borra la cookie en los dos casos.

Build y calidad de código
- [ ] `SITE_URL=http://localhost:8080 npm run build` termina sin errores, incluidos los de budget.
- [ ] `npx tsc --noEmit -p tsconfig.app.json` termina sin errores, y `npm run lint-angular` no reporta más errores que `main` antes del cambio.
- [ ] `npm run i18n:check` no reporta claves faltantes ni sobrantes.
- [ ] `git grep -nE "login-oauth|google-logo|microsoft-logo|dx-scroll-view" -- packages/angular/src/app/layouts packages/angular/src/app/components` no devuelve resultados.
- [ ] `git grep -n "console.log" -- packages/angular/src/app/components/library/login-form` no devuelve resultados.

Sin scroll y responsive
- [ ] (e2e) Las 4 rutas `/auth/*`, en ambos temas, no tienen scroll a 2560×1440, 1920×1080, 1440×900, 1366×657, 1280×540, 1024×768, 768×1024, 600×540, 390×844 y 360×640. En cada caso:
  - `document.scrollingElement.scrollHeight <= innerHeight` y `scrollWidth <= innerWidth`;
  - `.auth-shell` no se desplaza;
  - los campos, el botón principal, los links de cookies y el selector de idioma están completamente dentro del viewport.
- [ ] (e2e) Con el mensaje de error 401 visible, el login sigue sin scroll a 1280×540 y a 360×640.
- [ ] (e2e) A 740×360, `.auth-shell` tiene `overflow-y: auto` y el botón "Iniciar sesión" se puede alcanzar con scroll.
- [ ] (e2e) A 320×568, `scrollWidth <= innerWidth`.
- [ ] (e2e) A 1280×800 se ven `.auth-marca` con el titular "Cada acreditación, explicada." y `cc-auth-escena`.
- [ ] (e2e) A 800×1024 se ve la franja de marca con el titular y sin `cc-auth-escena`.
- [ ] (e2e) A 390×844 no se ve `.auth-marca`, y hay un `cc-logo` por encima del título del formulario.
- [ ] Con `npm run serve:build`, `/en/#/auth/login` y `/pt/#/auth/login` no tienen scroll a 1280×540 ni a 360×640 (los textos más largos entran).

Tema
- [ ] (e2e) El fondo de `.auth-marca` es el mismo con `app-theme=light` y con `app-theme=dark`.
- [ ] (e2e) El fondo de `.auth-panel` es distinto en cada tema.
- [ ] (e2e) A 390×844, el fondo de `.auth-shell` es `rgb(241, 245, 249)` sin `app-theme` y `rgb(2, 6, 23)` con `app-theme=dark`.

Formulario de login
- [ ] (e2e) Al cargar, la contraseña está vacía y "Recordarme" está desmarcado.
- [ ] (e2e) El login no tiene "Crear una cuenta" ni botones de Google o Microsoft. `#/auth/create-account` tampoco tiene botones de Google o Microsoft.
- [ ] (e2e) "¿Olvidaste tu contraseña?" lleva a `#/auth/reset-password`.
- [ ] (e2e) El ojo alterna el `type` del input de contraseña entre `password` y `text`, y su nombre accesible entre "Mostrar contraseña" y "Ocultar contraseña", con `aria-pressed` acorde.
- [ ] (e2e) Con "Recordarme" desmarcado:
  - el body de `POST /api/Users/login` tiene `rememberMe: false`;
  - después del login, `currentUser` está en `sessionStorage` y no en `localStorage`.
- [ ] (e2e) Con "Recordarme" marcado: `rememberMe: true` y `currentUser` en `localStorage`.
- [ ] (e2e) Con 401:
  - aparece un elemento `role="alert"` con "Usuario o contraseña incorrectos.";
  - la contraseña queda vacía y con el foco;
  - no aparece ningún `.dx-toast`.
- [ ] (e2e) Con la petición abortada (status 0) aparece "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.", y con 500, "El servidor tuvo un problema. Intentá de nuevo en unos minutos.".
- [ ] (e2e) Al escribir en un campo después de un error, el mensaje desaparece.
- [ ] (e2e) Con un login exitoso:
  - el botón pasa por el estado de éxito (`data-estado="exito"` o la clase equivalente) antes de navegar;
  - la URL termina en la app.
- [ ] `npm run e2e` pasa completo, incluidos `consent-analytics.spec.ts` sin cambios en sus selectores (`.login-form .dx-texteditor-input` y `.login-form .btn-sign-in`), `marca.spec.ts` actualizado y `login.spec.ts`.

Movimiento
- [ ] `git diff main -- '*.scss' | grep -E '^\+.*(transition|animation)\s*:' | grep -v 'var(--ease-'` no devuelve líneas.
- [ ] (e2e) La escena llega a `data-estado="final"` en 5 s o menos desde que se monta. Después, ninguna de sus animaciones (`getAnimations({ subtree: true })`) está en curso.
- [ ] (e2e) La escena muestra los 4 renglones con sus chips, "Neto acreditado" con `$ 113.844,00` y "Diferencia" con `$ 0,00`.
- [ ] (e2e) Con 401, el formulario ejecuta la animación `cc-sacudida`, con `delay + duration` de 400 ms o menos.
- [ ] (e2e) Sin hover ni foco, el botón "Iniciar sesión" no tiene animaciones infinitas. Con hover, tiene una animación en curso (en el botón o en su pseudoelemento).
- [ ] (e2e) Al mover el mouse sobre `.auth-marca`, `--cc-spot-x` cambia de valor.
- [ ] (e2e) Con un login exitoso en Chromium, se llama a `document.startViewTransition`. El logo del panel y el del header tienen `view-transition-name: cc-logo`.
- [ ] (e2e) Al ir de `#/auth/login` a `#/auth/reset-password`, el contenido del formulario tiene `view-transition-name: cc-auth-form` y `.auth-marca` tiene `cc-auth-marca`.
- [ ] (e2e) El logo del panel conserva la entrada del SPEC 04: animaciones con `delay + duration` de 700 ms o menos.
- [ ] (e2e) Con `page.emulateMedia({ reducedMotion: 'reduce' })`:
  - la escena aparece directo con `data-estado="final"`;
  - la aurora no tiene animaciones en curso;
  - un 401 no ejecuta `cc-sacudida`;
  - `--cc-spot-x` no cambia al mover el mouse.

Accesibilidad
- [ ] (e2e) `cc-auth-escena` y la capa de aurora tienen `aria-hidden="true"`.
- [ ] (e2e) Con teclado, desde el inicio de la página, el orden de foco es: selector de idioma → Usuario → Contraseña → ojo → Recordarme → "¿Olvidaste tu contraseña?" → "Iniciar sesión" → links de cookies.
- [ ] (e2e) En ambos temas, los textos del panel del formulario y el titular y el tagline del panel de marca tienen un contraste de 4,5:1 o más contra su fondo, medido con los colores computados.

Impeccable, capturas y documentación
- [ ] `docs/impeccable/auditoria.md` tiene la sección "SPEC 05" con los hallazgos del critique y del audit. Cada hallazgo tiene el estado "Corregido" o "Descartado" con su motivo.
- [ ] El usuario revisó las capturas de control:
  - el login a 1440×900, 1280×540, 768×1024 y 390×844, en ambos temas;
  - el error 401;
  - la escena en su estado final.
- [ ] `docs/images/login.png` muestra el login nuevo.
- [ ] `CLAUDE.md` documenta:
  - el marco de auth y sus tramos;
  - el sin scroll con respaldo;
  - "Recordarme" y `usuario-guardado.ts`;
  - `_auth.scss`;
  - el logo horizontal en auth;
  - que `login-oauth` ya no existe.

## Decisiones

- **Sí:** pantalla dividida, con el panel de marca a la izquierda y el formulario a la derecha. Lo eligió el usuario.
- **No:** la tarjeta centrada actual ni un formulario flotando sobre fondo inmersivo.
- **Sí:** el marco nuevo en las 4 rutas `/auth/*`, con el login rediseñado por dentro. Lo eligió el usuario.
- **No:** solo el login, porque convivirían dos estilos de autenticación; tampoco rediseñar los 4 formularios, que siguen siendo stubs.
- **Sí:** sin scroll en el rango soportado, con scroll vertical de respaldo por debajo del piso. Lo eligió el usuario.
- **No:** `overflow: hidden` siempre, porque con zoom del 200 % o con el celular apaisado esconde parte del formulario e incumple WCAG 2.1 AA (1.4.10).
- **Sí:** la garantía se expresa en px CSS de viewport (540 de alto desde 600 de ancho, y 640 de alto entre 360 y 599 de ancho), porque el zoom equivale a un viewport más chico. Ejemplos:
  - 1920×1080 con zoom del 150 % da unos 1280×600, que entra;
  - una notebook de 1366×768 deja unos 1366×657 de viewport.

  Así se precisa el "100 a 150 % de zoom" de la pregunta original.
- **Sí:** 3 tramos de ancho (1024 px y 600 px), con la escena solo en escritorio. Lo eligió el usuario.
- **No:** 2 tramos, porque en tablet sobra espacio para la franja de marca.
- **Sí:** el formulario sigue el tema guardado y el panel de marca es siempre azul marino. Lo eligió el usuario. En celular, el fondo coincide con la pantalla de carga, así que desaparece el salto de color que el SPEC 04 había aceptado como riesgo.
- **No:** un login siempre oscuro, ni un panel de marca con versión clara.
- **Sí:** titular "Cada acreditación, explicada." más una escena del producto con datos ficticios. Lo eligió el usuario. Muestra lo que hace el módulo del SPEC 03 sin inventar clientes ni métricas (PRODUCT.md).
- **No:** titular con 3 beneficios, ni solo la marca.
- **Sí:** la escena se reproduce una sola vez, en 5 s o menos. Así cumple WCAG 2.2.2 sin botón de pausa y no distrae mientras se escribe.
- **No:** un bucle con botón de pausa.
- **Sí:** logo horizontal en el panel de marca y arriba del formulario en celular. El vertical de 104 px del SPEC 04 (A3) no encaja en la composición dividida. Se conserva la entrada animada.
- **Sí:** quedan "Recordarme" y "¿Olvidaste tu contraseña?". Lo eligió el usuario.
- **No:** "Crear una cuenta" en el login (app interna con alta por administrador) ni los botones de Google y Microsoft (prometen algo que no existe).
- **Sí:** se quitan Google y Microsoft también de crear cuenta, y se borra `login-oauth`. Lo eligió el usuario, para que las 4 rutas entren sin scroll.
- **Sí:** "Recordarme" decide entre cookie persistente y cookie de sesión, y entre `localStorage` y `sessionStorage`. Arranca desmarcado. Lo eligió el usuario, por seguridad en PCs de oficina compartidas.
- **No:** recordar solo el nombre de usuario, ni una sesión extendida con refresh tokens.
- **Sí:** un helper único para `currentUser` (`usuario-guardado.ts`), porque hoy se lee en 3 lugares y con dos almacenamientos se desincronizarían.
- **Sí:** errores dentro del formulario, con `role="alert"`, sacudida y 4 mensajes según el status. Lo eligió el usuario.
- **No:** el toast actual, que no se asocia al formulario y dice "credenciales" aunque el servidor no responda.
- **Sí:** los 4 efectos (aurora con grano, spotlight y borde vivo, campos y botón vivos, y transición hacia la app). Lo eligió el usuario.
- **Sí:** el borde vivo gira solo con hover o foco, para no sumar movimiento infinito sin interacción.
- **Sí:** DevExtreme (`dx-form` con `labelMode="floating"`) más CSS, la Web Animations API y View Transitions, sin dependencias nuevas. Lo eligió el usuario. Mantiene la validación, el tema y los selectores de los e2e de analítica.
- **No:** inputs HTML nativos, ni GSAP o Motion.
- **Sí:** aurora con `@property` y ruido SVG.
- **No:** canvas ni WebGL, que suman costo de CPU y GPU en una pantalla que solo pide dos datos.
- **Sí:** estilos globales en `_auth.scss`, por el budget de 10 kB por componente, como en los SPEC 02, 03 y 04.
- **Sí:** se conserva el nombre `SingleCardComponent` / `app-single-card`, para no tocar `UnauthenticatedContentComponent` ni las rutas.
- **Sí:** calidad con un e2e nuevo, la actualización de `marca.spec.ts`, critique y audit de Impeccable, y capturas de control. Lo eligió el usuario.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| La aurora en bucle podría considerarse movimiento de más de 5 s (WCAG 2.2.2) | Es fondo decorativo, lento y de bajo contraste, como el degradado aceptado en el SPEC 02, y con reduced motion se detiene. Si el audit de Impeccable lo marca, la aurora se detiene al terminar su primer ciclo. |
| En celular, el teclado virtual tapa el botón | `.auth-shell` usa `100dvh` y el `overflow: hidden` va en `.auth-shell`, no en `html`, así que el navegador puede desplazar el viewport visual hasta el campo enfocado. Se revisa en las capturas a 390×844. |
| El autocompletado de Chrome no hace flotar la etiqueta de DevExtreme y la superpone al valor | Se detecta `:-webkit-autofill` en `_auth.scss` para forzar la etiqueta arriba. Si no alcanza, esos dos campos pasan a `labelMode="outside"`. |
| Los textos en en y pt son más largos y rompen el sin scroll | El titular usa `clamp()` y hay un criterio que revisa `/en/` y `/pt/` a 1280×540 y 360×640. |
| Chrome con "Continuar donde lo dejaste" restaura las cookies de sesión y el `sessionStorage` | Aceptado: es una decisión del navegador. Los dos se restauran juntos, así que el front y la cookie no se desincronizan. |
| Sin "Recordarme", la sesión igual vence a los `DurationInMinutes` aunque el navegador siga abierto | Es lo esperado: la duración del JWT no cambia. |
| El 401 del propio login pasa por el interceptor, que limpia `currentUser` y navega a `/auth/login` | Ya está en esa ruta, así que no recarga. El mensaje en línea se muestra igual porque el error se relanza (`throwError`). |
| `@property` o View Transitions sin soporte (navegadores viejos) | La aurora queda quieta y la navegación ocurre sin animación. Nada depende de esas APIs para funcionar. |
| Cambiar el marco rompe `marca.spec.ts` y `consent-analytics.spec.ts` | `marca.spec.ts` se actualiza en el paso 13. Los selectores `.login-form .dx-texteditor-input` y `.btn-sign-in` se conservan, y hay un criterio que lo verifica. |
| Los estilos de auth rompen el budget de 10 kB por componente | Todo va en `theme/styles/_auth.scss` (global). |
| `dotnet build` modifica los `obj/` versionados de Infrastructure | No incluirlos en el stage. |

## Lo que **no** está en este spec

- SSO real (Google, Microsoft u otros).
- Que crear cuenta, recuperar y cambiar contraseña funcionen, y rediseñarlos por dentro.
- Refresh tokens, sesiones extendidas o cambios en la duración del JWT.
- Selector de tema en las pantallas de autenticación.
- Borrar las páginas sobrantes de la plantilla y `CardAuthComponent`.
- Doble factor, captcha y bloqueo por intentos.
- Recordar el nombre de usuario.
- Cambios en la pantalla de carga, el logo o el header más allá del `view-transition-name`.

Cada uno de esos puntos, si se hace, va en su propio spec.

## Cambio posterior (2026-12-09): preloader "la cuenta que cierra"

Después de implementar este spec, el usuario pidió un preloader animado con el logo y eligió hacerlo directamente, sin spec propio. Eligió:

- dónde: la carga inicial y el paso login → app;
- el concepto: "la cuenta que cierra";
- que nunca demore la app;
- en el login, las dos cosas: el anillo en el botón y la pantalla de carga al entrar.

Esto reemplaza a una parte de este spec:

- **F4:** el estado `exito` ya no traza un check en el botón. En `cargando` y en `exito`, el botón muestra el anillo de la marca, la C de `ANILLO` girando (en `cargando`, el texto para lectores de pantalla dice "Iniciando sesión…").
  - Al entrar, la pantalla de carga se abre desde ese anillo, se navega por debajo y la cuenta cierra con el check cuando la app está lista.
  - Lo hace `core/brand/splash.ts`, con `mostrarSplash()` y `ocultarSplash()`.
- **View Transitions login → app:** el logo ya no viaja al header (no hay `view-transition-name: cc-logo`), porque lo tapa la pantalla de carga. El criterio "El logo del panel y el del header tienen `view-transition-name: cc-logo`" queda sin efecto. Se sigue verificando que se llama a `document.startViewTransition`.
- **Corrección (mismo día):** el anillo se trababa al cargar. Una traza de Chrome mostró que ninguna de sus animaciones se componía en la GPU (`rotate` sobre el `<svg>` y `stroke-dasharray` en el círculo), así que se congelaban mientras Angular arrancaba. Se rehízo con dos arcos que giran con `transform` dentro de `<span>`, en la pantalla de carga y en el botón; el e2e verifica que solo se anima `transform`.
- **"Lo que no está en este spec":** el cambio a la pantalla de carga se hizo de todos modos, a pedido del usuario. Está documentado en `CLAUDE.md` (Marca → Pantalla de carga) y en `docs/marca/logo.md`.
