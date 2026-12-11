# SPEC 08 — Despliegue gratis en Azure para pruebas del equipo

> **Estado:** Implementado
> **Depende de:** SPEC 02, SPEC 06, SPEC 07
> **Fecha:** 2026-12-10
> **Objetivo:** Publicar CuentaClara completa (front, API y base SQL Server) en Azure con costo US$0, en una sola URL HTTPS, para que el equipo la pruebe con usuarios creados por un administrador.

## Por qué existe este spec

El usuario pidió subir la app completa, con base de datos, para probarla con sus compañeros:
- tiene que ser gratis;
- si no hay nada gratis, la opción más barata;
- sin preguntas: solo dónde y cómo.

Hoy la app solo corre en la PC de desarrollo, y hay 6 cosas que impiden publicarla tal como está:

- **Dos orígenes.** El front llama a `https://localhost:7062` (`environment.prod.ts`). Si el front y la API viven en dominios distintos, la cookie `AuthToken` (`SameSite=None`) es una cookie de terceros: Safari la bloquea y Firefox la aísla, así que el login no funciona en esos navegadores.
- **La base gratis se pausa.** La base gratis de Azure SQL es serverless: se pausa sin uso, y la primera conexión al despertar falla con un error transitorio. `UseSqlServer` no tiene reintentos.
- **No hay forma de crear el primer administrador.** `POST /api/Users/register` exige `Admin` (SPEC 06), y una base nueva no tiene usuarios.
- **Las fotos de perfil se borrarían en cada publicación.** `UploadController` las guarda en `wwwroot/uploads/users`, dentro de la carpeta del sitio, que el despliegue por zip limpia.
- **.NET 9 ya no tiene soporte.** Terminó el 10 de noviembre de 2026, así que no conviene depender de que App Service lo siga ofreciendo como runtime.
- **La hora del servidor es UTC.** `LiquidacionService` usa `DateTime.Now`, y en Azure eso es UTC (3 horas más que en Argentina).

**Dónde (decidido):**
- **Azure App Service, plan F1 (Free)**, en Windows, para la API y el front juntos;
- **Azure SQL Database con la oferta gratis**: 100.000 vCore-segundos, 32 GB de datos y 32 GB de backup por mes, por base, sin vencimiento; hasta 10 bases por suscripción.

Los dos son gratis mientras se respeten sus límites, y la base es SQL Server real: no hay que cambiar el motor, ni las migraciones, ni la intercalación.

**El más barato si lo gratis no alcanza:** MonsterASP.NET Premium Single, a US$1,95 por mes. Se factura por año: US$23,40 el primer año y después US$2,50 por mes. Ver "Decisiones".

## Alcance

**Incluido:**

- **D1 — Mismo origen: la API sirve el front.**
  - `Program.cs` agrega `UseDefaultFiles()` antes de `UseStaticFiles()`:
    - `/` sirve el `index.html` raíz, que redirige al idioma (SPEC 02);
    - `/es/`, `/en/` y `/pt/` sirven el `index.html` de cada build.
  - La publicación copia `packages/angular/build/` dentro del `wwwroot/` de la salida de `dotnet publish`, nunca en el `wwwroot/` del código fuente.
  - `environment.prod.ts` pasa a `apiUrl: ''`, así que las llamadas quedan relativas (`/api/...`) al mismo origen.
  - No cambian `environment.ts` (desarrollo, `https://localhost:7062`) ni `environment.e2e.ts`.
  - La política CORS `AllowAngularApp` queda como está: en producción no se usa, porque no hay otro origen.
- **D2 — Reintentos ante errores transitorios de SQL.**
  - `UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure())`.
  - Así, la primera consulta después de una pausa espera a que la base despierte en lugar de responder 500.
  - El código no usa transacciones explícitas (`BeginTransaction` ni `TransactionScope`), que son incompatibles con la estrategia de reintentos.
- **D3 — Carpeta de imágenes configurable.**
  - Clave nueva `Uploads:Ruta`. Si está vacía, se usa `wwwroot/uploads`, como hoy.
  - Si tiene valor, se expanden las variables de entorno (`Environment.ExpandEnvironmentVariables`). En Azure vale `%HOME%\data\uploads`, una carpeta persistente fuera del sitio.
  - El resolutor es `CuentaClaraAPI/Extensions/RutaUploads.cs`. Lo usan `UploadController` (guarda en `<ruta>/users`) y `Program.cs` (un `UseStaticFiles` con `PhysicalFileProvider` y `RequestPath = "/uploads"`).
  - Las URL no cambian: siguen siendo `/uploads/users/{archivo}`, así que las `ImageUrl` guardadas siguen funcionando.
- **D4 — Primer administrador al arrancar (`SembradorAdmin`).**
  - Es `CuentaClara.Infrastructure/Security/SembradorAdmin.cs` y corre en `Program.cs` después de `SembradorRoles`, en su propio `try`: si falla, registra el error y la API arranca igual.
  - Lee `AdminInicial:Usuario`, `AdminInicial:Email` y `AdminInicial:Clave`.
  - No hace nada si:
    - falta cualquiera de las 3 claves;
    - algún usuario ya tiene el rol `Admin`;
    - ya existe un usuario con ese nombre o ese email. En ese caso tampoco le asigna roles.
  - Si no, crea el usuario (`FirstName` "Administrador", `LastName` "CuentaClara", `ImageUrl` vacío) con esa clave y le asigna `Admin`.
  - Si Identity rechaza la clave, registra los errores en español (`DescriptorErroresIdentity`) y la API arranca igual.
  - Nunca escribe la clave en el log.
- **D5 — Script de publicación `tools/despliegue/publicar-azure.ps1`** (PowerShell 5.1, en una carpeta nueva `tools/` en la raíz del repo).
  - Parámetros:
    - `-SitioUrl` (obligatorio, por ejemplo `https://cuentaclara-xyz.azurewebsites.net`);
    - `-Grupo` y `-App` (obligatorios salvo con `-SoloArmar`);
    - `-SoloArmar` (arma el zip y no publica).
  - Pasos:
    1. Si existe `D:\Temp`, apunta `TEMP` y `TMP` ahí (C: se llena).
    2. Corre `npm run build` en `packages/angular` con `SITE_URL` = `-SitioUrl`.
    3. Corre `dotnet publish` de `CuentaClaraAPI` con `-c Release -r win-x86 --self-contained true` a `$env:TEMP\cuentaclara-publicar\app`, después de vaciar esa carpeta.
    4. Copia `packages/angular/build/*` a `app\wwwroot\`.
    5. Arma `$env:TEMP\cuentaclara-publicar\cuentaclara.zip` con `[System.IO.Compression.ZipFile]::CreateFromDirectory` (rutas con `/`, no `Compress-Archive`).
    6. Salvo con `-SoloArmar`, corre `az webapp deploy --resource-group <Grupo> --name <App> --src-path <zip> --type zip`.
  - Si `npm`, `dotnet` o `az` faltan o fallan, corta con un mensaje en español y un código de salida distinto de 0.
  - Al terminar, muestra la ruta del zip y la URL del sitio.
- **D6 — Guía `docs/despliegue/azure.md`** (en español, paso a paso en el portal de Azure):
  1. **Cuenta.** [Cuenta gratis de Azure](https://azure.microsoft.com/free): la tarjeta solo verifica la identidad y no se cobra mientras se respeten los límites. Sin tarjeta, Azure for Students (con email institucional) o el plan B.
  2. **Grupo de recursos** `cuentaclara-pruebas`, en la región Brazil South (la más cercana a Argentina).
  3. **Azure SQL Database:**
     - con "Aplicar oferta gratis";
     - servidor `cuentaclara-sql-<sufijo>` con autenticación SQL;
     - base `CuentaClara`;
     - "Comportamiento al alcanzar el límite gratis" = **pausar la base hasta el mes siguiente** (nunca "continuar con cargo");
     - intercalación `Modern_Spanish_CI_AS` en "Configuración adicional";
     - redes: "Permitir que los servicios de Azure accedan al servidor" = Sí, más la IP pública de la PC (para las migraciones).
  4. **Alerta** "Free amount remaining" (cantidad gratis restante) en 10.000 vCore-segundos, que es el 10 % del mes.
  5. **App Service:**
     - Web App `cuentaclara-<sufijo>`: publicar "Código", Windows, Brazil South;
     - plan nuevo F1 (Free);
     - "Solo HTTPS" = Sí;
     - en el runtime se elige cualquier .NET: la app es autocontenida y trae su propio runtime.
  6. **Variables de entorno de la Web App:**

     | Nombre | Valor |
     | --- | --- |
     | `ConnectionStrings__DefaultConnection` | Cadena ADO.NET de la base, con la clave |
     | `JwtSettings__Key` | 64 bytes aleatorios en base64, distintos de los de desarrollo |
     | `Uploads__Ruta` | `%HOME%\data\uploads` |
     | `WEBSITE_TIME_ZONE` | `Argentina Standard Time` |
     | `AdminInicial__Usuario`, `AdminInicial__Email`, `AdminInicial__Clave` | El primer administrador. `AdminInicial__Clave` se borra después del primer ingreso |

  7. **Migraciones desde la PC:** `dotnet tool restore` y después `dotnet ef database update --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI --connection "<cadena de Azure>"`.
  8. **Azure CLI:** `winget install -e --id Microsoft.AzureCLI` y `az login`.
  9. **Publicar:** `tools/despliegue/publicar-azure.ps1 -SitioUrl ... -Grupo cuentaclara-pruebas -App cuentaclara-<sufijo>`.
  10. **Primer ingreso:** entrar con el administrador inicial, borrar `AdminInicial__Clave` y crear un usuario para cada compañero en Administración › Usuarios (rol `Cliente` o `Admin`).
  11. **Límites y qué ver si algo falla:**
      - F1 da 60 minutos de CPU por día. Si se agotan, la app responde 403 hasta las 00:00 UTC (21:00 en Argentina).
      - El primer acceso después de un rato sin uso tarda: arranque en frío de la app y base pausada.
      - Si se agota la cuota gratis de la base, se pausa hasta el mes siguiente.
      - Para diagnosticar: "Secuencia de registro" y la consola Kudu.
  12. **Plan B sin tarjeta:** MonsterASP.NET Free. Y el plan pago más barato (Premium Single), con sus límites y el mismo zip.
- **D7 — `CLAUDE.md`:** sección "Despliegue (SPEC 08)" con dónde vive la app, las variables, el script, la guía y las claves `Uploads:Ruta` y `AdminInicial:*`.

**Fuera de alcance (para specs futuros):**

- Migrar a .NET 10 (LTS).
- Dominio propio y certificado propio.
- CI/CD con GitHub Actions y publicación automática en cada push.
- Crear la infraestructura por script (Azure CLI o Bicep).
- Copiar los datos de la base local (liquidaciones y usuarios `qa.*`).
- Ambientes separados (pruebas y producción).
- Correo electrónico: recuperar contraseña e invitaciones por email.
- Monitoreo con Application Insights y alertas de errores.
- `noindex` o `robots.txt` cerrado para el ambiente de pruebas.
- Publicar en MonsterASP.NET (solo queda documentado como plan B).
- Docker y App Service en Linux.

## Modelo de datos

Este spec no agrega entidades, tablas ni migraciones. La base de Azure se crea con las migraciones existentes, incluido el plan de cuentas que siembran con `HasData`.

Solo agrega 2 secciones de configuración, que quedan vacías en `appsettings.json`:

```json
{
  "Uploads": { "Ruta": "" },
  "AdminInicial": { "Usuario": "", "Email": "", "Clave": "" }
}
```

- `Uploads:Ruta`: vacío → `wwwroot/uploads`. Con valor, se expanden las variables de entorno (`%HOME%\data\uploads`).
- `AdminInicial:*`: solo se configuran en Azure. Nunca van al repo ni a `appsettings.json` con valores.

Recursos de Azure (los nombres con `<sufijo>` los elige el usuario, porque tienen que ser únicos):

| Recurso | Nombre | Plan |
| --- | --- | --- |
| Grupo de recursos | `cuentaclara-pruebas` | — |
| Servidor lógico de SQL | `cuentaclara-sql-<sufijo>` | — |
| Base de datos | `CuentaClara` | Serverless, oferta gratis, pausa al agotar el límite |
| Plan de App Service | `cuentaclara-plan` | F1 (Free), Windows |
| Web App | `cuentaclara-<sufijo>` | URL `https://cuentaclara-<sufijo>.azurewebsites.net` |

## Plan de implementación

**A. Código (cada paso deja la app funcionando en local)**

1. **Reintentos (D2):**
   - `EnableRetryOnFailure` en `UseSqlServer`.
   - `dotnet build` y `dotnet test`.
   - Ojo: `Program.cs` está en Windows-1252 con CRLF y hay que conservar esa codificación.
2. **Carpeta de imágenes (D3):**
   - `RutaUploads` con su test xUnit: vacío → `wwwroot/uploads`, y `%VAR%` expandida.
   - `UploadController` usa la ruta resuelta.
   - `UseStaticFiles` con `RequestPath = "/uploads"`.
   - `Uploads:Ruta` vacío en `appsettings.json`.
   - Prueba manual: subir una foto sin configurar nada (queda en `wwwroot/uploads/users`) y con `Uploads__Ruta` apuntando a `D:\Temp\cc-uploads` (queda ahí y se ve en el avatar).
3. **Primer administrador (D4):**
   - `SembradorAdmin` y su llamada en `Program.cs`.
   - `AdminInicial` vacío en `appsettings.json`.
   - Tests xUnit con Identity en memoria, como `Administracion/`: crea el admin, no hace nada sin configuración, no hace nada si ya hay un admin, no toca un usuario existente con ese nombre y no corta el arranque con una clave inválida.
4. **Front servido por la API (D1):**
   - `UseDefaultFiles()` antes de `UseStaticFiles()`.
   - `environment.prod.ts` con `apiUrl: ''`, con un comentario que explica el mismo origen.
   - `npm run build` con `SITE_URL` de ejemplo.
   - `npm run e2e` sigue pasando (usa `environment.e2e.ts`).
5. **Script (D5):**
   - `tools/despliegue/publicar-azure.ps1`.
   - Prueba local con `-SoloArmar`:
     - descomprimir el zip en `D:\Temp\cuentaclara-prueba`;
     - correr `CuentaClara.API.exe --urls https://localhost:7443` con `ConnectionStrings__DefaultConnection` y `JwtSettings__Key` de desarrollo, en `Production`;
     - recorrer `/`, el login con `qa.admin`, Importar y la descarga del Excel.
   - Cortar el proceso y borrar `D:\Temp\cuentaclara-prueba` al terminar.

**B. Documentación**

6. **Guía y `CLAUDE.md` (D6, D7):** `docs/despliegue/azure.md` con los 12 puntos de D6, y la sección "Despliegue (SPEC 08)" en `CLAUDE.md`.

**C. Despliegue real (necesita la cuenta de Azure del usuario)**

7. **Recursos:** el usuario crea la cuenta y los recursos siguiendo la guía (puntos 1 a 6). Es el único paso que no puede hacer Claude, porque necesita la cuenta, la tarjeta o el email institucional, y las claves.
8. **Migraciones y publicación:**
   - Con la cadena de Azure en una variable de entorno de la sesión (nunca en un archivo del repo), correr las migraciones.
   - Después de `az login` (el usuario lo corre con `! az login`), correr el script.
   - Recorrer los criterios de "Azure".

## Criterios de aceptación

Local
- [ ] `dotnet build CuentaClaraAPI.sln` y `dotnet test CuentaClaraAPI.sln` pasan, incluidos los tests nuevos de `RutaUploads` y `SembradorAdmin`.
- [ ] `git diff` de `Program.cs` muestra solo las líneas nuevas, y el archivo sigue en Windows-1252 con CRLF.
- [ ] `npm run e2e` pasa sin cambios en los tests.
- [ ] `npm start` con la API local (`https://localhost:7062`) funciona como antes: login, Importar e Historial.
- [ ] Sin `Uploads:Ruta`, una foto subida queda en `wwwroot/uploads/users` y se ve en el avatar.
- [ ] Con `AdminInicial` vacío, al arrancar no se crea ningún usuario.
- [ ] `publicar-azure.ps1 -SitioUrl https://ejemplo.azurewebsites.net -SoloArmar` termina con código 0 y genera `cuentaclara.zip`.
- [ ] Ese zip contiene, con rutas que usan `/`:
  - `CuentaClara.API.exe` y `web.config`;
  - `wwwroot/index.html`;
  - `wwwroot/es/index.html`, `wwwroot/en/index.html` y `wwwroot/pt/index.html`.
- [ ] Con el zip descomprimido y corriendo en `https://localhost:7443`:
  - `/` redirige a `/es/`;
  - el login con `qa.admin` funciona;
  - en la pestaña de red todas las llamadas van a `https://localhost:7443/api/...` y ninguna a `localhost:7062`.
- [ ] `/es/manifest.webmanifest` responde 200 en esa misma prueba.
- [ ] Ningún archivo del repo contiene la cadena de conexión de Azure, la clave JWT de Azure ni la clave del administrador inicial (`git grep` sobre los valores usados).

Azure
- [ ] El plan de App Service es F1 (Free).
- [ ] La base muestra la oferta gratis aplicada, con "pausar la base hasta el mes siguiente" al agotar el límite.
- [ ] La alerta "Free amount remaining" está creada.
- [ ] `SELECT DATABASEPROPERTYEX(DB_NAME(), 'Collation')` en la base de Azure devuelve `Modern_Spanish_CI_AS`.
- [ ] `__EFMigrationsHistory` tiene las mismas migraciones que `dotnet ef migrations list`.
- [ ] `https://cuentaclara-<sufijo>.azurewebsites.net/` redirige a `/es/` y muestra el login.
- [ ] `http://` redirige a `https://`.
- [ ] El administrador inicial entra.
- [ ] Después de borrar `AdminInicial__Clave` y reiniciar la Web App, el administrador sigue entrando, y en Usuarios hay un solo usuario con ese nombre.
- [ ] El administrador crea un usuario `Cliente`, y ese usuario entra desde Firefox o Safari: la cookie funciona en un navegador que bloquea las cookies de terceros.
- [ ] Con el usuario `Cliente`, Importar procesa un PDF de ejemplo de Mercado Pago (desde "Descargar ejemplos"). Al guardarlo aparece en Historial, y su Excel se descarga y abre.
- [ ] Una foto de perfil subida en Azure se sigue viendo después de volver a correr el script de publicación.
- [ ] Una liquidación guardada sin fecha en el archivo toma la fecha de Argentina, no la de UTC (`WEBSITE_TIME_ZONE`).
- [ ] Después de más de 1 hora sin uso (base pausada), el primer login responde 200, aunque tarde.
- [ ] A las 24 horas del despliegue, Cost Management muestra US$0,00 para el grupo `cuentaclara-pruebas`.

Documentación
- [ ] `docs/despliegue/azure.md` existe con los 12 puntos de D6, incluidos los límites y el plan B.
- [ ] `CLAUDE.md` tiene la sección "Despliegue (SPEC 08)".

## Decisiones

- **Sí:** definición rápida, sin aclaración detallada. El usuario pidió explícitamente que no se le hicieran preguntas. Las decisiones de abajo las tomó Claude con el código y los límites vigentes a la fecha.
- **Sí:** Azure App Service F1 más Azure SQL Database con la oferta gratis. Cuestan US$0 dentro de sus límites, y la base es SQL Server real: no cambian el motor, las migraciones ni la intercalación `Modern_Spanish_CI_AS` (SPEC 07).
- **No:** las capas gratis de otros PaaS (Render, Railway y similares). Ofrecen PostgreSQL o MySQL, no SQL Server: habría que cambiar el proveedor de EF, regenerar las migraciones y revisar la búsqueda con `LIKE` y las tildes.
- **No:** una VM gratis (Oracle Cloud Always Free) con SQL Server en Docker. SQL Server para Linux no corre en ARM, y las VM x86 gratis tienen 1 GB de RAM (SQL Server pide 2 GB). Además habría que administrar el servidor.
- **No (plan B documentado):** MonsterASP.NET Free. Es gratis, sin tarjeta y con MSSQL de 1 GB, pero:
  - tiene 256 MB de RAM, justos para PdfPig, ClosedXML y EF juntos;
  - el HTTPS se pide con un ticket, y la cookie `Secure` lo necesita;
  - el datacenter está en Alemania.

  Queda en la guía para quien no pueda dar una tarjeta.
- **Sí (lo más barato pago):** MonsterASP.NET Premium Single, a US$1,95 por mes, si los límites de F1 no alcanzan. Se factura por año: US$23,40 el primer año y después US$2,50 por mes. Incluye 512 MB de RAM, 2 bases de 2 GB y HTTPS automático. Fue la opción paga más barata con SQL Server que se encontró.
- **Sí:** Windows, no Linux. Es el mismo sistema que el de desarrollo:
  - fuentes del sistema para `AdjustToContents` de ClosedXML;
  - culturas;
  - el `web.config` de IIS lo genera `dotnet publish`.
- **Sí:** publicación autocontenida `win-x86`. .NET 9 no tiene soporte desde el 10/11/2026, así que la app no depende del runtime que ofrezca App Service. F1 en Windows corre solo en 32 bits, y con `inprocess` el ejecutable tiene que coincidir.
- **No:** migrar a .NET 10 en este spec. Es un cambio de paquetes y de pruebas que no hace falta para que el equipo pruebe. Va en su propio spec.
- **Sí:** el front lo sirve la API, en el mismo origen. Con dos dominios, la cookie `SameSite=None` es de terceros y Safari y Firefox la bloquean o la aíslan. Además queda una sola URL, un solo recurso F1 y nada de CORS en producción.
- **No:** Azure Static Web Apps para el front con la API aparte, por la misma razón de la cookie.
- **Sí:** `apiUrl: ''` en `environment.prod.ts`. El build de producción solo se usa para publicar. `serve:build` (puerto 8080) nunca pudo llamar a la API, porque CORS solo acepta el puerto 4200.
- **Sí:** `EnableRetryOnFailure`. La base gratis es serverless y se pausa, y no hay transacciones explícitas que choquen con los reintentos.
- **Sí:** el primer administrador se siembra al arrancar desde `AdminInicial:*`. Sigue el patrón de `SembradorRoles`, y en una base nueva es la única forma de entrar, porque `register` exige `Admin`.
- **No:** copiar la base local, porque trae los usuarios `qa.*` y datos de desarrollo.
- **No:** insertar el usuario por SQL, porque el hash de Identity no se arma a mano.
- **No:** un comando en `CuentaClara.Volumen`, que está atado a bases `_Volumen`.
- **Sí:** `SembradorAdmin` no toca a un usuario existente. Así, configurar `AdminInicial` no puede subirle el rol a nadie.
- **Sí:** las imágenes van fuera del sitio (`%HOME%\data\uploads`). El despliegue por zip limpia la carpeta del sitio. `%HOME%` es persistente en App Service.
- **Sí:** las migraciones se corren desde la PC con `dotnet ef database update --connection`.
- **No:** `Database.Migrate()` al arrancar. Una migración fallida dejaría la app caída, y en F1 cada arranque gasta minutos de CPU.
- **Sí:** los recursos se crean a mano en el portal, con la guía, una sola vez; las publicaciones se hacen con el script. Es lo más simple de seguir sin experiencia en Azure.
- **No:** infraestructura por script ni GitHub Actions. Van en otro spec si las pruebas pasan a ser algo permanente.
- **Sí:** región Brazil South, la más cercana a Argentina. La Web App y la base van en la misma región.
- **Sí:** `WEBSITE_TIME_ZONE=Argentina Standard Time`. App Service en Windows lo admite, y evita tocar `DateTime.Now` en el código.

### Ajustes al implementar (2026-12-11)

El usuario pidió publicar con su cuenta, todo gratis. Al hacerlo cambiaron estas decisiones:

- **Sí: región West US 3, no Brazil South.** La suscripción (pago por uso) tiene cuota 0 de F1 en Brazil South, East US, East US 2, Central US y South Central US. West US 2 tiene cuota, pero no acepta servidores SQL nuevos.
- **No:** la app en West US 2 con la base en otra región, porque la transferencia entre regiones se cobra.
- **Sí: servidor nuevo `cuentaclara-westus3`.** El servidor `cuentaclara` que el usuario ya tenía en Brazil South queda sin uso y sin cambios: solo tiene `master`, y no cuesta nada.
- **Sí: la app entra a la base con su identidad administrada**, y el servidor es solo Entra (`--enable-ad-only-auth`). No hay usuarios SQL ni contraseñas de base en ningún lado. El usuario de la app tiene solo `db_datareader` y `db_datawriter`. Las migraciones las corre el administrador de Entra desde la PC (`Active Directory Default`), con una regla de firewall temporal para su IP que se borra al terminar.
- **Sí: el acceso público del servidor SQL con la regla "Permitir servicios de Azure".** F1 no puede usar redes privadas. Lo aprobó el usuario en forma explícita.
- **No: la alerta "Free amount remaining".** Las reglas de alerta de Azure Monitor cuestan unos centavos por mes, y el pedido es "todo gratis". El saldo se mira en la base.
- **Sí: Azure CLI portable** (ZIP) en `D:\Tools\azure-cli`, sin permisos de administrador. El login es con `--tenant` y `--use-device-code`, porque el directorio exige MFA.
- **Sí: el script corre `npm.cmd` y los comandos externos con `ErrorActionPreference = 'Continue'`.** En PowerShell 5.1, lo que `ng build` escribe en stderr cortaba el script.
- **Sí: el administrador inicial es `admin` (`admin@cuentaclara.local`).** `AdminInicial__Clave` se borró después del primer ingreso.

## Verificación (2026-12-11)

Se implementó a pedido directo del usuario ("pasá todo a Azure con mi cuenta"), sin pasar por el estado Aprobado. No se corrió el agente `verificador-spec`.

**Verificado:**
- `dotnet test` pasa: 478 tests, incluidos `SembradorAdmin` y `RutaUploads`.
- `Program.cs` sigue en Windows-1252 con CRLF.
- El zip de `-SoloArmar`:
  - usa rutas con `/`;
  - tiene el `.exe`, `web.config` y los 4 `index.html`;
  - no incluye `wwwroot/uploads`.
- Con el zip corriendo en local en Production:
  - `/` redirige al idioma y los 3 idiomas responden;
  - el `.webmanifest` responde 200;
  - no hay referencias a `localhost:7062`;
  - el login funciona;
  - las fotos se guardan en `Uploads:Ruta`;
  - Swagger responde 404.
- En Azure:
  - el plan es F1 y la base tiene la oferta gratis con `AutoPause` y `Modern_Spanish_CI_AS`;
  - están aplicadas las 6 migraciones;
  - `http` redirige a `https`;
  - el administrador inicial entra, y sigue entrando después de borrar `AdminInicial__Clave` (un solo usuario);
  - Importar lee y guarda el PDF de ejemplo de Mercado Pago, aparece en Historial, y el Excel y el original se descargan;
  - se puede borrar la liquidación;
  - la foto se guarda en `%HOME%\data\uploads`;
  - en Chrome, el login llega a Importar con el menú de Admin, todas las llamadas van al mismo origen y no hay errores.
- Ningún archivo del repo contiene la clave del administrador.

**Pendiente de verificar:**
- `npm run e2e`.
- El ingreso de un usuario `Cliente` desde Firefox o Safari.
- Que la foto siga después de volver a publicar.
- La fecha en hora de Argentina de una liquidación sin fecha.
- El primer login con la base pausada (más de 1 hora sin uso).
- US$0,00 en Cost Management a las 24 horas.
- El criterio de la alerta "Free amount remaining" queda descartado: cuesta dinero (ver "Ajustes al implementar").

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Se agotan los 60 minutos de CPU por día de F1 y la app responde 403 | Es un uso de prueba con pocas personas. La guía explica el 403 y el reinicio a las 00:00 UTC (21:00 en Argentina). Si no alcanza, se pasa al plan pago más barato de "Decisiones". |
| La cuota de F1 se comparte entre las apps gratis de la misma región | Una sola Web App gratis en Brazil South. |
| La base pausada hace que el primer acceso tarde o falle | `EnableRetryOnFailure`, más un criterio que lo prueba después de 1 hora sin uso. La guía lo avisa. |
| Se elige por error "continuar con cargo" al agotar el límite de la base | La guía lo marca en negrita, y un criterio verifica que esté en "pausar". |
| La base se crea con la intercalación por defecto (`SQL_Latin1_General_CP1_CI_AS`) y la búsqueda deja de comportarse como en desarrollo | Se elige `Modern_Spanish_CI_AS` al crearla, y un criterio la consulta. Si quedó mal, se borra y se crea de nuevo antes de cargar datos. |
| .NET 9 sin parches de seguridad expuesto en internet | Es un ambiente de prueba, con login obligatorio y datos de ejemplo. La migración a .NET 10 queda como spec propio. |
| La oferta gratis de Azure SQL no está disponible en Brazil South | Crear la base y la Web App en East US 2. La latencia sube, pero sigue siendo usable. |
| El zip de PowerShell 5.1 (`Compress-Archive`) usa `\` en las rutas y Kudu lo descomprime mal | Se usa `ZipFile.CreateFromDirectory`, y un criterio revisa las rutas del zip. |
| `UseStaticFiles` no conoce la extensión `.webmanifest` y responde 404 | Un criterio lo verifica. Si falla, se agrega el tipo `application/manifest+json` con `FileExtensionContentTypeProvider`. |
| La cadena de conexión o las claves terminan en el repo o en el log | Viven solo en las variables de la Web App y en la sesión de la PC. `SembradorAdmin` no registra la clave, y un criterio hace `git grep` de los valores. |
| `AdminInicial__Clave` queda configurada en Azure | La guía pide borrarla después del primer ingreso, y un criterio lo verifica. |
| El usuario no puede dar una tarjeta para la cuenta de Azure | Azure for Students o el plan B (MonsterASP.NET Free), documentados en la guía. |
| La URL pública queda indexada por buscadores | No hay datos públicos: todo exige login. El `noindex` queda fuera de alcance. |
| `dotnet publish` modifica los `obj/` versionados de Infrastructure | No incluirlos en el stage. |

## Lo que **no** está en este spec

- Migrar a .NET 10.
- Dominio y certificado propios.
- CI/CD con GitHub Actions.
- Infraestructura por script (Azure CLI o Bicep).
- Copiar los datos de la base local.
- Ambientes separados de pruebas y producción.
- Correo electrónico: recuperación de contraseña e invitaciones.
- Application Insights y alertas de errores.
- `noindex` para el ambiente de pruebas.
- Publicar en MonsterASP.NET.
- Docker y Linux.

Cada uno de esos puntos, si se hace, va en su propio spec.
