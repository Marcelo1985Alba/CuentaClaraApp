# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Idioma

Responder siempre en español. El código nuevo, los textos de UI, los comentarios y los mensajes de commit del proyecto también están en español.

## Qué es este repositorio

CuentaClara parte de un fork del **DevExtreme UI Template Gallery** (monorepo npm con workspaces en `packages/*`). El desarrollo propio se hace solo en dos lugares:

- `packages/angular/` — frontend Angular 17 + DevExtreme 24.2.5.
- `api/CuentaClaraAPI/` — backend ASP.NET Core 9 (Web API + Identity + EF Core sobre SQL Server).

`packages/react`, `packages/vue`, `packages/shell`, `packages/testing`, `packages/metadata` y `packages/dx-template-gallery-data` son restos de la plantilla: no tocarlos salvo pedido explícito. `.vscode/launch.json` y `.vscode/tasks.json` apuntan a `packages/service/...`, que no existe (también es un resto de la plantilla).

## Comandos

### Frontend (Angular)

```bash
npm install                      # en la raíz (instala los workspaces)
cd packages/angular
npm start                        # ng serve → http://localhost:4200 (solo español)
npm run start:en                 # idem en inglés (start:pt para portugués)
SITE_URL=http://localhost:8080 npm run build   # ng build de es/en/pt + postbuild (falla sin SITE_URL)
npm run serve:build              # sirve build/ en http://localhost:8080 (raíz que redirige + 3 idiomas)
npm run extract-i18n             # textos → src/locale/messages.json
npm run i18n:check               # compara claves de messages.json con messages.en.json / messages.pt.json
npm run e2e                      # Playwright (e2e/): consentimiento, analítica, liquidaciones, marca y login; levanta ng serve en 4300 (config e2e) y 4301 (development)
npm run e2e:pwa                  # PWA (SPEC 11): build con SITE_URL=http://localhost:8080 y e2e/pwa.spec.ts sobre build/ (http-server); `-- --sin-build` reusa el build
PW_CHANNEL=chrome npm run e2e    # usa el Chrome instalado si no está el Chromium de Playwright
npm run brand                    # kit de marca desde tools/brand/logo.mjs: SVG, favicons, íconos, OG, logo-paths.ts y splash
npm run brand:conceptos          # regenera docs/marca/conceptos.html/.png (exploración de símbolos del SPEC 04)
npm run temas                    # CSS de DevExtreme por acento y de alto contraste (src/app/theme/generado; SPEC 12)
npm run temas -- --verificar     # falla si los CSS generados quedaron viejos (obligatorio al actualizar DevExtreme)
npm test                         # Karma/Jasmine (hoy no hay archivos *.spec.ts)
npx ng lint
```

Un solo test e2e: `npx playwright test -c e2e/playwright.config.ts -g "rechazar"`.

La cookie de auth es `Secure` + `SameSite=None`, y CORS acepta `http://localhost:4200` y `https://localhost:4200`. Para servir Angular por HTTPS están los certificados mkcert `localhost+2.pem` y `localhost+2-key.pem` en `packages/angular` (no están configurados en `angular.json`):
`npx ng serve --ssl --ssl-cert localhost+2.pem --ssl-key localhost+2-key.pem`

Lint desde la raíz: `npm run lint-angular`, `npm run lint-css` y `npm run lint-html` (este último ejecuta `prettier --write`, así que modifica archivos). El ESLint de Angular aplica `@typescript-eslint/member-ordering`: primero los campos decorados, después los campos, el constructor y los métodos.

### Backend (.NET 9)

```bash
cd api/CuentaClaraAPI
dotnet build CuentaClaraAPI.sln
dotnet test CuentaClaraAPI.sln                               # xUnit (CuentaClara.Tests)
dotnet run --project CuentaClaraAPI --launch-profile https   # https://localhost:7062, Swagger en /swagger
```

`CuentaClara.Tests` (xUnit, con EF InMemory) cubre:
- el módulo de liquidaciones: el clasificador y el generador de ejemplos, los 6 lectores (incluida la equivalencia PDF / `.xlsx` / `.csv`), el exportador de Excel, el servicio, los repositorios, el historial paginado y el resumen;
- la administración de usuarios y roles (`Administracion/`, con Identity en memoria): paginado, alta, protecciones y reglas de roles;
- la seguridad (`Seguridad/`): permisos de cada acción por reflexión y `ErrorHandlerMiddleware`;
- el despliegue (SPEC 08): `SembradorAdmin` (en `Administracion/`) y `RutaUploads` (en `Despliegue/`);
- las notificaciones y el push (SPEC 11, `Notificaciones/`): qué genera cada tipo y para quién, lectura, anuncios, purga, reglas del despachador con un enviador falso, payload y textos en 3 idiomas;
- los clientes (SPEC 09, `Clientes/`): aislamiento entre clientes, duplicados y plan por cliente, `ClienteService`, usuarios con cliente, login de un cliente suspendido, contraseñas, registro de acciones y `ContextoClienteMiddleware`. `PruebasClientes` arma los clientes A y B y los contextos; `IdentityEnMemoria` trae "Cliente de pruebas" y "Cliente suspendido".

EF InMemory no valida que una consulta se traduzca a SQL: lo que toca el paginado o los agregados se comprueba también contra SQL Server con `CuentaClara.Volumen` (ver SPEC 07).

Si una API vieja sigue corriendo (`CuentaClara.API.exe`), bloquea los DLL de `bin/Debug` y el build falla con MSB3027: hay que cortarla antes.

Secretos: `ConnectionStrings:DefaultConnection` y `JwtSettings:Key` **no** están en `appsettings.json` (ahí quedan vacíos). Las claves del push (`Push:ClavePublica`, `Push:ClavePrivada`, `Push:Asunto`; SPEC 11) tampoco, pero son opcionales: sin ellas el push queda apagado y la API arranca igual. Se generan con `node tools/push/generar-claves.mjs` (raíz del repo). En desarrollo se leen de `dotnet user-secrets` (`UserSecretsId` en `CuentaClara.API.csproj`) y en producción de las variables de entorno `ConnectionStrings__DefaultConnection` y `JwtSettings__Key`. Si falta alguno, `Program.cs` (`RequireSetting`) corta el arranque con un mensaje que indica el comando. Para configurarlos:

```bash
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<cadena>" --project CuentaClaraAPI
dotnet user-secrets set "JwtSettings:Key" "<64 bytes aleatorios en base64>" --project CuentaClaraAPI
```

Codificación: `CuentaClaraAPI/Program.cs` está en Windows-1252 (ISO-8859) con CRLF, a diferencia del resto (UTF-8 con BOM). Hay que editarlo conservando esa codificación.

Compilar modifica archivos de `CuentaClara.Infrastructure/obj/` que están versionados por error. No hay que incluirlos en los commits.

Migraciones EF: el `DbContext` está en Infrastructure y el proyecto de arranque es la API. `dotnet-ef` 9 está en el manifiesto local `.config/dotnet-tools.json`: antes de usarlo, correr `dotnet tool restore` en `api/CuentaClaraAPI`. Un `dotnet-ef` global 5.x no sirve.

```bash
dotnet ef migrations add <Nombre> --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI
dotnet ef database update        --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI
```

## Arquitectura del backend (capas)

Las referencias van API → Infrastructure → Application → Domain:

- **Domain**: entidades POCO (`ApplicationUser`, `ApplicationRole`) sin dependencia de Identity, más interfaces de repositorio (`IUserRepository`, `IRoleRepository`).
- **Application**: DTOs, interfaces de servicio (`IUserService`, `IRoleService`, `IJwtGenerator`) y sus implementaciones. Los servicios devuelven tuplas `(bool Success, T? dato, string? ErrorMessage)` en lugar de lanzar excepciones.
- **Infrastructure**: modelos de Identity (`AppUser : IdentityUser`, `AppUserRole : IdentityRole`). `ApplicationDbContext` renombra las tablas de Identity a `Users`, `UserRoles`, etc. Ojo: los roles reales (`AppUserRole`, con `Description`) viven en `AspNetRoles`; la tabla `Roles` es la del `IdentityRole` base y no se usa. Los repositorios envuelven `UserManager`/`RoleManager` y mapean entre los modelos de Identity y las entidades de Domain. Aquí también están `JwtGenerator` y las migraciones.
- **API** (`CuentaClaraAPI/`, ensamblado `CuentaClara.API`): controladores, `Program.cs` y middleware. Cada repositorio o servicio nuevo se registra a mano con `AddScoped` en `Program.cs`.

Contrato de respuesta: los controladores responden con los helpers de `Extensions/ControllerBaseExtensions.cs` (`this.OkResult(data, msg)`, `this.NotFoundResult(...)`, `this.BadRequestResult(...)`, `this.UnauthorizedResult(...)`, `this.ConflictResult(data, msg)` → 409 con datos, `this.BadRequestResult(msg, errores)` y `this.ErrorResult(TipoError, msg, errores)`, que elige 400/404/409 según el `TipoError` que devuelve el servicio), que envuelven todo en `Models/ApiResult` → JSON camelCase `{ success, message, errors, data }`. Los enums viajan como string (`JsonStringEnumConverter`), y CORS expone `Content-Disposition` para las descargas. `ErrorHandlerMiddleware` convierte las excepciones no manejadas al mismo formato: `KeyNotFoundException` → 404, `UnauthorizedAccessException` → 401, `ArgumentException`/`FormatException` → 400 y el resto → 500, con un texto fijo (`MensajeErrorInterno`, sin el mensaje de la excepción, que queda en el log). En el front, `mensajeError(error, generico)` (`core/avisos/mensaje-error.ts`) da un mensaje propio para sin conexión y 5xx, y el de la API para el resto. En Angular este contrato es `IApiResponse` / `IApiResponseData<T>` (`src/app/core/models/response/response.ts`).

## Liquidaciones de procesadoras de pago (SPEC 03)

El módulo lee las liquidaciones de Mercado Pago, Payway y Getnet, en PDF o en planilla (`.xlsx` / `.csv`), y clasifica cada concepto.

- **Formatos:** la fuente de verdad es `docs/liquidaciones/formatos.md`. Ahí están las columnas y líneas esperadas, las reglas C1–C13 / M1–M7 / G1, los ejemplos sintéticos y lo que es "Supuesto (sin muestra real)". Un cambio de formato o de regla se hace primero en ese documento y después en el código y los tests.
- **Domain:** las entidades están en `Entities/Liquidaciones/` (`Liquidacion`, `ConceptoLiquidacion`, `LiquidacionArchivo` 1:1 con el blob del original, `CuentaContable`). Se mapean con Fluent API en `ApplicationDbContext` (tablas `Liquidaciones`, `LiquidacionConceptos`, `LiquidacionArchivos`, `CuentasContables`), con los enums como string.
- **Application:**
  - `Liquidaciones/ClasificadorConceptos` y `ReglasClasificacion`: reglas sobre el texto normalizado. Las de la procesadora van antes que las comunes, y si no coincide ninguna queda `SinClasificar`.
  - `Liquidaciones/Categorias`: nombre en español y tipo de cada categoría.
  - `Services/LiquidacionService` y `PlanCuentasService`.
- **Infrastructure** (`Liquidaciones/`):
  - un lector por procesadora y formato (`Lectores/*Lector.cs`, sobre `LectorPlanillaBase` / `LectorPdfBase`);
  - `PdfLineas` agrupa las palabras de PdfPig por coordenada Y;
  - `ImporteParser` lee los importes;
  - `ExportadorLiquidacionExcel` arma el Excel con ClosedXML;
  - `GeneradorEjemplos` arma los ejemplos sintéticos. Escribe el PDF con `PdfTextoSimple` (WinAnsiEncoding), porque `PdfDocumentBuilder` no acepta tildes ni `°`.
- **API:**
  - `LiquidacionesController` (`leer`, guardar, listar paginado, `resumen`, detalle, recategorizar, borrar, `excel`, `original` y `ejemplos`) y `PlanCuentasController`.
  - Borrar exige `Admin`; el plan de cuentas lo edita cualquier usuario, cada uno el de su cliente (SPEC 09). Las respuestas traen `puedeBorrar` / `puedeEditar`.
  - Duplicado (por hash, o por procesadora + número, **dentro del mismo cliente**) → 409 con `data.liquidacionId`.
- **Front:**
  - `pages/liquidaciones-importar` (asistente de 4 pasos con `WizardStepsComponent`), `pages/liquidaciones-historial` (KPIs, filtros y grilla paginada, con `components/library/liquidacion-panel` y Morph; ver SPEC 07) y `pages/plan-cuentas`;
  - `core/liquidaciones/`: modelos, servicio, etiquetas `$localize` de las categorías y pipes;
  - los estilos grandes van en `theme/styles/_liquidaciones.scss`.
- **Idioma:** el Excel y los mensajes de la API van siempre en español; las pantallas, en los 3 idiomas.

## Diseño con Impeccable y agentes del proyecto

- **Impeccable** 4.13.2 (Apache-2.0) está en `.claude/skills/impeccable`, sin hooks.
  - Se invoca con `/impeccable <comando>` (`audit`, `critique`, `animate`, `polish`, ...).
  - El contexto de producto está en `packages/angular/PRODUCT.md`: usuarios de administración interna, voz profesional con **voseo** y WCAG 2.1 AA.
  - No hay `DESIGN.md`: la autoridad visual es el sistema existente (paleta, fuentes y tokens del SPEC 02).
  - El registro de instalación y auditoría está en `docs/impeccable/auditoria.md`.
  - El CLI se corre desde `packages/angular` (`../../.claude/skills/impeccable/scripts/impeccable detect --json <archivos>`).
- **Agentes** de `.claude/agents/`:
  - `backend-dotnet`: API, EF y tests xUnit;
  - `frontend-angular`: pantallas, i18n y estilos;
  - `investigador-formatos`: formatos de liquidaciones;
  - `tester-e2e`: Playwright;
  - `verificador-spec`: verifica los criterios de aceptación sin modificar código;
  - `impeccable-*`: los instala Impeccable.
- Los textos de UI en español usan voseo ("Elegí", "Revisá"), como el resto de la app.

## Autenticación (atraviesa front y back)

1. `POST /api/Users/login` genera un JWT y lo guarda en la cookie **HttpOnly `AuthToken`**. El body de la respuesta trae el `UserDto`.
   - Login y logout usan las mismas opciones de cookie (`UsersController.AuthCookieOptions()`: `Path=/`, `Secure`, `SameSite=None`); si no coinciden, el navegador no borra la cookie.
   - El JWT y la cookie duran `JwtSettings:DurationInMinutes`, leído con `JwtGenerator.GetDurationInMinutes`.
   - `LoginDto.RememberMe` (checkbox "Recordarme", desmarcado por defecto): solo con `true` la cookie lleva `Expires`; con `false` es de sesión y se borra al cerrar el navegador.
   - Antes del logout, el front da de baja la suscripción push del dispositivo (`POST /api/Notificaciones/suscripciones/baja`, 2 s como máximo; SPEC 11).
2. El esquema JwtBearer lee el token de esa cookie en `OnMessageReceived`, no del header `Authorization`.
3. CORS (`AllowAngularApp`) usa `AllowCredentials`, y `core/interceptors/auth.interceptor.ts` agrega `withCredentials: true` a todas las peticiones excepto a la API demo de DevExpress (`https://js.devexpress.com/Demos/RwaService/api`). Ante un 401 borra el usuario guardado (`borrarUsuarioGuardado()`) y navega a `/auth/login`. Para Admin agrega `X-Cliente-Id` con el cliente elegido (solo a las URL de `${environment.apiUrl}/api/`). Trata un 403 `cliente-suspendido` / `sin-cliente` como un 401, pero con el motivo en `/auth/login?motivo=`, y ante un 404 `cliente-inexistente` vuelve a "Todos los clientes" con un aviso (ver "Clientes").
4. En el cliente, el usuario se guarda en `currentUser` con `core/auth/usuario-guardado.ts`: en `localStorage` si se marcó "Recordarme" y en `sessionStorage` si no (`guardarUsuario` escribe en uno y borra del otro; `leerUsuarioGuardado` mira sessionStorage primero). `AuthGuardService` (vía `AuthService.loggedIn`) solo mira ese almacenamiento y no consulta al servidor. El usuario guardado trae `roles` (SPEC 06); `SesionService` lo expone como observable y lo refresca con `GET /api/Users/me` (ver "Sidebar, toolbar y roles"). La cookie es HttpOnly, así que el front no puede borrarla: el logout siempre pasa por `POST /api/Users/logout`.
5. `JwtGenerator.CreateToken` agrega un claim `ClaimTypes.Role` por cada rol del usuario; eso hace funcionar `[Authorize(Roles = "Admin")]`. Un cambio de roles recién se aplica cuando el usuario vuelve a iniciar sesión.

Subida de imágenes: `FormPhotoComponent` (`components/utils/form-photo`) hace POST a `api/Upload/image/users`. El archivo se guarda en `wwwroot/uploads/users` de la API (servido con `UseStaticFiles`) y se devuelve una URL absoluta, que se guarda en `ImageUrl` del usuario.

## Arquitectura del frontend

- Angular 17 con **NgModules, no standalone**. Cada archivo de página o componente declara el componente y su `XxxModule` en el mismo `.ts`, y se reexporta desde `components/index.ts` o `layouts/index.ts`.
- Las rutas están en `app-routing.module.ts`, con **hash routing** (`useHash: true`) y `canActivate: [AuthGuardService]` (las de Administración suman `RolGuardService`). `/auth/*` usa `UnauthenticatedContentComponent`; el resto usa `SideNavOuterToolbarComponent`. El menú lateral se define aparte, en `app-navigation.ts`. Pantalla inicial: `/liquidaciones/importar` (ruta vacía y comodín).
- Lo propio de CuentaClara está en `pages/liquidaciones-*` y `pages/plan-cuentas` (ver "Liquidaciones"), en `pages/admin-users-list` y `pages/admin-roles-list` (cada una con su servicio local `users.service.ts` / `roles.service.ts`, y sus paneles `components/library/usuario-panel` y `rol-popup`) y en `core/` (interceptor y DTOs). Las páginas `crm-*`, `planning-*`, `analytics-*`, `user-profile` y `sign-*-form` son de la plantilla (datos demo vía `services/data.service.ts`): desde el SPEC 06 no tienen ruta ni se importan en `AppModule`, pero el código sigue en el repo. Por eso `HttpClientModule` se importa explícito en `AppModule`.
- La URL base de la API está en `environment.apiUrl` (`src/environments/environment.ts` y `environment.prod.ts`, sin barra final). Los servicios arman sus URLs como `` `${environment.apiUrl}/api/...` ``; no hay que escribir `localhost:7062` en otro lugar.
- La UI usa componentes `devextreme-angular` (`Dx*Module`). La licencia de DevExtreme está en `src/devextreme-license.ts`.

## Idiomas (i18n)

- `@angular/localize` con **español como idioma fuente** y traducciones `en` y `pt` (pt = Brasil) en `src/locale/messages.{en,pt}.json` (formato JSON). Un build por idioma: `build/es/`, `build/en/`, `build/pt/`; `ng serve` compila uno solo (configuraciones `development`, `en`, `pt`).
- Todo texto de UI nuevo se escribe en español y se marca: `i18n` / `i18n-<atributo>` en templates, `` $localize`...` `` en TS (también los `notify` y los textos dentro de `[options]="{...}"`, que se pasan a una propiedad del componente). Después: `npm run extract-i18n`, traducir las claves nuevas en en/pt y `npm run i18n:check`. `i18nMissingTranslation` está en `error`: el build falla si falta una traducción.
- Cada locale tiene `baseHref: ''` en `angular.json` para que valga el `--base-href=./` del script `build`.
- DevExtreme se localiza en `main.ts` (`loadMessages` + `locale($localize.locale)`). El idioma elegido se guarda en `localStorage['cc-lang']`; el selector (`components/utils/language-switcher`) navega a la carpeta hermana conservando el hash.

## Diseño y movimiento

- Fuentes autoalojadas (`@fontsource-variable`): `--font-display` (Plus Jakarta Sans, títulos) y `--font-sans` (Inter). No se pide nada a Google Fonts.
- Paleta en `theme/styles/_palette.scss` (esmeralda `#059669` / `#34d399` en oscuro, azul marino `#0F172A`). El CSS de DevExtreme ya no lo compila Angular: lo genera `npm run temas` en `theme/generado/` (ver "Tema y colores (SPEC 12)"), y cada bundle (`theme-light`, `theme-dark` y los dos de alto contraste) le suma su `variables-*.scss`. Los gráficos usan la paleta viz `cuentaclara` (`theme/viz-palette.ts`).
- Tokens de movimiento en `theme/styles/_motion.scss` (`--ease-out`, `--ease-spring`, `--ease-linear` solo para giros continuos, `--dur-*`, `--stagger-step`). Toda `transition`/`animation` nueva usa `var(--ease-...)`. Estilos globales (para no romper el budget de 10 kB por componente): marca y utilidades en `theme/styles/_layout.scss`; sidebar, toolbar y footer en `theme/styles/_navegacion.scss` (SPEC 06); encabezado, estados, avisos, anillo y botón con estado en `theme/styles/_pantallas.scss`, y Usuarios y Roles en `theme/styles/_admin.scss` (SPEC 07); botones y grillas en `theme/styles/_botones.scss` y `_grillas.scss` (SPEC 10, dentro del bundle del tema); pantallas de autenticación en `theme/styles/_auth.scss`; la aurora con grano (`@property --cc-aurora-*`, keyframes y mixins `degradados`, `partida` y `grano`) en `theme/styles/_aurora.scss`, compartida por el login y el sidebar.
- Stagger: `listStagger` (`core/motion/animations.ts`) en listas `*ngFor`, `.cc-stagger` en grupos estáticos y `.cc-form-stagger` en `dx-form`. `dx-tab-panel` crea sus pestañas ocultas al cargar, así que una lista dentro de una pestaña anima a escondidas: esas tarjetas (`card-notes`, `card-messages`, `card-opportunities`) pintan sus ítems recién cuando se ven, con `whenVisible()` y el campo `shown`. Morph: `MorphService.run()` / `toPopup()` con la View Transitions API; durante un Morph `<html>` lleva `cc-morphing`. El router usa `enableViewTransitions` y `.content` es el grupo `cc-page`. Todo respeta `prefers-reduced-motion`.

## Pantallas de autenticación (SPEC 05)

- **Marco:** `layouts/single-card` arma las 4 rutas `/auth/*` (login, crear cuenta, restablecer y cambiar contraseña) como `.auth-shell` con dos paneles: `aside.auth-marca` (siempre azul marino: aurora, logo, titular "Cada acreditación, explicada.", tagline y la escena) y `main.auth-panel` (selector de idioma, título, formulario y links de cookies). El panel del formulario sigue el tema guardado (`data-tema` desde `AparienciaService.oscuro$`). Estilos en `theme/styles/_auth.scss`; `single-card.component.scss` solo tiene el `:host`.
- **Tramos:** ≥1024 px pantalla dividida; 600–1023 px franja de marca arriba y formulario; <600 px solo el formulario, con el logo arriba y el fondo de la pantalla de carga (`#F1F5F9` / `#020617`). Con poco alto se esconde primero la escena y después el cuerpo de la franja.
- **Sin scroll:** `.auth-shell` mide `100dvh` con `overflow: hidden`. Garantizado desde 540 px de alto (ancho ≥600) y desde 640 px (ancho 360–599). Por debajo, la media query de respaldo `(max-height: 539.98px), (max-width: 599.98px) and (max-height: 639.98px), (max-width: 359.98px)` deja scroll vertical en el shell para no cortar el formulario.
- **Movimiento:** aurora con `@property`, grano SVG, spotlight (`core/motion/spotlight.directive.ts`, `[ccSpotlight]`, solo con mouse fino y sin reduced motion), escena `cc-auth-escena` (`components/utils/auth-escena`: una liquidación ficticia de Mercado Pago que se clasifica y cuadra en una sola pasada de ≤5 s y queda quieta; `aria-hidden`), borde vivo del botón (solo con hover o `focus-visible`) y sacudida `cc-sacudida` ante un error. Al entrar, el botón muestra el anillo de la marca (`.login-anillo`, la C de `ANILLO` girando) mientras valida y después la pantalla de carga se abre desde él (ver "Pantalla de carga" en Marca). View Transitions: entre rutas `/auth/*` solo cambia `cc-auth-form` (la marca queda fija); el logo ya no viaja al header, porque al entrar lo tapa la pantalla de carga.
- **Login (`components/library/login-form`):** campos `outlined` con etiqueta flotante y `valueChangeEvent: 'input'` (el error se va al tipear; con `change` se iba en el blur del clic, el botón se movía y el reintento se perdía). Errores en el formulario con `role="alert"`, sin notify: 401 credenciales (vacía la contraseña y la enfoca), status 0 sin conexión, ≥500 servidor y el resto genérico. Ojo de la contraseña con `aria-pressed`. Ya no existen `login-oauth` ni los botones de Google/Microsoft, ni sus íconos.
- **e2e:** `e2e/login.spec.ts` (sin scroll en 10 tamaños y 2 temas, tramos, Recordarme, errores, movimiento, foco y contraste). Si el viewport emulado de Playwright supera la ventana headless y después se achica, Chrome puede dejar el alto viejo en los elementos con `100dvh`: el test carga cada tamaño desde cero (con una ventana real se recalcula bien).

## Sidebar, toolbar y roles (SPEC 06)

- **Roles:** `Admin` y `Cliente` (`NombresRoles` en Domain). `SembradorRoles` (Infrastructure/Security) los crea al arrancar la API si faltan, sin asignarlos a nadie; si la base no responde, registra el error y la API arranca igual. Un usuario sin rol se trata como Cliente. Desde el SPEC 09, todo usuario que no es `Admin` pertenece a un cliente, y un `Admin` a ninguno.
- **API:** `UsersController` y `RolesController` llevan `[Authorize(Roles = NombresRoles.Admin)]` **en cada acción** (no en la clase: los atributos de clase y acción se suman y `/me` quedaría exigiendo Admin). Excepciones: `login` y `logout` (`[AllowAnonymous]`) y `GET /api/Users/me` (`[Authorize]` sin rol: datos de la base por el claim NameId, `roles` de los claims del token). `register` también exige Admin. Los tests de reflexión de `CuentaClara.Tests/Seguridad` fallan si se agrega una acción sin revisar sus permisos.
- **`UserDto`** trae `ImageUrl` y `Roles` (ya no existe `UserDtoDetails`): el login devuelve los roles.
- **Front:**
  - `core/auth/roles.ts` (`ROL_ADMIN`, `esAdmin`, `nombreRol`) y `core/auth/sesion.service.ts` (`usuario$`, `establecer`, `refrescar()` → `/me` una vez por carga del layout; ante 5xx o red caída conserva el usuario guardado; 401 lo resuelve el interceptor). El interceptor no inyecta `SesionService` (ciclo con `HttpClient`).
  - `app-navigation.ts`: lista plana `ItemNavegacion` (secciones con `seccion: true`, pantallas con `icon` y `path`, `soloAdmin`). `navegacionPara(usuario)` filtra por rol y quita secciones vacías; `ubicacion(path)` alimenta el toolbar.
  - `core/auth/rol.guard.ts` (`RolGuardService`, `data: { roles: [...] }`): sin el rol vuelve a Importar con el aviso "No tenés permiso para ver esa pantalla."; si el usuario guardado no trae `roles`, espera a `/me`.
- **Layout** (`layouts/side-nav-outer-toolbar`): `dx-drawer` de alto completo; el panel es el sidebar y el contenido es toolbar + `main.content` (`cc-page`) + footer al pie. Tramos con `BreakpointObserver` `(min-width: 1024px)`: escritorio con `shrink` (248 px expandido / 68 px rail, recordado en `localStorage['cc-sidebar']`) y cajón `overlap` de 280 px (máx. 85 %) que se cierra al tocar fuera, al navegar y con Esc (el foco vuelve al botón de menú). El host lleva `data-tramo` y `data-sidebar`. En el cajón el sidebar necesita un ancho explícito (en `overlap` DevExtreme toma el ancho del contenido), y `closeOnOutsideClick` es una función que excluye el botón de menú (si no, el mismo clic que abre el cajón lo cierra).
- **Sidebar** (`side-navigation-menu`, `nav.cc-sidebar`; desde el SPEC 12 sigue al modo y al acento: azul marino con la aurora del acento en oscuro y blanco en claro, con las variables `--cc-sb-*` de `_navegacion.scss`): logo (en el tono del modo), `dx-tree-view` plano (`keyExpr="id"`, títulos de sección deshabilitados con `.cc-nav-nodo-seccion`, `data-item-id` en cada nodo), indicador `.cc-nav-indicador` que se mide (descontando el `translateY` de la cascada de entrada, y otra vez al terminarla) y se mueve con `transform`, tooltip compartido en rail y botón de rail al pie. Las flechas, Inicio y Fin se registran con `registerKeyHandler` porque las del `dx-tree-view` no saltan los ítems deshabilitados; Enter y espacio son los del widget. Movimiento: aurora que deriva una vez (`cc-aurora-deriva`), spotlight, cascada `cc-fade-up` que espera a `sinSplash()` (`core/brand/splash.ts`) y `view-transition-name: cc-sidebar` sin animación.
- **Toolbar** (`app-header`, `header.cc-toolbar`, `view-transition-name: cc-toolbar`): sigue el tema (`data-tema`), translúcido con `backdrop-filter`, `data-scroll="si"` cuando el contenido está desplazado (listener de `scroll` en captura sobre `.layout-contenido`). Muestra el botón de menú y el símbolo solo en cajón, la ubicación (sección › pantalla; solo la pantalla con <600 px), idioma, tema y usuario. `user-avatar` con `[usuario]` muestra la foto o las iniciales (también si la imagen falla). En el menú de usuario, `dx-list` ya ejecuta el `onClick` de cada ítem: no hay que llamarlo también en `onItemClick`.
- **e2e:** `e2e/layout.spec.ts`. `e2e/support.ts` tiene `DEMO_USER` (Cliente), `DEMO_ADMIN` y un mock de `/me` que devuelve el usuario guardado en el navegador (401 si no hay).

## Pantallas y APIs paginadas (SPEC 07)

- **Paginado (contrato propio):**
  - query `skip` (≥ 0), `take` (1 a 200, 50 por defecto), `orden` (`campo` ascendente o `-campo` descendente, con lista blanca por endpoint) y `busqueda`; respuesta `{ items, total }` dentro de `ApiResult`;
  - un valor fuera de rango o un campo de orden desconocido lanza `ArgumentException` → 400;
  - Application usa `DTOs/Comun/ConsultaPagina` y `Pagina<T>`; el repositorio recibe `CriterioPagina<TCampo>` (`Domain/Consultas`) y desempata siempre por `Id`;
  - la búsqueda es `LIKE '%texto%'` con los comodines escapados (`PatronLike`); distingue tildes por la intercalación de la base (`Modern_Spanish_CI_AS`);
  - en el front: `core/models/pagina.ts` (`IPagina`, `IConsultaPagina`) y un `CustomStore` con `remoteOperations` de paginado y orden. Las grillas paginadas no tienen header filter ni filtros de columna: los filtros van en el encabezado.
- **Liquidaciones:**
  - `GET /api/Liquidaciones` filtra por `desde` / `hasta` (sobre `FechaLiquidacion`, inclusivos), `procesadora`, `conPendientes` y `busqueda` (número, comercio o quién la subió) y responde `{ puedeBorrar, items, total }`;
  - `GET /api/Liquidaciones/resumen` (`[Authorize]`, cualquier rol; `desde`, `hasta`, `procesadora`): cantidad, neto, cantidad con pendientes, `porProcesadora` (siempre las 3) y `porMes` (meses continuos, 12 como máximo), con agregados en SQL;
  - `TotalDeducciones` y `ConceptosSinClasificar` son columnas guardadas en `Liquidaciones` (migración `TotalesLiquidacion`). Solo las escribe `LiquidacionService`, con `TotalesLiquidacion.Recalcular`, al guardar y al recategorizar, en el mismo `SaveChanges`. El PUT de un concepto devuelve los dos totales recalculados.
- **Usuarios y roles:**
  - `GET /api/Users` paginado: `busqueda` sobre usuario, nombre, apellido y email; `rol=Admin|Cliente|sin-rol`; orden `nombre|usuario|email`. Son 2 consultas (COUNT y la página con sus roles), sin N+1;
  - el alta (`POST /api/Users/register`) recibe `roles`. Los errores de Identity salen en español (`DescriptorErroresIdentity`, registrado en `AddIdentity` de `Program.cs`) como 400 con `errors`; un usuario o email repetido es 409;
  - protecciones en `UserService` (409; el usuario actual sale del claim `NameId`): no borrarse a sí mismo, no quitarse `Admin` y que quede al menos un administrador;
  - `GET /api/Roles` devuelve `RolResumenDto`: cantidad de usuarios, hasta 5 miniaturas y `delSistema`. `Admin` y `Cliente` no se borran ni se renombran, y un rol con usuarios no se borra (`DELETE /api/Roles/{id}`, solo Admin);
  - los servicios de administración devuelven un `TipoError` (`Validacion`, `NoEncontrado`, `Conflicto`) y el controlador responde con `this.ErrorResult(...)`. Los mensajes están en `Application/Comun/MensajesAdministracion`.
- **Volumen (`CuentaClara.Volumen`):** consola de la solución con dos comandos.
  - `sembrar --conexion "<cadena>"`: solo sobre una base cuyo nombre termine en `_Volumen`. La borra, la migra y carga 50.000 liquidaciones y 10.000 usuarios; imprime la contraseña de `volumen.admin`.
  - `medir --api <url> --usuario volumen.admin --clave <clave>`: p50 y p95 de 14 consultas. La meta es un p95 de 300 ms o menos.
  - Resultado y pasos en `docs/rendimiento/volumen.md`. En PowerShell 5.1 se corre con el `.exe` de `bin/`, porque se come el `--` de `dotnet run`.
- **Capa compartida (front):**
  - `cc-encabezado-pagina` (`components/utils/encabezado-pagina`): el único `h1` de cada pantalla, la descripción y los slots `[acciones]` y `[filtros]`. Es sticky y se compacta con scroll-driven animations; en las pantallas de grilla, con `.cc-pantalla-grilla` y la grilla `.cc-grilla-encabezado` (`scroll-timeline`). Sin soporte queda fijo. Sus animaciones `cc-encabezado-*` figuran siempre como `running` en `getAnimations()`.
  - `avisar(contenido, tipo)` (`core/avisos/avisos.ts`, tipos `exito`, `info`, `aviso` y `error`): `notify` en pila abajo a la derecha, de 3, 3, 5 y 6 s (8 s con acción), con la clase `cc-aviso`, que además escribe en la región viva `#cc-avisos-vivos` (polite o assertive). Desde el SPEC 13, `contenido` es un texto o `{ titulo, detalle?, accion? }`, con ícono, cruz y pausa (ver "Mensajes, combos y versión"). Las pantallas propias no usan `notify` directo.
  - `cc-estado-vacio` (`tipo` `vacio`, `sin-resultados` o `error`, con slot de acción): lista vacía, sin resultados o error de carga (en lugar de un aviso). Un error dentro de un panel, popup o formulario es un `cc-alerta` (SPEC 13).
  - `cc-boton-estado` (`[(estado)]` `inicial`, `cargando` o `exito`; `(pulsar)` solo emite en `inicial`; vuelve solo a `inicial` a los 1,2 s; Enter y Espacio los atiende el componente, porque con `template` DevExtreme no lo activaba con el teclado) y `cc-anillo` (`girando` o `cerrado`): el hito "la cuenta que cierra". Desde el SPEC 13 acepta las variantes del SPEC 10 (`tipo` / `modo`), `etiqueta` y `descripcion`, y lo usan todas las acciones que esperan a la API.
  - Movimiento:
    - `*ccSalida` (como `*ngIf`, con `cc-skeleton-sale` al salir);
    - `animarSalida()` (`cc-sale` antes de quitar una fila o tarjeta);
    - `Cascada` (`core/motion/cascada.ts`): las primeras 12 filas con `.cc-cascada` y `--cc-cascada-i`; en las grillas anima los `td`;
    - `.cc-borde-vivo` en `_motion.scss`: desde el SPEC 10 solo lo lleva "Iniciar sesión";
    - `configurarPopups()` (`Popup.defaultOptions`: escala 0,96 → 1 en 240 ms y fundido de salida, también en los `confirm()`);
    - el destello `cc-fila-guardada`, de `_liquidaciones.scss`, que también usa Administración.
- **Pantallas:**
  - **Historial:** filtros en el encabezado, con el período en `localStorage['cc-historial-periodo']` (por defecto `ultimos-3-meses`; `core/liquidaciones/periodos.ts`), 4 KPIs (`historial-kpis`) desde `resumen` y grilla remota con scroll virtual. Si el total filtrado es 0, pide `skip=0&take=1` sin filtros para distinguir "vacío" de "sin resultados".
  - **Plan de cuentas:** agrupado por tipo, con chips de los tokens `--cc-tipo-venta`, `-ajuste`, `-gasto` y `-impuesto` (`variables-mixin.scss`).
  - **Usuarios:**
    - vista grilla o tarjetas, recordada en `localStorage['cc-usuarios-vista']`; sin elección, tarjetas por debajo de 1024 px;
    - las tarjetas cargan de a 48 con un `IntersectionObserver`, y `?rol=` preselecciona el filtro;
    - `usuario-panel` (ver, editar, alta con "Generar" y "Copiar" la contraseña, y borrar) reemplaza a `user-panel-edit`;
    - no tiene export.
  - **Roles:** tarjetas con avatares y `rol-popup`, que reemplaza a `role-new-form`.
- **e2e:** `e2e/pantallas.spec.ts`.

## Clientes (SPEC 09)

Cada cliente es una empresa con sus usuarios, sus liquidaciones y su plan de cuentas; nadie ve los datos de otro. Guía de operación: `docs/operacion/clientes.md`.

- **Modelo:** `Cliente` (`Domain/Entities/Clientes`, tabla `Clientes`: nombre único, CUIT opcional único de 11 dígitos validado con `ValidadorCuit`, `Activo`). `AppUser.ClienteId` (`Guid?`), `Liquidacion.ClienteId` y `CuentaContable.ClienteId` (clave `(ClienteId, Categoria)`). Plan modelo en `CuentasContablesModelo` (con el `HasData`), que se copia al crear un cliente. Migración `ClientesSeparados` (escrita a mano): los datos que había quedaron en "Cliente de pruebas" (`Id` fijo `5f0c6a2e-2b9e-4c1a-9d3e-0c11e9000009`).
- **Contexto del pedido:** `IContextoCliente` (Application/Clientes; `ClienteElegido()` da el cliente o `null` en "Todos") y `ContextoCliente` (Infrastructure/Clientes, scoped; también registrado como sí mismo). Por defecto **no ve nada** (`ClienteId = Guid.Empty`). `ContextoCliente.Sistema()` ve todo (Volumen y tests); los sembradores del arranque usan `VerTodosLosClientes()`.
- **`ContextoClienteMiddleware`** (entre `UseAuthentication` y `UseAuthorization`; no actúa en login, logout ni fuera de `/api`): una consulta por pedido, sin caché (`IClienteRepository.ObtenerPertenenciaAsync`). Admin: sin `X-Cliente-Id` ve todos; con uno existente, ese (aunque esté suspendido); si no existe, 404 `cliente-inexistente`. El resto: su cliente, ignorando el encabezado; sin cliente 403 `sin-cliente`, suspendido 403 `cliente-suspendido` (los códigos van en `errors`; mensajes en `Application/Comun/MensajesClientes`). El login responde el mismo 403 con la contraseña correcta.
- **Filtros globales de EF:** `ApplicationDbContext` recibe `IContextoCliente` y filtra `Liquidacion` y `CuentaContable` con `VerTodos || ClienteId == contexto`. Una liquidación de otro cliente es 404. Los conceptos y archivos se leen siempre a través de `Liquidaciones`. Consultas que deben ver todo (conteos de la pantalla Clientes) usan `IgnoreQueryFilters()` y filtran a mano. Duplicados por cliente (índices únicos `(ClienteId, HashSha256)` y `(ClienteId, Procesadora, NumeroLiquidacion)`).
- **Liquidaciones:** `leer` y guardar exigen un cliente elegido ("Elegí un cliente antes de importar."). En "Todos" el listado trae `clienteNombre`, busca también por el nombre del cliente y ordena por `cliente`. La vista previa, el detalle y el Excel usan el plan **del cliente de la liquidación** (`PlanDeCuentas.DelClienteAsync`, con el modelo para las categorías que falten).
- **Plan de cuentas:** `GET /api/PlanCuentas` da el del cliente, o el modelo (`esModelo: true`) con el Admin en "Todos"; el PUT solo pide sesión.
- **API nueva:** `ClientesController` (paginado con `busqueda` y `estado=activo|suspendido`, orden `nombre|alta`; alta, edición, `suspender`, `reactivar` y borrar solo sin usuarios ni liquidaciones; todo Admin; el DELETE responde 200), `RegistroController` (`GET /api/Registro`, Admin), `POST /api/Users/me/clave` (cualquier sesión) y `POST /api/Users/{id}/clave` (Admin, con `GeneratePasswordResetTokenAsync`). `UserDto`, `CreateUserDto` y `UpdateUserDto` llevan `clienteId` (el PUT lo aplica siempre: `null` es "sin cliente"); `GET /api/Users` filtra con `cliente=<id>|sin-cliente`.
- **Registro de acciones** (`RegistroAcciones`, `TipoAccion`): `IRegistroAcciones.AgregarAsync` va en el `SaveChanges` de la acción (EF: liquidaciones, plan, clientes; se agrega antes de guardar) y `RegistrarAsync` guarda después del éxito (Identity: usuarios y contraseñas; si falla, solo log). Toma usuario y cliente del contexto. Nunca lleva contraseñas. Se registran las modificaciones y las descargas del Admin.
- **Front:** selector de cliente (`components/library/selector-cliente`, en el toolbar o arriba del menú en el cajón) con `localStorage['cc-admin-cliente']` y `core/clientes/cliente-seleccionado.service.ts` (`seleccion$`); el interceptor lee `localStorage` directo para `X-Cliente-Id`. Pantallas `pages/admin-clientes` (con `cliente-panel`) y `pages/admin-registro`; `cambiar-clave-popup` en el menú de usuario; `usuario-panel` con el campo Cliente y "Restablecer contraseña". `/auth/reset-password` es informativa y no existen `/auth/create-account` ni `/auth/change-password`. Estilos en `theme/styles/_clientes.scss`.
  - Importar en "Todos" muestra un estado vacío con su propio selector ("Elegí un cliente para importar"); con una liquidación leída, cambiar de cliente pide confirmar.
  - `cliente-panel` y `usuario-panel`: si desde afuera cambian el `modo` (se toca otra fila) mientras el botón con estado muestra el éxito, ese botón desaparece sin volver a `inicial`; por eso `ngOnChanges` da el guardado por cerrado y `versionGuardado` descarta la respuesta de un guardado viejo.
- **e2e:** `e2e/clientes.spec.ts`. En `pantallas.spec.ts` el administrador opera por defecto como `CLIENTE_DEMO` (siembra `cc-admin-cliente`), porque en "Todos" Importar no muestra el asistente.
- **Volumen:** `sembrar` crea 100 clientes (Volumen Grande con 20.000 liquidaciones) y 20.000 acciones; `medir` suma Volumen Grande con `X-Cliente-Id`, Clientes y Registro.

## Botones y grillas (SPEC 10)

Guía completa: `docs/diseno/botones-y-grillas.md`. El e2e es `e2e/botones-grillas.spec.ts`.

- **Alcance:** `SideNavOuterToolbarComponent` pone `data-zona="app"` en `<html>` (y lo quita al destruirse). Las reglas de `theme/styles/_botones.scss` y `_grillas.scss` (mixins `reglas($mode)`, incluidos desde `variables-mixin.scss`, así cargan después de DevExtreme) cuelgan de `html[data-zona="app"]`: alcanzan a los popups y diálogos (en `<body>`) y no a `/auth/*`, `#/cookies` ni al cartel de cookies del login, que siguen esmeralda y con el borde vivo.
- **Botones:** el selector es `dx-button.dx-button` (el host de Angular), que no alcanza a los botones internos de DevExtreme (desplegables, calendario, paginador): los editores de los formularios siguen compactos.
  - 32 px de alto, 8 px de radio, texto de 13 px, ícono de 16 px. Tema e idioma del toolbar: 32 px con 10 px de radio.
  - Variantes con los `type` / `stylingMode` de siempre: primario `default`/`contained` (marino `#0F172A`; en oscuro invertido, `#F1F5F9` con texto marino), secundario `normal`/`outlined`, terciario `normal`/`text`, peligro `danger`/`text` y peligro relleno `danger`/`contained` (solo en los diálogos de borrar). Tokens `--cc-boton-*` (`$cc-modes` de `_palette.scss`).
  - El esmeralda queda para el foco, el éxito (`cc-boton-estado` en `exito`), la selección y los acentos.
  - Jerarquía: un primario visible por zona (encabezado, pie de panel o popup, pie del asistente, estado vacío o de error); "Reintentar", "Limpiar filtros" y "Cancelar" son secundarios; "Actualizar" y "Columnas", terciarios; "Agregar" usa `plus`; volver un paso es "Anterior".
  - Pies de `usuario-panel` y `cliente-panel`: `[Borrar …]` a la izquierda y `.cc-panel-acciones-grupo` (`[secundarios] [Cancelar] [Primario]`) a la derecha; la nota de "Borrar" deshabilitado va en su propia fila, abajo (orden de foco igual al visual). El panel de liquidación es `[Borrar] … [Descargar original] [Descargar Excel]`. Los paneles miden 460 px. El cerrar de los paneles lleva `cc-panel-cerrar`, y el ojo de las contraseñas, `cc-clave-ojo`.
  - Confirmaciones con `confirmar({ titulo, mensaje, consecuencia, accion, tono, escribir })` (`core/avisos/confirmar.ts`, sobre `custom()`; `tono` es `peligro`, `atencion` o `neutro` desde el SPEC 13): `[Cancelar] [Acción]` con el verbo, foco inicial en "Cancelar" (en la acción con `neutro`), Esc cancela y al cerrarse el foco vuelve a donde estaba. No se usa `confirm()` de DevExtreme (los e2e hacen clic en el verbo, no en "Sí").
  - Los editores de `.cc-encabezado-filtros` y el selector de cliente del toolbar miden 32 px; los filtros, con el borde `--cc-boton-borde` y la línea de abajo en `--cc-boton-borde-fuerte` (slate, no el azulado de Fluent), alineados por abajo, y los switches apagados en el color de etiqueta. `cc-vista-selector` es un segmentado de 32 px con el activo marcado por un anillo slate de 3:1.
  - En Revisión, el pie del asistente es sticky dentro de la tarjeta (con 760 px de alto o más).
- **Grillas:** las 7 propias llevan `class="cc-grilla"`, `[showBorders]="false"`, `[showColumnLines]="false"`, `[showRowLines]="true"` y `[rowAlternationEnabled]="false"`.
  - Encabezado de 36 px con etiquetas de 12 px semibold en tipo oración (en mayúsculas truncaban a 1440 px); filas de 44 px (56 en Usuarios y Clientes), 12 px de aire por celda (10 en las de conceptos) y 16 px contra los bordes.
  - Hover neutro (el texto al 4 % en claro y al 6 % en oscuro) que cuelga de `.dx-state-hover`: solo lo tienen las grillas con `hoverStateEnabled` (Registro no). Le gana al de Fluent, que es (0,8,1), con cadenas de `:not()`.
  - Fila elegida: el texto al 7 % y una barra esmeralda de 3 px. Historial usa la fila enfocada; Usuarios y Clientes, `cc-fila-elegida` con `FilaElegida` (`core/liquidaciones/filas.ts`: `revisar()` en `ngDoCheck`, `preparar()` en `onRowPrepared`, que también pone `aria-selected`).
  - En `.cc-grilla-zona` la grilla es una superficie de 14 px de radio que termina en la última fila (las celdas pintan la superficie con `:where()`, así el hover, la fila elegida y el ámbar le ganan). La última fila (`.dx-data-row:has(+ .dx-freespace-row)`) no lleva separador y redondea sus esquinas.
  - Columnas ocultas: el botón del detalle es un chevron de 28 px (no el "…"), con el nombre accesible en español cargado en `main.ts` (`dxDataGrid-ariaAdaptiveExpand` / `-Collapse`). Para que una columna no se esconda en escritorio, `width` fijo en las de contenido corto.
  - En las grillas de conceptos la cuenta es una sola columna, "código · nombre" (Revisión y panel).
  - Paginador solo en las grillas de conceptos, con `visible="auto"` y la página actual neutra. Fechas con día y mes de dos dígitos en grillas, paneles y fichas (`core/liquidaciones/liquidaciones.formato.ts`: `FORMATO_FECHA` / `FORMATO_FECHA_HORA` para `[format]` de columna, `formatFecha` / `formatFechaHora` y los pipes `ccFecha` / `ccFechaHora`, todos con Intl).
  - `grid-skeleton` calca esas medidas (input `alto`: 56 en Usuarios y Clientes, 48 en Registro).

## PWA, notificaciones y Mi cuenta (SPEC 11)

Guía de operación: `docs/operacion/pwa-y-notificaciones.md`. e2e: `e2e/notificaciones.spec.ts`, `e2e/mi-cuenta.spec.ts` y `e2e/pwa.spec.ts` (este con `npm run e2e:pwa` y `e2e/playwright.pwa.config.ts`).

- **Service worker:** `@angular/service-worker`, activado solo en la configuración `production` (`ngsw-config.json`): un service worker por idioma (scope `/es/`, `/en/`, `/pt/`). `ng serve` y la configuración `e2e` no lo registran.
  - Grupos: `app` (prefetch: `index.html`, manifest, favicons, `*.js`, `*.css`) y `activos` (lazy: `assets/**`, `media/**` y las fuentes). Sin `dataGroups`: nunca guarda nada de `/api` ni de `/uploads`.
  - Con el service worker activo, el interceptor agrega `ngsw-bypass` a los pedidos a `/api/` (el service worker no los toca y Playwright los mockea con `page.route`).
  - La API sirve `index.html`, `ngsw.json`, `ngsw-worker.js`, `safety-worker.js`, `worker-basic.min.js` el manifest y los dos bundles de alto contraste (SPEC 12, sin hash) con `no-cache`, y los `.js`/`.css` con hash con `max-age=31536000, immutable` (`Extensions/CacheFront.cs`).
- **Manifest:** `id` y `scope` en la raíz (una sola app instalada para los 3 idiomas), `start_url` en la carpeta del idioma y atajos a Importar e Historial (nombres en `tools/seo/meta.json`: `atajoImportar`, `atajoHistorial`). `npm run brand` genera además `assets/icons/badge-96.png`.
- **`core/pwa/`:** `ConexionService` (`enLinea$`), `ActualizacionesService` (`SwUpdate`: busca versiones cada 30 min con la pestaña visible y al volver; no recarga sola) e `instalacion.ts` (`escucharInstalacion()` en `main.ts`, antes del bootstrap; `instalable$`, `instalada()`, `instalar()`). `cc-banda-app` (`components/utils/banda-app`) va entre el toolbar y el contenido: "Sin conexión" (`role="status"`) y "Hay una versión nueva" con "Actualizar".
- **Notificaciones (API):** entidades en `Domain/Entities/Notificaciones` (tablas `Notificaciones`, `SuscripcionesPush`, `NotificacionesSilenciadas`, FK a `Users` en cascada; migración `Notificaciones`). Una fila por destinatario, sin filtro global de cliente: todo se filtra por el usuario de la sesión.
  - Tipos: `LiquidacionNueva`, `ConceptosSinClasificar` (para los Admin), `LiquidacionBorrada`, `ClienteReactivado`, `ClaveCambiada` y `Anuncio`. Recategorizar y editar el plan no notifican.
  - `INotificador` (Application; implementación en Infrastructure): en las acciones de EF va en el mismo `SaveChanges`; `ClaveCambiada` (Identity) se guarda después del éxito.
  - `NotificacionesController`: listado (`take` 1–50), `no-leidas`, `{id}/leida`, `leidas`, `anuncios` (Admin), `preferencias` y `suscripciones` (`PUT`, `baja`, `prueba`).
  - `ServicioPurgaNotificaciones` borra en segundo plano (1 min después de arrancar y cada 24 h) las de más de 90 días y las suscripciones sin uso en 30 días.
- **Push:** Web Push con VAPID (`Lib.Net.Http.WebPush`, detrás de `IEnviadorPush`). `NotificacionesGuardadasInterceptor` encola los ids guardados en `ColaPush` y `ServicioEnvioPush` (BackgroundService) los envía con `DespachadorPush`: hasta 4 a la vez, TTL 24 h, sin reintentos; un 404/410 borra la suscripción. No se envía si el tipo está silenciado (salvo `ClaveCambiada`), si el cliente está suspendido o si la suscripción no se usa hace 30 días. Textos en `Application/Notificaciones/TextosPush` (es, en, pt; sin importes, CUIT ni archivos).
- **Campana** (`components/library/centro-notificaciones`, en el toolbar antes del idioma) y `core/notificaciones/`: `noLeidas$`, panel `dx-popover` de a 20, marcar leídas, `?notificacion=<id>` marca leída y se quita con `replaceUrl`, y `setAppBadge` con la app instalada. El sondeo de `no-leidas` (`sondeo.ts`) es cada 60 s **solo con la pestaña visible y actividad en los últimos 10 min**: la base gratis de Azure se pausa tras 60 min sin consultas, y una pestaña quieta no debe mantenerla despierta. Textos en `textos-notificacion.ts`.
- **Push en el front** (`core/notificaciones/push.service.ts`, `SwPush`): activar/desactivar desde Mi cuenta, renovar una vez por carga, la suscripción sigue al idioma (da de baja las de los otros service workers) y `localStorage['cc-push']`.
- **Anuncios:** "Enviar anuncio" en el encabezado de Clientes abre `anuncio-popup` ("Para": un cliente activo o todos; confirma con "Enviar" si es para todos).
- **Foco y DevExtreme:** cambiar `disabled` o `readOnly` de un widget le quita el `tabindex` (`_refreshFocusState`) y el foco cae a `<body>`. Los controles que se usan con el teclado mientras guardan (switch del push, casillas de tipos, "Cargar más", "Marcar todas") no se deshabilitan: ignoran o revierten los cambios de mientras tanto.
- **Popups con formulario:** `cerrarConEscape(elemento, cerrar, puedeCerrar)` (`core/avisos/cerrar-con-escape.ts`) hace que Esc cierre desde cualquier campo o desde el botón cerrar (DevExtreme solo lo atiende con el foco en el contenedor), sin pisar un desplegable abierto ni cerrar mientras se guarda. Lo usan `anuncio-popup`, `cambiar-clave-popup` y `rol-popup`. `mantenerDescripcion(campo, id)` (`core/avisos/descripcion-campo.ts`) conserva un id propio (un contador) en el `aria-describedby`, que DevExtreme borra entero al irse un error de validación. El "Close" de DevExtreme se traduce en `main.ts` (`Cerrar`; su paquete español decía "Cerca").
- **Mi cuenta** (`pages/mi-cuenta`, ruta `/mi-cuenta`, primer ítem del menú de usuario; `ItemNavegacion.fueraDelMenu`): perfil (`PUT /api/Users/me`: nombre, apellido, teléfono y foto; registra `PerfilEditado`; `form-photo` muestra las `iniciales` si no hay foto, y "Guardar" se habilita solo con cambios), seguridad, notificaciones (switch del dispositivo, prueba y tipos por rol), apariencia (SPEC 12) y app (instalar). El menú de usuario suma "Instalar app" cuando el navegador lo ofrece. Estilos en `theme/styles/_notificaciones.scss`.

## Tema y colores (SPEC 12)

Guía completa: `docs/diseno/tema-y-colores.md`. e2e: `e2e/apariencia.spec.ts`.

- **Preferencias** (`core/apariencia/`): modo (`Claro`, `Oscuro`, `Sistema`; por defecto `Sistema`, con `prefers-color-scheme` en vivo), alto contraste (`null` = según el sistema con `prefers-contrast: more`, `true`, `false`) y acento (`null` o uno de los 6 de `ACENTOS`, `acentos.ts`: esmeralda, cian, azul, índigo, violeta y grafito).
  - En la cuenta: columnas `AparienciaModo`, `AparienciaAcento` y `AparienciaAltoContraste` de `Users` (migración `Apariencia`), `UserDto.apariencia` (`null` = nunca guardó) y `PUT /api/Users/me/apariencia` (cualquier sesión; 200 sin escribir si no cambió; no va al registro de acciones).
  - Caché: `localStorage['cc-apariencia']` = `{ v: 1, modo, acento, altoContraste, pendiente?: { usuarioId } }`. Migra `app-theme` (con `pendiente` sin usuario) y lo borra. El logout la conserva; el evento `storage` sincroniza las pestañas.
  - Reconciliación (`AparienciaService.aplicarDeCuenta`, con `SesionService.usuarioDelServidor$`: el login y cada `/me`): si la caché tiene `pendiente` de ese usuario o sin usuario, gana la caché y se sube; si no, gana la cuenta. Un cambio se aplica al instante, va a la caché con `pendiente` y el PUT sale a los 300 ms; si falla, avisa "No se pudo guardar la apariencia en tu cuenta. Quedó en este dispositivo.".
- **Acento efectivo:** alto contraste (fijo: `#1E40AF` en claro, `#FACC15` en oscuro) > Admin operando en un cliente con color > el elegido > el color del cliente del usuario (`UserDto.clienteAcento`) > esmeralda. El color del cliente es `Cliente.Acento` (`ClienteDto`, `ClienteResumenDto` y `GuardarClienteDto`; el PUT lo aplica siempre y `null` lo borra). `cc-admin-cliente` guarda también el acento del cliente elegido.
- **`AparienciaService`** (reemplaza a `ThemeService`, que ya no existe): `preferencias$`, `resuelta$`, `oscuro$` y `cambiar()`.
  - Pone en `<html>` `data-tema` (`claro` | `oscuro`), `data-acento` (id en minúsculas) y `data-contraste="alto"`, y actualiza `<meta name="theme-color">`.
  - Deja activo un solo bundle con `CSSStyleSheet.disabled` (no con `link.disabled`, que descarta la hoja). `theme-light` y `theme-dark` se inyectan; `theme-light-contrast` y `theme-dark-contrast` son `inject: false` y se cargan con su `<link>` la primera vez: el anterior se desactiva recién con el `load`. Los reconoce por el nombre completo del archivo. En el service worker van en el grupo lazy `temas-contraste`.
- **Generador** (`tools/temas/generar.mjs`, `npm run temas`):
  - compila Fluent 12 veces (6 acentos × 2 modos) y pasa a `var(--cc-dx-aN)` los colores que cambian con el acento;
  - escribe `theme/generado/dx-{light,dark}.css`, con un bloque `html[data-zona="app"][data-acento="<id>"]` por acento (fuera de la zona interna todo queda esmeralda), y `dx-{light,dark}-contrast.css`;
  - verifica 12 de 12 contra el CSS compilado y que los ids de `$cc-acentos`, `ACENTOS` y el enum `Acento` de la API coincidan, y reescribe las URL de las fuentes de íconos;
  - los 4 CSS se versionan, no se editan a mano y están en `.stylelintignore`. `_palette.scss` lleva solo comentarios `//`: un `/* */` saldría en los CSS generados.
- **Tokens** (`variables-mixin.scss`): `--accent-color` (texto), `--cc-acento` y `-hover`, `--cc-acento-relleno` (`-hover`, `-activo`) con su texto `--cc-acento-relleno-texto` (blanco; negro sobre el amarillo del alto contraste oscuro), `--cc-acento-sobre-marino` (el sidebar en oscuro), `--cc-muestra-<id>` y `--cc-esmeralda-texto` (los colores con significado que no siguen al acento: chip Admin, acciones sobre clientes y rol del menú de usuario). `--dx-color-primary` y `--dx-color-link` se vuelven a apuntar a `--cc-acento`, porque el módulo de colores de Fluent los reescribe en esmeralda.
- **Sidebar:** sigue al modo y al acento (a pedido, después del plan original): en oscuro, azul marino con la aurora del acento; en claro, blanco con un velo del acento detrás del logo, texto `#334155` / `#64748B` y el activo en el acento con un 20 % de azul marino (4,5:1 o más con los 6 acentos). Los colores son las variables `--cc-sb-*` de `_navegacion.scss`, que el alto contraste pisa. El tooltip del rail es oscuro en los dos modos.
- **No siguen al acento:** la marca (logo, pantalla de carga, `/auth/*`, aurora del login y `#/cookies`), el primario marino, el éxito de `cc-boton-estado`, el éxito, el error y el ámbar, los chips de tipo, rol y estado, y la paleta de los gráficos.
- **Alto contraste:** `theme/styles/_alto-contraste.scss`, solo en los bundles de contraste y dentro de `@media (forced-colors: none)`: texto de 7:1, bordes de 4,5:1, foco de 3 px, toolbar sin `backdrop-filter`, sidebar plano (negro en oscuro, blanco en claro) sin aurora, enlaces subrayados, el marco de la grilla sobre el contenido y `/auth/*` sin aurora ni escena. El chip Admin y las acciones sobre clientes usan el verde de éxito, y en oscuro el ámbar es naranja (`#FB923C`), para no confundirse con el acento amarillo.
- **Interfaz:**
  - `theme-switcher`: el botón "Apariencia" del toolbar abre un menú con `menuitemradio` (Claro, Oscuro y Según el sistema) y "Más opciones de apariencia", que abre `/mi-cuenta?seccion=apariencia`;
  - la sección "Apariencia" de Mi cuenta (`components/library/apariencia-ajustes`): radios nativos para el modo, el alto contraste y el acento (las flechas eligen; los de DevExtreme solo movían el foco);
  - `cc-selector-acento` (`components/utils/selector-acento`), que también es el campo "Color" de `cliente-panel`;
  - puntos de color en la grilla de Clientes y en el selector de cliente. Estilos en `theme/styles/_apariencia.scss`.

## Mensajes, combos y versión (SPEC 13)

Guía completa: `docs/diseno/mensajes-y-combos.md`. e2e: `e2e/mensajes-combos.spec.ts`. Todo cuelga de `html[data-zona="app"]`: el login, `#/cookies` y el cartel de cookies no cambian.

- **Estilos:** `theme/styles/_mensajes.scss` (avisos, diálogos, validación, `cc-alerta`, `cc-nota`) y `_combos.scss` (botones internos, lista, hoja, chips de Roles, `.cc-tooltip`), con el mixin `reglas($mode)` desde `variables-mixin.scss`. `configurarCombos()` y `configurarValidacion()` se llaman en `AppComponent` junto a `configurarPopups()` (la validación, fuera de la zona de Angular).
- **Avisos:**
  - `avisar()` arma el toast con `contentTemplate`: ícono (`core/avisos/iconos.ts`), `.cc-aviso-texto.dx-toast-message` (título, detalle y acción) y la cruz "Cerrar aviso";
  - el tiempo lo maneja `avisar()` (a DevExtreme le pasa un `displayTime` enorme): se pausa con mouse o foco adentro y vuelve a correr entero;
  - `avisoDeError(generico, error)` (`mensaje-error.ts`) da el título genérico y el mensaje específico como detalle; `accionReintentar(fn)` arma "Reintentar";
  - con un panel lateral abierto (usuario o cliente desde 1024 px, liquidación desde 1280 px) la pila va a la izquierda del panel, para no tapar su pie, sin pasar el borde del sidebar (`min(…, 100vw - 664px)`); con menos de 600 px va a 16 px de los bordes.
- **Diálogos:** `confirmar()` suma ícono por tono (`.cc-dialogo-<tono>`), `consecuencia` en su párrafo y `escribir` (solo "Borrar cliente": el verbo queda deshabilitado hasta escribir el nombre).
- **Validación:**
  - el mensaje de DevExtreme queda oculto en la zona y `configurarValidacion()` (un `MutationObserver`) copia su texto a un `<p class="cc-campo-error">` justo después del editor, en el flujo;
  - no cambia `validationMessageMode` (DevExtreme pinta el texto también en `auto`);
  - dos campos en una fila de grilla van cada uno en un `<div class="cc-campo">`;
  - en las grillas (Plan de cuentas) queda el globo;
  - al guardar, `enfocarPrimerInvalido(resultado)`.
- **Alertas y notas:** `cc-alerta` (`components/utils/alerta`; `tipo`, `titulo`, `icono`, `rol`, `aLaVista` para desplazarla a la vista al aparecer, slot `[acciones]`) reemplaza a las 8 clases de alerta de antes, y `.cc-nota` a las notas de ayuda. `banda-app` lleva `data-nivel` (`aviso`, `info`, `error`).
- **Combos** (`core/combos/combos.ts`):
  - al enfocar un select box con búsqueda, su texto queda elegido (con el mouse, después de soltar el botón): lo escrito busca desde cero en lugar de sumarse al valor;
  - se enganchan en el `onShowing` / `onShown` por defecto de `Popup`: resaltado de la búsqueda con `mark.cc-coincidencia` sobre los nodos de texto (también en templates propios), "No hay opciones." / "Sin resultados para «…».", y la hoja inferior (`.cc-combo-hoja`) si el ancho al abrir es menor que 600 px;
  - cruz de los filtros del encabezado con `[buttons]="botonesFiltro(etiqueta, limpiar)"` y `[class.cc-filtro-con-valor]`;
  - la categoría de las grillas de conceptos usa `[editorOptions]="EDITOR_CATEGORIA"` (buscable), `[selectTextOnEditStart]="true"` y `prepararEditorCategoria(e)` en `onEditorPreparing`: solo las asignables y, con un concepto sin clasificar, el editor vacío con "Elegí una categoría" (`SinClasificar` no está en la lista: mostraba el código crudo y lo escrito se le sumaba);
  - los ancestros de `cc-encabezado-pagina` llevan `overflow-anchor: none` (`_pantallas.scss`): con el encabezado que se compacta, el scroll anchoring generaba un evento `scroll` por cuadro y `hideOnParentScroll` cerraba las listas al abrirlas;
  - Esc dentro de una lista, hoja o popup abiertos no cierra el cajón (el layout lo mira en la fase de captura).
- **Tooltips:** `activarTooltips()` (`core/tooltip/tooltips.ts`, con el layout interno) muestra uno solo para los botones de solo ícono, `.dx-closebutton` y `[data-cc-tooltip]` (500 ms con mouse, enseguida con foco de teclado, Esc lo oculta). Un `title` pasa a `data-cc-tooltip`, y `data-cc-tooltip-lado="derecha"` lo pone a la derecha (la versión del sidebar, para no tapar "Contraer menú"). No usar `hint` en los botones internos: poner `data-cc-tooltip`.
- **Botones con estado:** la tabla de `docs/diseno/mensajes-y-combos.md`. La clase de la pantalla queda en el host `cc-boton-estado`; el `.dx-button` interno lleva `cc-boton-estado-boton` y `data-estado` (los e2e lo buscan como `.cc-x .dx-button`). Los borrados cierran el panel o quitan la tarjeta recién cuando termina el éxito (`estadoChange` en `inicial`). `form-photo` emite `(subida)` (`inicio`, `ok`, `error`) para "Cambiar foto".
- **Versión:**
  - `version` de `packages/angular/package.json` (y su entrada en el `package-lock.json` de la raíz). **Regla:** al cerrar cada spec el menor pasa al número del spec (`1.<N>.0`); un arreglo publicado entre specs sube el parche; el mayor queda en 1;
  - `core/version/version.ts` la importa con `import paquete from '…/package.json'` (el import con nombre da un aviso de webpack) y lee los `<meta name="cc-commit">` / `cc-compilada` que completa `postbuild.mjs` (con `ng serve` es "compilación local");
  - se ve en el pie del sidebar expandido (`.cc-sidebar-version`, con tooltip), en el tooltip del rail, al final del cajón y en Mi cuenta › App.

## Marca (SPEC 04)

- **Fuente única:** `tools/brand/logo.mjs` (símbolo "C con check", colores por tono y composición). El nombre "CuentaClara" sale de `tools/brand/wordmark.mjs`: Plus Jakarta Sans 800 de `@fontsource/plus-jakarta-sans`, pasada a trazos con `opentype.js`, con tracking −0,03 em y `AJUSTES_KERNING`.
- **Qué genera `npm run brand`** (`tools/brand/generate.mjs`):
  - el kit `src/assets/brand/cuentaclara-{horizontal,vertical,simbolo}-{fondo-oscuro,fondo-claro,mono}.svg` y `src/favicon.svg`;
  - `src/app/components/utils/logo/logo-paths.ts` (con `ANILLO`: la C vista como anillo) y el bloque entre `<!-- cc-splash:inicio -->` y `<!-- cc-splash:fin -->` de `src/index.html`;
  - `favicon.ico` (16, 32 y 48 px), `assets/icons/{apple-touch-icon,icon-192,icon-512,icon-maskable-512}.png` (falla si el maskable se sale del círculo seguro del 80 %) y las 3 imágenes OG.

  Los archivos generados no se editan a mano, y dos corridas seguidas no dejan cambios en los textos. Sin el Chromium de Playwright, usa Chrome (`PW_CHANNEL=chrome`).
- **`cc-logo`** (`LogoComponent`/`LogoModule` en `components/utils/logo/`):
  - inputs `variante` (`horizontal` | `vertical` | `simbolo`), `tono` (`fondo-oscuro` | `fondo-claro` | `mono`, que usa `currentColor`), `movimiento` (`ninguno` | `entrada` | `hover`) y `alto` en px;
  - host con `role="img"` y `aria-label="CuentaClara"`, sin traducir;
  - estilos y keyframes en `theme/styles/_brand.scss` (global).

  Se usa en el sidebar (horizontal con `hover`, o solo el símbolo en rail; es un link a `/liquidaciones/importar`), en el toolbar solo en el tramo cajón (<1024 px: el símbolo, en el tono del tema), en `single-card` (horizontal con `entrada`: 32 px en el panel de marca y, en celular, 28 px arriba del formulario) y en `#/cookies` (horizontal con `hover`, dentro del link a `/`). En el sidebar, el toolbar y cookies mide 24 px. Con `forced-colors: active` todo el logo pasa a `CanvasText`. Ya no existe `.cc-wordmark`.
- **Pantalla de carga (preloader "la cuenta que cierra"):**
  - `#cc-splash` en `src/index.html` va fuera de `<app-root>`, con `aria-hidden` y `pointer-events: none`; sus estilos están en el `<head>` (no pueden esperar a los globales).
  - Un script inline lee `localStorage['cc-apariencia']` (o el `app-theme` de antes) y resuelve el modo y el alto contraste con `matchMedia` (SPEC 12): oscuro → `#020617`, claro → `#F1F5F9`, y con alto contraste `#000000` / `#FFFFFF`. Pone `data-tema` y `data-contraste` en `#cc-splash`, actualiza `<meta name="theme-color">` y, con alto contraste, ya pide el `<link>` del bundle de alto contraste.
  - La C se arma con dos arcos de `ANILLO.arco` (156°) del mismo color, cada uno un `<circle>` dentro de un `<span>` (`.cc-splash-arco-a` / `-b`). Mientras la app carga, los dos dan dos vueltas por ciclo (`cc-splash-giro`, 2,4 s): A pareja (`--ease-linear`) y B acelerando y frenando (`--ease-in-out`), así que juntos crecen de 156° a 291° y se vuelven a abrir. Quietos (movimiento reducido), en `--cc-splash-a` / `--cc-splash-b`, son el logo terminado. `--cc-splash-desvio` corre `.cc-splash-simbolo` para centrar el anillo completo mientras gira.
  - **Solo `transform` sobre elementos HTML.** Es lo único que Chrome compone en la GPU mientras Angular bloquea el hilo principal (~0,5 s al arrancar). `stroke-dasharray` / `stroke-dashoffset` y `rotate` / `transform` sobre un `<svg>` no se componen y el anillo se traba (verificado con una traza: `compositeFailed`). El e2e lo vigila: mientras carga, las animaciones de los arcos solo animan `transform`.
  - `core/brand/splash.ts`:
    - `ocultarSplash()` la llama `main.ts` al resolver el bootstrap. Arranca dos cuadros después (doble `requestAnimationFrame`): los dos arcos frenan superpuestos justo en la C, siempre hacia adelante; se traza el tilde (el check aparece recién con la app lista) y se funde. Son unos 0,4 s antes del fundido.
    - En el `catch` del bootstrap va `ocultarSplash({ listo: false })`: sin check, solo el fundido. Con movimiento reducido o la pestaña oculta se quita sin animar.
    - `mostrarSplash(origen)` la vuelve a poner después del login (`data-origen="login"`, clonada de la original). Se abre en círculo (`clip-path`) desde el anillo del botón: el anillo de la pantalla arranca con la posición, el tamaño y la fase del botón y vuela al centro con `translate` / `scale` (no `transform`, para que el giro no tuerza la trayectoria). El login navega cuando ya cubre todo y la cierra con el resultado de `router.navigate`. Con movimiento reducido no aparece.
  - El anillo del botón (`.login-anillo`, 22 px) es igual: dos `.login-anillo-arco` con `cc-anillo-giro`. Los keyframes están duplicados a propósito: `cc-splash-giro` en `index.html` y `cc-anillo-giro` en `_brand.scss`. Tienen que coincidir (y las duraciones y curvas de cada arco) para que los dos anillos giren en fase: `mostrarSplash` empareja las animaciones por orden (A con A, B con B) y copia `startTime`.
  - Tiene `view-transition-name: cc-splash`, y en el `<head>` `::view-transition-group(cc-splash)` lleva `z-index: 1`; el old se oculta y el new va sin animación. Sin el nombre, la view transition de la primera navegación la funde sobre la app como un segundo símbolo; sin el `z-index`, el contenido nuevo (`cc-page`) se pinta encima antes del check.
  - Si algún día se agrega una CSP, hay que permitir ese script inline (hash o nonce).
- **Web manifest:** la fuente es `src/manifest.webmanifest`, en español; está en los `assets` de `angular.json` y enlazado en `index.html`. `postbuild.mjs` escribe uno por idioma con `name`, `description` y `lang` de `tools/seo/meta.json`, y falla si no es JSON válido o si falta un ícono. No hay service worker.
- **Guía de uso:** `docs/marca/logo.md` (archivos, tonos, resguardo, tamaños mínimos, usos incorrectos y movimiento). Los conceptos explorados están en `docs/marca/conceptos.html`. El e2e es `e2e/marca.spec.ts`.

## Consentimiento y analítica

- `ConsentService` (`core/consent`) guarda `localStorage['cc-consent']` (`{ version, analytics, decidedAt }`, vence a los 365 días). `CookieConsentComponent` está en `app.component.html`. El logout borra solo `currentUser` (de los dos almacenamientos), `token` y `cc-push` (SPEC 11): el consentimiento, el idioma, la apariencia (`cc-apariencia`, SPEC 12), el estado del sidebar (`cc-sidebar`), el período del historial (`cc-historial-periodo`) y la vista de usuarios (`cc-usuarios-vista`) sobreviven. El cliente elegido por el Admin (`cc-admin-cliente`) sí se borra.
- `AnalyticsService` (`core/analytics`) carga GA4 recién al aceptar y solo si `environment.gaMeasurementId` no está vacío. Eventos tipados en `analytics-events.ts`; nunca se envían valores de campos, ids ni emails (`normalize.ts` reemplaza ids por `:id`). Para validaciones, `trackValidation(form, brokenRules)` toma el nombre del campo de `data-field` (`form-textbox` tiene el input `field`) o del `name` del input de `dx-form`.
- La política de cookies es la ruta pública `#/cookies` (`pages/cookie-policy`), con marcadores `[RAZÓN SOCIAL]`, `[CUIT]`, `[EMAIL DE CONTACTO]` pendientes de completar.

## Build, SEO y e2e

- `npm run build` ejecuta `tools/postbuild.mjs`, que exige `SITE_URL`, completa `__SITE_URL__` / `__LOCALE__` y los metadatos por idioma (`tools/seo/meta.json`) en cada `index.html` y escribe en `build/` la raíz que redirige (`tools/seo/root-index.html`), `robots.txt` y `sitemap.xml`.
- El build de producción lleva el service worker de Angular (SPEC 11). Como `postbuild` reescribe `index.html` y `manifest.webmanifest` después de `ng build`, recalcula sus hashes en cada `ngsw.json` (`updateNgswHashes`): si no, el service worker rechaza la versión ("Hash mismatch") y la app no abre sin conexión.
- Los tests e2e (`e2e/*.spec.ts`) mockean la API (`https://localhost:7062`) y stubean `gtag.js` con `page.route`; la configuración `e2e` de `angular.json` usa `environment.e2e.ts` (`gaMeasurementId: 'G-TEST000000'`). `e2e/src/` son restos de Protractor de la plantilla y no se ejecutan.

## Despliegue en Azure (SPEC 08)

- **Dónde:** https://cuentaclara.azurewebsites.net. Todo en el grupo `cuentaclara`, región **West US 3**, a US$0:
  - plan `cuentaclara-plan` F1 (Free), Windows, 32 bits;
  - Web App `cuentaclara`, con identidad administrada;
  - servidor `cuentaclara-westus3`, solo con autenticación Entra;
  - base `CuentaClara`, con la oferta gratis que se pausa al agotar el límite.

  El servidor `cuentaclara` de Brazil South es anterior y no se usa. La suscripción es de **pago por uso**: nada fuera de F1 y de la base gratis (ni alertas, ni Defender, ni otra región para la base). La guía completa está en `docs/despliegue/azure.md`.
- **Mismo origen:** la API sirve el front publicado desde su `wwwroot` (`UseDefaultFiles` + `UseStaticFiles`), y `environment.prod.ts` tiene `apiUrl: ''`. Así la cookie no es de terceros. `environment.ts` y `environment.e2e.ts` siguen apuntando a `https://localhost:7062`.
- **Publicar:** `tools/despliegue/publicar-azure.ps1 -SitioUrl https://cuentaclara.azurewebsites.net -Grupo cuentaclara -App cuentaclara -AzCli D:\Tools\azure-cli\bin\az.cmd`. Hace `ng build` con `SITE_URL`, `dotnet publish -r win-x86 --self-contained` (App Service ya no ofrece .NET 9), copia el front al `wwwroot`, arma el zip con rutas `/` y corre `az webapp deploy`. Con `-SoloArmar` solo arma el zip.
- **Azure CLI:** portable en `D:\Tools\azure-cli` (no está en el `PATH`). El directorio pide MFA: `az login --tenant <id> --use-device-code`. La versión 2.94 crea planes Linux por defecto (`--is-linux false`).
- **Base:**
  - la app entra con su identidad administrada (`Authentication=Active Directory Managed Identity`, sin contraseña). Es el usuario externo `cuentaclara`, con `db_datareader` y `db_datawriter`;
  - las migraciones se corren desde la PC con `Authentication=Active Directory Default` (la sesión de `az`, con `az` en el `PATH`), abriendo una regla temporal de firewall para la IP de la PC y borrándola después;
  - la única regla fija es `PermitirServiciosAzure` (`0.0.0.0`).
- **Push (SPEC 11):** `Push__ClavePublica`, `Push__ClavePrivada` y `Push__Asunto` en la configuración de la Web App, con un par propio de Azure (ver `docs/operacion/pwa-y-notificaciones.md`).
- **Configuración nueva** (vacía en `appsettings.json`):
  - `Uploads:Ruta`: carpeta de las fotos, resuelta por `Extensions/RutaUploads.cs`. Vacía es `wwwroot/uploads`; en Azure es `%HOME%\data\uploads`, porque el despliegue limpia el sitio. Las URL siguen siendo `/uploads/users/...`.
  - `AdminInicial:Usuario` / `:Email` / `:Clave`: `SembradorAdmin` (Infrastructure/Security) crea ese administrador al arrancar, solo si no hay ningún Admin y no existe un usuario con ese nombre o email. Nunca registra la clave. En Azure, `AdminInicial__Clave` ya se borró.
- **SQL:** `UseSqlServer` tiene `EnableRetryOnFailure`, porque la base gratis se pausa y la primera conexión al despertar falla. No hay que usar transacciones explícitas sin la estrategia de ejecución.
- **Hora:** en Azure, `WEBSITE_TIME_ZONE=Argentina Standard Time`.
- **Límites F1:**
  - 60 minutos de CPU por día; al agotarse responde 403 hasta las 00:00 UTC;
  - no tiene Always On, así que hay arranque en frío, y puede dar un 503 breve después de reiniciar;
  - 1 GB de disco.
