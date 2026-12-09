# SPEC 06 — Sidebar y toolbar modernos con menú por rol

> **Estado:** Aprobado
> **Depende de:** SPEC 01, SPEC 02, SPEC 03, SPEC 04, SPEC 05
> **Fecha:** 2026-12-09
> **Objetivo:** Rediseñar el sidebar y el toolbar de la app con el lenguaje visual del login, mostrando solo las pantallas conectadas a la API real según el rol del usuario (Admin o Cliente).

## Por qué existe este spec

El layout con sesión (`SideNavOuterToolbarComponent`) sigue siendo el de la plantilla de DevExtreme. Tiene estos problemas:

- **Menú:** `app-navigation.ts` muestra 7 secciones, pero solo 5 pantallas usan la API real y la base:
  - Importar, Historial y Plan de cuentas (SPEC 03);
  - Roles y Usuarios.

  CRM, Planificación, Analítica, la "Autenticación" de muestra y Perfil de usuario consumen datos demo (`DataService` y js.devexpress.com). "Detalles del contacto" ni siquiera tiene ruta.
- **Inicio:** después del login, y ante cualquier URL desconocida, la app cae en `crm-contact-list`, que es demo.
- **Roles:** el front no sabe qué roles tiene el usuario.
  - El login devuelve un `UserDto` sin roles.
  - El JWT viaja en una cookie HttpOnly, así que el front no puede leerlo.
  - `AuthGuardService` solo comprueba que haya sesión.
  - No existe el rol "Cliente" y no se siembra ningún rol (`Admin` se creó a mano).
- **Seguridad:**
  - Cualquier usuario con sesión puede asignarse `Admin`, porque `PUT /api/Users/{id}` y `POST /api/Roles` solo piden `[Authorize]`.
  - Los `GET` de usuarios y de roles tampoco exigen `Admin`.
  - `POST /api/Users/register` es anónimo.
  - `GET /api/Users/debug-auth` no tiene `[Authorize]`.
- **Header:** tiene partes demo:
  - un buscador sin acción;
  - una campana con un "4" fijo;
  - el avatar de un empleado de DevExpress, que pisa la foto real del usuario.
- **Menú por dentro:** `side-navigation-menu` modifica el arreglo global `navigation` y usa `keyExpr="path"`, con la clave `''` repetida en todos los grupos.

El usuario pidió:
- dejar en el sidebar solo los menús conectados a la API real;
- esconderlos según el rol (Admin o Cliente);
- un sidebar y un toolbar modernos y profesionales, con los estilos, fuentes, animaciones y transiciones del login (SPEC 05).

## Alcance

**Incluido:**

Menú y rutas
- **N1 — Solo las pantallas reales**, en 2 secciones:
  - **Liquidaciones:** Importar (`/liquidaciones/importar`), Historial (`/liquidaciones/historial`) y Plan de cuentas (`/liquidaciones/plan-cuentas`).
  - **Administración:** Roles (`/admin-role-list`) y Usuarios (`/admin-users-list`).
- **N2 — Menú por rol:**
  - `Admin` ve las 2 secciones.
  - Cualquier otro usuario con sesión (rol `Cliente` o sin rol) ve solo Liquidaciones.
  - Para ese usuario, Plan de cuentas sigue en solo lectura (`puedeEditar`, SPEC 03).
  - Una sección sin pantallas visibles no se muestra.
- **N3 — Rutas demo cerradas:**
  - Se quitan de `app-routing.module.ts` las rutas `crm-*`, `planning-*`, `analytics-*`, `sign-in-form`, `sign-up-form`, `reset-password-form` y `user-profile`.
  - Cualquier ruta desconocida dentro del layout redirige a `/liquidaciones/importar`.
  - El código de esas páginas queda en el repo, sin uso.
- **N4 — Pantalla inicial:** `/liquidaciones/importar`. Es el destino:
  - del login (que sigue navegando a `/`);
  - de la ruta vacía;
  - del comodín `**`.
- **N5 — Guard por rol (`RolGuardService`):**
  - Las 2 rutas de Administración llevan `canActivate: [AuthGuardService, RolGuardService]` y `data: { roles: ['Admin'] }`.
  - Sin el rol, el guard redirige a `/liquidaciones/importar` y muestra el aviso "No tenés permiso para ver esa pantalla." (`notify` de tipo `warning`).
  - Si el usuario guardado no trae `roles` (sesión iniciada antes de este spec), el guard espera la respuesta de `/me` antes de decidir.

Sesión en el front
- **R1 — Roles en la sesión:**
  - `IUserDto` suma `roles` y acepta `imageUrl` nulo.
  - El login y `/me` traen los roles, que se guardan en `currentUser` con el resto de los datos.
  - Se guardan en el almacenamiento que eligió "Recordarme" (SPEC 05).
- **R2 — `SesionService`** (`core/auth/sesion.service.ts`) expone el usuario actual como observable, así el menú y el toolbar se actualizan solos.
  - `refrescar()` pide `GET /api/Users/me` una vez, al montarse el layout:
    - **200:** actualiza `currentUser` sin cambiarlo de almacenamiento.
    - **401:** el interceptor ya cierra la sesión y navega al login.
    - **Status 0 o 5xx:** conserva el usuario guardado y el menú que ya se mostraba.
  - `AuthService.logIn` le pasa el usuario nuevo con `establecer()`.
- **R3 — Limpieza:**
  - se quita el avatar de DevExpress que asignan `AuthService.logIn` y `app-header` cuando falta `imageUrl`;
  - `AuthService.getUser()` pasa a usar `/me`;
  - se borran `IUser`, `IResponse` y `defaultUser` de `auth.service.ts` si quedan sin uso.

Backend
- **B1 — `UserDto` con `ImageUrl` y `Roles`:**
  - Los dos campos pasan de `UserDtoDetails` a `UserDto`.
  - `UserDtoDetails` desaparece y sus usos pasan a `UserDto`. En el front, `IUserDtoDetails` queda como está.
  - El login devuelve los roles y la imagen del usuario.
- **B2 — `GET /api/Users/me`** (`[Authorize]`, con cualquier rol): devuelve el `UserDto` del usuario de la sesión.
  - Los datos salen de la base, buscando por el claim `NameId`.
  - Los roles salen de los claims `ClaimTypes.Role` del token, que son los que la API aplica.
  - Responde 401 si no hay sesión o si el usuario ya no existe.
- **B3 — Administración exige `Admin`:** todas las acciones de `UsersController` y `RolesController` llevan `[Authorize(Roles = NombresRoles.Admin)]`, salvo:
  - `login` y `logout`, con `[AllowAnonymous]`;
  - `me`, con `[Authorize]` sin rol.

  Eso incluye `UserLoggedIn` y `debug-auth`, que se conservan.

  Los atributos van en cada acción y no en la clase, porque ASP.NET Core exige a la vez el `[Authorize]` de la clase y el de la acción: con `Admin` en la clase, `/me` también lo exigiría.

  Un usuario sin `Admin` recibe 403. Los `"Admin"` literales de `LiquidacionesController` y `PlanCuentasController` pasan a `NombresRoles.Admin`, sin cambiar sus permisos.
- **B4 — Roles sembrados:** `SembradorRoles` (`CuentaClara.Infrastructure/Security/SembradorRoles.cs`) crea `Admin` y `Cliente` si no existen, con su `Description`.
  - Corre al arrancar la API, desde `Program.cs`, después de `builder.Build()`.
  - Es idempotente y no asigna roles a ningún usuario.
  - Si la base no responde, registra el error y la API arranca igual.

Layout
- **L1 — Alto completo:**
  - El `dx-drawer` ocupa todo el alto de la ventana.
  - Su panel lleva el sidebar.
  - El contenido lleva, en orden, el toolbar (`app-header`), la pantalla (`router-outlet`) y el footer.
  - Se conservan `SideNavOuterToolbarComponent` (selector `app-side-nav-outer-toolbar`), `side-navigation-menu` y `app-header`, para no tocar las rutas ni los selectores de los e2e.
- **L2 — Tramos**, con media queries propias (`BreakpointObserver` con `(min-width: 1024px)`), independientes de `ScreenService`, como en el SPEC 05:
  - **1024 px o más (escritorio):**
    - el sidebar empuja el contenido (`openedStateMode="shrink"`);
    - mide 248 px expandido y 68 px en rail.
  - **Menos de 1024 px (cajón):**
    - el sidebar es un cajón superpuesto de 280 px (como máximo el 85 % del ancho), con `overlap`, `revealMode="slide"`, `minSize` 0 y el fondo oscurecido;
    - siempre se muestra expandido;
    - se cierra al tocar fuera, al navegar y con `Esc`, y entonces el foco vuelve al botón de menú.
- **L3 — Rail recordado:**
  - En escritorio, un botón al pie del sidebar alterna entre expandido y rail. Dice "Contraer menú" o "Expandir menú" y lleva `aria-expanded`.
  - El estado se guarda en `localStorage['cc-sidebar']` y sobrevive al logout, como el idioma y el tema.
  - La política de cookies (`#/cookies`) suma `cc-sidebar` a su tabla de almacenamiento.
- **L4 — Footer al pie del contenido:**
  - `app-footer` sale del sidebar y va al final de cada pantalla, en una línea discreta, visible en cualquier estado del sidebar.
  - Conserva "© CuentaClara", "Política de cookies" y "Preferencias de cookies".

Sidebar (`dx-tree-view` rediseñado)
- **S1 — Contenido:**
  - **Arriba**, el `cc-logo`:
    - horizontal en expandido y solo el símbolo en rail;
    - tono `fondo-oscuro`, `movimiento="hover"`, 24 px;
    - es un link a `/liquidaciones/importar`.
  - **En el medio**, un `dx-tree-view` plano (`keyExpr="id"`):
    - los títulos de sección ("Liquidaciones" y "Administración", en versalitas con `text-transform: uppercase`) son ítems deshabilitados que no se pliegan;
    - cada pantalla tiene su ícono de DevExtreme: Importar `upload`, Historial `clock`, Plan de cuentas `detailslayout`, Roles `key` y Usuarios `group`.
  - **Al pie**, el botón de rail, solo en escritorio.
- **S2 — Rail:**
  - Se ven el símbolo del logo y los íconos de las pantallas. Los títulos de sección pasan a ser una línea divisoria.
  - Al pasar el mouse por un ícono, o al darle el foco, un `dx-tooltip` compartido muestra el nombre de la pantalla.
  - Un clic navega directo.
  - Los nombres siguen en el DOM para los lectores de pantalla.
- **S3 — Siempre azul marino** (`$cc-navy`), en los dos temas, como el panel de marca del login:
  - ítems en `--font-sans`, color `#cbd5e1`;
  - títulos de sección en `--font-display`;
  - ítem activo en esmeralda `#34d399`.
- **S4 — Accesibilidad:**
  - el sidebar es un `<nav>` con `aria-label` "Navegación principal";
  - el `dx-tree-view` tiene `focusStateEnabled` en `true`: las flechas recorren los ítems y `Enter` navega;
  - el ítem activo queda seleccionado (`aria-selected="true"`);
  - el foco visible es el esmeralda del SPEC 02.

Toolbar (`app-header`)
- **T1 — Contenido, de izquierda a derecha:**
  - **Solo con menos de 1024 px:** el botón de menú, con `aria-label` "Abrir menú" y `aria-expanded`, y el símbolo del logo de 24 px.
  - **La ubicación:** la sección y la pantalla actual ("Liquidaciones › Historial"), calculadas con la misma definición del menú. Con menos de 600 px se muestra solo la pantalla.
  - **A la derecha:** el selector de idioma, el selector de tema y el usuario.
- **T2 — Se quitan:**
  - el buscador (`.global-search-box`);
  - la campana y su badge;
  - el logo de escritorio, que pasa al sidebar;
  - el input `title`.
- **T3 — Sigue el tema:**
  - fondo claro u oscuro según `ThemeService`, fijo arriba del contenido;
  - translúcido con `backdrop-filter: blur(...)`, y opaco si no hay soporte (`@supports`);
  - con el contenido desplazado, lleva `data-scroll="si"` y muestra un borde inferior sutil;
  - el selector de idioma usa `onDark` según el tema.
- **T4 — Usuario:**
  - **El botón muestra:**
    - la foto (`imageUrl`);
    - si no hay foto o no carga, las iniciales de nombre y apellido en un círculo esmeralda (`user-avatar`).
  - **Su menú muestra:**
    - nombre y apellido;
    - email;
    - el rol: "Administrador" o "Cliente";
    - "Cerrar sesión".
  - Se conservan los selectores `.layout-header .user-button` y `.user-info-list`, con "Cerrar sesión" como primer ítem de la lista (los usa `consent-analytics.spec.ts`).

Movimiento (todo con `var(--ease-...)` y `var(--dur-...)`; con `prefers-reduced-motion: reduce` no se anima nada)
- **M1 — Aurora con grano:**
  - Es la del panel de marca, con menos intensidad, de fondo del sidebar.
  - Al mostrarse la app, deriva hasta su posición en 1,2 s o menos y queda quieta: no hay bucle.
  - Los `@property --cc-aurora-*`, los keyframes y el grano pasan de `_auth.scss` a un parcial compartido, `_aurora.scss`, que usan el login y el sidebar.
- **M2 — Spotlight:** `[ccSpotlight]` sobre el sidebar, solo con mouse fino, como en el panel de marca.
- **M3 — Indicador activo:**
  - Una píldora esmeralda (`.cc-nav-indicador`) detrás del ítem activo.
  - Se desliza al ítem nuevo animando solo `transform` y `height`, con `--ease-spring` en `--dur-spring` (600 ms) o menos.
  - Al cargar, aparece en su lugar sin animar.
  - Se reubica al pasar entre expandido y rail, y al cambiar el tamaño de la ventana.
- **M4 — Entrada en cascada:**
  - Los ítems del menú entran con `cc-fade-up` y `--stagger-step`, una sola vez por carga de la app.
  - La cascada y la deriva de la aurora empiezan cuando ya se quitó la pantalla de carga (`#cc-splash`).
  - Para eso, `core/brand/splash.ts` suma `sinSplash()`.
- **M5 — Rail y cajón:**
  - El `dx-drawer` anima el ancho con su propia animación, con `animationDuration` de 240 ms (`--dur-base`).
  - Los nombres de los ítems se funden con `--dur-fast`.
- **M6 — Toolbar:**
  - el borde que aparece al desplazar usa `--dur-fast`;
  - los botones usan los efectos globales del SPEC 02 (`.cc-press` y el foco visible).
- **M7 — View Transitions:**
  - El cambio de página sigue siendo `cc-page` (solo `.content`).
  - El sidebar lleva `view-transition-name: cc-sidebar` y el toolbar `cc-toolbar`, los dos sin animación: el `old` se oculta y el `new` no anima.
  - Así el indicador y la ubicación no dejan un fantasma de la página anterior.

Calidad y documentación
- **Q1 — e2e:**
  - un archivo nuevo, `e2e/layout.spec.ts`;
  - `e2e/support.ts` actualizado:
    - `DEMO_USER` con `roles: ['Cliente']`;
    - un `DEMO_ADMIN` con `roles: ['Admin']`;
    - el mock de `GET /api/Users/me`;
  - `e2e/marca.spec.ts` actualizado: el logo pasa al sidebar y se quita el test del buscador;
  - `consent-analytics.spec.ts` y `login.spec.ts` siguen pasando sin cambiar sus selectores.
- **Q2 — xUnit:**
  - tests de `SembradorRoles`, con Identity sobre EF InMemory;
  - tests de los permisos de `UsersController` y `RolesController`, leyendo sus atributos por reflexión;
  - `CuentaClara.Tests` suma una referencia a `CuentaClaraAPI`.
- **Q3 — Impeccable:**
  - `/impeccable critique` y `/impeccable audit` del layout:
    - a 1440×900, 768×1024 y 390×844;
    - en ambos temas;
    - expandido, en rail y con el cajón abierto.
  - Se registra la sección "SPEC 06" en `docs/impeccable/auditoria.md`.
- **Q4 — Capturas de control,** fuera del repo y sin versionar:
  - expandido y rail a 1440×900;
  - el cajón abierto a 390×844;
  - el menú de usuario abierto;
  - en ambos temas, como Admin y como Cliente.
- **Q5 — Documentación:**
  - `docs/images/liquidaciones.png`, `usuarios.png` y `roles.png` con el layout nuevo;
  - `CLAUDE.md` y `docs/marca/logo.md` actualizados.

**Fuera de alcance (para specs futuros):**

- Borrar el código de las páginas demo (`crm-*`, `planning-*`, `analytics-*`, `user-profile`, `sign-*-form`), `DataService` y los componentes que solo ellas usan.
- Cambiar el contenido de las 5 pantallas: sus toolbars y títulos propios no cambian.
- Paleta de comandos (Ctrl+K), buscador global y notificaciones reales.
- Pantalla de perfil propio y cambio de contraseña desde la app.
- Alta de usuarios desde la app ("Agregar usuario" sigue mostrando "próximamente"), y que crear cuenta y recuperar contraseña funcionen.
- Permisos más finos que Admin / Cliente, roles configurables por pantalla desde la UI y multiempresa.
- Proteger por rol `POST /api/Upload/image/users`.
- Que un cambio de roles se aplique sin volver a iniciar sesión (refresh del JWT).
- Asignar el rol `Cliente` a los usuarios existentes: un usuario sin rol se trata como Cliente.
- Eliminar `UserLoggedIn` y `debug-auth`: el usuario eligió conservarlos, con `Admin`.
- `WeatherForecastController` de la plantilla.

## Modelo de datos

Backend:

```csharp
// CuentaClara.Domain/Entities/NombresRoles.cs
public static class NombresRoles
{
    public const string Admin = "Admin";
    public const string Cliente = "Cliente";
}

// CuentaClara.Application/DTOs/UserDto.cs. UserDtoDetails desaparece y sus campos suben a UserDto.
public class UserDto
{
    public string Id { get; set; } = null!;
    public string UserName { get; set; } = null!;
    public string Email { get; set; } = null!;
    public string FirstName { get; set; } = null!;
    public string LastName { get; set; } = null!;
    public string PhoneNumber { get; set; } = null!;
    public string? ImageUrl { get; set; }
    public ICollection<string> Roles { get; set; } = new List<string>();
}

// CuentaClara.Infrastructure/Security/SembradorRoles.cs
public static class SembradorRoles
{
    // Crea Admin y Cliente si faltan. Idempotente.
    public static Task SembrarAsync(RoleManager<AppUserRole> roleManager);
}
```

Las `Description` de los roles sembrados:

| Rol | `Description` |
| --- | --- |
| `Admin` | Administra usuarios, roles y el plan de cuentas, y borra liquidaciones. |
| `Cliente` | Importa, revisa y descarga liquidaciones. |

Permisos de los endpoints:

| Endpoint | Antes | Después |
| --- | --- | --- |
| `POST /api/Users/login` | anónimo | anónimo; ahora devuelve `roles` e `imageUrl` |
| `POST /api/Users/logout` | sin atributo | `[AllowAnonymous]` |
| `GET /api/Users/me` | no existe | `[Authorize]`, con cualquier rol |
| `GET /api/Users` y `GET /api/Users/{id}` | `[Authorize]` | `Admin` |
| `PUT /api/Users/{id}` | `[Authorize]` | `Admin` |
| `DELETE /api/Users/{id}` | `Admin` | `Admin` |
| `POST /api/Users/register` | anónimo | `Admin` |
| `GET /api/Users/UserLoggedIn` | `[Authorize]` | `Admin` |
| `GET /api/Users/debug-auth` | anónimo | `Admin` |
| `GET /api/Roles`, `GET /api/Roles/{id}` y `POST /api/Roles` | `[Authorize]` | `Admin` |
| `PUT /api/Roles/{id}` | `Admin` | `Admin` |

Contrato de `GET /api/Users/me`: `ApiResult` con el `UserDto`. Los `roles` salen de los claims del token.

Front:

```ts
// core/models/user/user-dto.ts
export interface IUserDto {
  id: string; userName: string; email: string; firstName: string; lastName: string; phoneNumber: string;
  imageUrl: string | null;
  roles?: string[];   // ausente: sesión guardada antes del SPEC 06 (el guard espera a /me)
}

// core/auth/roles.ts
export const ROL_ADMIN = 'Admin';
export const ROL_CLIENTE = 'Cliente';
export function esAdmin(usuario: IUserDto | null): boolean;

// core/auth/usuario-guardado.ts (suma)
export function actualizarUsuarioGuardado(usuario: IUserDto): void;  // reescribe donde ya estaba (sessionStorage o localStorage)

// core/auth/sesion.service.ts
@Injectable({ providedIn: 'root' })
export class SesionService {
  readonly usuario$: Observable<IUserDto | null>;  // arranca con leerUsuarioGuardado()
  establecer(usuario: IUserDto | null): void;        // lo llaman el login y el logout
  refrescar(): Observable<IUserDto | null>;          // GET /api/Users/me; ante un error que no es 401, devuelve el guardado
}
```

Menú (`src/app/app-navigation.ts`, la única fuente del menú y de la ubicación del toolbar):

```ts
export interface ItemNavegacion {
  id: string;           // clave única del dx-tree-view (keyExpr="id")
  text: string;         // con $localize
  seccion?: boolean;    // título de sección: deshabilitado, sin ícono ni path
  icon?: string;        // solo en las pantallas
  path?: string;        // solo en las pantallas
  soloAdmin?: boolean;  // solo lo ve Admin
}

export const navigation: readonly ItemNavegacion[];  // plano y en orden: sección, pantallas, sección, pantallas
export function navegacionPara(usuario: IUserDto | null): ItemNavegacion[];  // filtra por rol, quita secciones vacías y devuelve copias
export function ubicacion(path: string): { seccion: string; pantalla: string } | null;
```

`side-navigation-menu` recibe los ítems con un `@Input() items`. Ya no importa ni modifica `navigation`.

Estado del layout:
- `localStorage['cc-sidebar']`: `'expandido' | 'rail'`. Si falta o es inválido, vale `'expandido'`.
- El host de `app-side-nav-outer-toolbar` lleva:
  - `data-tramo="escritorio" | "cajon"`;
  - `data-sidebar="expandido" | "rail"` en escritorio, o `"abierto" | "cerrado"` en cajón.
- El sidebar es `nav.cc-sidebar` dentro de `side-navigation-menu`, y el indicador es `.cc-nav-indicador`.
- `core/brand/splash.ts` suma `export function sinSplash(): Promise<void>`. Se resuelve cuando no hay `#cc-splash` en el DOM, o en el momento si no lo hay.

Estilos:
- **`theme/styles/_navegacion.scss`** (nuevo, global, importado en `src/styles.scss`): el sidebar, el rail, el cajón, el indicador, el toolbar y la cascada, con sus reglas de movimiento reducido y de `forced-colors`.
- **`theme/styles/_aurora.scss`** (nuevo, compartido): los `@property --cc-aurora-*`, los keyframes de la aurora y el grano. Salen de `_auth.scss`.
- **`_layout.scss`:**
  - pierde las reglas del header y del menú azul marino;
  - conserva las del footer, adaptadas al pie del contenido.

Textos nuevos de UI (en español, marcados con `i18n` / `$localize` y traducidos a `en` y `pt`):
- "Navegación principal";
- "Abrir menú" y "Cerrar menú";
- "Contraer menú" y "Expandir menú";
- "Administrador" y "Cliente";
- "No tenés permiso para ver esa pantalla.";
- "Ubicación" (`aria-label` de la ubicación del toolbar);
- "Menú de usuario";
- el texto de `cc-sidebar` en la política de cookies: "Si el menú lateral está expandido o contraído. Se conserva al cerrar sesión."

"Liquidaciones", "Administración" y los nombres de las 5 pantallas ya existen. Las claves de las páginas y secciones que dejan de compilarse se borran de `messages.en.json` y `messages.pt.json`.

Dependencias nuevas: ninguna, ni npm ni NuGet. `@angular/cdk` ya está instalado.

## Plan de implementación

**A. Roles en la API**

1. **Roles sembrados (B4):**
   - Crear `NombresRoles` y `SembradorRoles`, y llamarlo en `Program.cs`. Ojo: `Program.cs` está en Windows-1252 con CRLF y hay que conservar esa codificación.
   - Tests xUnit del sembrador: crea los 2 roles y una segunda corrida no duplica nada.
   - `dotnet build` y `dotnet test` pasan.
   - Prueba manual: al arrancar la API, la tabla `Roles` tiene `Admin` y `Cliente`.
2. **`UserDto` y `/me` (B1, B2):**
   - Subir `ImageUrl` y `Roles` a `UserDto` y quitar `UserDtoDetails`.
   - Hacer que el login devuelva los roles.
   - Agregar `GET /api/Users/me`.
   - El front actual sigue funcionando, porque ignora los campos nuevos.
   - Prueba manual con `curl`: con `qa.admin`, el login trae `roles: ["Admin"]` y `/me` responde 200.

**B. Menú y rutas por rol (front)**

3. **Sesión (R1–R3):**
   - Actualizar `IUserDto`.
   - Crear `roles.ts`, `actualizarUsuarioGuardado` y `SesionService`.
   - `AuthService.logIn` llama a `establecer()`, `getUser()` pasa a `/me` y se quitan los avatares de DevExpress.
   - El layout llama a `refrescar()` al montarse.
   - El interceptor sigue usando `borrarUsuarioGuardado()` sin inyectar `SesionService`, para no armar un ciclo de inyección con `HttpClient`.
4. **Menú por rol (N1, N2):**
   - Reescribir `app-navigation.ts` con `ItemNavegacion`, `navegacionPara` y `ubicacion`.
   - `side-navigation-menu` recibe `[items]`, usa `keyExpr="id"` y muestra los títulos de sección deshabilitados.
   - El layout le pasa `navegacionPara(usuario)`.
   - Todavía con el estilo actual.
5. **Rutas y guard (N3–N5):**
   - Quitar las rutas demo y sus imports.
   - Hacer que `''` y `**` redirijan a `liquidaciones/importar`.
   - Crear `RolGuardService` con el aviso.
   - Actualizar `e2e/support.ts` (`DEMO_USER` con roles, `DEMO_ADMIN` y el mock de `/me`) para que los e2e existentes sigan pasando.
6. **Permisos de la API (B3):**
   - Poner los atributos por acción en `UsersController` y `RolesController`, y usar `NombresRoles.Admin` en los literales existentes.
   - Tests xUnit de permisos por reflexión, con la referencia nueva a `CuentaClaraAPI`.
   - Prueba manual: con `qa.usuario`, `GET /api/Users` responde 403; con `qa.admin`, 200.

**C. Layout y sidebar**

7. **Estructura (L1–L4):**
   - Mover `app-header` y `app-footer` al contenido del `dx-drawer`.
   - Los tramos con `BreakpointObserver`: 248, 68 y 280 px.
   - El cajón con `Esc` y la vuelta del foco.
   - El botón de rail con `cc-sidebar`.
   - La fila de `cc-sidebar` en la política de cookies.
   - Crear `_navegacion.scss` y sacar de `_layout.scss` las reglas viejas del header y del menú.
8. **Sidebar visual (S1–S4):**
   - El logo como link, los títulos de sección y los íconos.
   - El azul marino.
   - El rail, con las líneas divisorias y el `dx-tooltip` compartido.
   - El teclado y `aria-selected`.
9. **Movimiento del sidebar (M1–M5, M7):**
   - Mover la aurora a `_aurora.scss` y comprobar que el login no cambia.
   - La aurora del sidebar con su deriva única, y el spotlight.
   - El indicador deslizante.
   - La cascada con `sinSplash()`.
   - `cc-sidebar` y `cc-toolbar` en las View Transitions.
   - Las reglas de movimiento reducido.

**D. Toolbar**

10. **Toolbar (T1–T3, M6):**
    - Quitar el buscador, la campana y el logo de escritorio.
    - La ubicación con `ubicacion()`.
    - Con menos de 1024 px, el botón de menú y el símbolo del logo.
    - El fondo según el tema, con el blur, `data-scroll` y su borde, y `onDark` según el tema.
11. **Usuario (T4):**
    - El avatar con la foto o las iniciales, también si la imagen no carga.
    - El menú con nombre, email, rol y "Cerrar sesión".
    - Conservar `.user-button` y `.user-info-list`.
12. **Traducciones:**
    - `npm run extract-i18n`.
    - Traducir las claves nuevas en `messages.en.json` y `messages.pt.json`.
    - Borrar las claves que quedaron sin uso.
    - `npm run i18n:check`.

**E. Calidad y documentación**

13. **Impeccable (Q3):**
    - Pasar critique y audit por la matriz de Q3.
    - Corregir en estilo y movimiento.
    - Registrar cada hallazgo en `docs/impeccable/auditoria.md`, sección "SPEC 06", como "Corregido" o "Descartado" con su motivo.
14. **e2e (Q1):**
    - Crear `e2e/layout.spec.ts` para los criterios marcados como e2e.
    - Actualizar `e2e/marca.spec.ts`: el logo del sidebar a 1280 px, el símbolo en el toolbar a 375 px y sin el test del buscador.
15. **Capturas de control (Q4):** generarlas con un script temporal fuera del repo y dárselas al usuario para que las revise.
16. **Documentación (Q5):**
    - Reemplazar `docs/images/liquidaciones.png`, `usuarios.png` y `roles.png`: 1440×900, tema claro, como Admin.
    - Actualizar `CLAUDE.md` con:
      - el layout de alto completo, los tramos y `cc-sidebar`;
      - el menú por rol (`app-navigation.ts`, `navegacionPara`, `soloAdmin`);
      - `SesionService` y `/me`;
      - `RolGuardService`;
      - `SembradorRoles` y los permisos de Administración;
      - las rutas demo cerradas y la pantalla inicial;
      - `_navegacion.scss` y `_aurora.scss`.
    - Actualizar en `docs/marca/logo.md` dónde va el logo: en el sidebar, y el símbolo en el toolbar en celular.

## Criterios de aceptación

Backend
- [ ] `dotnet build CuentaClaraAPI.sln` y `dotnet test CuentaClaraAPI.sln` pasan, incluidos los tests nuevos del sembrador y de permisos.
- [ ] Al arrancar la API contra una base sin los roles, la tabla `Roles` queda con `Admin` y `Cliente`. Al arrancarla otra vez, no se duplican.
- [ ] Con la API real, `POST /api/Users/login`:
  - con `qa.admin` devuelve `data.roles` con `"Admin"` y el campo `data.imageUrl`;
  - con `qa.usuario` devuelve `data.roles` vacío.
- [ ] `GET /api/Users/me` con la cookie de `qa.usuario` devuelve 200 con su usuario. Sin cookie, devuelve 401.
- [ ] Con la cookie de `qa.usuario`, estos endpoints devuelven 403: `GET /api/Users`, `GET /api/Users/{id}`, `PUT /api/Users/{id}`, `POST /api/Users/register`, `GET /api/Users/debug-auth`, `GET /api/Roles` y `POST /api/Roles`.
- [ ] Con la cookie de `qa.admin`, `GET /api/Users` y `GET /api/Roles` devuelven 200.
- [ ] `PUT /api/Users/{id de qa.usuario}` con `roles: ["Admin"]` y la cookie de `qa.usuario` devuelve 403, y sus roles no cambian.
- [ ] `qa.usuario` sigue pudiendo leer, guardar y descargar liquidaciones y ver el plan de cuentas.

Build y calidad de código
- [ ] `SITE_URL=http://localhost:8080 npm run build` termina sin errores, incluidos los de budget.
- [ ] `npx tsc --noEmit -p tsconfig.app.json` termina sin errores, y `npm run lint-angular` no reporta más errores que `main` antes del cambio.
- [ ] `npm run i18n:check` no reporta claves faltantes ni sobrantes.
- [ ] `git grep -nE "crm-|planning-|analytics-|user-profile|sign-in-form|sign-up-form|reset-password-form|admin-user-details" -- packages/angular/src/app/app-routing.module.ts packages/angular/src/app/app-navigation.ts` no devuelve resultados.
- [ ] `git grep -nE "global-search-box|belloutline|employees/01.png" -- packages/angular/src/app/components/library/app-header packages/angular/src/app/services/auth.service.ts` no devuelve resultados.
- [ ] `git grep -n "app-navigation" -- packages/angular/src/app/components/library/side-navigation-menu` no devuelve resultados.

Menú y rutas
- [ ] (e2e) Con `roles: ['Admin']`, el sidebar muestra exactamente, en este orden: Liquidaciones, Importar, Historial, Plan de cuentas, Administración, Roles y Usuarios.
- [ ] (e2e) Con `roles: ['Cliente']` y con `roles: []`, muestra solo Liquidaciones con sus 3 pantallas.
- [ ] (e2e) Después del login, la URL termina en `#/liquidaciones/importar`.
- [ ] (e2e) `#/crm-contact-list`, `#/analytics-dashboard`, `#/user-profile` y `#/no-existe` redirigen a `#/liquidaciones/importar`.
- [ ] (e2e) Un Cliente que abre `#/admin-users-list`:
  - termina en `#/liquidaciones/importar`;
  - ve "No tenés permiso para ver esa pantalla.";
  - no dispara `GET /api/Users`.
- [ ] (e2e) Con un `currentUser` sin `roles` y `/me` respondiendo `roles: ['Admin']`, `#/admin-users-list` se abre.
- [ ] (e2e) Si `/me` trae `roles: ['Admin']` para un usuario guardado como Cliente:
  - la sección Administración aparece sin recargar;
  - `currentUser` se actualiza en el mismo almacenamiento donde estaba.
- [ ] (e2e) Si `/me` responde 500 o se aborta, la app sigue con el usuario guardado y su menú. Si responde 401, navega a `#/auth/login`.
- [ ] (e2e) El ítem de la ruta actual tiene `aria-selected="true"`, al cargar la URL directo y después de navegar desde el menú.

Layout
- [ ] (e2e) A 1440×900, el sidebar va de `top: 0` hasta el alto del viewport, y el toolbar empieza a la derecha del sidebar.
- [ ] (e2e) A 1440×900, el sidebar expandido mide 248 px. Después de "Contraer menú":
  - mide 68 px;
  - el contenido se ensancha;
  - `localStorage['cc-sidebar']` es `rail`.
- [ ] (e2e) El rail se conserva al recargar, y también después de cerrar sesión y volver a entrar.
- [ ] (e2e) En rail:
  - los nombres de las pantallas no se ven;
  - el hover o el foco en un ícono muestra un tooltip con el nombre;
  - un clic navega a esa pantalla.
- [ ] (e2e) A 768×1024 y a 390×844:
  - el sidebar no se ve al cargar;
  - "Abrir menú" lo muestra superpuesto, con el fondo oscurecido y `aria-expanded="true"`;
  - elegir un ítem navega y lo cierra;
  - `Esc` lo cierra y el foco vuelve al botón de menú.
- [ ] (e2e) A 390×844 y a 320×568, `scrollWidth <= innerWidth`.
- [ ] (e2e) `app-footer`, con "© CuentaClara", "Política de cookies" y "Preferencias de cookies", es visible al final del contenido con el sidebar expandido, en rail y en celular.
- [ ] (e2e) En `#/liquidaciones/historial` a 1440×900, hay una sola barra de scroll vertical (la de la grilla o la del contenido, no las dos).
- [ ] (e2e) El fondo del sidebar es el mismo con `app-theme=light` y con `app-theme=dark`. El del toolbar es distinto en cada tema.

Toolbar
- [ ] (e2e) En `#/liquidaciones/historial`, la ubicación del toolbar muestra "Liquidaciones" e "Historial" a 1440 px, y solo "Historial" a 390 px.
- [ ] (e2e) El toolbar no tiene buscador ni campana.
- [ ] (e2e) El botón de usuario muestra las iniciales ("DU" para Demo User) con `imageUrl` vacía y con una URL que responde 404. Con una imagen válida, muestra la imagen.
- [ ] (e2e) El menú de usuario muestra:
  - nombre y apellido, email y "Administrador" o "Cliente" según el rol;
  - "Cerrar sesión" como primer ítem de `.user-info-list`, que hace `POST /api/Users/logout`.
- [ ] (e2e) Al desplazar el área de contenido, el toolbar pasa a `data-scroll="si"`. Arriba de todo, vuelve a `no`.
- [ ] `consent-analytics.spec.ts` y `login.spec.ts` pasan sin cambiar sus selectores (`.layout-header .user-button`, `.user-info-list .dx-list-item` y `app-header`).

Movimiento
- [ ] `git diff main -- '*.scss' | grep -E '^\+.*(transition|animation)\s*:' | grep -v 'var(--ease-'` no devuelve líneas.
- [ ] (e2e) Al navegar de Importar a Historial, `.cc-nav-indicador`:
  - anima `transform` con `delay + duration` de 600 ms o menos;
  - termina alineado con el ítem activo (`top` con 1 px de diferencia como máximo).
- [ ] (e2e) Al cargar la app, `.cc-nav-indicador` ya está sobre el ítem activo, sin animación en curso.
- [ ] (e2e) Los ítems del menú ejecutan `cc-fade-up` con delays crecientes, y la primera animación empieza después de que `#cc-splash` sale del DOM.
- [ ] (e2e) 2 s después de que `#cc-splash` sale del DOM, `getAnimations({ subtree: true })` del sidebar no tiene animaciones en curso: la aurora no está en bucle.
- [ ] (e2e) Al mover el mouse sobre el sidebar, `--cc-spot-x` cambia.
- [ ] (e2e) El sidebar tiene `view-transition-name: cc-sidebar`, el toolbar `cc-toolbar` y `.content` sigue con `cc-page`.
- [ ] (e2e) Con `page.emulateMedia({ reducedMotion: 'reduce' })`:
  - el indicador cambia de lugar sin animaciones;
  - el sidebar no tiene animaciones en ningún momento;
  - `--cc-spot-x` no cambia al mover el mouse.
- [ ] `login.spec.ts` pasa completo después de mover la aurora a `_aurora.scss`.

Accesibilidad
- [ ] (e2e) El sidebar es un `nav` con el nombre accesible "Navegación principal".
- [ ] (e2e) El botón de rail tiene `aria-expanded="true"` expandido y `"false"` en rail.
- [ ] (e2e) Con teclado, en escritorio, el foco pasa del logo del sidebar al menú. En el menú:
  - las flechas mueven el foco entre las pantallas y saltan los títulos de sección;
  - `Enter` navega;
  - el foco visible es el contorno esmeralda.
- [ ] (e2e) En ambos temas, los ítems y los títulos de sección del sidebar, la ubicación del toolbar y el nombre del menú de usuario tienen un contraste de 4,5:1 o más contra su fondo, medido con los colores computados.

Impeccable, capturas y documentación
- [ ] `docs/impeccable/auditoria.md` tiene la sección "SPEC 06" con los hallazgos del critique y del audit. Cada hallazgo tiene el estado "Corregido" o "Descartado" con su motivo.
- [ ] El usuario revisó las capturas de control de Q4.
- [ ] `docs/images/liquidaciones.png`, `usuarios.png` y `roles.png` muestran el layout nuevo.
- [ ] `CLAUDE.md` documenta:
  - el layout de alto completo, los tramos y `cc-sidebar`;
  - el menú por rol;
  - `SesionService` y `/me`;
  - `RolGuardService`;
  - `SembradorRoles` y los permisos de Administración;
  - las rutas demo cerradas y la pantalla inicial;
  - `_navegacion.scss` y `_aurora.scss`.
- [ ] `docs/marca/logo.md` dice que el logo va en el sidebar, y el símbolo en el toolbar en celular.

## Decisiones

- **Sí:** el menú muestra solo las 5 pantallas que usan la API real. Las rutas demo se cierran y redirigen al inicio, y su código queda en el repo. Lo eligió el usuario.
- **No:**
  - solo ocultarlas del menú, porque seguirían accesibles por URL con datos falsos;
  - borrar ya su código, que es un cambio grande y va en otro spec.
- **Sí:** `Admin` ve todo y cualquier otro usuario ve Liquidaciones, con Plan de cuentas en solo lectura. Lo eligió el usuario.
- **Sí:** un usuario sin rol se trata como Cliente, porque hoy `qa.usuario` y los usuarios existentes no tienen rol.
- **No:**
  - un Cliente sin Plan de cuentas;
  - bloquear a los usuarios sin rol con una pantalla "pedí acceso".
- **Sí:** los roles llegan con el login y se refrescan con un `GET /api/Users/me` al montar el layout. Lo eligió el usuario. `/me` también detecta una cookie vencida al cargar la app.
- **No:** solo en el login, porque una sesión guardada antes de este spec no tendría roles hasta volver a entrar.
- **Sí:** `/me` toma los roles del token y no de la base. Así el menú muestra lo que la API va a permitir, aunque los roles hayan cambiado en la base. El cambio se aplica al volver a iniciar sesión, como ya documenta `CLAUDE.md`.
- **Sí:** Administración exige `Admin` también en la API. Lo eligió el usuario, porque hoy cualquier usuario con sesión puede hacerse `Admin`.
- **No:** proteger solo en el front, porque el menú y el guard son cosméticos: `currentUser` se puede editar desde el navegador.
- **Sí:** `[Authorize(Roles = ...)]` en cada acción, no en la clase, porque los atributos de la clase y de la acción se combinan y `/me` quedaría exigiendo `Admin`.
- **Sí:** se conservan `UserLoggedIn` y `debug-auth`, con `Admin`. Lo eligió el usuario.
- **No:** eliminarlos en este spec.
- **Sí:** `register` pasa a exigir `Admin`. Es la regla elegida para todo `/api/Users`, y la app es interna, con alta por administrador (SPEC 05).
- **Sí:** los roles se siembran con un sembrador idempotente al arrancar.
- **No:** `HasData` en una migración, porque `Admin` ya existe en las bases creado a mano, con otro `Id`, y el índice único de `NormalizedName` haría fallar la migración.
- **Sí:** un Cliente que entra por URL a Administración vuelve al inicio con el aviso "No tenés permiso para ver esa pantalla.". Lo eligió el usuario.
- **No:** redirigir sin aviso, ni una página 403 propia.
- **Sí:** layout de alto completo: sidebar de arriba a abajo y toolbar solo sobre el contenido. Lo eligió el usuario.
- **No:** el header a todo el ancho de hoy.
- **Sí:** DevExtreme rediseñado: se conservan `dx-drawer` y `dx-tree-view`. Lo eligió el usuario.
- **No:** markup propio sin `dx-drawer` ni `dx-tree-view`.
- **Sí:** el `dx-tree-view` pasa a ser plano, con `keyExpr="id"`, títulos de sección deshabilitados e íconos por pantalla. Lo eligió el usuario. Corrige las claves repetidas y permite que en rail un clic navegue directo.
- **No:** secciones plegables como hoy, que en rail solo muestran 2 íconos y obligan a abrir el sidebar.
- **Sí:** el menú y la ubicación del toolbar salen de una sola definición (`app-navigation.ts`), con `soloAdmin` por pantalla.
- **No:** una lista de roles por ítem, que sobra con 2 roles.
- **Sí:** en escritorio, expandido o rail, recordado en `localStorage['cc-sidebar']` y conservado al cerrar sesión. Lo eligió el usuario.
- **No:** siempre expandido, ni el abrir y cerrar sin memoria de hoy.
- **Sí:** con menos de 1024 px, un cajón superpuesto, con tramos por media query propia como en el SPEC 05.
- **Sí:** el sidebar es siempre azul marino y el toolbar sigue el tema. Lo eligió el usuario.
- **No:** un toolbar azul marino en los dos temas.
- **Sí:** el usuario va arriba a la derecha del toolbar. Lo eligió el usuario. Queda visible también en rail y en celular.
- **No:** una tarjeta de usuario al pie del sidebar.
- **Sí:** se quitan el buscador, la campana y el avatar de DevExpress, y se muestran la foto o las iniciales del usuario real. Lo eligió el usuario.
- **No:** una paleta de comandos (Ctrl+K) en este spec.
- **Sí:** la pantalla inicial es Importar. Lo eligió el usuario: es el primer paso del flujo diario.
- **Sí:** el footer va al pie del contenido. Lo eligió el usuario. Así "Preferencias de cookies" siempre se puede alcanzar.
- **Sí:** se llevan del login la aurora con grano, el spotlight, un indicador activo deslizante y la entrada en cascada. Lo eligió el usuario.
- **Sí:** la aurora del sidebar deriva una vez al cargar y queda quieta. Lo eligió el usuario. Las animaciones de `@property` repintan cada cuadro, y el sidebar queda a la vista toda la jornada.
- **No:** un bucle lento como en el login, ni una aurora siempre quieta.
- **Sí:** la aurora pasa a un parcial compartido (`_aurora.scss`), para no duplicarla entre el login y el sidebar.
- **Sí:** la cascada espera a que se vaya la pantalla de carga (`sinSplash()`), porque si no se reproduciría debajo de ella.
- **Sí:** el ancho del drawer lo anima DevExtreme con `animationDuration` de 240 ms. Es la única animación que no usa `var(--ease-...)`, porque `dx-drawer` la hace por JS. Todo lo demás es CSS con los tokens.
- **Sí:** `view-transition-name` propios para el sidebar y el toolbar, sin animación, para que el cambio de página no deje un fantasma del indicador ni de la ubicación anteriores.
- **Sí:** se conservan los nombres `SideNavOuterToolbarComponent`, `side-navigation-menu` y `app-header`, para no tocar las rutas ni los selectores de los e2e, como hizo el SPEC 05 con `SingleCardComponent`.
- **Sí:** estilos globales en `_navegacion.scss`, por el budget de 10 kB por componente, como en los SPEC 02 a 05.
- **Sí:** calidad con e2e nuevo, xUnit del sembrador y de permisos, critique y audit de Impeccable, capturas de control y documentación. Lo eligió el usuario.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Un usuario edita `currentUser` en el navegador y se agrega `Admin` | El menú y el guard son solo de presentación. La API rechaza con 403 todo lo de Administración (B3), y hay criterios que lo verifican con la API real. |
| Un cambio de roles en la base no se refleja hasta volver a iniciar sesión | `/me` toma los roles del token, así que el menú siempre coincide con lo que la API permite. Ya está documentado en `CLAUDE.md`. |
| La base no responde al arrancar y el sembrador corta la API | El sembrador registra el error y deja arrancar la API. Los roles se crean en el próximo arranque con base. |
| `[Authorize]` en la clase y en la acción se combinan y bloquean `/me` | Los atributos van por acción. Un test de reflexión verifica que `Me` no exige rol y que `Login` y `Logout` son anónimos. |
| Ciclo de inyección interceptor → `SesionService` → `HttpClient` → interceptor | El interceptor no inyecta `SesionService`: sigue usando `borrarUsuarioGuardado()`. El 401 navega al login, que desmonta el layout. |
| El indicador depende del DOM interno de `dx-tree-view` y se desalinea | Se mide el ítem `.dx-state-selected` después de cada selección, del cambio de rail, del `resize` y de `document.fonts.ready`. Si la medición falla, el ítem activo conserva su fondo esmeralda estático. |
| El footer al pie del contenido suma una segunda barra de scroll en las grillas de alto completo (Historial, Usuarios, Roles) | El contenido es una columna flex: la pantalla ocupa el alto restante y el footer es una sola línea. Hay un criterio e2e de una sola barra de scroll, y se revisa en las capturas. |
| `backdrop-filter` sin soporte o lento | `@supports` deja un fondo opaco. El blur solo se aplica al toolbar, que es chico. |
| Al dejar de compilarse las páginas demo, sus claves salen de `messages.json` y `i18n:check` marca sobrantes | Se borran de en y pt en el paso 12. Se pueden recuperar del historial de git si las páginas vuelven. |
| Los e2e existentes usan un `DEMO_USER` sin roles | `e2e/support.ts` se actualiza en el paso 5, junto con el guard. |
| Entre los pasos 4 y 6, un Cliente todavía ve un 200 en los endpoints de Administración | El paso 5 ya lo saca del menú y de las rutas, y el paso 6 cierra la API. Ningún paso deja una pantalla rota. |
| Editar `Program.cs` rompe su codificación (Windows-1252 con CRLF) | Se edita conservando la codificación, como indica `CLAUDE.md`. Se revisa con `git diff` que solo cambien las líneas del sembrador. |
| `dotnet build` modifica los `obj/` versionados de Infrastructure | No incluirlos en el stage. |

## Lo que **no** está en este spec

- Borrar el código de las páginas demo, `DataService` y sus componentes.
- Cambiar el contenido de las 5 pantallas.
- Paleta de comandos, buscador global y notificaciones reales.
- Perfil propio y cambio de contraseña desde la app.
- Alta de usuarios desde la app, y que crear cuenta y recuperar contraseña funcionen.
- Permisos más finos que Admin / Cliente y multiempresa.
- Proteger por rol la subida de imágenes.
- Aplicar cambios de rol sin volver a iniciar sesión.
- Asignar `Cliente` a los usuarios existentes.
- Eliminar `UserLoggedIn` y `debug-auth`.

Cada uno de esos puntos, si se hace, va en su propio spec.
