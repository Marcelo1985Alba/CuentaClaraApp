# Despliegue gratis en Azure (SPEC 08)

CuentaClara está publicada completa (front, API y base) en **https://cuentaclara.azurewebsites.net**, sin costo mientras se respeten los límites gratis:

- **Azure App Service, plan F1 (Free), Windows.** La API sirve también el front, desde su `wwwroot`, en el mismo origen.
- **Azure SQL Database con la oferta gratis.** Por mes y por base: 100.000 vCore-segundos, 32 GB de datos y 32 GB de backup, sin vencimiento. Hasta 10 bases por suscripción.

> **Ojo con "Pago por uso".** La suscripción es de pago por uso: Azure cobra todo lo que salga de lo gratis. Solo se usan el plan **F1** y la base con la **oferta gratis**, configurada para **pausarse** al agotar el límite. Nunca elijas "continuar con cargo", otro plan de App Service, Defender para SQL ni reglas de alerta (cuestan unos centavos por mes cada una).

## Recursos (grupo `cuentaclara`)

| Recurso | Nombre | Región | Plan |
| --- | --- | --- | --- |
| Plan de App Service | `cuentaclara-plan` | West US 3 | F1 (Free), Windows, 32 bits |
| Web App | `cuentaclara` | West US 3 | `https://cuentaclara.azurewebsites.net`, solo HTTPS, identidad administrada del sistema |
| Servidor lógico de SQL | `cuentaclara-westus3` | West US 3 | Solo autenticación Microsoft Entra (sin usuarios SQL con contraseña) |
| Base de datos | `CuentaClara` | West US 3 | Serverless `GP_S_Gen5_2`, oferta gratis, pausa al agotar el límite, `Modern_Spanish_CI_AS`, backup local |
| Servidor lógico de SQL (sin uso) | `cuentaclara` | Brazil South | Lo creó el usuario antes del SPEC 08. Solo tiene `master`, y no cuesta nada |

**Por qué West US 3 y no Brazil South.** La suscripción tiene cuota 0 de F1 en Brazil South, East US, East US 2, Central US y South Central US. West US 2 tiene cuota, pero no acepta servidores SQL nuevos. West US 3 es la región que tiene las dos cosas.

La Web App y la base van en la misma región, porque la transferencia de datos entre regiones se cobra.

## 1. Azure CLI y login

- Azure CLI portable (sin permisos de administrador): el ZIP `https://aka.ms/installazurecliwindowszipx64`, descomprimido en `D:\Tools\azure-cli`. Se usa con `D:\Tools\azure-cli\bin\az.cmd`.
- El directorio pide verificación en dos pasos, así que el login es con el directorio explícito y un código de dispositivo:

  ```powershell
  D:\Tools\azure-cli\bin\az.cmd login --tenant <id del directorio> --use-device-code
  ```

  Se abre `https://login.microsoft.com/device`, se ingresa el código y se aprueba el segundo factor.
- La versión 2.94 de Azure CLI crea los planes en **Linux** por defecto: para Windows hay que pasar `--is-linux false`.

## 2. Base de datos (cómo se creó)

```powershell
az sql server create -g cuentaclara -n cuentaclara-westus3 -l westus3 --enable-ad-only-auth `
  --external-admin-principal-type User --external-admin-name <upn> --external-admin-sid <object id> `
  --enable-public-network false --minimal-tls-version 1.2
az sql db create -g cuentaclara -s cuentaclara-westus3 -n CuentaClara `
  --use-free-limit true --free-limit-exhaustion-behavior AutoPause `
  --edition GeneralPurpose --family Gen5 --capacity 2 --compute-model Serverless `
  --collation Modern_Spanish_CI_AS --backup-storage-redundancy Local
```

La intercalación `Modern_Spanish_CI_AS` es obligatoria: la búsqueda de la app depende de ella (SPEC 07), y no se puede cambiar después.

**Redes.** F1 no puede usar redes privadas, así que el servidor tiene acceso público con una sola regla: `PermitirServiciosAzure` (`0.0.0.0`). Para correr migraciones desde la PC, se agrega una regla temporal con la IP de la PC y se borra al terminar (ver el punto 4).

**Usuario de la app.** La Web App entra con su identidad administrada. En la base existe el usuario externo `cuentaclara` (el nombre de la Web App), con `db_datareader` y `db_datawriter`. No puede cambiar el esquema: las migraciones las corre un administrador de Entra desde la PC. Se creó con:

```sql
CREATE USER [cuentaclara] WITH SID = <appId de la identidad, como binario>, TYPE = E;
ALTER ROLE db_datareader ADD MEMBER [cuentaclara];
ALTER ROLE db_datawriter ADD MEMBER [cuentaclara];
```

Si alguna vez se recrea la Web App, cambia su identidad: hay que borrar ese usuario y crearlo de nuevo con el `appId` nuevo.

## 3. App Service (cómo se creó)

```powershell
az appservice plan create -g cuentaclara -n cuentaclara-plan --sku F1 -l westus3 --is-linux false
az webapp create -g cuentaclara -p cuentaclara-plan -n cuentaclara --runtime "dotnet:10" --https-only true
az webapp identity assign -g cuentaclara -n cuentaclara
```

App Service ya no ofrece .NET 9 (solo 10 y 11). La app se publica autocontenida (`win-x86`) y trae su propio runtime, así que la pila elegida no importa.

Variables de entorno de la Web App (Configuración › Variables de entorno). Se cargan con `az webapp config appsettings set --settings @archivo.json`, que se borra después. Por línea de comandos, `cmd` expandiría `%HOME%` en la PC y las claves quedarían a la vista.

| Nombre | Valor |
| --- | --- |
| `ConnectionStrings__DefaultConnection` | `Server=tcp:cuentaclara-westus3.database.windows.net,1433;Database=CuentaClara;Authentication=Active Directory Managed Identity;Encrypt=True;TrustServerCertificate=False;Connection Timeout=60;` (sin contraseña) |
| `JwtSettings__Key` | 64 bytes aleatorios en base64, distintos de los de desarrollo |
| `Uploads__Ruta` | `%HOME%\data\uploads` (persistente y fuera del sitio, que el despliegue limpia) |
| `WEBSITE_TIME_ZONE` | `Argentina Standard Time` (`DateTime.Now` en hora de Argentina) |
| `AdminInicial__Usuario`, `AdminInicial__Email` | `admin`, `admin@cuentaclara.local` |
| `AdminInicial__Clave` | Solo para el primer arranque. **Ya se borró**: el administrador existe |

Nada de esto va al repo.

## 4. Migraciones (desde la PC)

Las migraciones se corren con la sesión de Entra de `az` (`Authentication=Active Directory Default`). Azure CLI tiene que estar en el `PATH`.

```powershell
$az = 'D:\Tools\azure-cli\bin\az.cmd'
$ip = (Invoke-RestMethod https://api.ipify.org)
& $az sql server firewall-rule create -g cuentaclara -s cuentaclara-westus3 -n PcMigraciones --start-ip-address $ip --end-ip-address $ip
$env:PATH = 'D:\Tools\azure-cli\bin;' + $env:PATH
cd api\CuentaClaraAPI
dotnet tool restore
dotnet ef database update --project CuentaClara.Infrastructure --startup-project CuentaClaraAPI `
  --connection 'Server=tcp:cuentaclara-westus3.database.windows.net,1433;Database=CuentaClara;Authentication=Active Directory Default;Encrypt=True;Connection Timeout=90;'
& $az sql server firewall-rule delete -g cuentaclara -s cuentaclara-westus3 -n PcMigraciones
```

El plan de cuentas viene en las migraciones (`HasData`).

## 5. Publicar una versión nueva

```powershell
.\tools\despliegue\publicar-azure.ps1 -SitioUrl https://cuentaclara.azurewebsites.net -Grupo cuentaclara -App cuentaclara -AzCli D:\Tools\azure-cli\bin\az.cmd
```

El script:
1. hace el build de Angular de los 3 idiomas;
2. publica la API autocontenida `win-x86`;
3. copia el front al `wwwroot` publicado;
4. arma el zip con rutas `/`;
5. lo sube con `az webapp deploy`.

Con `-SoloArmar` solo arma el zip, en `%TEMP%\cuentaclara-publicar\cuentaclara.zip`, para probarlo en local con `CuentaClara.API.exe --urls https://localhost:7443`.

Si la versión trae migraciones nuevas, hay que correrlas (punto 4) **antes** de publicar. Si además mueven datos, seguí el punto 5 bis.

## 5 bis. Versión con una migración que mueve datos (SPEC 09)

Una migración como `ClientesSeparados` cambia tablas que ya tienen datos (crea "Cliente de pruebas", mueve usuarios y liquidaciones, cambia índices únicos). La app vieja no puede correr contra la base nueva, ni la nueva contra la vieja, así que se hace con la app detenida:

1. **Probarla antes en la base local** (backup con `BACKUP DATABASE ... COPY_ONLY`, `dotnet ef database update`, revisar los datos y recorrer la app).
2. **Anotar la hora UTC** de inicio. Si algo sale mal, la base se puede restaurar a ese momento (restauración a un punto en el tiempo de Azure SQL). Ojo: restaurar crea una base **nueva**; antes de hacerlo, confirmá que quede con la oferta gratis, porque si no tiene costo.
3. **Detener la app:** `& $az webapp stop -g cuentaclara -n cuentaclara`.
4. **Migrar** con la regla temporal de firewall, como en el punto 4 (crear la regla, `dotnet ef database update`, borrar la regla). Para ver qué SQL va a correr: `dotnet ef migrations script <anterior> <nueva> --idempotent`.
5. **Publicar** con `publicar-azure.ps1` (punto 5).
6. **Arrancar:** `& $az webapp start -g cuentaclara -n cuentaclara`, y recorrer la app (login de admin, Clientes, un usuario de "Cliente de pruebas", Historial, Registro de acciones).
7. **Revisar "Cliente de pruebas"** en Administración › Clientes: tiene todos los usuarios que no eran `Admin` (los compañeros que probaban la app). Pasá cada uno a su cliente, o dale el rol `Admin` si es del equipo de CuentaClara.

Si la regla de firewall quedó creada por un error a mitad de camino, borrala igual: `& $az sql server firewall-rule delete -g cuentaclara -s cuentaclara-westus3 -n PcMigraciones`.

## 6. Clientes y usuarios

Desde el SPEC 09 cada empresa es un cliente con sus propios datos. Entrar como `admin` y seguir `docs/operacion/clientes.md`: crear el cliente en Administración › Clientes y, desde su panel, sus usuarios. Los compañeros de CuentaClara son usuarios con el rol `Admin` y sin cliente. No hay correo: la contraseña se entrega a mano.

## Límites y qué hacer si algo falla

- **60 minutos de CPU por día (F1).** Si se agotan, la app responde **403** hasta las 00:00 UTC (21:00 en Argentina). Publicar también consume CPU.
- **Arranque en frío.** F1 no tiene "Always On": después de un rato sin uso, el primer acceso tarda unos segundos. Justo después de un reinicio puede responder 503 por unos segundos.
- **Base pausada.** La base serverless se pausa después de 1 hora sin uso. El primer acceso la despierta: puede tardar hasta un minuto, y la API reintenta sola (`EnableRetryOnFailure`).
- **Cuota gratis de la base agotada.** La base queda pausada hasta el mes siguiente, y no se cobra. El saldo se ve en la base, Información general (métrica "Free amount remaining").
- **Diagnóstico:** en la Web App, Supervisión › "Secuencia de registro" (activar antes "Registro de aplicaciones (sistema de archivos)"), y Herramientas avanzadas (Kudu) › consola.
- **Costos:** Administración de costos › Análisis de costos, filtrado por el grupo `cuentaclara`. Tiene que dar US$0,00.

## Plan B sin tarjeta, y el más barato pago

- **MonsterASP.NET Free** (sin tarjeta): 1 sitio, 256 MB de RAM, 1 base MSSQL de 1 GB y subdominio `*.runasp.net`. El HTTPS se pide por ticket, y la cookie de sesión (`Secure`) lo necesita. El datacenter está en Alemania. Se publica el mismo zip por Web Deploy o FTP, con una cadena de conexión con usuario y contraseña.
- **El más barato pago:** MonsterASP.NET Premium Single, a US$1,95 por mes. Se factura por año: US$23,40 el primer año y después US$2,50 por mes. Incluye 512 MB de RAM, 2 bases de 2 GB y HTTPS automático.
