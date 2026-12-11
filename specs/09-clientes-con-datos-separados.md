# SPEC 09 — Clientes con datos separados y control del administrador

> **Estado:** Implementado
> **Depende de:** SPEC 03, SPEC 06, SPEC 07, SPEC 08
> **Fecha:** 2026-12-11
> **Objetivo:** Convertir CuentaClara en una app para vender a varias empresas: el administrador da de alta clientes con sus usuarios, cada cliente ve solo sus liquidaciones y su plan de cuentas, y el administrador puede ver y operar cualquier cliente, suspenderlo y revisar un registro de acciones.

## Por qué existe este spec

La app ya está publicada en Azure para pruebas (SPEC 08). El usuario la va a vender:
- él es el administrador y tiene que poder ver todo;
- da de alta a cada cliente con sus usuarios y claves;
- los datos de un cliente solo los ven sus usuarios y no se mezclan con los de otro;
- él entra a cualquier cliente para controlar y resolver emergencias;
- todo se hace primero en local y después se sube a Azure.

Hoy la app no separa nada:

- **Liquidaciones compartidas.** `GET /api/Liquidaciones`, `resumen`, el detalle, el Excel y el original no filtran por usuario: cualquier usuario ve y descarga las liquidaciones de todos.
- **Duplicados globales.** Los índices únicos `HashSha256` y `(Procesadora, NumeroLiquidacion)` son de toda la base. Con varios clientes, el 409 de duplicado devolvería el `liquidacionId` de la liquidación de otro cliente.
- **Un solo plan de cuentas.** `CuentasContables` tiene una fila por categoría para toda la base, y solo Admin la edita. Cada empresa tiene sus propios códigos contables.
- **No existe "cliente".** Un usuario es solo un usuario de Identity con roles. No hay empresa, ni forma de agrupar usuarios, ni de cortarle el acceso a una empresa que deja de pagar.
- **No se puede cambiar la contraseña.** Las pantallas `reset-password`, `create-account` y `change-password/:recoveryCode` son de la plantilla: `AuthService.changePassword`, `resetPassword` y `createAccount` no llaman a la API y siempre responden "ok". El login muestra "¿Olvidaste tu contraseña?" hacia una pantalla que no hace nada.
- **No queda registro** de quién creó, modificó o borró qué.

En las preguntas el usuario eligió:
- **cliente = empresa con varios usuarios** que comparten sus datos;
- **selector de cliente** en la barra superior para el administrador, con "Todos los clientes";
- **plan de cuentas propio de cada cliente**, que editan sus usuarios (y el administrador);
- sumar a este spec **suspender clientes**, **cambiar la propia contraseña** y el **registro de acciones**;
- que los usuarios de un cliente **no** borren liquidaciones: borrar sigue siendo solo del administrador.

## Alcance

**Incluido:**

Clientes y aislamiento (API)
- **A1 — Entidad `Cliente` y pertenencia.**
  - Entidad nueva `Cliente` (ver "Modelo de datos"), tabla `Clientes`.
  - `AppUser.ClienteId` (`Guid?`, FK a `Clientes`, `ON DELETE NO ACTION`). La entidad de Domain `ApplicationUser` suma `ClienteId` y `ClienteNombre`.
  - `Liquidacion.ClienteId` (`Guid`, obligatoria, FK a `Clientes`, `ON DELETE NO ACTION`). `SubidoPorUserId` y `SubidoPorNombre` quedan como están.
  - Regla: un usuario con el rol `Admin` no tiene cliente; cualquier otro usuario tiene exactamente uno. Los administradores son el personal de CuentaClara, no de un cliente.
- **A2 — Contexto del cliente en cada pedido.**
  - Interfaz `Application/Clientes/IContextoCliente`: `EsAdmin`, `ClienteId` (`Guid?`), `ClienteNombre` y `VerTodos` (Admin sin cliente elegido).
  - Implementación `Infrastructure/Clientes/ContextoCliente`, registrada `AddScoped`. Por defecto **no ve nada**: `VerTodos = false` y `ClienteId = Guid.Empty`. Así, un pedido en el que no corrió el middleware no devuelve datos de nadie.
  - `ContextoCliente.Sistema()` ve todo. Lo usan solo `SembradorRoles`, `SembradorAdmin`, la fábrica de diseño de EF y `CuentaClara.Volumen`.
  - `CuentaClaraAPI/Middleware/ContextoClienteMiddleware.cs`, entre `UseAuthentication()` y `UseAuthorization()` en `Program.cs`. Solo actúa en pedidos autenticados, salvo `POST /api/Users/logout`:
    1. Hace una sola consulta: el `ClienteId` del usuario (claim `NameId`), y el `Nombre` y `Activo` de su cliente.
    2. Si el usuario no existe → 401.
    3. Si el token trae el rol `Admin`:
       - sin encabezado `X-Cliente-Id` → `VerTodos`;
       - con un `X-Cliente-Id` de un cliente existente → `ClienteId` de ese cliente (aunque esté suspendido);
       - con un valor que no es un GUID o no existe → 404 "El cliente elegido no existe." con `errors: ["cliente-inexistente"]`.
    4. Si no es Admin, el encabezado `X-Cliente-Id` se ignora:
       - sin cliente → 403 "Tu usuario no tiene una empresa asignada. Comunicate con CuentaClara." con `errors: ["sin-cliente"]`;
       - con el cliente suspendido → 403 "La cuenta de {Nombre} está suspendida. Comunicate con CuentaClara." con `errors: ["cliente-suspendido"]`;
       - si no → `ClienteId` de su cliente.
  - No hay caché: una suspensión o un cambio de cliente rige desde el pedido siguiente.
  - CORS ya usa `AllowAnyHeader()`, así que `X-Cliente-Id` pasa en desarrollo (4200 → 7062) sin cambios.
- **A3 — Filtros globales y duplicados por cliente.**
  - `ApplicationDbContext` recibe `IContextoCliente` y define `HasQueryFilter` en `Liquidacion` y `CuentaContable`: `VerTodos || ClienteId == contexto.ClienteId`.
  - Los conceptos y los archivos se leen siempre a través de `Liquidaciones`, como hoy (`ObtenerConConceptosAsync`, `ObtenerConArchivoAsync`, `ObtenerParaEditarAsync`, `BorrarAsync`). Ningún repositorio consulta `LiquidacionConceptos` ni `LiquidacionArchivos` directo.
  - Una liquidación de otro cliente responde **404**, igual que una que no existe. Nunca 403: no se revela que existe.
  - `LiquidacionService` asigna `ClienteId = contexto.ClienteId` al guardar. `leer` y guardar con el Admin en "Todos" responden 400 "Elegí un cliente antes de importar."
  - Los índices únicos pasan a ser por cliente: `(ClienteId, HashSha256)` y `(ClienteId, Procesadora, NumeroLiquidacion)`. El mismo archivo se puede guardar en dos clientes distintos.
  - Índices nuevos `(ClienteId, FechaLiquidacion)` y `(ClienteId, FechaCargaUtc)`. Los de una sola columna quedan para "Todos".
  - En "Todos", `LiquidacionResumenDto` trae `ClienteNombre`, la búsqueda incluye el nombre del cliente y la lista blanca de orden suma `cliente`.
- **A4 — Suspender y reactivar clientes.**
  - Suspender pone `Activo = false` y `FechaSuspensionUtc`. Reactivar pone `Activo = true` y `FechaSuspensionUtc = null`.
  - El login de un usuario de un cliente suspendido responde 403 con el mensaje y el código de A2. El login de un usuario sin rol `Admin` y sin cliente, también.
  - Las sesiones abiertas se cortan en el pedido siguiente (A2), y el front las cierra (F5).
  - Los datos del cliente no se tocan. El Admin puede elegir un cliente suspendido en el selector y operar en él.
- **A5 — API de clientes (`ClientesController`).** Todas las acciones llevan `[Authorize(Roles = NombresRoles.Admin)]`.
  - `GET /api/Clientes`: paginado con el contrato del SPEC 07.
    - `busqueda` sobre nombre, CUIT y email de contacto;
    - `estado=activo|suspendido`;
    - orden `nombre|alta`;
    - responde `ClienteResumenDto`: `id`, `nombre`, `cuit`, `emailContacto`, `activo`, `fechaAltaUtc`, `cantidadUsuarios`, `cantidadLiquidaciones` y `ultimaCargaUtc`, con los conteos en la misma consulta (sin N+1).
  - `GET /api/Clientes/{id}`: el detalle, con `notas` y `fechaSuspensionUtc`.
  - `POST /api/Clientes`: crea el cliente y le copia el plan modelo (A7) en el mismo `SaveChanges`. Responde el detalle.
  - `PUT /api/Clientes/{id}`: edita nombre, CUIT, email de contacto y notas.
  - `PUT /api/Clientes/{id}/suspender` y `PUT /api/Clientes/{id}/reactivar`.
  - `DELETE /api/Clientes/{id}`: solo si no tiene usuarios ni liquidaciones. Si tiene → 409 "El cliente tiene usuarios o liquidaciones. Suspendelo en lugar de borrarlo." Borra su plan de cuentas en cascada.
  - Validaciones (400 salvo que se indique):
    - nombre obligatorio, de 2 a 200 caracteres, único según la intercalación de la base (repetido → 409 "Ya existe un cliente con ese nombre.");
    - CUIT opcional: acepta guiones, se guarda como 11 dígitos y se valida el dígito verificador ("El CUIT no es válido."); único si tiene valor (repetido → 409);
    - email de contacto opcional, con formato válido;
    - notas de hasta 1000 caracteres.
  - Sigue el patrón de Administración: `ClienteService` devuelve un `TipoError` y el controlador responde con `this.ErrorResult(...)`. Los mensajes van en `Application/Comun/MensajesClientes`.
- **A6 — Usuarios con cliente.**
  - `CreateUserDto.ClienteId` y `UpdateUserDto.ClienteId` (`Guid?`). En el PUT, `clienteId` dice cómo queda el usuario: el panel lo manda siempre, y `null` es "sin cliente".
  - Errores 400:
    - con el rol `Admin` y un cliente → "Un administrador no pertenece a un cliente.";
    - sin `Admin` y sin cliente → "Elegí el cliente del usuario.";
    - un cliente que no existe → "El cliente elegido no existe."
  - `UserDto` suma `ClienteId` y `ClienteNombre`. Los devuelven el login, `/me`, el listado y el detalle.
  - `GET /api/Users` suma el filtro `cliente=<id>|sin-cliente` (`sin-cliente` son los administradores).
  - Cambiar a un usuario de cliente no mueve sus liquidaciones: son del cliente, no del usuario.
  - Las protecciones del SPEC 07 (no borrarse, no quitarse `Admin`, al menos un administrador) quedan como están.
- **A7 — Plan de cuentas por cliente y plan modelo.**
  - `CuentaContable` suma `ClienteId`, con clave `(ClienteId, Categoria)` y FK a `Clientes` en cascada.
  - Entidad nueva `CuentaContableModelo` (tabla `CuentasContablesModelo`, clave `Categoria`). El `HasData` que hoy tiene `CuentasContables` pasa a esta tabla.
  - Un cliente nuevo recibe una copia del modelo (A5). Los cambios posteriores al modelo no tocan a los clientes existentes.
  - `GET /api/PlanCuentas` devuelve el plan del cliente del contexto. Con el Admin en "Todos" devuelve el modelo, con `esModelo: true`.
  - `PUT /api/PlanCuentas/{categoria}` pasa de `[Authorize(Roles = Admin)]` a `[Authorize]`: edita el plan del cliente del contexto, o el modelo en "Todos". `puedeEditar` es `true` para todos.
  - La vista previa, el detalle y el Excel usan el plan del cliente **de la liquidación**: la consulta filtra explícitamente por `liquidacion.ClienteId`, porque con `VerTodos` el filtro global devolvería los planes de todos. Si al cliente le falta una categoría, se usa la del modelo.

Pantallas (front)
- **F1 — Pantalla Clientes** (`pages/admin-clientes`, ruta `/admin-clientes`, `AuthGuardService` + `RolGuardService` con `Admin`).
  - Ítem "Clientes" (ícono `home`) primero en la sección Administración de `app-navigation.ts`, con `soloAdmin`.
  - Igual que Usuarios (SPEC 07): `cc-encabezado-pagina` con la acción "Agregar cliente" y los filtros (búsqueda y estado), grilla paginada remota y los estados `cc-estado-vacio`.
  - Columnas: Nombre, CUIT (`NN-NNNNNNNN-N`), Usuarios, Liquidaciones, Última carga, Estado (chip Activo / Suspendido) y Alta.
  - `components/library/cliente-panel` (ver, editar y alta), con estas acciones:
    - "Agregar usuario": abre `usuario-panel` en alta con el cliente ya elegido;
    - "Ver usuarios" → `/admin-users-list?cliente=<id>`;
    - "Ver registro" → `/admin-registro?cliente=<id>`;
    - "Operar como este cliente": lo elige en el selector (F2) y va a Historial;
    - "Suspender" / "Reactivar", con confirmación;
    - "Borrar", solo con 0 usuarios y 0 liquidaciones, con confirmación.
  - Avisos con `avisar()` y el destello `cc-fila-guardada` en la fila guardada.
- **F2 — Selector de cliente** (`components/library/selector-cliente`), solo para Admin.
  - En escritorio va en el toolbar (`app-header`). En el tramo cajón (<1024 px) va arriba del menú del sidebar, debajo del logo.
  - `dx-select-box` con búsqueda remota (`GET /api/Clientes?busqueda=...&take=20&orden=nombre`). La primera opción es "Todos los clientes". Los suspendidos dicen "(suspendido)".
  - La elección se guarda en `localStorage['cc-admin-cliente']` (`{ id, nombre }`; sin clave = "Todos"). El logout la borra.
  - `core/interceptors/auth.interceptor.ts` agrega `X-Cliente-Id` a los pedidos a la API cuando hay un cliente elegido. Lee `localStorage` directo (no inyecta servicios, por el ciclo con `HttpClient`).
  - Con un cliente elegido, el selector se pinta con el acento de "operando" y tiene la etiqueta accesible "Operando como {nombre}".
  - `core/clientes/cliente-seleccionado.service.ts` expone `seleccion$`. Importar, Historial y Plan de cuentas recargan al cambiar.
  - En Importar, si hay una liquidación leída sin guardar, pide confirmación ("Vas a perder la liquidación leída.") antes de cambiar.
  - Ante un 404 con `cliente-inexistente`, borra la elección, vuelve a "Todos" y avisa "El cliente elegido ya no existe."
- **F3 — Usuarios con cliente** (`pages/admin-users-list` y `usuario-panel`).
  - Columna "Cliente" en la grilla y el nombre del cliente en las tarjetas.
  - Filtro "Cliente" en el encabezado (con la opción "Administradores (sin cliente)"); `?cliente=` lo preselecciona.
  - En `usuario-panel`, campo "Cliente" (`dx-select-box` con búsqueda): obligatorio si no está marcado `Admin`, y oculto si está marcado.
  - Botón "Restablecer contraseña" en el panel (K2).
- **F4 — Pantallas según el contexto.**
  - **Importar:** el Admin en "Todos" ve un `cc-estado-vacio` "Elegí un cliente para importar". Con un cliente elegido, el asistente muestra "Vas a importar para {cliente}." Los usuarios de un cliente no ven cambios.
  - **Historial:** en "Todos" se ve la columna Cliente. Con un cliente elegido, o para un usuario de un cliente, no. Los KPIs usan el mismo contexto.
  - **Plan de cuentas:** los usuarios de un cliente lo editan (desaparece el aviso de solo lectura). El Admin en "Todos" ve el modelo con el aviso "Plan modelo: lo copian los clientes nuevos. Los cambios no tocan a los clientes existentes."
  - **Toolbar:** para un usuario de un cliente, el menú de usuario muestra el nombre de la empresa debajo del nombre del usuario.
- **F5 — Sesión cortada por el cliente.**
  - El interceptor trata un 403 con `cliente-suspendido` o `sin-cliente` como un 401: `borrarUsuarioGuardado()` y navega a `/auth/login?motivo=<código>`.
  - El login muestra el texto del motivo con `role="alert"`.
  - Un 403 del login (A4) se muestra como el resto de los errores del formulario: el mensaje de la API, con `role="alert"`, sin vaciar la contraseña.

Contraseñas
- **K1 — Cambiar mi contraseña.**
  - Ítem "Cambiar contraseña" en el menú de usuario del toolbar, para todos los usuarios.
  - Abre `components/library/cambiar-clave-popup`: contraseña actual, nueva y repetición, con el ojo de `aria-pressed` del login y los requisitos de Identity a la vista.
  - `POST /api/Users/me/clave` (`[Authorize]`, sin rol) con `{ claveActual, claveNueva }`:
    - 200 si se cambió;
    - 400 "La contraseña actual no es correcta.";
    - 400 con los errores de Identity en español (`DescriptorErroresIdentity`).
  - Las sesiones abiertas siguen abiertas.
- **K2 — Restablecer la contraseña de un usuario (Admin).**
  - `POST /api/Users/{id}/clave` (`[Authorize(Roles = Admin)]`) con `{ claveNueva }`. Usa `GeneratePasswordResetTokenAsync` + `ResetPasswordAsync` (`AddDefaultTokenProviders` ya está).
  - En `usuario-panel`, con "Generar" y "Copiar" como en el alta.
- **K3 — Pantallas de contraseña de la plantilla.**
  - `/auth/reset-password` ("¿Olvidaste tu contraseña?") pasa a ser informativa: "Pedile una contraseña nueva al administrador de tu empresa en CuentaClara.", con el link para volver al login.
  - Se quitan las rutas `/auth/create-account` y `/auth/change-password/:recoveryCode` (caen en el comodín, que va al login) y los métodos `createAccount`, `changePassword` y `resetPassword` de `AuthService`.

Registro de acciones
- **R1 — Escribir el registro.**
  - Entidad `RegistroAccion` (tabla `RegistroAcciones`, ver "Modelo de datos").
  - `Application/Registro/IRegistroAcciones.Registrar(accion, entidadId, detalle)` toma el usuario y el cliente del contexto.
  - Se registra:
    - toda modificación, la haga quien la haga: alta, edición, suspensión, reactivación y borrado de clientes; alta, edición y borrado de usuarios; cambio y restablecimiento de contraseña; liquidación guardada, concepto recategorizado y liquidación borrada; cuenta contable editada (de un cliente o del modelo);
    - las descargas del Excel o del original que hace un Admin de la liquidación de un cliente.
  - En las operaciones de EF (liquidaciones, plan de cuentas, clientes), el registro va en el mismo `SaveChanges`. En las de Identity (usuarios y contraseñas), se escribe justo después del éxito; si eso falla, se registra el error en el log y la respuesta no cambia.
  - `Detalle` es un texto corto en español (por ejemplo "Concepto 3: Sin clasificar → Comisión"). Nunca lleva contraseñas, tokens ni el contenido de los archivos.
- **R2 — Pantalla "Registro de acciones"** (`pages/admin-registro`, ruta `/admin-registro`, solo Admin, último ítem de Administración, ícono `bulletlist`).
  - `GET /api/Registro` paginado (contrato del SPEC 07): `desde` / `hasta`, `cliente`, `accion` y `busqueda` (usuario y detalle); orden `fecha` (por defecto `-fecha`).
  - Grilla remota con Fecha y hora (hora de Argentina), Usuario, Cliente, Acción y Detalle. `?cliente=` preselecciona el filtro.
  - Solo lectura: no se edita ni se borra desde la app.

Volumen, local y Azure
- **V1 — `CuentaClara.Volumen` con clientes.**
  - `sembrar` crea 100 clientes:
    - `Volumen Grande` con 20.000 liquidaciones;
    - las 30.000 restantes repartidas entre los otros 99;
    - los 10.000 usuarios repartidos entre los clientes, salvo `volumen.admin`;
    - 20.000 acciones de registro.
  - `medir` suma las consultas de `Volumen Grande` (con `X-Cliente-Id`), de Clientes y de Registro a las 14 actuales. La meta sigue siendo un p95 de 300 ms o menos.
- **D1 — Local primero.**
  - Migración `ClientesSeparados`. En la misma migración, con SQL:
    - copia las filas de `CuentasContables` a `CuentasContablesModelo`;
    - si hay liquidaciones o usuarios sin el rol `Admin`, crea el cliente "Cliente de pruebas" (`Id` fijo en la migración), le asigna esos usuarios y todas las liquidaciones, y le deja como plan las filas actuales de `CuentasContables`;
    - si no, borra las filas de `CuentasContables`.
  - Se aplica a la base local de desarrollo y se prueba de punta a punta contra la API real (ver criterios "Local").
- **D2 — Subir a Azure** (con el mismo procedimiento del SPEC 08), recién cuando pasan todos los criterios locales:
  1. Anotar la hora (restauración a un punto en el tiempo de Azure SQL, incluida en la base gratis).
  2. `az webapp stop`.
  3. Regla temporal de firewall para la IP de la PC, `dotnet ef database update` con `Active Directory Default` y borrar la regla.
  4. `tools/despliegue/publicar-azure.ps1`.
  5. `az webapp start` y recorrer los criterios de "Azure".
- **D3 — Documentación.**
  - `CLAUDE.md`: sección "Clientes (SPEC 09)", y los cambios de "Autenticación", "Sidebar, toolbar y roles" y "Liquidaciones" (contexto, filtros globales, plan por cliente, `X-Cliente-Id`, `cc-admin-cliente`).
  - `docs/operacion/clientes.md`: cómo dar de alta un cliente y sus usuarios, pasar las claves, restablecer una, suspender y reactivar, operar como un cliente y leer el registro.
  - `docs/despliegue/azure.md`: el procedimiento de D2 para las migraciones con datos.
  - `docs/rendimiento/volumen.md`: el resultado de V1.

**Fuera de alcance (para specs futuros):**

- Facturación y cobro: planes, precios, límites por cliente (usuarios o liquidaciones) y vencimientos.
- Que un cliente administre sus propios usuarios (un "responsable" por cliente).
- Que los usuarios de un cliente borren liquidaciones (decidido: no).
- Recuperar la contraseña o invitar usuarios por email.
- Cerrar las sesiones abiertas al cambiar o restablecer una contraseña.
- Que los clientes vean su propio registro de acciones; registrar los logins y las lecturas de los clientes.
- Purga o archivo del registro de acciones.
- Marca propia por cliente (logo, colores, subdominio).
- Una base de datos por cliente.
- Exportar todos los datos de un cliente, o borrarlo con todos sus datos.
- Roles personalizados con permisos propios (la pantalla Roles queda como está).
- Fotos de perfil privadas (hoy `/uploads/users/...` se sirve sin login).
- Ambiente de producción separado del de pruebas y salir del plan F1.
- Completar la política de cookies y los términos (`[RAZÓN SOCIAL]`, `[CUIT]`, `[EMAIL DE CONTACTO]`).

## Modelo de datos

```csharp
// Domain/Entities/Clientes/Cliente.cs — tabla Clientes
public class Cliente
{
    public Guid Id { get; set; }
    public string Nombre { get; set; } = null!;   // razón social, 2..200, índice único
    public string? Cuit { get; set; }             // 11 dígitos sin guiones, índice único filtrado (Cuit IS NOT NULL)
    public string? EmailContacto { get; set; }    // máx. 256
    public string? Notas { get; set; }            // máx. 1000, solo las ve el Admin
    public bool Activo { get; set; } = true;
    public DateTime FechaAltaUtc { get; set; }
    public DateTime? FechaSuspensionUtc { get; set; }
}

// Cambios en entidades existentes
public class AppUser : IdentityUser            { /* ... */ public Guid? ClienteId { get; set; } }
public class Liquidacion                       { /* ... */ public Guid ClienteId { get; set; } }
public class CuentaContable                    { public Guid ClienteId { get; set; } /* + Categoria, Codigo, Nombre */ }

// Domain/Entities/Liquidaciones/CuentaContableModelo.cs — tabla CuentasContablesModelo (clave Categoria, con HasData)
public class CuentaContableModelo
{
    public CategoriaConcepto Categoria { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = null!;
}

// Domain/Entities/Registro/RegistroAccion.cs — tabla RegistroAcciones
public class RegistroAccion
{
    public long Id { get; set; }                  // identity
    public DateTime FechaUtc { get; set; }        // índice (FechaUtc) y (ClienteId, FechaUtc)
    public string? UsuarioId { get; set; }        // FK a Users, ON DELETE SET NULL
    public string UsuarioNombre { get; set; } = null!; // "Nombre Apellido (usuario)" al momento de la acción
    public bool PorAdmin { get; set; }
    public Guid? ClienteId { get; set; }          // cliente afectado; null = administradores o plan modelo. Sin FK: sobrevive al borrado del cliente
    public string? ClienteNombre { get; set; }    // nombre al momento de la acción
    public TipoAccion Accion { get; set; }        // string, máx. 40
    public string? EntidadId { get; set; }        // máx. 450
    public string Detalle { get; set; } = null!;  // máx. 500, en español, sin claves
}

public enum TipoAccion
{
    ClienteCreado, ClienteEditado, ClienteSuspendido, ClienteReactivado, ClienteBorrado,
    UsuarioCreado, UsuarioEditado, UsuarioBorrado, ClaveCambiada, ClaveRestablecida,
    LiquidacionGuardada, ConceptoRecategorizado, LiquidacionBorrada,
    CuentaContableEditada, ArchivoDescargado,
}
```

```csharp
// Application/Clientes/IContextoCliente.cs
public interface IContextoCliente
{
    bool EsAdmin { get; }
    Guid? ClienteId { get; }      // Guid.Empty por defecto: no ve nada
    string? ClienteNombre { get; }
    bool VerTodos { get; }        // Admin sin X-Cliente-Id, o ContextoCliente.Sistema()
}
```

Índices de `Liquidaciones` después de la migración:

| Índice | Tipo |
| --- | --- |
| `(ClienteId, HashSha256)` | Único (reemplaza a `HashSha256`) |
| `(ClienteId, Procesadora, NumeroLiquidacion)` | Único (reemplaza a `(Procesadora, NumeroLiquidacion)`) |
| `(ClienteId, FechaLiquidacion)`, `(ClienteId, FechaCargaUtc)` | Nuevos |
| `FechaLiquidacion`, `FechaCargaUtc`, `ConceptosSinClasificar` | Quedan, para "Todos" |

Front:

```ts
// localStorage['cc-admin-cliente'] — solo Admin; sin clave = "Todos los clientes"; el logout la borra
interface IClienteElegido { id: string; nombre: string; }

// core/clientes/cliente.ts
interface IClienteResumen {
  id: string; nombre: string; cuit: string | null; emailContacto: string | null; activo: boolean;
  fechaAltaUtc: string; cantidadUsuarios: number; cantidadLiquidaciones: number; ultimaCargaUtc: string | null;
}
```

- Encabezado HTTP: `X-Cliente-Id: <guid>`. Solo lo tiene en cuenta la API para Admin.
- Códigos en `errors` de `ApiResult`: `cliente-inexistente` (404), `sin-cliente` (403) y `cliente-suspendido` (403).
- `IUserDto` suma `clienteId` y `clienteNombre`. `ILiquidacionResumen` suma `clienteNombre`. `IPlanCuentas` suma `esModelo`.

## Plan de implementación

**A. Backend (cada paso deja la API compilando y los tests pasando)**

1. **Entidades y migración (A1, A7, R1):**
   - `Cliente`, `CuentaContableModelo`, `RegistroAccion`, `TipoAccion`, las columnas `ClienteId` y los índices.
   - Migración `ClientesSeparados` con los datos de D1.
   - Prueba: `dotnet ef database update` sobre una copia restaurada de la base local; los `qa.*` sin `Admin` quedan en "Cliente de pruebas", y el modelo tiene las 13 cuentas.
2. **Contexto y filtros (A2, A3):**
   - `IContextoCliente`, `ContextoCliente`, `ContextoClienteMiddleware` y los `HasQueryFilter`.
   - Los sembradores y la fábrica de diseño usan `ContextoCliente.Sistema()`.
   - Tests nuevos en `CuentaClara.Tests/Clientes/`: con dos clientes, cada endpoint de liquidaciones (`leer`, guardar, listado, `resumen`, detalle, recategorizar, borrar, `excel`, `original`) con el id del otro cliente responde 404 o no lo lista; el Admin en "Todos" ve los dos; el contexto por defecto no ve nada.
   - Ojo: `Program.cs` está en Windows-1252 con CRLF.
3. **Duplicados y plan por cliente (A3, A7):** guardar el mismo archivo en dos clientes funciona y en el mismo cliente da 409 con su propio id. Plan de cuentas por contexto, modelo en "Todos", `PUT` sin rol `Admin`, y el Excel con el plan del cliente de la liquidación.
4. **Clientes y suspensión (A4, A5):** `ClienteService`, `ClienteRepository`, `ClientesController`, la validación del CUIT, y el login y el middleware con 403. Tests de alta (con copia del modelo), validaciones, borrado con y sin datos, suspensión con sesión abierta y reactivación. Se actualizan los tests de reflexión de `Seguridad/`.
5. **Usuarios con cliente (A6):** DTOs, regla `Admin` ⇔ sin cliente, filtro `cliente` y `ClienteNombre` sin N+1. Tests de las 3 validaciones y del filtro.
6. **Contraseñas (K1, K2):** los dos endpoints, con sus tests (clave actual incorrecta, reglas de Identity en español, el restablecimiento solo para Admin).
7. **Registro (R1, R2 API):** `IRegistroAcciones`, las llamadas en cada servicio y `GET /api/Registro`. Tests: cada acción de R1 deja una fila con el cliente y el usuario correctos, y ninguna tiene la contraseña en `Detalle`.

**B. Front (cada paso deja `npm start` funcionando)**

8. **Modelos y sesión:** `IUserDto` con cliente, `cliente-seleccionado.service.ts`, `X-Cliente-Id` en el interceptor, F5 (403 → login con motivo) y el nombre de la empresa en el menú de usuario.
9. **Selector (F2)** en el toolbar y en el cajón, y la recarga de Importar, Historial y Plan de cuentas (F4).
10. **Pantalla Clientes (F1)** con `cliente-panel` y el ítem del menú.
11. **Usuarios (F3)** con columna, filtro, campo Cliente y "Restablecer contraseña".
12. **Contraseñas (K1, K3):** `cambiar-clave-popup`, la pantalla informativa y la limpieza de rutas y de `AuthService`.
13. **Registro (R2)** con su ítem del menú.
14. **i18n:** `npm run extract-i18n`, traducir en y pt, `npm run i18n:check`.
15. **e2e:** `e2e/clientes.spec.ts` (API mockeada) y ajustes en `support.ts` (`DEMO_USER` con cliente, `DEMO_ADMIN` sin cliente, mocks nuevos).

**C. Volumen, local y Azure**

16. **Volumen (V1):** `sembrar` y `medir` con clientes y registro, y el resultado en `docs/rendimiento/volumen.md`.
17. **Prueba local real (D1):** API y un solo `ng serve` (`https://localhost:4200`) contra la base de desarrollo, recorriendo los criterios "Local" con dos clientes temporales que se borran al terminar.
18. **Documentación (D3).**
19. **Azure (D2):** solo cuando los pasos 1 a 18 están completos.

## Criterios de aceptación

Aislamiento
- [ ] Con dos clientes A y B, un usuario de A no ve en Historial, en `resumen` ni en el plan de cuentas nada de B.
- [ ] Un usuario de A que pide el detalle, el Excel, el original, recategorizar o borrar una liquidación de B recibe 404.
- [ ] Un usuario de A que manda `X-Cliente-Id` de B sigue viendo solo lo de A.
- [ ] El mismo PDF de ejemplo se guarda en A y en B. Guardarlo otra vez en A da 409 con el id de la liquidación de A.
- [ ] El Admin en "Todos" ve las liquidaciones de A y de B en Historial, con la columna Cliente, y el `resumen` suma las dos.
- [ ] El Admin con B elegido importa una liquidación que queda en B (la ve un usuario de B, no uno de A), y la recategoriza y la borra.
- [ ] El Admin en "Todos" no puede importar: la pantalla muestra "Elegí un cliente para importar" y la API responde 400 a `leer` y a guardar.
- [ ] Un usuario de A edita una cuenta de su plan y el Excel de A sale con ese código. El plan de B y el modelo no cambian.
- [ ] El Admin en "Todos" edita el modelo. Un cliente creado después tiene ese código, y A y B no.
- [ ] Un usuario de A recibe 403 en `GET /api/Clientes`, `GET /api/Registro` y `POST /api/Users/{id}/clave`.

Clientes y suspensión
- [ ] El Admin crea un cliente con CUIT `20-12345678-6`, que se guarda como `20123456786` y se muestra con guiones. Un CUIT con el dígito verificador mal da 400 "El CUIT no es válido."
- [ ] Un nombre o un CUIT repetidos dan 409.
- [ ] Un cliente con usuarios no se borra (409 con "Suspendelo en lugar de borrarlo"). Uno sin usuarios ni liquidaciones, sí.
- [ ] Al suspender A, un usuario de A con la sesión abierta termina en el login, en su pedido siguiente, con "La cuenta de A está suspendida. Comunicate con CuentaClara.", y no puede volver a entrar.
- [ ] Con A suspendido, el Admin lo elige en el selector (dice "(suspendido)") y ve sus liquidaciones.
- [ ] Al reactivar A, su usuario vuelve a entrar y sus datos siguen ahí.
- [ ] Un usuario sin `Admin` y sin cliente no puede entrar y ve "Tu usuario no tiene una empresa asignada. Comunicate con CuentaClara."
- [ ] Crear un usuario sin `Admin` y sin cliente da 400 "Elegí el cliente del usuario.", y uno con `Admin` y con cliente da 400 "Un administrador no pertenece a un cliente."
- [ ] Desde `cliente-panel`, "Agregar usuario" abre el alta con el cliente elegido, y "Operar como este cliente" deja el selector en ese cliente y abre Historial.
- [ ] Después de un logout del Admin, `localStorage['cc-admin-cliente']` no existe.

Contraseñas
- [ ] Un usuario de un cliente cambia su contraseña desde el menú de usuario y entra con la nueva. Con la vieja recibe 401.
- [ ] Con la contraseña actual incorrecta ve "La contraseña actual no es correcta.". Con una nueva sin mayúscula ve el error de Identity en español.
- [ ] El Admin restablece la contraseña de un usuario con "Generar" y "Copiar", y ese usuario entra con la clave copiada.
- [ ] `/auth/reset-password` muestra "Pedile una contraseña nueva al administrador de tu empresa en CuentaClara.", y `/#/auth/create-account` lleva al login.

Registro
- [ ] Cada acción de R1 hecha en la prueba local aparece en "Registro de acciones" con la fecha, el usuario, el cliente y el detalle correctos.
- [ ] La descarga de un Excel de A por el Admin queda registrada, y la de un usuario de A no.
- [ ] Ninguna fila de `RegistroAcciones` contiene una contraseña usada en las pruebas (consulta `LIKE` sobre `Detalle`).
- [ ] El filtro de cliente de la pantalla y el link "Ver registro" de `cliente-panel` muestran solo las acciones de ese cliente.

Calidad
- [ ] `dotnet build CuentaClaraAPI.sln` y `dotnet test CuentaClaraAPI.sln` pasan, incluidos los tests nuevos de `Clientes/`, los de `Seguridad/` actualizados y los de Registro.
- [ ] `Program.cs` sigue en Windows-1252 con CRLF, y el diff muestra solo las líneas nuevas.
- [ ] `npm run i18n:check` pasa, y `npm run build` (con `SITE_URL`) compila los 3 idiomas.
- [ ] `npm run e2e` pasa, incluido `e2e/clientes.spec.ts`.
- [ ] `npx ng lint` no suma errores.
- [ ] `CuentaClara.Volumen medir` da un p95 de 300 ms o menos en todas las consultas, incluidas las de `Volumen Grande`, Clientes y Registro.

Local
- [ ] Después de la migración, en la base de desarrollo, `qa.usuario` pertenece a "Cliente de pruebas", `qa.admin` no tiene cliente, y todas las liquidaciones existentes son de "Cliente de pruebas".
- [ ] `CuentasContablesModelo` tiene las mismas 13 filas que tenía `CuentasContables`.
- [ ] Todos los criterios de Aislamiento, Clientes, Contraseñas y Registro se recorrieron contra la API real local, y los clientes y usuarios temporales se borraron al terminar.

Azure
- [ ] `__EFMigrationsHistory` de Azure incluye `ClientesSeparados`, y la regla temporal de firewall ya no existe.
- [ ] En https://cuentaclara.azurewebsites.net, el administrador `admin` entra, crea un cliente y un usuario, y ese usuario importa el PDF de ejemplo de Mercado Pago y lo ve en Historial.
- [ ] El Admin ve esa liquidación en "Todos" y con el cliente elegido. Al suspender el cliente, el usuario ya no entra.
- [ ] El cliente y el usuario de prueba de Azure se suspenden o se borran al terminar, según lo que pida el usuario.
- [ ] Cost Management sigue en US$0,00 para el grupo `cuentaclara`.

Documentación
- [ ] `CLAUDE.md` tiene la sección "Clientes (SPEC 09)" y las secciones afectadas actualizadas.
- [ ] Existe `docs/operacion/clientes.md`, y `docs/despliegue/azure.md` tiene el procedimiento de D2.

## Decisiones

- **Sí: cliente = empresa con varios usuarios** que comparten sus liquidaciones y su plan. Lo eligió el usuario. Un usuario = un cliente no deja que dos personas de la misma empresa vean lo mismo.
- **Sí: el Admin no pertenece a ningún cliente**, y todo usuario que no es Admin pertenece a uno. Es una regla simple, que la API valida en el alta y en la edición.
- **Sí: selector de cliente para el Admin, con "Todos los clientes".** Lo eligió el usuario. Con un cliente elegido, la app se comporta como la ve ese cliente, así que las emergencias se resuelven con las mismas pantallas.
- **No: "entrar como" el usuario de un cliente (suplantación).** Habría que emitir tokens a nombre de otro, y el registro mostraría al usuario como autor de lo que hizo el Admin.
- **No: todo mezclado con un filtro Cliente** para el Admin. Obliga a elegir el cliente en cada pantalla y en el asistente, y es fácil importar en el cliente equivocado.
- **Sí: una sola base con una columna `ClienteId` y filtros globales de EF.** Es lo que alcanza con la base gratis (una base por cliente no entra en 10 bases ni en la cuota), y los filtros evitan olvidarse el `Where` en una consulta nueva.
- **Sí: el contexto por defecto no ve nada.** Si un pedido no pasa por el middleware, falla vacío, no mostrando los datos de todos.
- **Sí: el cliente del usuario se lee de la base en cada pedido, no de un claim del token.** Así la suspensión y el cambio de cliente rigen enseguida, sin esperar a que venza el token (hasta `DurationInMinutes`). Es una consulta por clave, una por pedido.
- **No: caché del cliente.** Ahorra una consulta barata a cambio de invalidaciones y de un minuto de demora en la suspensión.
- **Sí: el Admin elige el cliente con el encabezado `X-Cliente-Id`.** No cambia las URLs ni los DTOs de los endpoints actuales. La API solo lo tiene en cuenta para Admin.
- **Sí: 404 (no 403) para una liquidación de otro cliente.** No revela que existe.
- **Sí: duplicados por cliente.** Con el índice global, el 409 le daría a un cliente el id de una liquidación de otro.
- **Sí: plan de cuentas propio de cada cliente, que editan sus usuarios.** Lo eligió el usuario. Cada empresa tiene sus códigos contables.
- **Sí: plan modelo que se copia al crear el cliente.** Los clientes arrancan con los nombres de las categorías, y el Admin puede ajustar el modelo para los próximos sin tocar a los existentes.
- **No: actualizar los planes de los clientes al cambiar el modelo.** Pisaría los códigos que cada cliente cargó.
- **Sí: borrar liquidaciones sigue siendo solo del Admin.** El usuario no eligió "Clientes borran lo suyo".
- **Sí: suspender en lugar de borrar.** Un cliente con datos no se borra; suspenderlo corta el acceso y conserva todo, para reactivarlo si vuelve a pagar.
- **Sí: el CUIT es opcional, pero si se carga se valida el dígito verificador.** Evita errores de tipeo sin obligar a cargarlo en las pruebas.
- **Sí: cambiar la propia contraseña y restablecerla desde el Admin.** Las claves las da el Admin, así que el usuario tiene que poder cambiarla, y el Admin restablecerla si se la olvida.
- **No: recuperar la contraseña por email.** No hay envío de correo; queda para otro spec.
- **Sí: quitar `create-account` y `change-password/:recoveryCode`**, y dejar `reset-password` informativa. Son pantallas de la plantilla que responden "ok" sin hacer nada, y un cliente que paga no puede ver eso.
- **Sí: registro de toda modificación, más las descargas del Admin.** Lo pidió el usuario para auditar lo que hace el Admin, y registrar también lo que hacen los clientes no cuesta más y sirve para resolver reclamos.
- **No: registrar los logins y las lecturas de los clientes.** Es mucho volumen para la base gratis y no lo pidió.
- **Sí: el registro de EF va en el mismo `SaveChanges`** que la acción. En Identity, `UserManager` guarda por su cuenta, así que el registro va justo después y su falla no revierte la acción.
- **Sí: `RegistroAccion.ClienteId` sin FK.** El registro sobrevive al borrado del cliente, con su nombre guardado.
- **Sí: la migración asigna los datos actuales a "Cliente de pruebas".** Son datos de prueba (los `qa.*` en local y los compañeros en Azure), y la columna `ClienteId` de `Liquidaciones` tiene que ser obligatoria.
- **Sí: local primero, Azure al final, con la app detenida durante la migración.** Lo pidió el usuario. Con la app corriendo, la versión vieja insertaría liquidaciones sin `ClienteId` entre la migración y la publicación.
- **Sí: todo en un solo spec**, aunque suma contraseñas y registro. El usuario los eligió en forma explícita para este spec, y el plan está dividido en bloques que dejan la app funcionando.

### Ajustes al implementar (2026-12-11)

- **El middleware tampoco actúa en `POST /api/Users/login`** ni fuera de `/api` (el front publicado, las fotos). Con una cookie vieja de un usuario suspendido, el 403 del middleware impediría iniciar otra sesión; el login ya responde su propio 403 (A4).
- **Los conteos de la pantalla Clientes usan `IgnoreQueryFilters()`** y filtran a mano por `ClienteId`. Con un cliente elegido en el selector, el filtro global contaría solo las liquidaciones de ese cliente en todas las filas.
- **`IRegistroAcciones` tiene dos métodos:** `AgregarAsync` (la fila va en el `SaveChanges` de la acción, para EF) y `RegistrarAsync` (guarda enseguida y, si falla, lo deja en el log, para Identity). El registro se agrega antes de guardar: si el guardado falla (por ejemplo, un duplicado), tampoco queda la fila.
- **No hay fábrica de diseño de EF:** `dotnet ef` usa la configuración de la API. `ContextoCliente.Sistema()` lo usan `CuentaClara.Volumen` y los tests; los sembradores del arranque corren en un scope con `VerTodosLosClientes()`.
- **Volumen:** los 9 administradores sintéticos (además de `volumen.admin`) no tienen cliente, por la regla de A1. Los demás usuarios se reparten entre los 100 clientes. 4 de los 100 clientes quedan suspendidos, para medir el filtro `estado=suspendido`.
- **Migración:** escrita a mano sobre la que generó EF, que proponía borrar las filas de `CuentasContables`. Antes de aplicarla en local se hizo un backup `COPY_ONLY` de la base.
- **Front, decisiones que el spec no fijaba:**
  - En el menú de usuario, "Cambiar contraseña" va segundo, después de "Cerrar sesión".
  - El 403 del login (`cliente-suspendido` / `sin-cliente`) muestra en español el `message` de la API y en en/pt el texto traducido según el código, porque la API responde siempre en español.
  - Importar en "Todos" trae un selector de cliente dentro del estado vacío. Con una liquidación leída, cambiar de cliente pide confirmar ("Vas a perder la liquidación leída. ¿Cambiar de cliente igual?").
  - Plan de cuentas: el texto de solo lectura pasa a "No tenés permiso para editar el plan de cuentas.", y con `esModelo` una banda avisa que es el plan modelo.
  - "Agregar usuario" abre un `usuario-panel` dentro de la pantalla Clientes; al cerrarlo vuelve al panel del cliente.
  - Registro: el período por defecto es "Todo", y además de `?cliente=` acepta `?accion=`.
  - Después de restablecer una contraseña, la clave queda a la vista para copiarla, con un botón "Listo".
  - Por debajo de 1024 px el selector de cliente va en el sidebar, debajo del logo.
- **Panel trabado (encontrado en la prueba real):** si se tocaba otra fila mientras el botón de guardar mostraba el éxito (1,2 s), el botón desaparecía sin volver a `inicial` y `cliente-panel` quedaba con todas las acciones deshabilitadas. `usuario-panel` (SPEC 07) tenía el mismo patrón. Los dos dan ahora el guardado por cerrado cuando el modo cambia desde afuera, y descartan la respuesta de un guardado viejo. Lo cubre un test de `e2e/clientes.spec.ts`.
- **"Transition was skipped" en la consola:** cuando el interceptor redirige al login (401 o 403) en medio de la View Transition de otra navegación, el router de Angular 17.3 deja esa promesa rechazada sin capturar. Solo se ve en la consola; ya pasaba con el 401 y no se corrige en este spec.

## Verificación (2026-12-11)

No se corrió el agente `verificador-spec`.

**Verificado:**
- `dotnet test`: 540 tests pasan, incluidos los de `Clientes/`, `Seguridad/` y Registro. `Program.cs` sigue en Windows-1252 con CRLF.
- `npm run e2e`: 220 tests pasan (29 de `e2e/clientes.spec.ts`). Después de corregir el panel trabado, `clientes.spec.ts` y `pantallas.spec.ts` se volvieron a correr: 140 pasan, incluido el test nuevo, que falla sin la corrección.
- `npm run i18n:check` (509/509 en en y pt), `npm run build` de los 3 idiomas y `npx ng lint` sin errores.
- `CuentaClara.Volumen medir` sobre 100 clientes: las 27 consultas tienen un p95 de 300 ms o menos; la peor, la búsqueda en el registro, da 200 ms (`docs/rendimiento/volumen.md`).
- **Local, con curl contra la API real:**
  - CUIT inválido (400) y nombre repetido (409);
  - un usuario sin cliente se rechaza;
  - un usuario ignora el `X-Cliente-Id` de otro cliente;
  - liquidación, Excel y original de otro cliente dan 404;
  - el Admin con un cliente inexistente recibe 404 `cliente-inexistente`;
  - un cliente suspendido recibe 403 en cada pedido y en el login (con la contraseña mal, 401);
  - cambiar y restablecer la contraseña, con los errores en español;
  - un no Admin recibe 403 en Clientes, Registro y restablecer contraseña;
  - un cliente con usuarios no se borra (409).
- **Local, con Playwright sobre el front y la API reales (18 comprobaciones):**
  - el alta de cliente y de usuario desde `cliente-panel`, y "Operar como este cliente";
  - el mismo PDF guardado en dos clientes, y el Historial con un cliente elegido y en "Todos" (con la columna Cliente);
  - el aislamiento del usuario de cada cliente y su plan de cuentas propio;
  - suspender con la sesión abierta, el login suspendido y reactivar;
  - cambiar la contraseña desde el menú y restablecerla desde Usuarios;
  - el registro de 11 tipos de acción sin ninguna contraseña.

  Los clientes, usuarios, liquidaciones y filas de registro de prueba se borraron al terminar.
- **Base local después de la migración:** `qa.usuario` está en "Cliente de pruebas", `qa.admin` no tiene cliente, la liquidación existente es de "Cliente de pruebas" y el plan es igual al modelo (13 cuentas).
- **Azure:**
  - `ClientesSeparados` se aplicó con la app detenida (16:24:50 a 16:32:12 UTC);
  - la regla temporal `PcMigraciones` se borró: queda solo `PermitirServiciosAzure`;
  - el sitio sirve la versión nueva, y las rutas nuevas de la API piden sesión;
  - `admin` entra (rol `Admin`, sin cliente);
  - el plan sigue en F1 y la base con la oferta gratis;
  - Cost Management no muestra cargos en el mes.

**Pendiente de verificar (lo recorre el usuario en Azure):**
- Revisar "Cliente de pruebas" y pasar cada usuario a su cliente (o darle `Admin`).
- Crear un cliente y un usuario, importar el PDF de ejemplo con ese usuario y verlo en Historial; verlo como Admin en "Todos" y con el cliente elegido; suspender el cliente y comprobar que el usuario no entra; borrar o suspender lo de prueba.
- US$0,00 en Cost Management a las 24 horas.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Una consulta nueva se salta el filtro (`IgnoreQueryFilters`, SQL crudo o acceso directo a `LiquidacionConceptos` o `LiquidacionArchivos`) y muestra datos de otro cliente | Los tests de `Clientes/` prueban cada endpoint con el id del otro cliente. `IgnoreQueryFilters` solo se usa en el sembrador y en `Volumen`. |
| Con `VerTodos`, el plan de cuentas de la vista previa o del Excel mezcla los planes de todos los clientes | La consulta del plan filtra explícitamente por el `ClienteId` de la liquidación, y un test lo cubre con el Admin en "Todos". |
| El Admin importa o corrige en el cliente equivocado | El selector se pinta distinto con un cliente elegido, el asistente dice "Vas a importar para {cliente}", y en "Todos" no se puede importar. |
| EF InMemory no valida los filtros traducidos a SQL ni los índices nuevos | `CuentaClara.Volumen` mide contra SQL Server, y la prueba local real corre contra la base de desarrollo. |
| La consulta del middleware en cada pedido suma tiempo o CPU en F1 | Es una búsqueda por clave primaria con un join. `medir` vigila el p95, que incluye el middleware. |
| La migración falla a mitad en Azure | La app está detenida; se anota la hora antes y se restaura la base a ese punto (incluido en la base gratis). |
| Un usuario de Azure sin rol queda en "Cliente de pruebas" sin que nadie lo sepa | La guía de D2 pide revisar la pantalla Clientes después de migrar y mover o borrar esos usuarios. |
| Vender sobre F1 y la base gratis: 60 minutos de CPU por día, arranque en frío y pausa de la base | Sirve para las primeras pruebas con clientes. El ambiente de producción y salir de F1 van en otro spec, antes de tener clientes que dependan de la app. |
| Las fotos de perfil se ven sin login si se conoce la URL | Los nombres de archivo no son adivinables. Fotos privadas quedan fuera de alcance. |
| Un cambio de rol (por ejemplo, sacarle `Admin` a alguien) recién rige con un nuevo login | Ya pasa hoy (SPEC 06). El cliente sí rige enseguida, porque se lee de la base. |

## Lo que **no** está en este spec

- Facturación, planes, precios y límites por cliente.
- Que un cliente administre sus propios usuarios.
- Que los usuarios de un cliente borren liquidaciones.
- Recuperar la contraseña o invitar por email.
- Cerrar las sesiones abiertas al cambiar la contraseña.
- Registro visible para los clientes, y registro de logins y lecturas.
- Purga del registro de acciones.
- Marca propia por cliente.
- Una base por cliente.
- Exportar o borrar todos los datos de un cliente.
- Roles personalizados con permisos.
- Fotos de perfil privadas.
- Ambiente de producción separado y salir del plan F1.
- Política de cookies y términos completos.

Cada uno de esos puntos, si se hace, va en su propio spec.
