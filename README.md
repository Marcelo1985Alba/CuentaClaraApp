<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="packages/angular/src/assets/brand/cuentaclara-horizontal-fondo-oscuro.svg">
  <img src="packages/angular/src/assets/brand/cuentaclara-horizontal-fondo-claro.svg" alt="CuentaClara" width="360">
</picture>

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
- [Liquidaciones de procesadoras de pago](#liquidaciones-de-procesadoras-de-pago)
- [Idiomas](#idiomas)
- [Analítica y privacidad](#analítica-y-privacidad)
- [SEO y Google Search Console](#seo-y-google-search-console)
- [Tests del backend](#tests-del-backend)
- [Tests e2e](#tests-e2e)
- [Diseño con Impeccable](#diseño-con-impeccable)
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
| Interfaz: tipografía, paleta esmeralda + azul marino, animaciones (Morph, Stagger, Spring) | ✅ Implementado |
| Idiomas: español, inglés y portugués (Brasil) | ✅ Implementado |
| Cartel de cookies y analítica de producto (GA4) que espera al consentimiento | ✅ Implementado |
| SEO: OpenGraph, `robots.txt` y `sitemap.xml` | ✅ Implementado |
| Liquidaciones de procesadoras de pago (Mercado Pago, Payway y Getnet): lectura de PDF y Excel/CSV, clasificación contable, historial y exportación a Excel | ✅ Implementado. Los formatos se basan en documentación pública y falta validarlos con liquidaciones reales |
| Alta de usuarios desde la UI | 🚧 Pendiente (hoy muestra un aviso de "próximamente") |
| Conciliación bancaria | 🚧 Pendiente |
| Formularios de registro y recuperación de contraseña | 🧩 De la plantilla, sin conectar a la API |
| Módulos CRM, Planning y Analytics | 🧩 De la plantilla DevExtreme, con datos demo; pendientes de adaptar |

## Capturas

| Inicio de sesión | Lista de usuarios |
| --- | --- |
| ![Pantalla de inicio de sesión](docs/images/login.png) | ![Lista de usuarios](docs/images/usuarios.png) |
| **Lista de roles** | **API documentada con Swagger** |
| ![Lista de roles](docs/images/roles.png) | ![Swagger de la API](docs/images/swagger.png) |
| **Importar una liquidación: revisión de conceptos** | |
| ![Asistente de liquidaciones, paso de revisión](docs/images/liquidaciones.png) | |

## Stack tecnológico

| Capa | Tecnologías |
| --- | --- |
| Frontend | Angular 17 (NgModules), DevExtreme 24.2, `@angular/localize`, RxJS, TypeScript 5.2 |
| Diseño | Plus Jakarta Sans + Inter autoalojadas (`@fontsource-variable`), View Transitions API, animaciones de Angular |
| Backend | ASP.NET Core 9 Web API, ASP.NET Identity, JWT Bearer, Swagger (Swashbuckle) |
| Liquidaciones | PdfPig (PDF), ClosedXML (Excel) y CsvHelper (CSV) |
| Datos | Entity Framework Core 9, SQL Server |
| Analítica | Google Analytics 4 (solo con consentimiento) |
| Calidad | ESLint, Stylelint, Prettier, xUnit (backend), Playwright (e2e), Impeccable (auditoría de diseño) |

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
│   ├── CuentaClara.Infrastructure/# EF Core, Identity, JWT, repositorios, migraciones, lectores de liquidaciones y Excel
│   └── CuentaClara.Tests/         # Tests xUnit del backend
├── packages/angular/              # Frontend Angular 17 + DevExtreme
│   ├── src/locale/                # Textos extraídos (es) y traducciones (en, pt)
│   ├── tools/                     # postbuild (SEO), plantillas de robots/sitemap, marca y chequeo de traducciones
│   ├── e2e/                       # Tests e2e (Playwright)
│   └── PRODUCT.md                 # Contexto de producto para Impeccable
├── docs/images/                   # Capturas usadas en este README
├── docs/liquidaciones/            # Formatos de liquidación de cada procesadora (formatos.md)
├── docs/impeccable/               # Instalación y auditoría de diseño con Impeccable
├── specs/                         # Especificaciones de cambios (spec-driven development)
├── .claude/                       # Skills (Impeccable) y agentes de Claude Code del proyecto
└── packages/{react,vue,shell,…}   # Restos de la plantilla DevExtreme (no se usan)
```

## Requisitos

- [.NET SDK 9](https://dotnet.microsoft.com/download/dotnet/9.0)
- [Node.js](https://nodejs.org/) 18.13 o superior (LTS recomendada)
- SQL Server 2017 o superior
- Herramienta de EF Core: viene en el manifiesto local `api/CuentaClaraAPI/.config/dotnet-tools.json` (dotnet-ef 9) y se instala con `dotnet tool restore`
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
   dotnet tool restore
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
   npm start            # español
   npm run start:en     # inglés (npm run start:pt para portugués)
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
| `gaMeasurementId` | `packages/angular/src/environments/environment*.ts` | ID de medición de GA4 (`G-XXXXXXXXXX`). Vacío = analítica desactivada aunque el usuario acepte |
| `SITE_URL` | variable de entorno al compilar | URL pública del sitio, sin barra final. El build falla si falta: con ella se completan OpenGraph, `hreflang`, `robots.txt` y `sitemap.xml` |

**Producción:**

- Definir los secretos como variables de entorno: `ConnectionStrings__DefaultConnection` y `JwtSettings__Key`.
- Reemplazar `apiUrl` y completar `gaMeasurementId` en `environment.prod.ts`.
- Compilar con la URL pública: `SITE_URL=https://tu-dominio npm run build` (en PowerShell: `$env:SITE_URL="https://tu-dominio"; npm run build`). Se publica la carpeta `packages/angular/build/` completa: la raíz redirige al idioma y tiene `robots.txt` y `sitemap.xml`.
- Completar los datos marcados en la política de cookies (`[RAZÓN SOCIAL]`, `[CUIT]`, `[EMAIL DE CONTACTO]`, en `src/app/pages/cookie-policy/cookie-policy.component.ts`) y revisarla con un asesor legal antes de publicar.
- Ajustar los orígenes permitidos de la política CORS `AllowAngularApp` en `Program.cs`, que hoy solo admite `localhost:4200`.

## Liquidaciones de procesadoras de pago

El menú **Liquidaciones** lee las liquidaciones de **Mercado Pago**, **Payway** y **Getnet**, clasifica cada gasto e impuesto con su cuenta contable y las exporta a Excel:

- **Importar** (`#/liquidaciones/importar`) es un asistente en 4 pasos:
  1. Elegir la procesadora.
  2. Subir la liquidación en PDF, `.xlsx` o `.csv` (10 MB como máximo).
  3. Revisar los conceptos clasificados y asignarles categoría a los "Sin clasificar".
  4. Guardar y descargar el Excel.
- **Historial** (`#/liquidaciones/historial`) muestra todas las liquidaciones importadas, con quién las subió.
  - Desde ahí se puede ver el detalle, cambiar la categoría de un concepto y descargar el Excel o el archivo original.
  - Solo `Admin` puede borrar.
- **Plan de cuentas** (`#/liquidaciones/plan-cuentas`) asigna el código y el nombre de la cuenta contable de cada categoría. Solo `Admin` lo edita.

Cómo funciona:

- **Categorías:**
  - ventas brutas;
  - devoluciones y contracargos;
  - gastos: arancel/comisión, costo financiero y otros cargos;
  - impuestos: IVA crédito fiscal, percepción y retención de IVA, retención de Ganancias, retención y percepción de Ingresos Brutos, impuesto a los débitos y créditos, y sellos.

  Lo que ninguna regla reconoce queda **Sin clasificar** y resaltado, para corregirlo a mano. Las reglas están en `CuentaClara.Application/Liquidaciones/ReglasClasificacion.cs`.
- **Control de cuadre:**
  - la suma de los conceptos se compara con el neto informado por la procesadora, con una tolerancia de 0,01;
  - si no cuadra, la app avisa pero no bloquea el guardado.
- **Duplicados:** si coincide el archivo, o la procesadora y el número de liquidación, la importación se rechaza y se ofrece abrir la liquidación existente.
- **Excel** (siempre en español):
  - la hoja **Movimientos** tiene un concepto por fila, con su tipo, categoría y cuenta;
  - la hoja **Resumen** tiene los totales por categoría, los subtotales de gastos, impuestos y ajustes, y el control entre bruto, deducciones y neto.
- **Archivo original:** se guarda en la base de datos y solo se descarga con sesión iniciada.
- **Liquidaciones de ejemplo:** en el paso 1 del asistente se descargan un PDF y un Excel ficticios de cada procesadora, que sirven para probar el flujo.

> ⚠️ **Formatos sin validar con archivos reales.** Todavía no hay liquidaciones reales. Los lectores siguen los formatos documentados en [`docs/liquidaciones/formatos.md`](docs/liquidaciones/formatos.md). Solo la planilla de Mercado Pago está respaldada por documentación oficial: el resto está marcado como "Supuesto (sin muestra real)" y hay que ajustarlo con liquidaciones reales anonimizadas antes de usarlo en producción.

## Idiomas

La app está en **español** (idioma fuente), **inglés** y **portugués de Brasil**, con [`@angular/localize`](https://angular.dev/guide/i18n):

- Cada idioma es un build propio: `build/es/`, `build/en/` y `build/pt/`. La raíz `/` redirige al idioma guardado (`localStorage['cc-lang']`), si no al del navegador y si no a español.
- El selector de idioma (header y pantallas de inicio de sesión) recarga la app en la carpeta del otro idioma conservando la ruta y la sesión. Con `ng serve` se sirve un solo idioma por vez: `npm start`, `npm run start:en` o `npm run start:pt`. Para probar el sitio completo: `SITE_URL=http://localhost:8080 npm run build` y `npm run serve:build`.
- Los textos se escriben en español en el código y se marcan con `i18n`, `i18n-<atributo>` o `` $localize`...` ``. Después de agregar o cambiar textos:

  ```bash
  cd packages/angular
  npm run extract-i18n   # actualiza src/locale/messages.json
  # traducir las claves nuevas en src/locale/messages.en.json y messages.pt.json
  npm run i18n:check     # falla si falta o sobra alguna clave
  ```

- El build falla si falta una traducción (`i18nMissingTranslation: "error"`). Los mensajes, fechas y números de DevExtreme también se traducen.

## Analítica y privacidad

- Al entrar se muestra un cartel de cookies con **Aceptar** y **Rechazar** del mismo peso. La elección se guarda 12 meses en `localStorage['cc-consent']` y se cambia desde "Preferencias de cookies" (footer, pantallas de inicio de sesión y política de cookies).
- **Google Analytics 4 no se descarga hasta que el usuario acepta**, y solo si `gaMeasurementId` está configurado. Si después rechaza, se borran las cookies `_ga*` y la página se recarga sin GA.
- No se envían datos personales: sin `user_id`, nombres, emails ni valores de formularios; las rutas van sin `#` ni ids (por ejemplo `/es/auth/change-password/:recoveryCode`), con `allow_google_signals` y `allow_ad_personalization_signals` desactivados.
- Eventos para detectar dónde se traban los usuarios: `page_view`, `login_attempt`, `login_success`, `login_error`, `api_error`, `user_save`, `role_create`, `form_validation_error` y `photo_upload`.
- La política de cookies está en `#/cookies` (pública, en los tres idiomas).

## SEO y Google Search Console

- Cada idioma tiene `title`, `description`, OpenGraph, Twitter card y `hreflang` propios; la imagen para compartir (1200×630) está en `src/assets/og/og-image-<idioma>.png`.
- `npm run brand` genera todo el kit de marca a partir de `tools/brand/logo.mjs` (la única fuente del logo): los 9 SVG de `src/assets/brand/`, `src/favicon.svg`, `favicon.ico` (16, 32 y 48 px), los íconos de iOS y del web manifest, las imágenes OpenGraph, la geometría del componente `cc-logo` y la pantalla de carga de `src/index.html`. La guía de uso del logo está en [`docs/marca/logo.md`](docs/marca/logo.md).
- El build genera `robots.txt` (con `Sitemap: <SITE_URL>/sitemap.xml`) y `sitemap.xml` (con `/es/`, `/en/` y `/pt/` y sus alternates).

Cuando el sitio esté publicado en su dominio:

1. Entrar a [Google Search Console](https://search.google.com/search-console) y agregar la propiedad (tipo *Dominio*, o *Prefijo de URL* con `SITE_URL`).
2. Verificarla por registro DNS TXT (propiedad de dominio) o subiendo el archivo HTML de verificación a la raíz de `build/`.
3. En **Sitemaps**, enviar `<SITE_URL>/sitemap.xml`.

## Tests del backend

El proyecto `CuentaClara.Tests` (xUnit) prueba:
- el clasificador y el generador de ejemplos;
- los 6 lectores, incluido que el PDF, el `.xlsx` y el `.csv` de una misma liquidación den el mismo resultado;
- el exportador de Excel;
- la detección de duplicados.

```bash
cd api/CuentaClaraAPI
dotnet test CuentaClaraAPI.sln
```

## Tests e2e

Tests de Playwright para el cartel de cookies, la analítica y las pantallas de liquidaciones (`packages/angular/e2e`). La API va mockeada y `gtag.js` stubeado: no hace falta backend ni conexión a Google.

```bash
cd packages/angular
npx playwright install chromium   # una sola vez
npm run e2e                       # levanta ng serve en los puertos 4300 y 4301
# Con el Chrome instalado en lugar del Chromium de Playwright:
PW_CHANNEL=chrome npm run e2e
```

## Diseño con Impeccable

La interfaz se audita y se pule con [Impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0):

- Está instalado en el proyecto, en `.claude/skills/impeccable`, junto con sus agentes `.claude/agents/impeccable-*.md`. Se usa desde Claude Code con `/impeccable audit`, `/impeccable critique`, `/impeccable animate`, `/impeccable polish`, etc.
- El contexto de producto (usuarios, voz con voseo y compromiso WCAG 2.1 AA) está en `packages/angular/PRODUCT.md`.
- El registro de la instalación y de la auditoría de toda la app está en [`docs/impeccable/auditoria.md`](docs/impeccable/auditoria.md).
- Los hooks automáticos están desactivados.
- Cada desarrollador puede apagar la telemetría con `npx impeccable telemetry off`.

## Scripts útiles

| Comando | Dónde | Qué hace |
| --- | --- | --- |
| `npm start` | `packages/angular` | Servidor de desarrollo de Angular (español) |
| `npm run start:en` / `npm run start:pt` | `packages/angular` | Servidor de desarrollo en inglés / portugués |
| `npm run build` | `packages/angular` | Build de producción de los tres idiomas (requiere `SITE_URL`) |
| `npm run serve:build` | `packages/angular` | Sirve `build/` en `http://localhost:8080` |
| `npm run extract-i18n` | `packages/angular` | Extrae los textos a `src/locale/messages.json` |
| `npm run i18n:check` | `packages/angular` | Compara las claves de las traducciones con las de español |
| `npm run brand` | `packages/angular` | Genera el kit de marca: logos SVG, favicons, íconos, imágenes OpenGraph y pantalla de carga |
| `npm run brand:conceptos` | `packages/angular` | Regenera la página de conceptos del logo (`docs/marca/conceptos.html`) |
| `npm run e2e` | `packages/angular` | Tests e2e de consentimiento, analítica, liquidaciones y marca (Playwright) |
| `npm test` | `packages/angular` | Tests unitarios (Karma/Jasmine) |
| `npm run lint-angular` | raíz | ESLint sobre el frontend |
| `npm run lint-css` | raíz | Stylelint sobre CSS/SCSS |
| `dotnet build CuentaClaraAPI.sln` | `api/CuentaClaraAPI` | Compila la solución de la API |
| `dotnet test CuentaClaraAPI.sln` | `api/CuentaClaraAPI` | Tests xUnit del backend |
| `dotnet tool restore` | `api/CuentaClaraAPI` | Instala la herramienta local `dotnet-ef` 9 |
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
