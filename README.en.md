<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="packages/angular/src/assets/brand/cuentaclara-horizontal-fondo-oscuro.svg">
  <img src="packages/angular/src/assets/brand/cuentaclara-horizontal-fondo-claro.svg" alt="CuentaClara" width="360">
</picture>

**CuentaClara is a web platform for corporate bank reconciliation: it matches bank statements against accounting records.**

🇪🇸 [Español](README.md) · 🇬🇧 **English**

![.NET 9](https://img.shields.io/badge/.NET-9.0-512BD4?logo=dotnet&logoColor=white)
![Angular 17](https://img.shields.io/badge/Angular-17-DD0031?logo=angular&logoColor=white)
![DevExtreme 24.2](https://img.shields.io/badge/DevExtreme-24.2-FF7200)
![SQL Server](https://img.shields.io/badge/SQL%20Server-2017%2B-CC2927?logo=microsoftsqlserver&logoColor=white)

</div>

---

## Table of contents

- [What is CuentaClara](#what-is-cuentaclara)
- [Project status](#project-status)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Repository structure](#repository-structure)
- [Requirements](#requirements)
- [Installation](#installation)
- [Configuration](#configuration)
- [Payment processor settlements](#payment-processor-settlements)
- [Languages](#languages)
- [Analytics and privacy](#analytics-and-privacy)
- [SEO and Google Search Console](#seo-and-google-search-console)
- [Backend tests](#backend-tests)
- [End-to-end tests](#end-to-end-tests)
- [Design with Impeccable](#design-with-impeccable)
- [Useful scripts](#useful-scripts)
- [Authors](#authors)
- [Credits](#credits)
- [License](#license)

## What is CuentaClara

CuentaClara aims to simplify bank reconciliation: matching the transactions in bank statements against the company's accounting records to quickly spot differences.

The project has two parts:

- **Frontend**: an Angular 17 SPA built with DevExtreme components ([`packages/angular`](packages/angular)).
- **Backend**: an ASP.NET Core 9 REST API organized in layers (Clean Architecture), with ASP.NET Identity, Entity Framework Core and SQL Server ([`api/CuentaClaraAPI`](api/CuentaClaraAPI)).

## Project status

| Module | Status |
| --- | --- |
| Authentication: login/logout with JWT in an `HttpOnly` cookie and role-based authorization | ✅ Implemented |
| User management: list, edit and profile photo | ✅ Implemented |
| Role management: list and create from the UI; edit via API | ✅ Implemented |
| UI: typography, emerald + navy palette, animations (Morph, Stagger, Spring) | ✅ Implemented |
| Languages: Spanish, English and Portuguese (Brazil) | ✅ Implemented |
| Cookie banner and product analytics (GA4) that waits for consent | ✅ Implemented |
| SEO: OpenGraph, `robots.txt` and `sitemap.xml` | ✅ Implemented |
| Payment processor settlements (Mercado Pago, Payway and Getnet): PDF and Excel/CSV reading, accounting classification, history and Excel export | ✅ Implemented. The formats are based on public documentation and still need to be validated with real settlements |
| Creating users from the UI | 🚧 Pending (it currently shows a "coming soon" notice) |
| Bank reconciliation | 🚧 Pending |
| Sign-up and password recovery forms | 🧩 From the template, not wired to the API |
| CRM, Planning and Analytics modules | 🧩 From the DevExtreme template, with demo data; pending adaptation |

## Screenshots

| Sign in | User list |
| --- | --- |
| ![Sign-in screen](docs/images/login.png) | ![User list](docs/images/usuarios.png) |
| **Role list** | **API documented with Swagger** |
| ![Role list](docs/images/roles.png) | ![API Swagger](docs/images/swagger.png) |
| **Importing a settlement: line review** | |
| ![Settlement wizard, review step](docs/images/liquidaciones.png) | |

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | Angular 17 (NgModules), DevExtreme 24.2, `@angular/localize`, RxJS, TypeScript 5.2 |
| Design | Self-hosted Plus Jakarta Sans + Inter (`@fontsource-variable`), View Transitions API, Angular animations |
| Backend | ASP.NET Core 9 Web API, ASP.NET Identity, JWT Bearer, Swagger (Swashbuckle) |
| Settlements | PdfPig (PDF), ClosedXML (Excel) and CsvHelper (CSV) |
| Data | Entity Framework Core 9, SQL Server |
| Analytics | Google Analytics 4 (only with consent) |
| Quality | ESLint, Stylelint, Prettier, xUnit (backend), Playwright (e2e), Impeccable (design audit) |

## Architecture

### Layers and dependencies

```mermaid
flowchart LR
    U([User]) --> FE["Angular 17 + DevExtreme<br/>packages/angular"]
    FE -- "HTTPS + AuthToken cookie" --> API
    subgraph BE ["Backend .NET 9 - api/CuentaClaraAPI"]
        API["CuentaClara.API<br/>Controllers, middleware, Program.cs"]
        INF["CuentaClara.Infrastructure<br/>EF Core, Identity, JWT, repositories"]
        APP["CuentaClara.Application<br/>Services and DTOs"]
        DOM["CuentaClara.Domain<br/>Entities and interfaces"]
        API --> INF
        INF --> APP
        APP --> DOM
        INF --> DOM
    end
    INF --> DB[("SQL Server")]
```

- The arrows inside the backend are project references: **API → Infrastructure → Application → Domain**.
- Services return `(Success, data, ErrorMessage)` tuples, and controllers always respond with the same shape: `{ success, message, errors, data }`.
- A global middleware turns unhandled exceptions into that same shape.

### Authentication flow

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as Angular
    participant API as CuentaClara.API
    participant DB as SQL Server
    U->>FE: Enters username and password
    FE->>API: POST /api/Users/login (withCredentials)
    API->>DB: Validates credentials and loads roles with Identity
    DB-->>API: User and roles
    API-->>FE: 200 + Set-Cookie AuthToken (JWT, HttpOnly, Secure, SameSite=None)
    FE->>FE: Stores currentUser in localStorage
    FE->>API: GET /api/Users (the cookie is sent automatically)
    API->>API: JwtBearer reads the JWT from the cookie and checks roles
    API-->>FE: 200 with success, message and data
    Note over FE,API: On a 401 the interceptor clears currentUser and redirects to /auth/login
```

## Repository structure

```text
CuentaClaraApp/
├── api/CuentaClaraAPI/            # .NET 9 backend (CuentaClaraAPI.sln)
│   ├── CuentaClaraAPI/            # Web project: controllers, middleware, Program.cs
│   ├── CuentaClara.Application/   # Services, DTOs and service interfaces
│   ├── CuentaClara.Domain/        # Entities and repository interfaces
│   ├── CuentaClara.Infrastructure/# EF Core, Identity, JWT, repositories, migrations, settlement readers and Excel
│   └── CuentaClara.Tests/         # Backend xUnit tests
├── packages/angular/              # Angular 17 + DevExtreme frontend
│   ├── src/locale/                # Extracted texts (es) and translations (en, pt)
│   ├── tools/                     # postbuild (SEO), robots/sitemap templates, brand assets and translation check
│   ├── e2e/                       # End-to-end tests (Playwright)
│   └── PRODUCT.md                 # Product context for Impeccable
├── docs/images/                   # Screenshots used in this README
├── docs/liquidaciones/            # Settlement formats of each processor (formatos.md, in Spanish)
├── docs/impeccable/               # Impeccable installation and design audit
├── specs/                         # Change specifications (spec-driven development)
├── .claude/                       # Claude Code skills (Impeccable) and project agents
└── packages/{react,vue,shell,…}   # Leftovers from the DevExtreme template (unused)
```

## Requirements

- [.NET SDK 9](https://dotnet.microsoft.com/download/dotnet/9.0)
- [Node.js](https://nodejs.org/) 18.13 or later (LTS recommended)
- SQL Server 2017 or later
- EF Core tool: it ships in the local manifest `api/CuentaClaraAPI/.config/dotnet-tools.json` (dotnet-ef 9) and is installed with `dotnet tool restore`
- Optional: [mkcert](https://github.com/FiloSottile/mkcert) to serve Angular over HTTPS

## Installation

1. **Clone the repository and install the frontend dependencies**

   ```bash
   git clone https://github.com/Marcelo1985Alba/CuentaClaraApp.git
   cd CuentaClaraApp
   npm install
   ```

2. **Configure the API secrets.** They are not stored in the repo; [user-secrets](https://learn.microsoft.com/aspnet/core/security/app-secrets) are used instead.

   ```bash
   cd api/CuentaClaraAPI
   dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=YOUR_SERVER;Database=CuentaClara;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True;" --project CuentaClaraAPI
   dotnet user-secrets set "JwtSettings:Key" "$(node -e "console.log(require('crypto').randomBytes(64).toString('base64'))")" --project CuentaClaraAPI
   ```

   If either one is missing, the API refuses to start and prints the exact command to run.

3. **Create the database**

   ```bash
   dotnet tool restore
   dotnet ef database update --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI
   ```

4. **Start the API** (at `https://localhost:7062`, with Swagger at `/swagger`)

   ```bash
   dotnet dev-certs https --trust
   dotnet run --project CuentaClaraAPI --launch-profile https
   ```

5. **Start the frontend** (at `http://localhost:4200`)

   ```bash
   cd packages/angular
   npm start            # Spanish
   npm run start:en     # English (npm run start:pt for Portuguese)
   # Optional, over HTTPS with the bundled mkcert certificates:
   npx ng serve --ssl --ssl-cert localhost+2.pem --ssl-key localhost+2-key.pem
   ```

6. **Create the first user** with `POST /api/Users/register` from Swagger.
   - Password: at least 8 characters, with an uppercase letter, a lowercase letter, a digit and a symbol.
   - For the admin endpoints, create the `Admin` role (from *Lista de Roles* or `POST /api/Roles`) and assign it with `PUT /api/Users/{id}`.
   - After assigning the role, sign in again.

## Configuration

| Key | Where | Description |
| --- | --- | --- |
| `ConnectionStrings:DefaultConnection` | user-secrets (secret) | SQL Server connection string |
| `JwtSettings:Key` | user-secrets (secret) | JWT signing key (HMAC-SHA512; 64 random bytes recommended) |
| `JwtSettings:Issuer` / `JwtSettings:Audience` | `appsettings.json` | JWT issuer and audience |
| `JwtSettings:DurationInMinutes` | `appsettings.json` | Session length. Used by both the JWT and the `AuthToken` cookie (default 180) |
| `apiUrl` | `packages/angular/src/environments/environment*.ts` | Base URL of the API used by the frontend |
| `gaMeasurementId` | `packages/angular/src/environments/environment*.ts` | GA4 measurement ID (`G-XXXXXXXXXX`). Empty = analytics disabled even if the user accepts |
| `SITE_URL` | environment variable at build time | Public URL of the site, without a trailing slash. The build fails without it: it fills in OpenGraph, `hreflang`, `robots.txt` and `sitemap.xml` |

**Production:**

- Set the secrets as environment variables: `ConnectionStrings__DefaultConnection` and `JwtSettings__Key`.
- Replace `apiUrl` and fill in `gaMeasurementId` in `environment.prod.ts`.
- Build with the public URL: `SITE_URL=https://your-domain npm run build` (PowerShell: `$env:SITE_URL="https://your-domain"; npm run build`). Publish the whole `packages/angular/build/` folder: its root redirects to a language and holds `robots.txt` and `sitemap.xml`.
- Fill in the marked data in the cookie policy (`[RAZÓN SOCIAL]`, `[CUIT]`, `[EMAIL DE CONTACTO]`, in `src/app/pages/cookie-policy/cookie-policy.component.ts`) and have it reviewed by a legal advisor before publishing.
- Adjust the allowed origins of the `AllowAngularApp` CORS policy in `Program.cs`, which currently only allows `localhost:4200`.

## Payment processor settlements

The **Liquidaciones** menu reads settlements from **Mercado Pago**, **Payway** and **Getnet**, classifies every fee and tax with its ledger account, and exports them to Excel:

- **Import** (`#/liquidaciones/importar`) is a 4-step wizard:
  1. Choose the processor.
  2. Upload the settlement as PDF, `.xlsx` or `.csv` (10 MB max).
  3. Review the classified lines and assign a category to the "Unclassified" ones.
  4. Save it and download the Excel file.
- **History** (`#/liquidaciones/historial`) lists every imported settlement and who uploaded it.
  - From there you can view the detail, change a line's category, and download the Excel or the original file.
  - Only `Admin` can delete.
- **Chart of accounts** (`#/liquidaciones/plan-cuentas`) sets the account code and name of each category. Only `Admin` edits it.

How it works:

- **Categories:**
  - gross sales;
  - refunds and chargebacks;
  - fees: processing fee, financing cost and other charges;
  - taxes: VAT input credit, VAT perception and withholding, income tax withholding, gross income tax (IIBB) withholding and perception, bank debits and credits tax, and stamp tax.

  Lines that no rule recognizes stay **Unclassified** and highlighted, so they can be fixed by hand. The rules live in `CuentaClara.Application/Liquidaciones/ReglasClasificacion.cs`.
- **Balance check:**
  - the sum of the lines is compared with the net amount reported by the processor, with a 0.01 tolerance;
  - if it doesn't balance, the app warns but doesn't block saving.
- **Duplicates:** if the file matches, or the processor and settlement number match, the import is rejected and the app offers to open the existing settlement.
- **Excel** (always in Spanish):
  - the **Movimientos** sheet has one line per row, with its type, category and account;
  - the **Resumen** sheet has totals per category, subtotals for fees, taxes and adjustments, and the gross/deductions/net check.
- **Original file:** stored in the database and downloadable only with an active session.
- **Sample settlements:** step 1 of the wizard downloads a fictitious PDF and Excel file for each processor, to try the flow.

> ⚠️ **Formats not yet validated with real files.** There are no real settlements yet. The readers follow the formats documented in [`docs/liquidaciones/formatos.md`](docs/liquidaciones/formatos.md). Only the Mercado Pago spreadsheet is backed by official documentation: the rest is marked "Supuesto (sin muestra real)" (assumption, no real sample) and must be adjusted with anonymized real settlements before production use.

## Languages

The app is available in **Spanish** (source language), **English** and **Brazilian Portuguese**, using [`@angular/localize`](https://angular.dev/guide/i18n):

- Each language is its own build: `build/es/`, `build/en/` and `build/pt/`. The root `/` redirects to the saved language (`localStorage['cc-lang']`), otherwise to the browser language, otherwise to Spanish.
- The language switcher (header and sign-in screens) reloads the app in the other language's folder, keeping the route and the session. `ng serve` serves one language at a time: `npm start`, `npm run start:en` or `npm run start:pt`. To try the whole site: `SITE_URL=http://localhost:8080 npm run build` and `npm run serve:build`.
- Texts are written in Spanish in the code and marked with `i18n`, `i18n-<attribute>` or `` $localize`...` ``. After adding or changing texts:

  ```bash
  cd packages/angular
  npm run extract-i18n   # updates src/locale/messages.json
  # translate the new keys in src/locale/messages.en.json and messages.pt.json
  npm run i18n:check     # fails if any key is missing or extra
  ```

- The build fails when a translation is missing (`i18nMissingTranslation: "error"`). DevExtreme messages, dates and numbers are localized too.

## Analytics and privacy

- A cookie banner with equally weighted **Accept** and **Reject** buttons is shown on entry. The choice is kept for 12 months in `localStorage['cc-consent']` and can be changed from "Cookie preferences" (footer, sign-in screens and cookie policy).
- **Google Analytics 4 is not downloaded until the user accepts**, and only if `gaMeasurementId` is set. If the user later rejects, the `_ga*` cookies are deleted and the page reloads without GA.
- No personal data is sent: no `user_id`, names, emails or form values; routes are sent without `#` or ids (for example `/en/auth/change-password/:recoveryCode`), with `allow_google_signals` and `allow_ad_personalization_signals` turned off.
- Events to find where users get stuck: `page_view`, `login_attempt`, `login_success`, `login_error`, `api_error`, `user_save`, `role_create`, `form_validation_error` and `photo_upload`.
- The cookie policy lives at `#/cookies` (public, in all three languages).

## SEO and Google Search Console

- Each language has its own `title`, `description`, OpenGraph, Twitter card and `hreflang`; the share image (1200×630) is `src/assets/og/og-image-<language>.png`.
- `npm run brand` generates the whole brand kit from `tools/brand/logo.mjs` (the single source of the logo): the 9 SVGs in `src/assets/brand/`, `src/favicon.svg`, `favicon.ico` (16, 32 and 48 px), the iOS and web manifest icons, the OpenGraph images, the geometry of the `cc-logo` component and the loading screen in `src/index.html`. The logo usage guide (in Spanish) is in [`docs/marca/logo.md`](docs/marca/logo.md).
- The build generates `robots.txt` (with `Sitemap: <SITE_URL>/sitemap.xml`) and `sitemap.xml` (with `/es/`, `/en/` and `/pt/` and their alternates).

Once the site is live on its domain:

1. Open [Google Search Console](https://search.google.com/search-console) and add the property (*Domain* type, or *URL prefix* with `SITE_URL`).
2. Verify it with a DNS TXT record (domain property) or by uploading the HTML verification file to the root of `build/`.
3. Under **Sitemaps**, submit `<SITE_URL>/sitemap.xml`.

## Backend tests

The `CuentaClara.Tests` project (xUnit) covers:
- the classifier and the sample generator;
- the 6 readers, including that the PDF, `.xlsx` and `.csv` of the same settlement give the same result;
- the Excel exporter;
- duplicate detection.

```bash
cd api/CuentaClaraAPI
dotnet test CuentaClaraAPI.sln
```

## End-to-end tests

Playwright tests for the cookie banner, analytics and the settlement screens (`packages/angular/e2e`). The API is mocked and `gtag.js` is stubbed: no backend or connection to Google is needed.

```bash
cd packages/angular
npx playwright install chromium   # once
npm run e2e                       # starts ng serve on ports 4300 and 4301
# With the installed Chrome instead of Playwright's Chromium:
PW_CHANNEL=chrome npm run e2e
```

## Design with Impeccable

The UI is audited and polished with [Impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0):

- It is installed in the project, in `.claude/skills/impeccable`, along with its agents `.claude/agents/impeccable-*.md`. Use it from Claude Code with `/impeccable audit`, `/impeccable critique`, `/impeccable animate`, `/impeccable polish`, etc.
- The product context (users, voice and WCAG 2.1 AA commitment) is in `packages/angular/PRODUCT.md`.
- The installation and full-app audit log is in [`docs/impeccable/auditoria.md`](docs/impeccable/auditoria.md).
- Automatic hooks are turned off.
- Each developer can turn off telemetry with `npx impeccable telemetry off`.

## Useful scripts

| Command | Where | What it does |
| --- | --- | --- |
| `npm start` | `packages/angular` | Angular development server (Spanish) |
| `npm run start:en` / `npm run start:pt` | `packages/angular` | Development server in English / Portuguese |
| `npm run build` | `packages/angular` | Production build of the three languages (requires `SITE_URL`) |
| `npm run serve:build` | `packages/angular` | Serves `build/` at `http://localhost:8080` |
| `npm run extract-i18n` | `packages/angular` | Extracts texts to `src/locale/messages.json` |
| `npm run i18n:check` | `packages/angular` | Compares the translation keys with the Spanish ones |
| `npm run brand` | `packages/angular` | Generates the brand kit: SVG logos, favicons, icons, OpenGraph images and loading screen |
| `npm run brand:conceptos` | `packages/angular` | Regenerates the logo concepts page (`docs/marca/conceptos.html`) |
| `npm run e2e` | `packages/angular` | Consent, analytics, settlement and brand end-to-end tests (Playwright) |
| `npm test` | `packages/angular` | Unit tests (Karma/Jasmine) |
| `npm run lint-angular` | root | ESLint on the frontend |
| `npm run lint-css` | root | Stylelint on CSS/SCSS |
| `dotnet build CuentaClaraAPI.sln` | `api/CuentaClaraAPI` | Builds the API solution |
| `dotnet test CuentaClaraAPI.sln` | `api/CuentaClaraAPI` | Backend xUnit tests |
| `dotnet tool restore` | `api/CuentaClaraAPI` | Installs the local `dotnet-ef` 9 tool |
| `dotnet ef migrations add <Name> --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI` | `api/CuentaClaraAPI` | Creates an EF Core migration |

## Authors

- Marcelo
- Nancy
- Santiago

## Credits

The frontend is based on the [DevExtreme UI Template Gallery](https://github.com/DevExpress/devextreme-ui-template-gallery) by Developer Express Inc., released under the MIT license (see [`LICENSE.md`](LICENSE.md)). The UI uses [DevExtreme](https://js.devexpress.com/) components, which have their own commercial license.

## License

© 2026 CuentaClara Team. All rights reserved.

The [`LICENSE.md`](LICENSE.md) file is the MIT license notice of the third-party template (DevExtreme UI Template Gallery). It is not CuentaClara's license.
