<div align="center">

# CuentaClara

**CuentaClara es una plataforma web para la conciliación bancaria de empresas: cruza extractos bancarios con registros contables.**

🇪🇸 **Español** · 🇬🇧 [English](README.en.md)

![.NET 9](https://img.shields.io/badge/.NET-9.0-512BD4?logo=dotnet&logoColor=white)
![Angular 17](https://img.shields.io/badge/Angular-17-DD0031?logo=angular&logoColor=white)
![DevExtreme 24.2](https://img.shields.io/badge/DevExtreme-24.2-FF7200)
![SQL Server](https://img.shields.io/badge/SQL%20Server-2017%2B-CC2927?logo=microsoftsqlserver&logoColor=white)

</div>

---

## Tabla de contenidos

- [Qué es CuentaClara](#qué-es-cuentaclara)
- [Estado del proyecto](#estado-del-proyecto)
- [Capturas](#capturas)
- [Stack tecnológico](#stack-tecnológico)
- [Arquitectura](#arquitectura)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Configuración](#configuración)
- [Scripts útiles](#scripts-útiles)
- [Autores](#autores)
- [Créditos](#créditos)
- [Licencia](#licencia)

## Qué es CuentaClara

CuentaClara busca simplificar la conciliación bancaria: cruzar los movimientos de los extractos bancarios con los registros contables de la empresa para detectar diferencias rápido.

El proyecto tiene dos partes:

- **Frontend**: SPA en Angular 17 con componentes DevExtreme ([`packages/angular`](packages/angular)).
- **Backend**: API REST en ASP.NET Core 9 organizada por capas (Clean Architecture), con ASP.NET Identity, Entity Framework Core y SQL Server ([`api/CuentaClaraAPI`](api/CuentaClaraAPI)).

## Estado del proyecto

| Módulo | Estado |
| --- | --- |
| Autenticación: login/logout con JWT en cookie `HttpOnly` y autorización por roles | ✅ Implementado |
| Administración de usuarios: listado, edición y foto de perfil | ✅ Implementado |
| Administración de roles: listado y alta desde la UI; edición vía API | ✅ Implementado |
| Conciliación bancaria | 🚧 Pendiente |
| Formularios de registro y recuperación de contraseña | 🧩 De la plantilla, sin conectar a la API |
| Módulos CRM, Planning y Analytics | 🧩 De la plantilla DevExtreme, con datos demo; pendientes de adaptar |

## Capturas

| Inicio de sesión | Lista de usuarios |
| --- | --- |
| ![Pantalla de inicio de sesión](docs/images/login.png) | ![Lista de usuarios](docs/images/usuarios.png) |
| **Lista de roles** | **API documentada con Swagger** |
| ![Lista de roles](docs/images/roles.png) | ![Swagger de la API](docs/images/swagger.png) |

## Stack tecnológico

| Capa | Tecnologías |
| --- | --- |
| Frontend | Angular 17 (NgModules), DevExtreme 24.2, RxJS, TypeScript 5.2 |
| Backend | ASP.NET Core 9 Web API, ASP.NET Identity, JWT Bearer, Swagger (Swashbuckle) |
| Datos | Entity Framework Core 9, SQL Server |
| Calidad | ESLint, Stylelint, Prettier |

## Arquitectura

### Capas y dependencias

```mermaid
flowchart LR
    U([Usuario]) --> FE["Angular 17 + DevExtreme<br/>packages/angular"]
    FE -- "HTTPS + cookie AuthToken" --> API
    subgraph BE ["Backend .NET 9 - api/CuentaClaraAPI"]
        API["CuentaClara.API<br/>Controllers, middleware, Program.cs"]
        INF["CuentaClara.Infrastructure<br/>EF Core, Identity, JWT, repositorios"]
        APP["CuentaClara.Application<br/>Servicios y DTOs"]
        DOM["CuentaClara.Domain<br/>Entidades e interfaces"]
        API --> INF
        INF --> APP
        APP --> DOM
        INF --> DOM
    end
    INF --> DB[("SQL Server")]
```

- Las flechas dentro del backend indican referencias entre proyectos: **API → Infrastructure → Application → Domain**.
- Los servicios devuelven tuplas `(Success, dato, ErrorMessage)` y los controladores responden siempre con el mismo formato: `{ success, message, errors, data }`.
- Un middleware global convierte las excepciones no controladas en ese mismo formato.

### Flujo de autenticación

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant FE as Angular
    participant API as CuentaClara.API
    participant DB as SQL Server
    U->>FE: Ingresa usuario y contraseña
    FE->>API: POST /api/Users/login (withCredentials)
    API->>DB: Valida credenciales y obtiene roles con Identity
    DB-->>API: Usuario y roles
    API-->>FE: 200 + Set-Cookie AuthToken (JWT, HttpOnly, Secure, SameSite=None)
    FE->>FE: Guarda currentUser en localStorage
    FE->>API: GET /api/Users (la cookie viaja automáticamente)
    API->>API: JwtBearer lee el JWT de la cookie y valida roles
    API-->>FE: 200 con success, message y data
    Note over FE,API: Ante un 401 el interceptor borra currentUser y redirige a /auth/login
```

## Estructura del repositorio

```text
CuentaClaraApp/
├── api/CuentaClaraAPI/            # Backend .NET 9 (CuentaClaraAPI.sln)
│   ├── CuentaClaraAPI/            # Proyecto web: controllers, middleware, Program.cs
│   ├── CuentaClara.Application/   # Servicios, DTOs e interfaces de servicio
│   ├── CuentaClara.Domain/        # Entidades e interfaces de repositorio
│   └── CuentaClara.Infrastructure/# EF Core, Identity, JWT, repositorios y migraciones
├── packages/angular/              # Frontend Angular 17 + DevExtreme
├── docs/images/                   # Capturas usadas en este README
├── specs/                         # Especificaciones de cambios (spec-driven development)
└── packages/{react,vue,shell,…}   # Restos de la plantilla DevExtreme (no se usan)
```

## Requisitos

- [.NET SDK 9](https://dotnet.microsoft.com/download/dotnet/9.0)
- [Node.js](https://nodejs.org/) 18.13 o superior (LTS recomendada)
- SQL Server 2017 o superior
- Herramienta de EF Core: `dotnet tool update --global dotnet-ef` (la versión 9.x debe coincidir con EF Core)
- Opcional: [mkcert](https://github.com/FiloSottile/mkcert) para servir Angular por HTTPS

## Instalación

1. **Clonar el repositorio e instalar dependencias del frontend**

   ```bash
   git clone https://github.com/Marcelo1985Alba/CuentaClaraApp.git
   cd CuentaClaraApp
   npm install
   ```

2. **Configurar los secretos de la API.** No se guardan en el repo: se usan [user-secrets](https://learn.microsoft.com/aspnet/core/security/app-secrets).

   ```bash
   cd api/CuentaClaraAPI
   dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=TU_SERVIDOR;Database=CuentaClara;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True;" --project CuentaClaraAPI
   dotnet user-secrets set "JwtSettings:Key" "$(node -e "console.log(require('crypto').randomBytes(64).toString('base64'))")" --project CuentaClaraAPI
   ```

   Si falta alguno de los dos, la API no arranca y muestra el comando exacto que hay que ejecutar.

3. **Crear la base de datos**

   ```bash
   dotnet ef database update --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI
   ```

4. **Levantar la API** (en `https://localhost:7062`, con Swagger en `/swagger`)

   ```bash
   dotnet dev-certs https --trust
   dotnet run --project CuentaClaraAPI --launch-profile https
   ```

5. **Levantar el frontend** (en `http://localhost:4200`)

   ```bash
   cd packages/angular
   npm start
   # Opcional, por HTTPS con los certificados mkcert incluidos:
   npx ng serve --ssl --ssl-cert localhost+2.pem --ssl-key localhost+2-key.pem
   ```

6. **Crear el primer usuario** con `POST /api/Users/register` desde Swagger.
   - Contraseña: 8 caracteres como mínimo, con mayúscula, minúscula, dígito y símbolo.
   - Para los endpoints de administración, crear el rol `Admin` (desde *Lista de Roles* o `POST /api/Roles`) y asignarlo con `PUT /api/Users/{id}`.
   - Después de asignar el rol, volver a iniciar sesión.

## Configuración

| Clave | Dónde | Descripción |
| --- | --- | --- |
| `ConnectionStrings:DefaultConnection` | user-secrets (secreto) | Cadena de conexión a SQL Server |
| `JwtSettings:Key` | user-secrets (secreto) | Clave de firma del JWT (HMAC-SHA512; se recomiendan 64 bytes aleatorios) |
| `JwtSettings:Issuer` / `JwtSettings:Audience` | `appsettings.json` | Emisor y audiencia del JWT |
| `JwtSettings:DurationInMinutes` | `appsettings.json` | Duración de la sesión. La usan tanto el JWT como la cookie `AuthToken` (por defecto 180) |
| `apiUrl` | `packages/angular/src/environments/environment*.ts` | URL base de la API que consume el frontend |

**Producción:**

- Definir los secretos como variables de entorno: `ConnectionStrings__DefaultConnection` y `JwtSettings__Key`.
- Reemplazar `apiUrl` en `environment.prod.ts`.
- Ajustar los orígenes permitidos de la política CORS `AllowAngularApp` en `Program.cs`, que hoy solo admite `localhost:4200`.

## Scripts útiles

| Comando | Dónde | Qué hace |
| --- | --- | --- |
| `npm start` | `packages/angular` | Servidor de desarrollo de Angular |
| `npm run build` | `packages/angular` | Build de producción |
| `npm test` | `packages/angular` | Tests unitarios (Karma/Jasmine) |
| `npm run lint-angular` | raíz | ESLint sobre el frontend |
| `npm run lint-css` | raíz | Stylelint sobre CSS/SCSS |
| `dotnet build CuentaClaraAPI.sln` | `api/CuentaClaraAPI` | Compila la solución de la API |
| `dotnet ef migrations add <Nombre> --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI` | `api/CuentaClaraAPI` | Crea una migración de EF Core |

## Autores

- Marcelo
- Nancy
- Santiago

## Créditos

El frontend parte de [DevExtreme UI Template Gallery](https://github.com/DevExpress/devextreme-ui-template-gallery) de Developer Express Inc., publicada bajo licencia MIT (ver [`LICENSE.md`](LICENSE.md)). La interfaz usa componentes de [DevExtreme](https://js.devexpress.com/), que tiene su propia licencia comercial.

## Licencia

© 2026 Equipo CuentaClara. Todos los derechos reservados.

El archivo [`LICENSE.md`](LICENSE.md) es el aviso de licencia MIT de la plantilla de terceros (DevExtreme UI Template Gallery). No es la licencia de CuentaClara.
