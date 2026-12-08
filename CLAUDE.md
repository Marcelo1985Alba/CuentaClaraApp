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
npm start                        # ng serve → http://localhost:4200
npm run build                    # ng build --base-href=./
npm test                         # Karma/Jasmine (hoy no hay archivos *.spec.ts)
npx ng lint
```

La cookie de auth es `Secure` + `SameSite=None`, y CORS acepta `http://localhost:4200` y `https://localhost:4200`. Para servir Angular por HTTPS están los certificados mkcert `localhost+2.pem` y `localhost+2-key.pem` en `packages/angular` (no están configurados en `angular.json`):
`npx ng serve --ssl --ssl-cert localhost+2.pem --ssl-key localhost+2-key.pem`

Lint desde la raíz: `npm run lint-angular`, `npm run lint-css` y `npm run lint-html` (este último ejecuta `prettier --write`, así que modifica archivos). El ESLint de Angular aplica `@typescript-eslint/member-ordering`: primero los campos decorados, después los campos, el constructor y los métodos.

### Backend (.NET 9)

```bash
cd api/CuentaClaraAPI
dotnet build CuentaClaraAPI.sln
dotnet run --project CuentaClaraAPI --launch-profile https   # https://localhost:7062, Swagger en /swagger
```

No hay proyecto de tests.

Secretos: `ConnectionStrings:DefaultConnection` y `JwtSettings:Key` **no** están en `appsettings.json` (ahí quedan vacíos). En desarrollo se leen de `dotnet user-secrets` (`UserSecretsId` en `CuentaClara.API.csproj`) y en producción de las variables de entorno `ConnectionStrings__DefaultConnection` y `JwtSettings__Key`. Si falta alguno, `Program.cs` (`RequireSetting`) corta el arranque con un mensaje que indica el comando. Para configurarlos:

```bash
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<cadena>" --project CuentaClaraAPI
dotnet user-secrets set "JwtSettings:Key" "<64 bytes aleatorios en base64>" --project CuentaClaraAPI
```

Codificación: `CuentaClaraAPI/Program.cs` está en Windows-1252 (ISO-8859) con CRLF, a diferencia del resto (UTF-8 con BOM). Hay que editarlo conservando esa codificación.

Compilar modifica archivos de `CuentaClara.Infrastructure/obj/` que están versionados por error. No hay que incluirlos en los commits.

Migraciones EF: el `DbContext` está en Infrastructure y el proyecto de arranque es la API:

```bash
dotnet ef migrations add <Nombre> --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI
dotnet ef database update        --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI
```

## Arquitectura del backend (capas)

Las referencias van API → Infrastructure → Application → Domain:

- **Domain**: entidades POCO (`ApplicationUser`, `ApplicationRole`) sin dependencia de Identity, más interfaces de repositorio (`IUserRepository`, `IRoleRepository`).
- **Application**: DTOs, interfaces de servicio (`IUserService`, `IRoleService`, `IJwtGenerator`) y sus implementaciones. Los servicios devuelven tuplas `(bool Success, T? dato, string? ErrorMessage)` en lugar de lanzar excepciones.
- **Infrastructure**: modelos de Identity (`AppUser : IdentityUser`, `AppUserRole : IdentityRole`). `ApplicationDbContext` renombra las tablas de Identity a `Users`, `Roles`, `UserRoles`, etc. Los repositorios envuelven `UserManager`/`RoleManager` y mapean entre los modelos de Identity y las entidades de Domain. Aquí también están `JwtGenerator` y las migraciones.
- **API** (`CuentaClaraAPI/`, ensamblado `CuentaClara.API`): controladores, `Program.cs` y middleware. Cada repositorio o servicio nuevo se registra a mano con `AddScoped` en `Program.cs`.

Contrato de respuesta: los controladores responden con los helpers de `Extensions/ControllerBaseExtensions.cs` (`this.OkResult(data, msg)`, `this.NotFoundResult(...)`, `this.BadRequestResult(...)`, `this.UnauthorizedResult(...)`), que envuelven todo en `Models/ApiResult` → JSON camelCase `{ success, message, errors, data }`. `ErrorHandlerMiddleware` convierte las excepciones no manejadas al mismo formato: `KeyNotFoundException` → 404, `UnauthorizedAccessException` → 401, `ArgumentException`/`FormatException` → 400 y el resto → 500. En Angular este contrato es `IApiResponse` / `IApiResponseData<T>` (`src/app/core/models/response/response.ts`).

## Autenticación (atraviesa front y back)

1. `POST /api/Users/login` genera un JWT y lo guarda en la cookie **HttpOnly `AuthToken`**. El body de la respuesta trae el `UserDto`.
   - Login y logout usan las mismas opciones de cookie (`UsersController.AuthCookieOptions()`: `Path=/`, `Secure`, `SameSite=None`); si no coinciden, el navegador no borra la cookie.
   - El JWT y la cookie duran `JwtSettings:DurationInMinutes`, leído con `JwtGenerator.GetDurationInMinutes`.
2. El esquema JwtBearer lee el token de esa cookie en `OnMessageReceived`, no del header `Authorization`.
3. CORS (`AllowAngularApp`) usa `AllowCredentials`, y `core/interceptors/auth.interceptor.ts` agrega `withCredentials: true` a todas las peticiones excepto a la API demo de DevExpress (`https://js.devexpress.com/Demos/RwaService/api`). Ante un 401 borra `currentUser` y navega a `/auth/login`.
4. En el cliente, `AuthService` guarda el usuario en `localStorage['currentUser']`. `AuthGuardService` solo mira localStorage y no consulta al servidor. La cookie es HttpOnly, así que el front no puede borrarla: el logout siempre pasa por `POST /api/Users/logout`.
5. `JwtGenerator.CreateToken` agrega un claim `ClaimTypes.Role` por cada rol del usuario; eso hace funcionar `[Authorize(Roles = "Admin")]`. Un cambio de roles recién se aplica cuando el usuario vuelve a iniciar sesión.

Subida de imágenes: `FormPhotoComponent` (`components/utils/form-photo`) hace POST a `api/Upload/image/users`. El archivo se guarda en `wwwroot/uploads/users` de la API (servido con `UseStaticFiles`) y se devuelve una URL absoluta, que se guarda en `ImageUrl` del usuario.

## Arquitectura del frontend

- Angular 17 con **NgModules, no standalone**. Cada archivo de página o componente declara el componente y su `XxxModule` en el mismo `.ts`, y se reexporta desde `components/index.ts` o `layouts/index.ts`.
- Las rutas están en `app-routing.module.ts`, con **hash routing** (`useHash: true`) y `canActivate: [AuthGuardService]`. `/auth/*` usa `UnauthenticatedContentComponent`; el resto usa `SideNavOuterToolbarComponent`. El menú lateral se define aparte, en `app-navigation.ts`.
- Lo propio de CuentaClara está en `pages/admin-users-list` y `pages/admin-roles-list` (cada una con su servicio local `users.service.ts` / `roles.service.ts`) y en `core/` (interceptor y DTOs). Las páginas `crm-*`, `planning-*` y `analytics-*` siguen siendo de la plantilla y consumen datos demo vía `services/data.service.ts`.
- La URL base de la API está en `environment.apiUrl` (`src/environments/environment.ts` y `environment.prod.ts`, sin barra final). Los servicios arman sus URLs como `` `${environment.apiUrl}/api/...` ``; no hay que escribir `localhost:7062` en otro lugar.
- La UI usa componentes `devextreme-angular` (`Dx*Module`). La licencia de DevExtreme está en `src/devextreme-license.ts`.
