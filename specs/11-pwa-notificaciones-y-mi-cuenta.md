# SPEC 11 — App instalable, notificaciones y Mi cuenta

> **Estado:** Implementado
> **Depende de:** SPEC 04, SPEC 06, SPEC 07, SPEC 08, SPEC 09, SPEC 10
> **Fecha:** 2026-12-11
> **Objetivo:** Convertir CuentaClara en una app instalable (PWA) que abre sin conexión y avisa cuando hay una versión nueva, con un centro de notificaciones y notificaciones push de lo que pasa en cada cliente, y una pantalla "Mi cuenta" donde cada usuario edita su perfil y elige qué avisos recibir.

## Por qué existe este spec

El usuario pidió "agregar PWA y otras cosas que falten para que la app esté completa, notificaciones, etc., sin preguntarme". Las decisiones se tomaron revisando el código (ver "Decisiones").

Lo que falta hoy:

- **No es una PWA completa.** El manifest y los íconos existen (SPEC 04), pero no hay service worker:
  - sin conexión, la app no abre;
  - después de publicar en Azure, nadie se entera de que hay una versión nueva;
  - el `scope` del manifest es `./`: instalada desde `/es/`, cambiar de idioma lleva a `/en/`, fuera de la app instalada;
  - la API sirve `index.html` sin `Cache-Control`, así que el navegador puede guardarlo con una heurística.
- **No hay notificaciones.**
  - Los usuarios de un cliente no se enteran de que un compañero importó una liquidación.
  - El administrador no se entera de los conceptos sin clasificar (señal de un formato o una regla que falta) si no recorre el Historial de cada cliente.
  - Nadie avisa cuando un administrador restablece una contraseña.
  - El administrador no tiene cómo avisarles algo a sus clientes (mantenimiento, novedades).
- **El usuario no ve ni corrige sus datos.** El menú de usuario solo tiene "Cambiar contraseña" y "Cerrar sesión". `pages/user-profile` es de la plantilla y no tiene ruta.
- **Restos de la plantilla en la API:**
  - `WeatherForecastController` responde `GET /WeatherForecast` sin sesión;
  - `GET /api/Users/debug-auth` decodifica la cookie y devuelve los claims del token;
  - `GET /api/Users/UserLoggedIn` no lo usa el front.

## Alcance

**Incluido:**

PWA
- **P1 — Service worker de Angular.**
  - Dependencia `@angular/service-worker` 17 (la misma versión mayor que el resto de Angular).
  - `packages/angular/ngsw-config.json`, activado solo en la configuración `production` de `angular.json`. Así lo llevan los 3 idiomas de `npm run build`; `ng serve` y la configuración `e2e` no registran ningún service worker.
  - `ServiceWorkerModule.register('ngsw-worker.js', { enabled: environment.production, registrationStrategy: 'registerWhenStable:30000' })` en `AppModule`.
  - Un service worker por idioma: `/es/ngsw-worker.js` con scope `/es/`, y lo mismo en `en` y `pt`.
  - Grupos:
    - `app` (`installMode: prefetch`): `index.html`, `manifest.webmanifest`, `favicon.ico`, `favicon.svg`, `*.js` y `*.css` (incluye `theme-light.css` y `theme-dark.css`);
    - `activos` (`installMode: lazy`, `updateMode: prefetch`): `assets/**` y `media/**` (fuentes).
  - Sin `dataGroups`: no se cachea nada de `/api` ni de `/uploads`.
- **P2 — La API no pasa por el service worker.** Con el service worker activo (`environment.production`), `auth.interceptor.ts` agrega el encabezado `ngsw-bypass: true` a los pedidos a `${environment.apiUrl}/api/`. El service worker de Angular los deja pasar sin tocarlos.
- **P3 — Manifest.**
  - `src/manifest.webmanifest` suma:
    - `"id": "/"` y `"scope": "../"` (los dos resuelven a la raíz del sitio): una sola app instalada para los 3 idiomas;
    - `"categories": ["business", "finance"]`;
    - `shortcuts` a Importar (`./#/liquidaciones/importar`) y a Historial (`./#/liquidaciones/historial`), con `icon-192.png`.
  - `start_url` sigue en `./` (la carpeta del idioma).
  - `tools/postbuild.mjs` escribe el nombre de los atajos en cada idioma, con las claves nuevas `atajoImportar` y `atajoHistorial` de `tools/seo/meta.json`. Falla si falta alguna.
  - `npm run brand` genera además `assets/icons/badge-96.png`: el símbolo en blanco sobre fondo transparente, para la barra de estado de Android.
- **P4 — `index.html`.** Suma `<meta name="mobile-web-app-capable" content="yes">`, `<meta name="apple-mobile-web-app-title" content="CuentaClara">` y `<meta name="apple-mobile-web-app-status-bar-style" content="default">`, fuera del bloque `cc-splash`.
- **P5 — Banda de estado de la app.**
  - `cc-banda-app` (`components/utils/banda-app`), entre el toolbar y `main.content` del layout interno. No aparece en `/auth/*` ni en `#/cookies`.
  - **Sin conexión.**
    - Viene de `ConexionService` (`core/pwa/conexion.service.ts`, `enLinea$` desde `navigator.onLine` y los eventos `online` / `offline`).
    - Texto: "Sin conexión. Podés recorrer la app, pero nada se guarda hasta que vuelva.", con `role="status"`.
    - Se va sola al volver la conexión.
  - **Versión nueva.**
    - Viene de `ActualizacionesService` (`core/pwa/actualizaciones.service.ts`, sobre `SwUpdate`).
    - Con `VERSION_READY`: "Hay una versión nueva de CuentaClara." y el botón secundario "Actualizar", que llama a `activateUpdate()` y recarga la página.
    - No recarga sola: no se pierde una importación a medio revisar.
    - Busca actualizaciones cada 30 minutos con la pestaña visible y al volver a la pestaña.
    - Con `unrecoverable`: "La app necesita recargarse para seguir funcionando." y el botón "Recargar".
  - Si están las dos, "Sin conexión" va primero.
- **P6 — Instalar.**
  - `core/pwa/instalacion.ts`: `escucharInstalacion()` se llama en `main.ts` antes del bootstrap.
    - Guarda el evento `beforeinstallprompt` (con `preventDefault()`) y escucha `appinstalled`.
    - Expone `instalable$`, `instalada()` (`display-mode: standalone` o `navigator.standalone`) e `instalar()`.
  - El menú de usuario suma "Instalar app" (ícono `download`), visible solo con `instalable$` en `true`. Al aceptar: `avisar('CuentaClara quedó instalada.', 'exito')`.
  - Eventos tipados nuevos en `analytics-events.ts`:
    - `pwa_instalar` (`resultado`: `aceptada` | `rechazada`);
    - `push_activar` (`resultado`: `activado` | `denegado` | `error`).
- **P7 — Caché HTTP en la API.** `OnPrepareResponse` del `UseStaticFiles` del front, en `Program.cs`:
  - `Cache-Control: no-cache` para `index.html`, `ngsw.json`, `ngsw-worker.js`, `safety-worker.js`, `worker-basic.min.js` y `manifest.webmanifest`;
  - `Cache-Control: public, max-age=31536000, immutable` para los `.js` y `.css` con hash en el nombre (los de `outputHashing: all`);
  - el manifest sale con `Content-Type: application/manifest+json` (si el `FileExtensionContentTypeProvider` no lo trae, se agrega).

Notificaciones (API)
- **N1 — Modelo.**
  - Entidades nuevas en `Domain/Entities/Notificaciones` (ver "Modelo de datos"), tablas `Notificaciones`, `SuscripcionesPush` y `NotificacionesSilenciadas`, migración `Notificaciones`.
  - Las 3 tablas tienen FK a `Users` con `ON DELETE CASCADE`: borrar un usuario borra sus notificaciones, suscripciones y tipos silenciados.
  - Una notificación es de un usuario (una fila por destinatario). No lleva el filtro global de cliente: todas las consultas filtran por el usuario de la sesión (claim `NameId`). Un Admin ve sus notificaciones con cualquier cliente elegido.
  - `TipoAccion` suma `AnuncioEnviado` y `PerfilEditado`.
- **N2 — Qué genera notificaciones.**

  | Tipo | Cuándo | Destinatarios | Enlace |
  | --- | --- | --- | --- |
  | `LiquidacionNueva` | Se guarda una liquidación | Usuarios del cliente de la liquidación, menos quien la guardó | `/liquidaciones/historial?id={liquidacionId}` |
  | `ConceptosSinClasificar` | Se guarda una liquidación con `ConceptosSinClasificar > 0` | Los Admin, menos quien la guardó | `/liquidaciones/historial?id={liquidacionId}&cliente={clienteId}` |
  | `LiquidacionBorrada` | Se borra una liquidación | Usuarios del cliente de la liquidación | `/liquidaciones/historial` |
  | `ClienteReactivado` | Se reactiva un cliente | Usuarios de ese cliente | `/liquidaciones/importar` |
  | `ClaveCambiada` | El usuario cambia su contraseña, o un Admin se la restablece | El dueño de la cuenta | `/mi-cuenta` |
  | `Anuncio` | Un Admin envía un anuncio | Usuarios del cliente elegido, o de todos los clientes activos | Sin enlace |

  - Recategorizar un concepto y editar el plan de cuentas no generan notificaciones.
  - `INotificador` (`Application/Notificaciones`) arma las notificaciones. Los destinatarios salen de `INotificacionRepository.UsuariosDelClienteAsync(clienteId, excepto)` y `AdministradoresAsync(excepto)`.
  - En las acciones de EF (liquidaciones, clientes, anuncios), las notificaciones van en el mismo `SaveChanges` que la acción, como `IRegistroAcciones.AgregarAsync`. Si la acción falla, no queda ninguna.
  - En las de Identity (`ClaveCambiada`), se guardan después del éxito; si fallan, solo se registra en el log.
  - `datos` lleva solo lo necesario para el texto: procesadora, número, cantidad de pendientes, nombre de quien la guardó y del cliente, y el título y el mensaje del anuncio. Nunca importes, CUIT ni nombres de archivo.
- **N3 — `NotificacionesController`** (`[Authorize]` en cada acción; los anuncios, `[Authorize(Roles = NombresRoles.Admin)]`):
  - `GET /api/Notificaciones?skip&take` → `{ items, total, noLeidas }`, de la más nueva a la más vieja. `take` de 1 a 50 (20 por defecto). No acepta `orden`.
  - `GET /api/Notificaciones/no-leidas` → `{ cantidad }`.
  - `POST /api/Notificaciones/{id}/leida` → 200, también si ya estaba leída. La de otro usuario → 404.
  - `POST /api/Notificaciones/leidas` → marca todas → `{ marcadas }`.
  - `POST /api/Notificaciones/anuncios` → `{ destinatarios }`.
    - Body `{ titulo, mensaje, clienteId }`; `clienteId` `null` es "todos los clientes activos".
    - Título de 1 a 80 caracteres y mensaje de 1 a 500; si no → 400.
    - Cliente inexistente → 404; cliente suspendido → 409 "El cliente está suspendido.".
    - Deja `AnuncioEnviado` en el registro (título y cantidad de destinatarios, sin el mensaje).
  - Mensajes en `Application/Comun/MensajesNotificaciones`.
- **N4 — Purga.** `PurgadorNotificaciones` (Infrastructure) corre en segundo plano (`ServicioPurgaNotificaciones`), un minuto después de arrancar y después cada 24 horas:
  - borra las notificaciones de más de 90 días (con el índice `IX_Notificaciones_FechaUtc`) y las suscripciones sin uso en 30 días;
  - no demora el arranque;
  - si la base no responde, registra el error y lo intenta en la vuelta siguiente.

Push
- **E1 — Configuración.**
  - Claves `Push:ClavePublica`, `Push:ClavePrivada` y `Push:Asunto` (una URL `https://` o un `mailto:`), vacías en `appsettings.json`.
  - En desarrollo van en `dotnet user-secrets`; en Azure, en las variables `Push__ClavePublica`, `Push__ClavePrivada` y `Push__Asunto`.
  - Si falta alguna, el push queda apagado: la API arranca igual (no usa `RequireSetting`), registra un aviso en el log y `preferencias` responde `pushHabilitado: false`.
  - `node tools/push/generar-claves.mjs` (raíz del repo, solo `node:crypto`) imprime un par VAPID P-256 en base64url y los comandos `dotnet user-secrets set` para usarlo.
- **E2 — Envío.**
  - NuGet `Lib.Net.Http.WebPush` (MIT) en Infrastructure, detrás de `IEnviadorPush` (Application), así los tests usan uno falso.
  - Cola en memoria: `ColaPush` (singleton, `Channel<long>` de ids de notificación) y `ServicioEnvioPush : BackgroundService`. La acción no espera a los servicios push.
  - `NotificacionesGuardadasInterceptor : SaveChangesInterceptor` junta las `Notificacion` agregadas en `SavingChanges` y encola sus ids en `SavedChanges`. Se registra con `AddInterceptors` en `AddDbContext`.
  - Por cada notificación, se envía a cada suscripción del destinatario, salvo que:
    - el tipo esté silenciado por el usuario (`ClaveCambiada` no se puede silenciar);
    - el usuario sea de un cliente suspendido;
    - la suscripción no se use hace más de 30 días.
  - Hasta 4 envíos a la vez, con TTL de 24 h.
  - Una respuesta 404 o 410 del servicio push borra la suscripción. Otro error se registra en el log, sin reintentos.
- **E3 — Contenido.**
  - Formato del service worker de Angular (ver "Modelo de datos"):
    - `tag` `cc-{id}`;
    - `icon` `assets/icons/icon-192.png` y `badge` `assets/icons/badge-96.png`;
    - al tocarla, `navigateLastFocusedOrOpen` con `./#{enlace}` más `notificacion={id}`;
    - sin enlace, `focusLastFocusedOrOpen` con `./`.
  - Título y texto en el idioma de la suscripción, desde `Application/Notificaciones/TextosPush` (es, en y pt). Usan las mismas palabras que el front.
- **E4 — Suscripciones y preferencias** (`NotificacionesController`, `[Authorize]`):
  - `GET /api/Notificaciones/preferencias` → `{ pushHabilitado, clavePublica, silenciadas }`.
  - `PUT /api/Notificaciones/preferencias` → body `{ silenciadas }`. Incluir `ClaveCambiada` → 400.
  - `PUT /api/Notificaciones/suscripciones` → body `{ endpoint, p256dh, auth, idioma }`.
    - Crea o actualiza por `EndpointHash` y renueva `UltimoUsoUtc`.
    - Si el endpoint era de otro usuario (equipo compartido), pasa al de la sesión.
    - Con el push apagado, un endpoint que no es `https://`, más de 2048 caracteres o un idioma que no es `es`, `en` ni `pt` → 400.
  - `POST /api/Notificaciones/suscripciones/baja` → body `{ endpoint }`. Borra la suscripción si es del usuario. Responde 200 aunque no exista.
  - `POST /api/Notificaciones/suscripciones/prueba` → body `{ endpoint }`.
    - Envía en el momento una notificación de prueba a esa suscripción, sin guardarla: "Las notificaciones de CuentaClara funcionan en este dispositivo.".
    - Si el servicio push la rechaza → 400 "No se pudo enviar la notificación de prueba.".

Notificaciones (front)
- **F1 — Campana.**
  - `cc-centro-notificaciones` (`components/library/centro-notificaciones`) va en `.cc-toolbar-acciones`, antes del selector de idioma.
  - Es un botón terciario de solo ícono (`belloutline`) de 32 px.
  - `aria-label`: "Notificaciones" o "Notificaciones: {n} sin leer".
  - Insignia con la cantidad (1 a 9, y "9+" desde 10), oculta con 0.
  - Estado en `core/notificaciones/notificaciones.service.ts` (`noLeidas$`).
    - Consulta `no-leidas` cada 60 s solo con la pestaña visible **y** con actividad del usuario (puntero, teclado, rueda o toque) en los últimos 10 minutos. Así, una pestaña abierta y quieta deja que la base gratis se pause.
    - Consulta enseguida (con 15 s como mínimo entre consultas) al volver la actividad, al volver a la pestaña, al volver la conexión y con cada `SwPush.messages`.
    - El intervalo corre fuera de la zona de Angular (`runOutsideAngular`), así la app queda estable y el service worker se registra.
    - Se corta al cerrar sesión.
  - Con la app instalada, el ícono muestra la cantidad sin leer con `navigator.setAppBadge` (y `clearAppBadge` con 0), donde el navegador lo permita.
- **F2 — Panel.**
  - `dx-popover` anclado a la campana, de 380 px de ancho (100vw − 16 px como máximo) y 480 px de alto como máximo, con scroll interno.
  - Arriba: el título "Notificaciones" y "Marcar todas como leídas" (terciario, deshabilitado sin no leídas).
  - Lista de la más nueva a la más vieja, de a 20, con "Cargar más" (secundario) al final. Cada ítem tiene:
    - el ícono del tipo;
    - el texto;
    - el tiempo relativo (`Intl.RelativeTimeFormat` en el idioma de la app; desde 7 días, `formatFecha`);
    - un punto esmeralda y el texto en semibold si no está leída.
  - Un anuncio muestra el título en semibold y el mensaje debajo, como texto plano (sin HTML).
  - Al tocar un ítem: se marca como leído (de forma optimista), se cierra el panel y se navega al enlace.
    - Si es un Admin y el enlace trae un `cliente` distinto del elegido, antes cambia el selector a ese cliente con `ClienteSeleccionadoService.elegir()`.
    - Si una guardia frena el cambio (Importar con una liquidación leída y el usuario cancela), no navega.
  - Si el panel no tiene notificaciones, muestra `cc-estado-vacio` (`vacio`) con "No tenés notificaciones.". Si falla la carga, muestra el estado `error` con "Reintentar".
  - Al abrir, el foco va al primer ítem. Esc cierra y devuelve el foco a la campana.
  - Abrir una ruta con `notificacion={id}` (desde la notificación del sistema) la marca como leída y quita el parámetro con `replaceUrl`.
- **F3 — Textos** en `core/notificaciones/textos-notificacion.ts`, con `$localize`. Van en singular y plural para los pendientes:

  | Tipo | Texto (es) |
  | --- | --- |
  | `LiquidacionNueva` | "{autor} importó la liquidación N.º {numero} de {procesadora}." Y si tiene pendientes: "Tiene 1 concepto sin clasificar." o "Tiene {n} conceptos sin clasificar." |
  | `ConceptosSinClasificar` | "{cliente}: la liquidación N.º {numero} de {procesadora} tiene {n} conceptos sin clasificar." (o "1 concepto sin clasificar") |
  | `LiquidacionBorrada` | "CuentaClara borró la liquidación N.º {numero} de {procesadora}." |
  | `ClienteReactivado` | "La cuenta de {cliente} volvió a estar activa." |
  | `ClaveCambiada` | "Se cambió la contraseña de tu cuenta. Si no fuiste vos, avisá a CuentaClara." |
  | `Anuncio` | El título y el mensaje que escribió el administrador. No se traducen. |

  En push, los títulos son "Liquidación nueva", "Conceptos sin clasificar", "Liquidación borrada", "Cuenta reactivada", "Contraseña cambiada" y el título del anuncio.
- **F4 — Anuncios (Admin).**
  - Botón secundario "Enviar anuncio" (ícono `message`) en el encabezado de Clientes, al lado del primario "Agregar cliente".
  - Abre `anuncio-popup` (`components/library/anuncio-popup`):
    - "Para": "Todos los clientes activos" o un cliente activo. Por defecto, el cliente elegido en el toolbar, o todos.
    - "Título" y "Mensaje" (`dx-text-area` con contador).
    - Pie `[Cancelar] [Enviar]`, con `cc-boton-estado`.
  - Con "Todos los clientes activos", antes de enviar pide `confirmar({ titulo: 'Enviar a todos los clientes', accion: 'Enviar' })`.
  - Al terminar: `avisar('Anuncio enviado a {n} usuarios.', 'exito')`.

Mi cuenta
- **M1 — Ruta.**
  - `/mi-cuenta` (`pages/mi-cuenta`), con `AuthGuardService`, para cualquier rol.
  - Es el primer ítem del menú de usuario: "Mi cuenta" (ícono `user`). "Cambiar contraseña" y "Cerrar sesión" siguen.
  - `ItemNavegacion` suma `fueraDelMenu`. El ítem `mi-cuenta` lo lleva: `ubicacion()` muestra "Mi cuenta" en el toolbar y `navegacionPara()` no lo pasa al sidebar.
- **M2 — Pantalla.** `cc-encabezado-pagina` "Mi cuenta" y 4 tarjetas en una columna de 720 px como máximo:
  1. **Perfil.**
     - Se editan la foto (`form-photo`), el nombre, el apellido y el teléfono.
     - Usuario, email, empresa (`clienteNombre`) y roles se ven y no se editan.
     - "Guardar" es el primario, con `cc-boton-estado`. Al guardar, `SesionService.establecer()` refresca el avatar y el nombre del toolbar.
  2. **Seguridad.** "Cambiar contraseña" (secundario) abre el `cambiar-clave-popup` que ya existe.
  3. **Notificaciones.**
     - Switch "Notificaciones en este dispositivo". Según el caso, en su lugar va un texto:
       - sin service worker o sin Push API (también con `ng serve`): "Este navegador no permite notificaciones push.";
       - con `pushHabilitado: false`: "Las notificaciones push no están configuradas en el servidor.";
       - con el permiso denegado: "Bloqueaste las notificaciones de CuentaClara. Habilitalas desde la configuración del navegador.";
       - en iPhone o iPad sin la app instalada: "En iPhone y iPad, primero instalá la app: Compartir → Agregar a inicio.".
     - Con el switch prendido aparece "Enviar una de prueba" (terciario).
     - Debajo, qué tipos llegan como push, con una casilla por tipo. Solo se ven los que le tocan al rol:
       - Cliente: `LiquidacionNueva`, `LiquidacionBorrada`, `ClienteReactivado` y `Anuncio`;
       - Admin: `ConceptosSinClasificar`;
       - los dos: `ClaveCambiada`, marcada y deshabilitada, con la nota "Siempre se avisa.".
     - Cada cambio se guarda con `PUT preferencias`.
     - Nota: "En la campana vas a ver todas, aunque no lleguen como push.".
  4. **App.**
     - Con `instalable$`: botón "Instalar app".
     - Ya instalada: "Estás usando la app instalada.".
     - En Safari de iPhone y iPad: "En Safari, tocá Compartir y después Agregar a inicio.".
     - En otro caso: "Si tu navegador lo permite, buscá Instalar en su menú.".
- **M3 — `PUT /api/Users/me`** (`[Authorize]`, cualquier rol).
  - Body `ActualizarPerfilDto { firstName, lastName, phoneNumber, imageUrl }`, con las mismas validaciones de esos campos que en `UpdateUserDto`. Devuelve el `UserDto`.
  - Usuario, email, roles y cliente siguen siendo solo del Admin (el DTO no los trae).
  - Deja `PerfilEditado` en el registro.
- **M4 — Push en el front** (`core/notificaciones/push.service.ts`, sobre `SwPush`).
  - **Activar:** `requestSubscription({ serverPublicKey })`, que pide el permiso, y después `PUT suscripciones` con el idioma de la app. Guarda `localStorage['cc-push'] = '1'`.
  - **Desactivar:** `unsubscribe()`, `suscripciones/baja` y borra `cc-push`.
  - **Al cargar la app con sesión:** si el service worker del idioma tiene una suscripción, la renueva con `PUT suscripciones`, una vez por carga.
  - **La suscripción sigue al idioma.** Con `cc-push` en `1` y sin suscripción en el service worker de este idioma:
    1. busca las de los otros idiomas con `navigator.serviceWorker.getRegistrations()`;
    2. las da de baja (en el navegador y en la API);
    3. se suscribe con el de este idioma.
  - **Cerrar sesión:** antes de `POST /api/Users/logout` da de baja la suscripción del dispositivo (con 2 s como máximo, sin frenar el logout si falla) y borra `cc-push`.
  - **Sesión vencida (401):** no da de baja (ya no hay sesión). La API deja de enviarle a los 30 días sin uso.

Limpieza
- **L1 —** Se borran `WeatherForecastController` y el modelo `WeatherForecast`.
- **L2 —** Se borran `GET /api/Users/debug-auth` y `GET /api/Users/UserLoggedIn`. El front no los usa.

Impeccable
- **I1 —** `critique`, `audit` y `detect --json` de Mi cuenta y del panel de notificaciones (con la banda de estado visible). Se corren en claro y en oscuro, a 1440×900 y a 390×844, antes del pulido y después. Los resultados van en la sección "SPEC 11" de `docs/impeccable/auditoria.md`.

Local y Azure
- **Z1 — Prueba real local.**
  - `SITE_URL=https://localhost:7062 npm run build`.
  - La API sirve ese build con `dotnet run --project CuentaClaraAPI --launch-profile https -- --webroot <ruta de packages/angular/build>` y con `Uploads:Ruta` en la carpeta de siempre. Así el front y la API comparten origen, como en Azure (`environment.prod.ts` usa `apiUrl: ''`).
  - Claves push de desarrollo en `user-secrets`.
  - Se recorre en Chrome y Edge, con `qa.admin` y con 2 usuarios de un mismo cliente de prueba.
  - Los datos de prueba se borran al terminar.
- **Z2 — Azure**, recién cuando pasan los criterios locales. Mismo procedimiento que el SPEC 09:
  1. anotar la hora;
  2. abrir la regla temporal de firewall;
  3. aplicar `dotnet ef database update` (migración `Notificaciones`);
  4. borrar la regla;
  5. configurar `Push__ClavePublica`, `Push__ClavePrivada` y `Push__Asunto` con claves propias de Azure;
  6. correr `tools/despliegue/publicar-azure.ps1`.

  No hace falta detener la app: la migración solo agrega tablas.

Documentación y ramas
- **D1 — `docs/operacion/pwa-y-notificaciones.md`:**
  - generar y configurar las claves VAPID (local y Azure);
  - probar la PWA en local (Z1);
  - instalar en Android, iPhone, Windows y macOS;
  - qué genera cada notificación;
  - problemas comunes: permiso bloqueado, "No molestar" de Windows, iPhone sin la app instalada;
  - cómo desactivar un service worker roto con `safety-worker.js`.
- **D2 — `CLAUDE.md`:** sección "PWA, notificaciones y Mi cuenta (SPEC 11)", y actualización de los comandos (`e2e:pwa`, claves push), de "Consentimiento y analítica" (`cc-push` se borra al salir) y de "Build, SEO y e2e" (service worker).
- **D3 — `PRODUCT.md`:** en "Platform", web instalable (PWA).
- **R1 — Ramas.** Integrar `spec-11-pwa-notificaciones-y-mi-cuenta` a `main` como los specs anteriores, hacer `git push` y borrar la rama local y la remota. Al final, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.

**Fuera de alcance (para specs futuros):**

- Recuperar la contraseña por email, y cualquier envío de emails (necesita un proveedor de correo).
- Notificaciones por email, WhatsApp o SMS.
- Recordatorios programados (por ejemplo, "hace 7 días que tenés pendientes"): sin Always On, el plan F1 no garantiza tareas programadas.
- Tiempo real con SignalR o WebSockets: se usa un sondeo de 60 s.
- Trabajar con datos sin conexión: ver liquidaciones guardadas, importar, colas de cambios o Background Sync. Sin conexión, la app solo abre y avisa.
- Notificar recategorizaciones o cambios del plan de cuentas.
- Una pantalla completa de notificaciones con filtros.
- Las capturas (`screenshots`) del manifest y publicar en tiendas (TWA, Microsoft Store).
- Cambiar el usuario, el email, los roles o el cliente desde Mi cuenta.
- Cambiar los textos de marca y SEO ("Conciliación bancaria para empresas").
- Un `theme-color` que siga el tema elegido.
- Medir las notificaciones con `CuentaClara.Volumen`.
- Las pantallas de la plantilla.

## Modelo de datos

```csharp
// Domain/Entities/Notificaciones
public enum TipoNotificacion
{
    LiquidacionNueva, ConceptosSinClasificar, LiquidacionBorrada, ClienteReactivado, ClaveCambiada, Anuncio,
}

public class Notificacion                       // tabla Notificaciones
{
    public long Id { get; set; }
    public string UsuarioId { get; set; } = null!;   // destinatario, FK a Users (cascade)
    public TipoNotificacion Tipo { get; set; }       // string en la base
    public DatosNotificacion Datos { get; set; } = new(); // JSON, nvarchar(2000)
    public string? Enlace { get; set; }              // ruta del front sin '#': "/liquidaciones/historial?id=…"
    public DateTime FechaUtc { get; set; }
    public DateTime? LeidaUtc { get; set; }
}

public sealed class DatosNotificacion           // todo opcional; solo lo que usa el texto
{
    public Guid? LiquidacionId { get; set; }
    public string? Procesadora { get; set; }
    public string? Numero { get; set; }
    public int? Pendientes { get; set; }
    public string? Autor { get; set; }
    public Guid? ClienteId { get; set; }
    public string? Cliente { get; set; }
    public bool? PorAdmin { get; set; }
    public string? Titulo { get; set; }              // Anuncio, hasta 80
    public string? Mensaje { get; set; }             // Anuncio, hasta 500
}

public class SuscripcionPush                    // tabla SuscripcionesPush
{
    public long Id { get; set; }
    public string UsuarioId { get; set; } = null!;   // FK a Users (cascade)
    public string Endpoint { get; set; } = null!;    // nvarchar(2048)
    public string EndpointHash { get; set; } = null!; // SHA-256 hex del endpoint, char(64), único
    public string P256dh { get; set; } = null!;
    public string Auth { get; set; } = null!;
    public string Idioma { get; set; } = "es";       // es | en | pt
    public DateTime CreadaUtc { get; set; }
    public DateTime UltimoUsoUtc { get; set; }
}

public class NotificacionSilenciada             // tabla NotificacionesSilenciadas, PK (UsuarioId, Tipo)
{
    public string UsuarioId { get; set; } = null!;
    public TipoNotificacion Tipo { get; set; }       // solo afecta al push
}
```

Índices:
- `Notificaciones (UsuarioId, FechaUtc DESC, Id DESC)`, para el listado;
- `Notificaciones (UsuarioId) WHERE LeidaUtc IS NULL` (filtrado), para el contador;
- `SuscripcionesPush (EndpointHash)` único, y `SuscripcionesPush (UsuarioId)`.

El hash existe porque un índice de SQL Server admite 900 bytes como máximo, y los endpoints pueden pasar de 450 caracteres.

```csharp
// TipoAccion suma: AnuncioEnviado, PerfilEditado
// DTOs (Application/DTOs/Notificaciones y DTOs/ActualizarPerfilDto)
NotificacionDto            { Id, Tipo, Datos, Enlace, Fecha, Leida }
PaginaNotificacionesDto    { Items, Total, NoLeidas }
NuevoAnuncioDto            { Titulo, Mensaje, ClienteId? }
SuscripcionPushDto         { Endpoint, P256dh, Auth, Idioma }
PreferenciasNotificacionDto { PushHabilitado, ClavePublica?, Silenciadas }
ActualizarPerfilDto        { FirstName, LastName, PhoneNumber, ImageUrl? }
```

```json
// appsettings.json (vacías; user-secrets en desarrollo, Push__* en Azure)
"Push": { "ClavePublica": "", "ClavePrivada": "", "Asunto": "" }
```

```json
// Payload push (formato del service worker de Angular)
{
  "notification": {
    "title": "Liquidación nueva",
    "body": "Ana Pérez importó la liquidación N.º 000123 de Payway. Tiene 2 conceptos sin clasificar.",
    "icon": "assets/icons/icon-192.png",
    "badge": "assets/icons/badge-96.png",
    "tag": "cc-4821",
    "lang": "es",
    "data": {
      "notificacionId": 4821,
      "onActionClick": {
        "default": {
          "operation": "navigateLastFocusedOrOpen",
          "url": "./#/liquidaciones/historial?id=…&notificacion=4821"
        }
      }
    }
  }
}
```

```ts
// core/notificaciones/notificaciones.models.ts
export type TipoNotificacion =
  'LiquidacionNueva' | 'ConceptosSinClasificar' | 'LiquidacionBorrada' | 'ClienteReactivado' | 'ClaveCambiada' | 'Anuncio';
export interface INotificacion {
  id: number; tipo: TipoNotificacion; datos: IDatosNotificacion; enlace: string | null; fecha: string; leida: boolean;
}
export interface IPaginaNotificaciones extends IPagina<INotificacion> { noLeidas: number; }

// ItemNavegacion (app-navigation.ts) suma: fueraDelMenu?: boolean
```

- `localStorage['cc-push']`: `'1'` si este dispositivo tiene el push activo. Se borra al cerrar sesión.
- `tools/seo/meta.json` suma `atajoImportar` y `atajoHistorial` en los 3 idiomas.
- Estilos nuevos (globales, por el budget de 10 kB por componente): `theme/styles/_notificaciones.scss` (campana, panel, banda y Mi cuenta).

## Plan de implementación

Cada paso deja la API y `npm start` funcionando, y los tests en verde.

**A. API**

1. **Limpieza (L1, L2).** Borrar `WeatherForecastController`, `WeatherForecast.cs`, `debug-auth` y `UserLoggedIn`, y ajustar los tests de reflexión de `CuentaClara.Tests/Seguridad`.
2. **Modelo (N1).** Entidades, Fluent API en `ApplicationDbContext`, migración `Notificaciones` y los `TipoAccion` nuevos. `dotnet ef database update` en la base de desarrollo.
3. **Generar notificaciones (N2).** `INotificador`, el repositorio de destinatarios y las llamadas desde `LiquidacionService` (guardar y borrar), `ClienteService` (reactivar) y `UserService` (contraseñas). Tests en `CuentaClara.Tests/Notificaciones/`.
4. **Lectura y anuncios (N3).** `NotificacionesController`, `MensajesNotificaciones` y `AnuncioEnviado`. Tests del servicio y de permisos.
5. **Purga (N4).** `PurgadorNotificaciones` al arrancar, con su test.
6. **Push (E1–E4).**
   - Configuración, `IEnviadorPush` con `Lib.Net.Http.WebPush`, `ColaPush`, `ServicioEnvioPush`, el interceptor y `TextosPush`.
   - Suscripciones, preferencias y prueba.
   - `tools/push/generar-claves.mjs`.
   - Tests con un enviador falso.
7. **Perfil (M3).** `PUT /api/Users/me` y `PerfilEditado`, con tests.
8. **Caché HTTP (P7)** en `Program.cs`, conservando Windows-1252 y CRLF.

**B. Front**

9. **Service worker y manifest (P1–P4).**
   - Dependencia, `ngsw-config.json`, `angular.json` y `AppModule`.
   - `ngsw-bypass` en el interceptor.
   - Manifest, `postbuild.mjs`, `meta.json` e `index.html`.
   - Ícono `badge-96.png` en `npm run brand`.
   - Comprobación: `SITE_URL=http://localhost:8080 npm run build` y `npm run serve:build` muestran el service worker activo en `/es/`.
10. **Banda de estado (P5):** `ConexionService`, `ActualizacionesService` y `cc-banda-app`.
11. **Instalar (P6):** `instalacion.ts`, el ítem del menú y los eventos de analítica.
12. **Centro de notificaciones (F1–F3):** servicio, campana, panel y textos.
13. **Anuncios (F4):** `anuncio-popup` y el botón de Clientes.
14. **Mi cuenta (M1, M2):** ruta, ítem del menú, `fueraDelMenu` y las 4 tarjetas.
15. **Push en el front (M4):** activar, desactivar, renovar, seguir al idioma y dar de baja al cerrar sesión.
16. **Estilos e Impeccable (I1):** `_notificaciones.scss`, `critique` y `audit` antes, `polish` y otra pasada hasta llegar a las metas.
17. **i18n:** `npm run extract-i18n`, traducir en y pt, `npm run i18n:check`.
18. **e2e.**
    - `e2e/notificaciones.spec.ts` y `e2e/mi-cuenta.spec.ts` con `ng serve` y la API mockeada; `e2e/support.ts` suma los mocks de `/api/Notificaciones`.
    - `e2e/pwa.spec.ts` con su propia configuración, `e2e/playwright.pwa.config.ts`: sirve `build/` con `http-server` en el puerto 8080 y mockea la API con `page.route` (el `ngsw-bypass` hace que el service worker no la intercepte).
    - Script `npm run e2e:pwa`, que primero hace el build con `SITE_URL=http://localhost:8080`. `npm run e2e` no lo incluye.
    - `npm run e2e` completo y `npm run e2e:pwa`.

**C. Cierre**

19. **Prueba real local (Z1).**
20. **Documentación (D1–D3).**
21. **Azure (Z2).**
22. **Ramas (R1).**

## Criterios de aceptación

PWA
- [ ] `SITE_URL=http://localhost:8080 npm run build` deja `ngsw.json` y `ngsw-worker.js` en `build/es`, `build/en` y `build/pt`.
- [ ] Con `ng serve`, `navigator.serviceWorker.getRegistrations()` devuelve una lista vacía.
- [ ] `ngsw.json` no tiene `dataGroups` ni ninguna URL de `/api` o de `/uploads`.
- [ ] Con el build servido, después de una recarga `navigator.serviceWorker.controller` no es `null` en `/es/`.
- [ ] Con la red cortada (`context.setOffline(true)`), recargar `/es/#/auth/login` muestra el formulario de login.
- [ ] Con la red cortada y una sesión guardada, la app abre el layout y muestra la banda "Sin conexión" con `role="status"`. Al volver la red, la banda desaparece.
- [ ] En el build, los pedidos a `/api/` llevan el encabezado `ngsw-bypass`; con `ng serve`, no.
- [ ] El manifest de cada idioma tiene `id` y `scope` que resuelven a la raíz del sitio, `start_url` en la carpeta del idioma y 2 atajos con el nombre en su idioma.
- [ ] Todos los íconos del manifest existen, incluido `badge-96.png`.
- [ ] `postbuild` falla si a `meta.json` le falta `atajoImportar` o `atajoHistorial`.
- [ ] El comando CDP `Page.getInstallabilityErrors` no devuelve errores en `/es/` del build. Si el Chrome que se usa ya no tiene ese comando, alcanza con que la prueba local (Z1) muestre la opción de instalar.
- [ ] Con un `beforeinstallprompt` simulado, el menú de usuario muestra "Instalar app"; sin el evento, no aparece.
- [ ] La API responde con `Cache-Control: no-cache` a `index.html`, `ngsw.json`, `ngsw-worker.js` y `manifest.webmanifest`.
- [ ] La API responde con `max-age=31536000, immutable` a los `.js` y `.css` con hash.
- [ ] El manifest sale con `Content-Type: application/manifest+json`.

Notificaciones (API)
- [ ] Guardar una liquidación crea una `LiquidacionNueva` para cada usuario de su cliente menos quien la guardó, y ninguna para usuarios de otro cliente.
- [ ] Con conceptos sin clasificar, guardar crea una `ConceptosSinClasificar` para cada Admin menos quien la guardó. Sin pendientes, no crea ninguna.
- [ ] Borrar una liquidación, reactivar un cliente, cambiar la propia contraseña y restablecer la de otro crean las notificaciones de la tabla N2, con su enlace.
- [ ] Recategorizar un concepto y editar el plan de cuentas no crean notificaciones.
- [ ] Una acción que falla (por ejemplo, un duplicado que da 409) no deja notificaciones.
- [ ] `GET /api/Notificaciones` devuelve solo las del usuario de la sesión, de la más nueva a la más vieja, con `total` y `noLeidas`.
- [ ] `GET /api/Notificaciones` con `take=0` o `take=51` responde 400.
- [ ] Marcar como leída una notificación de otro usuario responde 404.
- [ ] `POST /api/Notificaciones/anuncios` responde 403 a un Cliente, 400 a un Admin con el título vacío y 409 con un cliente suspendido.
- [ ] Un anuncio a todos crea una notificación por usuario de los clientes activos y deja una fila `AnuncioEnviado` en el registro.
- [ ] Un minuto después de arrancar (y cada 24 h) se borran las notificaciones de más de 90 días y las suscripciones sin uso en 30 días, sin demorar el arranque.
- [ ] Borrar un usuario borra sus notificaciones, suscripciones y tipos silenciados.
- [ ] Los tests de reflexión de `Seguridad/` cubren las 11 acciones nuevas (10 de `NotificacionesController` y `PUT /api/Users/me`).
- [ ] `/WeatherForecast` responde 404, y `/api/Users/debug-auth` y `/api/Users/UserLoggedIn` responden 404 a un Admin (a los demás, 403: caen en `GET /api/Users/{id}`, que exige Admin).

Push
- [ ] Sin `Push:*`, la API arranca, `preferencias` devuelve `pushHabilitado: false` y `PUT suscripciones` responde 400.
- [ ] Con un enviador falso, cada notificación nueva sale una vez por suscripción del destinatario, en el idioma de la suscripción.
- [ ] Con un enviador falso, no sale si el tipo está silenciado (salvo `ClaveCambiada`), si el usuario es de un cliente suspendido o si la suscripción no se usa hace más de 30 días.
- [ ] Una respuesta 404 o 410 del servicio push borra la suscripción.
- [ ] La acción que genera la notificación responde sin esperar el envío (el enviador falso demora 2 s y la acción no).
- [ ] El payload tiene `title`, `body`, `icon`, `badge`, `tag` `cc-{id}` y la acción con el enlace y `notificacion={id}`.
- [ ] El payload no tiene importes, CUIT ni nombres de archivo.
- [ ] Un test comprueba que los 6 tipos tienen título y texto de push en es, en y pt.
- [ ] Registrar desde otro usuario un endpoint que ya existe lo pasa a ese usuario, y queda una sola fila.
- [ ] `PUT preferencias` con `ClaveCambiada` en `silenciadas` responde 400.

Front
- [ ] La campana muestra la cantidad sin leer: oculta con 0 y "9+" desde 10. Su `aria-label` la dice.
- [ ] La campana consulta `no-leidas` cada 60 s solo con la pestaña visible y actividad en los últimos 10 minutos. Sin actividad no consulta más, y con un clic consulta enseguida (test con `page.clock`).
- [ ] El panel lista 20, "Cargar más" trae las 20 siguientes y "Marcar todas como leídas" deja la insignia en 0.
- [ ] Tocar una `LiquidacionNueva` la marca como leída y abre Historial con el panel de esa liquidación.
- [ ] Un Admin que toca una `ConceptosSinClasificar` de otro cliente queda operando en ese cliente, con el panel de la liquidación abierto.
- [ ] Abrir `#/liquidaciones/historial?id=…&notificacion=…` marca esa notificación como leída y quita `notificacion` de la URL.
- [ ] Sin notificaciones, el panel muestra "No tenés notificaciones.". Con un error de carga, muestra el estado de error con "Reintentar".
- [ ] Al abrir el panel el foco va al primer ítem, y Esc lo cierra y devuelve el foco a la campana.
- [ ] Los textos de los 6 tipos se ven en es, en y pt, incluidos el singular y el plural de los pendientes.
- [ ] El mensaje de un anuncio con `<b>` se ve como texto, sin HTML.
- [ ] En el anuncio, "Para" arranca en el cliente elegido. "Todos los clientes activos" pide confirmar con "Enviar". Al enviar, avisa a cuántos usuarios llegó.
- [ ] Con la red cortada aparece la banda "Sin conexión".

Mi cuenta
- [ ] "Mi cuenta" es el primer ítem del menú de usuario, y `/mi-cuenta` abre para Admin y para Cliente.
- [ ] En `/mi-cuenta`, el toolbar muestra "Mi cuenta" y el sidebar no la lista.
- [ ] Guardar el nombre, el apellido, el teléfono o la foto actualiza el avatar y el nombre del toolbar sin recargar, y deja `PerfilEditado` en el registro.
- [ ] Usuario, email, empresa y roles se ven y no se pueden editar. Un `PUT /api/Users/me` con `email` o `roles` en el body no los cambia.
- [ ] Con `ng serve`, la tarjeta Notificaciones dice "Este navegador no permite notificaciones push." y no muestra el switch.
- [ ] La lista de tipos de push muestra solo los del rol, y `ClaveCambiada` aparece marcada y deshabilitada.
- [ ] Cerrar sesión borra `cc-push` y pide `suscripciones/baja` antes de `logout`.

Calidad
- [ ] `dotnet build CuentaClaraAPI.sln` no tiene errores y `dotnet test CuentaClaraAPI.sln` pasa.
- [ ] `npm run i18n:check` pasa, y `npm run build` (con `SITE_URL`) compila los 3 idiomas dentro de los budgets.
- [ ] `npm run e2e` pasa, incluidos `notificaciones.spec.ts` y `mi-cuenta.spec.ts`, y `npm run e2e:pwa` pasa.
- [ ] `npx ng lint` y `npm run lint-css` no suman errores.
- [ ] Con `prefers-reduced-motion`, la campana no anima y el panel aparece sin escala.
- [ ] `audit` da 18/20 o más y `critique` 32/40 o más en Mi cuenta y en el panel, sin P0 ni P1.
- [ ] `detect --json` da 0 hallazgos en los templates nuevos.
- [ ] `docs/impeccable/auditoria.md` tiene la sección "SPEC 11".

Local y Azure
- [ ] En la prueba local (Z1), Chrome ofrece instalar la app en `https://localhost:7062/es/`.
- [ ] En la prueba local, con el push activo para un usuario de un cliente, la liquidación que guarda otro usuario del mismo cliente en otro navegador llega como notificación del sistema. Tocarla abre Historial con el panel.
- [ ] En la prueba local, `qa.admin` recibe la push de conceptos sin clasificar.
- [ ] En la prueba local, publicar un build nuevo encima del servido muestra "Hay una versión nueva de CuentaClara.", y "Actualizar" carga la versión nueva.
- [ ] En la prueba local, cambiar de idioma con el push activo deja una sola suscripción del dispositivo, con el idioma nuevo.
- [ ] En Azure, `__EFMigrationsHistory` incluye `Notificaciones` y la regla temporal de firewall ya no existe.
- [ ] La Web App tiene `Push__ClavePublica`, `Push__ClavePrivada` y `Push__Asunto`.
- [ ] En https://cuentaclara.azurewebsites.net, la app se instala (Chrome de escritorio o Android) y "Enviar una de prueba" de Mi cuenta llega como notificación del sistema.

Documentación y ramas
- [ ] Existe `docs/operacion/pwa-y-notificaciones.md`.
- [ ] `CLAUDE.md` tiene la sección "PWA, notificaciones y Mi cuenta (SPEC 11)".
- [ ] Al terminar, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.

## Decisiones

- **Sí: definición rápida, sin aclaraciones detalladas.** El usuario pidió "agregar sin preguntarme". Las decisiones salen del código y de los specs anteriores, y quedan para revisar en este borrador.
- **Sí: un solo spec para PWA, notificaciones y Mi cuenta.** Mi cuenta es donde viven las preferencias de push y el botón de instalar. Separarlas dejaría el push sin lugar para activarlo.
- **Sí: `@angular/service-worker`.** Es del mismo framework y de la misma versión, y trae `SwUpdate` y `SwPush`.
- **No: Workbox ni un service worker propio.** Suman configuración de build y código para lo mismo.
- **Sí: un service worker por idioma.** Cada build tiene sus archivos y su `ngsw.json`.
- **No: un service worker en la raíz para los 3 idiomas.** Serviría el `index.html` de un idioma en los otros.
- **Sí: `id` y `scope` del manifest en la raíz.** Una sola app instalada, aunque se cambie de idioma.
- **Sí: no cachear la API.** Lo marca el principio "Datos financieros con cuidado" de `PRODUCT.md`, y la sesión es una cookie. Sin conexión, la app solo abre y avisa.
- **Sí: `ngsw-bypass` en los pedidos a la API.** Garantiza que el service worker no los toque, y Playwright puede mockearlos con `page.route`.
- **Sí: aviso de versión nueva con botón, sin recargar solo.** No se pierde una importación a medio revisar.
- **Sí: Web Push estándar con VAPID.** Es gratis y no pide cuentas externas.
- **No: Firebase Cloud Messaging ni Azure Notification Hubs.** Suman cuentas o recursos fuera del F1 y de la base gratis (SPEC 08).
- **Sí: `Lib.Net.Http.WebPush` (MIT).** Licencia MIT, como el resto de las dependencias.
- **No: `WebPush` (web-push-csharp).** Tiene licencia MPL-2.0.
- **Sí: sondeo de 60 s para la campana, solo con actividad reciente.** Es una consulta de conteo con índice filtrado. El push cubre el aviso inmediato.
- **No: SignalR.** En F1 suma conexiones abiertas y CPU, y con el sondeo alcanza.
- **Sí: una fila por destinatario.** Leer y contar es una consulta simple por usuario, y "leída" es de cada uno.
- **Sí: el front arma el texto desde `tipo` y `datos`.** Así se ve en los 3 idiomas.
- **Sí: el servidor arma el texto solo para el push**, en el idioma de la suscripción. La duplicación se acepta, y un test cubre las 18 combinaciones.
- **Sí: push en segundo plano con `Channel` y `BackgroundService`.** La acción no espera a los servicios push. Si la app se descarga con envíos en cola, se pierden esos push, pero la notificación queda en la campana.
- **Sí: la suscripción sigue al idioma.** Evita 2 notificaciones por evento y que lleguen en un idioma que el usuario ya no usa.
- **Sí: dar de baja el push al cerrar sesión.** En una PC compartida, quien entra después no recibe los avisos del anterior.
- **Sí: dejar de enviar a los 30 días sin uso.** Cubre las sesiones vencidas, que no pueden darse de baja.
- **Sí: `ClaveCambiada` no se puede silenciar.** Es un aviso de seguridad.
- **No: notificar recategorizaciones ni cambios del plan.** Serían una por concepto o por celda.
- **Sí: anuncios del Admin.** El usuario vende la app a empresas y necesita avisarles de mantenimientos o novedades. Además, prueban el circuito completo.
- **Sí: el anuncio no se traduce.** Lo escribe una persona, en un idioma.
- **Sí: el anuncio a un cliente suspendido es un 409.** Sus usuarios no pueden entrar.
- **Sí: Mi cuenta.** Hoy el usuario no puede ver ni corregir sus datos.
- **No: editar el usuario, el email, los roles o el cliente en Mi cuenta.** Identifican la cuenta y los administra CuentaClara (SPEC 09).
- **Sí: quitar `WeatherForecast`, `debug-auth` y `UserLoggedIn`.** Son restos de la plantilla, y `debug-auth` devuelve los claims del token.
- **Sí: el e2e de la PWA aparte (`e2e:pwa`).** El service worker solo existe en el build de producción, y `npm run e2e` no tiene por qué esperar un build.
- **Sí: Azure al final, sin detener la app.** La migración solo agrega tablas, y la versión vieja no las usa.
- **No: recordatorios programados ni emails.** El plan F1 no tiene Always On y no hay proveedor de correo.

### Ajustes durante la implementación

Salieron del análisis de optimización del 2026-12-11, y se aplicaron sin cambiar el alcance:

- **Sondeo solo con actividad (F1).** La base gratis de Azure es serverless: mínimo 0,5 vCore y pausa después de 60 minutos sin consultas (verificado con `az sql db show`). Los 100.000 vCore-segundos del mes alcanzan para unas 55 horas encendida. Una pestaña visible pero quieta que consultara cada 60 s la mantendría despierta toda la jornada, y la cuota se agotaría en unos 6 días hábiles: la base quedaría pausada hasta el mes siguiente. Con la regla de los 10 minutos, una pestaña quieta deja de consultar y la base se pausa.
- **Purga en segundo plano (N4).** En F1 la app arranca varias veces por día (sin Always On), y la purga demoraba cada arranque en frío. Además, el `DELETE` por fecha recorría la tabla entera: se agregó el índice `IX_Notificaciones_FechaUtc` (la migración `Notificaciones` se regeneró con él; todavía no estaba en Azure).
- **Despachador push:** consulta primero las suscripciones vigentes. Si ningún destinatario tiene push (el caso más común), no consulta clientes suspendidos ni tipos silenciados: 2 consultas menos por tanda.
- **Marcar una como leída:** un solo `UPDATE` (`COALESCE` conserva la fecha si ya estaba leída) en lugar de leer y guardar.
- **Descartado: juntar `total` y `noLeidas` en una consulta.** Contar las no leídas con la condición dentro del agregado obliga a leer cada fila del usuario (búsquedas de clave), mientras que el índice filtrado las cuenta sin tocar la tabla.
- **`orden` en `GET /api/Notificaciones`:** se ignora en lugar de responder 400.
- **`debug-auth` y `UserLoggedIn`:** ya no existen, pero sus rutas caen en `GET /api/Users/{id}`, que exige Admin: 404 para un Admin y 403 para el resto.

Del pulido de diseño (paso 16, con la evaluación de Impeccable del 2026-12-12):

- **Ícono de la campana:** `belloutline` en lugar de `bell` (F1). El glifo `bell` de Fluent trae un punto fijo que, con 0 sin leer, parecía un aviso pendiente.
- **Esc en los popups con formulario:** `cerrarConEscape()` cierra desde cualquier campo o desde el botón cerrar (DevExtreme solo lo atiende con el foco en el contenedor). Se aplicó también a `cambiar-clave-popup` (SPEC 09) y `rol-popup` (SPEC 07), para que todos se comporten igual.
- **"Close" de DevExtreme:** su paquete español lo traducía "Cerca"; `main.ts` lo pisa con "Cerrar" (en: "Close", pt: "Fechar"). Alcanza a todos los popups de la app.
- **Panel de la campana:** Tab desde el último control y Shift+Tab desde el primero lo cierran y devuelven el foco a la campana; si el foco pasa a otro control, se cierra sin moverlo. Abierto con el puntero, el primer ítem recibe el foco (F2) pero sin el anillo, que vuelve con la primera tecla. "Marcar todas" solo aparece con ítems.
- **Anuncio:** la confirmación a todos dice la cantidad de clientes activos ("Para" pide la lista al abrir el popup, la misma `GET /api/Clientes?estado=activo`; si falla, queda el texto sin la cantidad) y el Título tiene contador.
- **Mi cuenta:** "Guardar" se habilita solo con cambios; el teléfono acepta dígitos, espacios, `+`, `-` y paréntesis, de 6 a 20 caracteres; sin foto se ven las iniciales; la casilla de "Contraseña cambiada" sigue marcada y deshabilitada (M2), con un candado y "Siempre se avisa.".
- **Toolbar por debajo de 400 px:** el selector de idioma queda solo con el globo, para que la ubicación no se corte. No cambia en el login ni en cookies.
- **Teclado en los botones con estado (S11-D1, P0 de la segunda evaluación):** Enter y Espacio no activaban `cc-boton-estado` (con `template`, DevExtreme hace `click()` sobre un nodo que Angular ya reemplazó). Venía del SPEC 07 y afectaba también a Importar, Usuarios, Clientes y Roles; el componente ahora atiende esas teclas.
- **Controles que no se deshabilitan mientras guardan:** el switch del push, las casillas de tipos, "Cargar más" y "Marcar todas". Al cambiar `disabled` o `readOnly`, DevExtreme les quita el `tabindex` y el foco caía a `<body>`; ahora ignoran o revierten lo que llega mientras tanto. `confirmar()` devuelve el foco al cerrarse.
- **Preferencias de tipos encoladas (S11-E1):** un cambio hecho mientras se guarda el anterior se guarda al terminar (gana el último); si falla, las casillas vuelven a lo último confirmado.
- **Errores 500 (S11-E2):** `ErrorHandlerMiddleware` ya no devuelve el mensaje de la excepción (llegaba en inglés y con detalles de EF o SQL): responde un texto fijo y el detalle queda en el log. En el front, `mensajeError()` (`core/avisos/mensaje-error.ts`) da un mensaje propio para sin conexión y 5xx.
- **De la prueba real local (Z1):**
  - Mi cuenta espera a que termine `renovar()` antes de mirar la suscripción. Al cambiar de idioma estando en Mi cuenta, la suscripción se está moviendo al service worker del idioma nuevo, y el switch quedaba apagado aunque el push siguiera activo.
  - El switch del push no se deshabilita mientras activa o desactiva (perdía el foco); un toque de mientras tanto vuelve al valor que se está aplicando.
  - Un 404/410 del servicio push queda en el log ("venció y se borra"): justo después de suscribirse, FCM puede tardar unos segundos en reconocer la suscripción nueva.
- **Descartado (S11-D6):** pedir confirmación antes de descartar un anuncio escrito con Esc o un clic afuera. Es un texto corto y sumaría un diálogo a cada cierre.

## Verificación (2026-12-12)

No se corrió el agente `verificador-spec`.

**Verificado:**
- **API:** `dotnet build CuentaClaraAPI.sln` sin errores ni advertencias y `dotnet test CuentaClaraAPI.sln` con 685 tests en verde (`Notificaciones/`, `Seguridad/` con las acciones nuevas y `ErrorHandlerMiddleware`).
- **Front:**
  - `npx tsc`, `npx ng lint` y `stylelint` sin errores;
  - `npm run extract-i18n` (843 mensajes) y `npm run i18n:check` (593/593 en en y pt);
  - `npm run build` de los 3 idiomas con `SITE_URL`, dentro de los budgets.
- **e2e:**
  - `npm run e2e` completo: 297 tests en verde (18,5 min), con todos los cambios;
  - después de los últimos cambios (la renovación del push), `mi-cuenta`, `notificaciones` y `layout` dan 93 tests en verde, y `npm run e2e:pwa`, 12.
- **Impeccable:** tres pasadas (ver `docs/impeccable/auditoria.md`, sección SPEC 11).
  - Critique: 29 → 33 → 35/40.
  - Audit: 16 → 17 → 18/20.
  - `detect --json` en 0.
  - El P0 de la segunda pasada (S11-D1, el teclado en `cc-boton-estado`) y el P1 de la tercera (S11-E1, casillas seguidas) se corrigieron, con tests e2e que fallaban antes.
- **Prueba real local (Z1):** la API en `https://localhost:7062` sirviendo el build de producción, contra la base de desarrollo, con Chrome y Edge de verdad (Playwright con perfil persistente) y el servicio push real de cada navegador (FCM y WNS).
  - Chrome, 15 de 15 pasos:
    - el service worker controla `/es/`;
    - `Page.getInstallabilityErrors` vacío y el manifest sin errores;
    - suscripción push y el switch con foco;
    - llegan la notificación de prueba y el push de un anuncio del Admin, y la campana lo cuenta;
    - al pasar a `/en/`, la suscripción queda en el service worker de `/en/` (la de `/es/` se da de baja) y la prueba llega en inglés;
    - un `ngsw.json` nuevo muestra "Hay una versión nueva de CuentaClara." y "Actualizar" la carga;
    - apagar el switch borra la suscripción.
  - Edge: 13 de 13, los mismos pasos sin el de la versión nueva.
  - Entre usuarios (`qa.usuario` en Chrome y `qa.admin` en Edge):
    - la liquidación que guarda el Admin en el cliente de `qa.usuario` le llega como "Liquidación nueva";
    - la que guarda `qa.usuario` con un concepto sin regla le llega al Admin como "Conceptos sin clasificar";
    - el enlace de cada notificación (el que abre el clic en el sistema) abre Historial con el panel, la marca leída y quita `notificacion` de la URL;
    - el Admin queda operando en "Cliente de pruebas".
  - Hallazgos corregidos (ver "Ajustes durante la implementación"): la carrera de la renovación al cambiar de idioma y el 404 de FCM sin registro en el log.
  - Los datos de prueba (liquidaciones, notificaciones, suscripciones y registro) se borraron al terminar.
- **Azure (Z2):**
  - la migración `Notificaciones` se aplicó entre las 15:21 y las 15:25 UTC con la regla temporal `PcMigraciones`, que ya no existe (queda solo `PermitirServiciosAzure`);
  - la Web App tiene `Push__ClavePublica`, `Push__ClavePrivada` y `Push__Asunto`, con un par propio;
  - publicado con `tools/despliegue/publicar-azure.ps1`;
  - en https://cuentaclara.azurewebsites.net:
    - `no-cache` en `/es/`, `ngsw.json`, `ngsw-worker.js` y el manifest (este con `application/manifest+json`), y `max-age=31536000, immutable` en los `.js` con hash;
    - `ngsw.json` con `dataGroups` vacío;
    - el service worker controla `/es/`, `Page.getInstallabilityErrors` da vacío (Chrome con perfil persistente) y el login abre sin conexión.

**Pendiente (a mano):**
- en Azure, entrar con un usuario real, activar el push en Mi cuenta y tocar "Enviar una de prueba" (no hay credenciales de producción para automatizarlo);
- tocar una notificación del sistema: Playwright no puede hacer clic en las del sistema operativo. Lo que abre el clic (el enlace del payload) sí se verificó.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Después de publicar, el service worker sirve una versión vieja que no coincide con la API nueva | `no-cache` en `index.html` y `ngsw.json`, búsqueda de versión cada 30 min y al volver a la pestaña, aviso con "Actualizar", y recarga con `unrecoverable`. |
| Un service worker con un error deja la app trabada | `safety-worker.js` de Angular, con el procedimiento en D1. |
| El sondeo deja a Angular siempre inestable y el service worker no se registra | El intervalo corre con `runOutsideAngular`, y `registerWhenStable:30000` registra igual a los 30 s. |
| En iPhone y iPad el push solo anda con la app instalada (iOS 16.4 o más) | Texto en Mi cuenta (M2) y en D1. |
| El usuario bloquea el permiso y el navegador no lo vuelve a pedir | Texto con cómo habilitarlo desde el navegador. |
| Los endpoints de push superan el límite de un índice de SQL Server | Índice único sobre `EndpointHash`. |
| Un anuncio a todos con miles de usuarios demora el `SaveChanges` | Inserción en un solo `SaveChanges`, envío con 4 a la vez y en segundo plano. No se mide con Volumen (fuera de alcance). |
| La app se descarga (F1 sin Always On) con push en cola | La notificación ya está guardada y se ve en la campana. |
| El sondeo consume CPU del F1 (60 min por día) | Una consulta de conteo con índice filtrado, solo con la pestaña visible. |
| La primera visita con service worker descarga los archivos dos veces | Solo el grupo `app` se precarga; `assets` y fuentes se cachean a medida que se usan. |
| Playwright no intercepta los pedidos que hace el service worker | `ngsw-bypass`: el service worker no los hace. |
| Los estilos nuevos rompen el budget de 10 kB por componente | `_notificaciones.scss` global. |
| `Program.cs` está en Windows-1252 | Editarlo conservando la codificación y CRLF (CLAUDE.md). |

## Lo que **no** está en este spec

- Recuperar la contraseña por email y cualquier email.
- Notificaciones por email, WhatsApp o SMS.
- Recordatorios programados.
- Tiempo real con SignalR o WebSockets.
- Trabajar con datos sin conexión.
- Notificar recategorizaciones o cambios del plan de cuentas.
- Una pantalla completa de notificaciones con filtros.
- Las capturas del manifest y publicar en tiendas.
- Cambiar el usuario, el email, los roles o el cliente desde Mi cuenta.
- Los textos de marca y SEO, y un `theme-color` que siga el tema.
- Medir las notificaciones con Volumen.
- Las pantallas de la plantilla.

Cada uno de esos puntos, si se hace, va en su propio spec.
