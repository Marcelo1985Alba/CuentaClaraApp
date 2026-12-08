# SPEC 01 — Correcciones de autenticación y configuración + README bilingüe

> **Estado:** Implementado
> **Depende de:** —
> **Fecha:** 2026-12-08
> **Objetivo:** Corregir los siete errores de autenticación y configuración detectados en la API y el frontend, y reemplazar el README de la plantilla por uno bilingüe y profesional de CuentaClara.

## Por qué existe este spec

El repositorio compila, pero el flujo de autenticación tiene errores silenciosos:
- Los roles nunca llegan al JWT.
- El logout no borra la cookie.
- Un 401 no lleva al login.
- Los secretos están versionados.

Además, el README sigue siendo el de la plantilla DevExtreme y no describe CuentaClara.
Por decisión explícita del usuario, las correcciones y el README van en un solo spec.

## Alcance

**Incluido:**

- **E1 — Roles en el JWT:** `JwtGenerator.CreateToken` agrega un claim `ClaimTypes.Role` por cada rol de `ApplicationUser.Roles`.
- **E2 — Logout que borra la cookie:** `UsersController.Logout` lee y borra `AuthToken` con las mismas opciones con que se creó (`Path=/`, `HttpOnly`, `Secure`, `SameSite=None`). Además espera (`await`) `LogOutAsync`, quita `Domain = "tudominio.com"` y quita el borrado de `refreshToken`, que no existe.
- **E3 — URL de API centralizada:** se agrega `apiUrl` en `environment.ts` y `environment.prod.ts`. Los cuatro archivos con `https://localhost:7062` pasan a usar `environment.apiUrl`:
  - `services/auth.service.ts`
  - `pages/admin-users-list/users.service.ts`
  - `pages/admin-roles-list/roles.service.ts`
  - `components/utils/form-photo/form-photo.component.ts`
- **E4 — Secretos fuera de git:**
  - `JwtSettings:Key` y `ConnectionStrings:DefaultConnection` pasan a `dotnet user-secrets` en desarrollo y a variables de entorno en producción.
  - `appsettings.json` queda con valores vacíos.
  - Se genera una clave JWT nueva (la anterior se considera comprometida).
  - La API falla al arrancar con un mensaje claro si falta algún secreto.
  - Se elimina la clave de respaldo hardcodeada en `JwtGenerator.ValidateToken`.
- **E5 — 401 en el front:** `AuthInterceptor` navega a `/auth/login` (hoy navega a `/login`, que no existe) y borra `currentUser` de localStorage.
- **E6 — Expiración unificada:** el JWT y la cookie expiran según `JwtSettings:DurationInMinutes` (hoy: JWT a 3 h hardcodeadas y cookie a 1 h).
- **E7 — Limpieza del logout en el front:** se elimina `AuthService.clearAuthCookie()` y su llamada (intenta borrar desde JS una cookie HttpOnly, algo imposible), junto con sus `console.log` de cookies.
- **E8 — Edición de roles (agregado durante la implementación):** `RoleService.UpdateAsync` lanzaba `NotImplementedException`, por lo que `PUT /api/Roles/{id}` respondía 500 una vez que E1 dejó pasar la autorización. Se implementa reutilizando `RoleRepository.UpdateAsync`.
- **E9 — Lista de usuarios (agregado durante la implementación):** `UserRepository.GetAllAsync` consultaba roles con `Task.WhenAll` sobre el mismo `DbContext`, y `GET /api/Users` respondía 500 con dos o más usuarios. Se cambia a un recorrido secuencial.
- **Datos demo y capturas:** usuario demo con rol `Admin` en la BD local y cuatro capturas de la app en ejecución en `docs/images/`.
- **README bilingüe:** `README.md` (español, principal) y `README.en.md` (inglés), con la misma estructura y un selector de idioma.
- **CLAUDE.md:** actualizarlo para que no describa errores ya corregidos y documente user-secrets y `environment.apiUrl`.

**Fuera de alcance (para specs futuros):**

- Las 21 advertencias de compilación de .NET.
- Lista negra de tokens o refresh tokens (`InvalidateToken` sigue vacío).
- Restringir más endpoints a `Admin` (los `//(Roles = "Admin")` comentados siguen igual).
- Guard por roles en Angular.
- Código muerto del interceptor: el header `Authorization` desde `localStorage['token']` y el `console.log` de cada petición.
- Eliminar artefactos de la plantilla: paquetes react/vue/shell/testing, `images/ui-template-gallery.png`, `.vscode/` con rutas rotas y `obj/` versionados.
- Renombrar `LICENSE.md`, deploy, CI/CD y dominio de producción.
- Reescribir el historial de git.

## Modelo de datos

```ts
// packages/angular/src/environments/environment.ts (y .prod.ts)
export const environment = {
  production: false,                 // true en .prod.ts
  apiUrl: 'https://localhost:7062',  // en .prod.ts: mismo valor + comentario "reemplazar al desplegar"
};
```

Secretos (user-secrets en desarrollo; en producción, variables de entorno con `__`):

| Clave | Desarrollo | Producción |
| --- | --- | --- |
| `JwtSettings:Key` | user-secrets (nueva clave aleatoria de 64 bytes en base64) | `JwtSettings__Key` |
| `ConnectionStrings:DefaultConnection` | user-secrets (valor actual de MARCELO-PC\SQL_2017) | `ConnectionStrings__DefaultConnection` |

Claims del JWT: los actuales (`nameid`, `email`, `unique_name`, `firstName`, `lastName`) más un `role` por cada rol del usuario.

Usuario demo (solo BD local, no se versiona):
- `userName`: `demo`
- `email`: `demo@cuentaclara.local`
- `firstName`/`lastName`: `Usuario` / `Demo`
- Rol: `Admin` (se crea el rol si no existe)
- Contraseña: se genera en la implementación cumpliendo la política de Identity (8+ caracteres, mayúscula, minúscula, dígito y símbolo). Se informa al usuario al final y no se escribe en el repo.

Capturas: `docs/images/login.png`, `docs/images/usuarios.png`, `docs/images/roles.png`, `docs/images/swagger.png`.

## Plan de implementación

1. **Secretos (E4, parte 1):**
   - `dotnet user-secrets init --project CuentaClaraAPI`, que agrega `UserSecretsId` a `CuentaClara.API.csproj`.
   - `user-secrets set` de la cadena de conexión actual y de una clave JWT nueva.
   - Vaciar ambos valores en `appsettings.json`.
   - Prueba manual: la API arranca con el perfil `https` y Swagger carga.
2. **Arranque estricto (E4, parte 2):**
   - `Program.cs` lanza un error con un mensaje que indica `dotnet user-secrets set ...` si `JwtSettings:Key` o `DefaultConnection` están vacíos.
   - `JwtGenerator.ValidateToken` deja de usar la clave de respaldo.
3. **Expiración (E6):**
   - `JwtGenerator.CreateToken` usa `JwtSettings:DurationInMinutes`.
   - `UsersController.Login` usa el mismo valor para `Expires` de la cookie, inyectando `IConfiguration`.
4. **Roles (E1):** `JwtGenerator.CreateToken` agrega un `Claim(ClaimTypes.Role, rol)` por cada elemento de `user.Roles`. Incluye E8: implementar `RoleService.UpdateAsync` (agregado durante la implementación, a pedido del usuario).
5. **Logout en la API (E2):** corregir nombre, opciones y `await` en `UsersController.Logout`.
6. **URL centralizada (E3):** agregar `apiUrl` en ambos environments y reemplazar las URLs en los cuatro archivos, incluida la propiedad mal tipada `apiUrl:` de `roles.service.ts`.
7. **Interceptor (E5):** redirigir a `/auth/login` y borrar `currentUser` ante un 401.
8. **Logout en el front (E7):** eliminar `clearAuthCookie()`, su llamada y los `console.log` de cookies en `auth.service.ts`.
9. **Datos demo:**
   - Levantar la API (perfil `https`) y Angular (`npm start`).
   - Registrar el usuario demo con `POST /api/Users/register`.
   - Crear el rol `Admin` si no existe (`POST /api/Roles`) y asignarlo al usuario demo (`PUT /api/Users/{id}`).
   - La verificación de E1 sin rol (403) se hace **antes** de asignar el rol.
10. **Capturas:** (incluye E9: corregir `UserRepository.GetAllAsync`, agregado durante la implementación a pedido del usuario) con el navegador, tomar las cuatro capturas (login, lista de usuarios, lista de roles y Swagger) y guardarlas en `docs/images/`.
11. **README.md (español)**, con estas secciones en orden:
    1. Título y frase: *"CuentaClara es una plataforma web para la conciliación bancaria de empresas: cruza extractos bancarios con registros contables."*
    2. Selector de idioma `Español | English`.
    3. Badges shields.io: .NET 9, Angular 17, DevExtreme 24.2 y SQL Server. Sin badge de licencia.
    4. Tabla de contenidos.
    5. Qué es CuentaClara.
    6. Estado del proyecto: lo implementado (auth con JWT en cookie HttpOnly, usuarios con foto, roles) y, aparte, los módulos CRM/Planning/Analytics, que son de la plantilla, usan datos demo y están pendientes de adaptar.
    7. Capturas.
    8. Stack, en tabla.
    9. Arquitectura: un diagrama Mermaid de capas (Angular → API → Application/Domain/Infrastructure → SQL Server) y un diagrama Mermaid de secuencia del login con cookie.
    10. Estructura del repositorio.
    11. Requisitos.
    12. Instalación paso a paso: `npm install`, `user-secrets`, `dotnet ef database update`, API `https` y Angular, con la opción `--ssl` y los certificados mkcert.
    13. Configuración: tabla de claves, `environment.apiUrl` y variables de entorno de producción.
    14. Scripts útiles.
    15. Autores: Marcelo, Nancy y Santiago.
    16. Créditos: DevExtreme UI Template Gallery (MIT, Developer Express; ver `LICENSE.md`).
    17. Licencia: "© 2026 Equipo CuentaClara. Todos los derechos reservados." más la aclaración de que `LICENSE.md` es el aviso de la plantilla de terceros.
12. **README.en.md:** traducción al inglés con la misma estructura, las mismas imágenes y los mismos diagramas.
13. **CLAUDE.md:**
    - Quitar las menciones a la URL hardcodeada, a la falta de claims de rol y al desajuste de la cookie de logout.
    - Documentar user-secrets, `environment.apiUrl` y que la cadena de conexión ya no está en `appsettings.json`.

## Criterios de aceptación

- [x] `dotnet build CuentaClaraAPI.sln` compila sin errores.
- [x] `npx tsc --noEmit -p tsconfig.app.json` (en `packages/angular`) termina sin errores.
- [x] `npm run lint-angular` no reporta más errores que en `main` antes del cambio.
- [x] `git grep -n "localhost:7062" -- packages/angular/src` solo devuelve `environment.ts` y `environment.prod.ts`.
- [x] `git grep -n -e "ClaveSecreta" -e "MARCELO-PC" -e "YourSecretKeyThatIsAtLeast32CharactersLong" -- api` no devuelve resultados.
- [x] Arrancar la API con `JwtSettings__Key=""` falla con un mensaje que menciona `dotnet user-secrets`.
- [x] `POST /api/Users/login` con el usuario demo responde 200 y crea la cookie `AuthToken`, cuya expiración es igual a la del JWT (`exp`).
- [x] El `exp` del JWT es `iat + DurationInMinutes × 60`.
- [x] Con el usuario demo **sin** rol, `PUT /api/Roles/{id}` responde 403. Después de asignarle `Admin` y volver a iniciar sesión, responde 200 y el JWT contiene el claim de rol `Admin`.
- [x] Después de `POST /api/Users/logout`, la respuesta trae un `Set-Cookie` que expira `AuthToken`, y `GET /api/Users/UserLoggedIn` responde 401.
- [x] Con sesión iniciada en el front, si se invalida la cookie (logout fuera de la UI) y se abre `#/admin-users-list`, la app redirige a `#/auth/login` y `currentUser` ya no está en localStorage.
- [x] `auth.service.ts` no contiene `clearAuthCookie` ni `document.cookie`.
- [x] `README.md` y `README.en.md` existen, tienen las mismas secciones en el mismo orden y cada uno enlaza al otro antes del primer título de sección.
- [x] Ambos README tienen:
  - los cuatro badges;
  - al menos dos bloques ` ```mermaid `;
  - la guía de instalación y las capturas;
  - los autores Marcelo, Nancy y Santiago;
  - el crédito a la plantilla DevExtreme y "Todos los derechos reservados" (o "All rights reserved").
- [x] Los cuatro archivos `docs/images/{login,usuarios,roles,swagger}.png` existen y todos los enlaces de imagen de ambos README apuntan a archivos existentes.
- [x] Los diagramas Mermaid se renderizan sin error en la vista previa de Markdown (VS Code o GitHub).
- [x] `CLAUDE.md` no menciona la URL hardcodeada ni la falta de claims de rol, y documenta user-secrets.

## Decisiones

- **Sí:** un solo spec para correcciones y README. Lo decidió el usuario.
- **No:** dos specs separados, que era la recomendación inicial.
- **Sí:** user-secrets en desarrollo y variables de entorno en producción, rotando la clave JWT. La clave vieja quedó en el historial de git.
- **No:** reescribir el historial de git. Es destructivo, exige force-push y la rotación ya invalida la clave expuesta.
- **Sí:** fallar al arrancar si falta un secreto, en lugar de usar claves por defecto en el código.
- **Sí:** los roles viajan como claims en el JWT.
- **No:** consultar los roles en la BD en cada request. Sería más costoso y no hace falta todavía.
- **Sí:** una sola fuente de expiración, `JwtSettings:DurationInMinutes`.
- **No:** lista negra de tokens en el logout. Un token copiado sigue siendo válido hasta que expira; queda para otro spec.
- **Sí:** `environment.apiUrl`, con un placeholder documentado en producción porque todavía no hay deploy.
- **No:** proxy de Angular (`proxy.conf.json`). Cambiaría el modelo de CORS y cookies.
- **Sí:** `README.md` en español como principal y `README.en.md` en inglés.
- **No:** README en un solo archivo bilingüe ni inglés como principal.
- **Sí:** capturas tomadas con la app corriendo y un usuario demo nuevo con rol `Admin` en la BD local.
- **No:** placeholders ni un usuario existente.
- **Sí:** licencia propietaria ("Todos los derechos reservados"), conservando `LICENSE.md` de DevExpress como aviso de terceros, sin badge de licencia.
- **No:** MIT para el equipo.
- **Sí:** sección de autores (Marcelo, Nancy y Santiago) y descripción del producto centrada en la conciliación bancaria.
- **Sí:** actualizar `CLAUDE.md` para que no documente errores ya corregidos.
- **Sí:** ampliar el alcance con E8 (implementar `RoleService.UpdateAsync`). Decisión del usuario durante la implementación: sin eso el criterio de 200 en `PUT /api/Roles/{id}` era inalcanzable.
- **No:** ajustar el criterio a "ya no responde 403", ni verificar con `DELETE /api/Users/{id}` sobre un usuario descartable.
- **Sí:** ampliar el alcance con E9 (`UserRepository.GetAllAsync` secuencial). Decisión del usuario durante la implementación: sin eso la pantalla "Lista de Usuarios" y su captura fallaban.
- **No:** dejar el README sin `usuarios.png`.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Rotar la clave JWT invalida las sesiones activas | Esperado: basta con volver a iniciar sesión. |
| `dotnet build` modifica los `obj/` versionados de Infrastructure | No incluirlos en el stage; revertirlos con `git checkout -- <ruta>`. Quitarlos del índice queda para otro spec. |
| Las capturas dependen de SQL Server `SQL_2017` corriendo, la BD migrada y una herramienta de navegador disponible | Si algo falla, detenerse y consultar al usuario (no hay placeholders acordados). |
| La cookie `Secure` + `SameSite=None` no se envía desde `http://localhost:4200` | Servir Angular con `--ssl` y los certificados mkcert del repo. |
| GitHub detecta `LICENSE.md` como MIT para todo el repo, lo que contradice "propietaria" | Aclararlo en la sección Licencia del README. Renombrar el archivo queda para otro spec. |
| El usuario demo con rol `Admin` queda en la BD local | Informar usuario y contraseña al final; el usuario puede borrarlo. |

## Lo que **no** está en este spec

- Advertencias del compilador .NET.
- Lista negra de tokens, refresh tokens y guard por roles en Angular.
- Restringir más endpoints a `Admin`.
- Limpieza de la plantilla DevExtreme (paquetes, imágenes, `.vscode/`, `obj/` versionados) y renombrar `LICENSE.md`.
- Deploy, CI/CD y dominio de producción.
- Reescribir el historial de git.

Cada uno de esos puntos, si se hace, va en su propio spec.
