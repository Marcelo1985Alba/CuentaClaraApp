# SPEC 07 — Pantallas modernas por rol y APIs para grandes volúmenes

> **Estado:** Implementado
> **Depende de:** SPEC 02, SPEC 03, SPEC 04, SPEC 05, SPEC 06
> **Fecha:** 2026-12-09
> **Objetivo:** Rediseñar las 5 pantallas activas (Importar, Historial, Plan de cuentas, Usuarios y Roles) con un sistema compartido de encabezado, estados, avisos y movimiento sobrio, y sumar el resumen de Historial y la administración completa de usuarios y roles sobre APIs paginadas que respondan en 300 ms o menos con 50.000 liquidaciones y 10.000 usuarios.

## Por qué existe este spec

Los SPEC 05 y 06 modernizaron el login, el sidebar y el toolbar. Por dentro, las pantallas siguen así:

- **Importar** tiene el movimiento del SPEC 03 (A1–A8), pero el paso que se va desaparece de golpe, "Confirmar y guardar" no muestra que está guardando y el archivo aceptado solo se ve como una alerta.
- **Historial:**
  - no tiene movimiento propio;
  - el skeleton se corta de golpe;
  - no hay estado vacío ni de error (solo un `notify`);
  - los totales del panel no cuentan;
  - no hay ningún resumen.
- **Plan de cuentas** es una grilla plana de 13 filas, y el aviso de solo lectura casi no se ve.
- **Usuarios:**
  - el panel de edición (`user-panel-edit`) es de la plantilla: "Empresa", "Cargo" y "Asignado a" están mapeados a campos que no son, y tiene "Llamar", "Enviar fax", "Detalles" (hacia `/crm-contact-details`), un acordeón "Oportunidades" vacío y una máscara telefónica de EE.UU.;
  - "Agregar usuario" dice "próximamente", aunque `POST /api/Users/register` ya existe;
  - no se puede borrar un usuario, aunque `DELETE /api/Users/{id}` ya existe.
- **Roles:**
  - el clic en una fila no abre nada;
  - no se pueden editar ni borrar roles;
  - el export se llama `Users.pdf`.
- **Avisos:** son `notify` con posiciones y duraciones distintas en cada pantalla.
- **Volumen:**
  - `GET /api/Liquidaciones` y `GET /api/Users` devuelven todo, y la grilla filtra en el navegador;
  - `UserRepository.GetAllAsync` consulta los roles usuario por usuario (N+1);
  - `LiquidacionRepository.ListarAsync` calcula "sin clasificar" y las deducciones con subconsultas sobre los conceptos en cada fila.

El usuario pidió:
- recorrer cada pantalla y menú activo por rol;
- mejorarlos con animaciones, transiciones y efectos modernos y profesionales, como las apps actuales del mercado;
- probarlo todo al final.

En las preguntas eligió:
- un rediseño visual completo;
- el resumen de Historial con un endpoint nuevo;
- la administración completa de usuarios y roles;
- que todas las APIs estén optimizadas para grandes cantidades de datos.

## Alcance

**Incluido:**

Capa compartida (front)
- **C1 — Encabezado común `cc-encabezado-pagina`** (`components/utils/encabezado-pagina/`). Lo usan las 5 pantallas.
  - Contenido:
    - el título como `h1` en `--font-display`;
    - una línea de descripción;
    - a la derecha, las acciones principales;
    - debajo, una fila de filtros opcional, por proyección de contenido.
  - Los títulos dejan de estar en la barra de la grilla. La barra de la grilla desaparece: sus herramientas (buscar, columnas, actualizar) pasan al encabezado.
  - Entra con `.cc-stagger`.
  - Se compacta al desplazar (el título baja de tamaño y la descripción se funde) con scroll-driven animations (`animation-timeline`):
    - en las pantallas con scroll propio, atado al scroll de la página;
    - en las de grilla, al scroll de la grilla con `scroll-timeline` + `timeline-scope`.
  - Sin soporte (`@supports not (animation-timeline: scroll())`) queda fijo, sin compactar.
- **C2 — Avisos con `avisar()`** (`core/avisos/avisos.ts`):
  - un helper sobre `notify` de DevExtreme;
  - pila abajo a la derecha (`direction: 'up-push'`);
  - duraciones fijas por tipo: éxito e info 3 s, aviso 5 s, error 6 s;
  - estilo de marca con `wrapperAttr` `cc-aviso` y entrada con resorte;
  - además escribe el mensaje en una región `aria-live`: `polite` para éxito e info, `assertive` para aviso y error.
  - Reemplaza todos los `notify` de las 5 pantallas, de sus paneles y de `RolGuardService`.
- **C3 — Estados `cc-estado-vacio`** (`components/utils/estado-vacio/`), con 3 tipos:
  - `vacio` (con acción opcional, por ejemplo "Importar liquidación");
  - `sin-resultados` (con "Limpiar filtros");
  - `error` (con "Reintentar").

  Lleva una ilustración de línea que se traza una sola vez.

  Las listas (Historial, Usuarios y Roles) muestran siempre:
  - el skeleton mientras cargan;
  - un estado vacío, uno sin resultados o uno de error.

  El error de carga ya no es un `notify`.
- **C4 — Botón con estado `cc-boton-estado`** (`components/utils/boton-estado/`):
  - envuelve un `dx-button`, con `estado: 'inicial' | 'cargando' | 'exito'`;
  - en `cargando` muestra el anillo de la marca girando;
  - en `exito` el anillo se cierra con el check en 600 ms o menos, y vuelve a `inicial` a los 1,2 s;
  - conserva el nombre accesible del botón y suma "Guardando…" como texto para lectores de pantalla.
- **C5 — Anillo de marca `cc-anillo`** (`components/utils/anillo/`):
  - dos arcos de `ANILLO.arco` que giran con `transform` sobre `<span>`, como el botón del login;
  - usa los keyframes `cc-anillo-giro` de `_brand.scss`;
  - estados `girando` y `cerrado` ("la cuenta que cierra": la C se completa y se traza el check);
  - tamaño por input.

  El login conserva su marcado actual y no cambia.
- **C6 — Transiciones de estado:**
  - el skeleton sale con un fundido de `--dur-fast`, en vez de cortarse;
  - las primeras filas o tarjetas (12 como máximo) entran en cascada con `cc-fade-up` y `--stagger-step`, solo en la primera carga y al cambiar filtros (no al desplazar);
  - la fila o tarjeta borrada sale (fundido y −8 px, 240 ms o menos) antes de recargar;
  - el ícono de "Actualizar" gira con `--ease-linear` solo mientras dura la carga.
- **C7 — Popups y paneles:**
  - **Popups:** todos los `dx-popup` de las 5 pantallas y los diálogos de `confirm()` entran con escala 0,96 y fundido, y salen con un fundido. Se configura una sola vez con `Popup.defaultOptions`.
  - **Paneles laterales:** se mueven con `transform`.
  - **Morph:** las filas y tarjetas pasan a su panel o popup con `MorphService.run()` / `toPopup()`.
- **C8 — Superficies:**
  - `[ccSpotlight]` en las tarjetas (KPI, procesadora, usuario y rol), solo con mouse fino;
  - `.cc-hover-lift` en las tarjetas clicables;
  - **borde vivo** en el botón principal de cada encabezado ("Importar liquidación", "Agregar usuario", "Agregar rol") y en "Confirmar y guardar", solo con hover o `:focus-visible`. La regla sale de `_auth.scss` a la clase compartida `.cc-borde-vivo` en `_motion.scss`, y el login la usa sin cambiar lo que se ve.
- **C9 — Hitos ("la cuenta que cierra"):**
  - liquidación guardada: `cc-anillo` grande en el paso "Listo";
  - usuario creado o guardado, rol creado o guardado y cuenta actualizada: `cc-boton-estado` en `exito`, más el destello esmeralda (`cc-fila-guardada`) en la fila o tarjeta afectada.
- **C10 — Reglas de movimiento:**
  - **Uso diario:** 240 ms o menos (`--dur-base`), solo con `transform` y `opacity`. Los colores de hover usan `--dur-fast`.
  - **Hitos:** 600 ms o menos (`--dur-spring`).
  - **Bucles:** nada en bucle, salvo los indicadores de carga mientras dura la carga.
  - **Movimiento reducido:** todo lo nuevo se suma a un bloque con `0s` exactos, como `_liquidaciones.scss`.
  - **`forced-colors: active`:** chips, tarjetas y estados conservan los bordes con `CanvasText`.

Liquidaciones (Cliente y Admin)
- **I1 — Importar**, el mismo asistente pulido. Se conservan los 4 pasos, los textos, los nombres de animación `cc-paso-entra` / `cc-paso-entra-atras` y los selectores de `liquidaciones.spec.ts`.
  - Encabezado común con el título y la descripción actuales.
  - **Salida del paso:** el panel que se va hace `cc-paso-sale` o `cc-paso-sale-atras` (fundido y ∓8 px en `--dur-fast`) antes de montar el nuevo.
  - **Archivo aceptado:** una ficha con el ícono del formato (PDF, XLSX o CSV), el nombre, el tamaño y "Cambiar archivo". Entra con resorte y reemplaza a la alerta "Archivo leído", con el mismo texto.
  - **Revisión:** la cabecera `dl` entra en cascada.
  - **"Confirmar y guardar":** pasa a `cc-boton-estado` y lleva el borde vivo.
  - **Paso "Listo":** `cc-anillo` grande que se cierra con el check. Conserva las clases `.cc-exito-check`, `.cc-exito-circulo` y `.cc-exito-trazo`. Los 3 botones entran en cascada.
  - **Tarjetas de procesadora:** con `[ccSpotlight]`.
- **H1 — Historial:**
  - **Encabezado:** título "Historial", descripción y las acciones "Importar liquidación" (con borde vivo) y "Actualizar".
  - **Filtros:**
    - período: "Este mes", "Mes anterior", "Últimos 3 meses", "Este año" y "Todo";
    - procesadora: "Todas", "Mercado Pago", "Payway" y "Getnet";
    - el switch "Solo con pendientes";
    - la búsqueda;
    - el selector de columnas.
  - El período se recuerda en `localStorage['cc-historial-periodo']` (por defecto, `ultimos-3-meses`) y sobrevive al logout.
  - **KPIs:** 4 tarjetas de `GET /api/Liquidaciones/resumen`, con `ccContador`. Se recalculan al cambiar el período o la procesadora:
    - "Liquidaciones": la cantidad;
    - "Neto acreditado": el total, con una mini curva mensual en SVG y la paleta viz `cuentaclara`;
    - "Con conceptos sin clasificar": la cantidad, en ámbar si es mayor que 0; el clic activa "Solo con pendientes";
    - "Por procesadora": 3 mini barras con el neto de cada una; el clic en una barra filtra por esa procesadora.

    Mientras cargan, muestran un skeleton propio.
  - **Grilla:**
    - paginada en el servidor, con un `CustomStore` y `remoteOperations` de paginado y orden;
    - scroll virtual;
    - sin header filter ni filtros de columna.
  - **Panel:**
    - el contenido se funde al cambiar de liquidación con el panel abierto;
    - los totales cuentan con `ccContador`;
    - borrar hace salir la fila antes de recargar.
  - `?id=` sigue abriendo el detalle.
- **P1 — Plan de cuentas:**
  - encabezado común;
  - la grilla se agrupa por tipo (Ventas, Ajustes, Gastos e Impuestos) con grupos siempre expandidos y un chip de color por tipo, con los tokens nuevos `--cc-tipo-venta`, `--cc-tipo-ajuste`, `--cc-tipo-gasto` y `--cc-tipo-impuesto` (AA en los dos temas);
  - para quien no es Admin, el aviso de solo lectura pasa a ser una banda visible con ícono, y conserva `role="note"` y su texto;
  - la edición en la celda no cambia, y al guardar muestra el destello y `avisar()`;
  - sin paginado: son 13 filas fijas.

Administración (solo Admin)
- **U1 — Usuarios, con dos vistas:**
  - **Encabezado:**
    - título "Usuarios" y descripción;
    - "Agregar usuario" con borde vivo;
    - filtros: búsqueda, rol ("Todos los roles", "Administrador", "Cliente" y "Sin rol") y el selector de vista "Grilla" / "Tarjetas" con `aria-pressed`.
  - **Vista:**
    - se recuerda en `localStorage['cc-usuarios-vista']`;
    - sin una elección previa, es "Tarjetas" con menos de 1024 px y "Grilla" desde 1024 px.
  - `?rol=<nombre>` preselecciona el filtro (lo usa Roles).
  - **Grilla:** paginada en el servidor, con estas columnas:
    - "Usuario": `user-avatar` con foto o iniciales, nombre y email;
    - "Nombre de usuario";
    - "Teléfono";
    - "Roles", con chips.

    Se ordena por las columnas permitidas (B5).
  - **Tarjetas:**
    - una cuadrícula responsive de `cc-usuario-tarjeta` (avatar grande, nombre, email y chips de rol);
    - páginas de 48, y carga la siguiente cuando un centinela con `IntersectionObserver` llega a la vista;
    - mientras carga, un skeleton de tarjetas.
  - Las dos vistas comparten la búsqueda, el filtro y la fuente de datos.
- **U2 — Panel `usuario-panel`** (`components/library/usuario-panel/`). Reemplaza a `user-panel-edit`, que se borra junto con sus referencias en `_motion.scss`.
  - **Modos:**
    - `ver`;
    - `editar`;
    - `alta`, que se abre desde "Agregar usuario" con Morph desde el botón.
  - **Campos reales:**
    - foto (`form-photo`);
    - nombre de usuario, editable solo en el alta;
    - nombre, apellido, email y teléfono, sin máscara;
    - roles, con chips seleccionables (`dx-tag-box`).
  - **Contraseña inicial** (solo en el alta):
    - las 5 reglas de Identity se ven y se tildan mientras se escribe: 8 caracteres o más, una mayúscula, una minúscula, un número y un símbolo;
    - "Generar" crea una de 16 caracteres que cumple las reglas, con `crypto.getRandomValues`;
    - "Copiar" la copia con `navigator.clipboard` y avisa "Contraseña copiada.".
  - **Acciones:** "Guardar" o "Crear usuario" con `cc-boton-estado`, "Cancelar" y "Borrar usuario" (con `confirm()`).
  - **Protecciones en el front:**
    - sobre el propio usuario, "Borrar usuario" está deshabilitado y explica "No podés borrar tu propio usuario.";
    - el chip Admin propio no se puede quitar y explica "No podés quitarte el rol de administrador.".
  - **Errores:** van dentro del panel, con `role="alert"`, como en el login. El 409 del alta muestra "Ya existe un usuario con ese nombre de usuario o email.". Cualquier otro 400 o 409 muestra el mensaje de la API.
  - **Después de guardar o crear:** se recarga la página actual de la lista, con el destello en la fila o tarjeta.
- **R1 — Roles en tarjetas:**
  - **Encabezado:** título "Roles", descripción y "Agregar rol" con borde vivo.
  - **Una `cc-rol-tarjeta` por rol:**
    - nombre y descripción;
    - la insignia "Del sistema" en `Admin` y `Cliente`;
    - la cantidad de usuarios con hasta 5 avatares apilados y "+N";
    - "Ver usuarios", que lleva a `#/admin-users-list?rol=<nombre>`;
    - las acciones "Editar" y "Borrar".
  - "Borrar" se deshabilita, con su explicación, en los roles del sistema y en los que tienen usuarios.
  - **Alta y edición** en el popup `rol-popup` (`components/library/rol-popup/`), abierto con Morph desde la tarjeta o el botón:
    - el nombre es de solo lectura en los roles del sistema;
    - la descripción siempre es editable;
    - los errores 409 van en línea, con `role="alert"`.

    Reemplaza a `role-new-form`, que se borra si queda sin uso. `form-popup` queda, porque lo usan páginas demo.
  - **Limpieza:** se quitan el `import { error } from 'console'`, el `rowClick` sin panel y los `{}` sueltos de los NgModule de las dos pantallas.
- **U3 — Sin export en Usuarios ni Roles:** se quitan los botones de export a xlsx y pdf, que eran de la plantilla.

Backend
- **B1 — Paginado común:**
  - query `skip` (0 o más), `take` (de 1 a 200, 50 por defecto), `orden` y `busqueda`;
  - `orden` es `campo` (ascendente) o `-campo` (descendente), con una lista blanca por endpoint;
  - un `take` fuera de rango, un `skip` negativo o un campo de orden desconocido lanzan `ArgumentException`, y el middleware responde 400;
  - la respuesta es `ApiResult` con `{ items, total }`;
  - los repositorios arman la consulta EF sobre `IQueryable` y la traducen a SQL: `AsNoTracking`, proyección al DTO, `Count` y `Skip`/`Take` en la base.
- **B2 — `GET /api/Liquidaciones` paginado:**
  - filtros:
    - `desde` y `hasta`, sobre `FechaLiquidacion`, inclusivos;
    - `procesadora`;
    - `conPendientes`;
    - `busqueda`, sobre el número de liquidación, el número de comercio o quién la subió;
  - orden: `fechaLiquidacion`, `fechaCarga`, `procesadora`, `numeroLiquidacion`, `importeBruto`, `totalDeducciones`, `importeNeto` y `sinClasificar`; por defecto, `-fechaCarga`;
  - la respuesta es `{ puedeBorrar, items, total }`.
- **B3 — `GET /api/Liquidaciones/resumen`** (`[Authorize]`, con cualquier rol): recibe `desde`, `hasta` y `procesadora`, los mismos filtros de la grilla salvo búsqueda y pendientes. Devuelve:
  - la cantidad, el neto y la cantidad con pendientes;
  - el reparto por procesadora;
  - la serie mensual de neto, con los últimos 12 meses del período como máximo.

  Se calcula con agregados en SQL, sin traer filas.
- **B4 — Columnas guardadas** en `Liquidaciones`:
  - `TotalDeducciones` (`decimal(18,2)`) y `ConceptosSinClasificar` (`int`);
  - las mantiene `LiquidacionService` al guardar y, en la misma transacción, al recategorizar;
  - la migración `TotalesLiquidacion` las agrega y completa las filas existentes con un `UPDATE` desde los conceptos;
  - índices nuevos en `FechaLiquidacion`, `FechaCargaUtc` y `ConceptosSinClasificar`;
  - otros índices solo si la medición de B11 los pide.
- **B5 — `GET /api/Users` paginado:**
  - `busqueda` sobre el usuario, el nombre, el apellido y el email;
  - `rol` puede ser `Admin`, `Cliente` o `sin-rol`;
  - orden: `nombre` (nombre y apellido), `usuario` y `email`; por defecto, `nombre`;
  - los roles se traen en la misma consulta o en una sola consulta más para toda la página, sin N+1.
  - `GET /api/Users/{id}` no cambia.
- **B6 — Alta real** (`POST /api/Users/register`):
  - `CreateUserDto` suma `Roles`, y `ImageUrl` pasa a ser opcional;
  - un rol inexistente responde 400;
  - los errores de Identity responden 400 con `errors`, en español, con un `DescriptorErroresIdentity : IdentityErrorDescriber` registrado en `AddIdentity`;
  - un usuario o email repetido responde 409;
  - si sale bien, responde 200 con el `UserDto`.
  - `UserRepository.CreateAsync` devuelve los errores de Identity en lugar de un `bool`.
- **B7 — Protecciones** (409 con mensaje):
  - `DELETE /api/Users/{id}` sobre el propio usuario: "No podés borrar tu propio usuario.";
  - `PUT /api/Users/{id}` que le quita `Admin` al propio usuario: "No podés quitarte el rol de administrador.";
  - cualquier `PUT` o `DELETE` que deje el sistema sin ningún usuario `Admin`: "Tiene que quedar al menos un administrador.".
  - El usuario actual sale del claim `NameId`.
- **B8 — `GET /api/Roles` con resumen:**
  - cada rol trae `cantidadUsuarios`, hasta 5 `usuarios` (id, nombre e `imageUrl`, para los avatares) y `delSistema` (`true` en `Admin` y `Cliente`);
  - son 2 consultas SQL como máximo, sin importar la cantidad de usuarios.
- **B9 — Reglas de roles:**
  - **`DELETE /api/Roles/{id}`** (nuevo, `Admin`):
    - 204 si sale bien;
    - 404 si no existe;
    - 409 en un rol del sistema: "Admin y Cliente son roles del sistema: no se pueden borrar ni renombrar.";
    - 409 si tiene usuarios: "El rol tiene {n} usuarios. Quitáselo antes de borrarlo.".
  - **`PUT /api/Roles/{id}`:** un rol del sistema no puede cambiar de nombre (409, con el mismo mensaje).
  - **`POST` y `PUT`:** un nombre repetido responde 409 "Ya existe un rol con ese nombre.".
- **B10 — Permisos:**
  - `DELETE /api/Roles/{id}` lleva `[Authorize(Roles = NombresRoles.Admin)]`;
  - `resumen` lleva `[Authorize]`;
  - los tests de reflexión de `CuentaClara.Tests/Seguridad` cubren las acciones nuevas.
- **B11 — Herramienta `CuentaClara.Volumen`:** un proyecto de consola en `CuentaClaraAPI.sln`, con 2 comandos.
  - **`sembrar --conexion "<cadena>"`:**
    - se niega si el nombre de la base no termina en `_Volumen`;
    - aplica las migraciones;
    - carga 50.000 liquidaciones sintéticas: 3 procesadoras, 24 meses, unos 8 conceptos cada una, el 5 % con conceptos sin clasificar y un archivo de pocos bytes;
    - carga 10.000 usuarios: 10 `Admin`, 6.000 `Cliente` y el resto sin rol. Se insertan directamente, con un mismo hash precalculado, para no hashear 10.000 contraseñas;
    - crea `volumen.admin` e imprime su contraseña.
  - **`medir --api <url> --usuario volumen.admin --clave <clave>`:** inicia sesión y hace 20 llamadas a cada consulta de la tabla de B11. Imprime el p50 y el p95 de cada una.

Calidad y documentación
- **Q1 — xUnit:** tests de:
  - el paginado, el orden, los filtros y el 400 de B1 y B2;
  - el resumen de B3;
  - las columnas guardadas al guardar y al recategorizar (B4);
  - los usuarios paginados y el filtro por rol (B5);
  - el alta con roles y los errores en español (B6);
  - las 3 protecciones (B7);
  - el resumen de roles y las reglas de roles (B8, B9);
  - los permisos por reflexión (B10).
- **Q2 — e2e:**
  - un archivo nuevo, `e2e/pantallas.spec.ts`, que cubre las 5 pantallas con `DEMO_USER` (Cliente) y `DEMO_ADMIN`;
  - `e2e/support.ts` suma los mocks de `resumen`, de usuarios paginados y de roles con resumen;
  - `liquidaciones.spec.ts` y `layout.spec.ts` se actualizan a las respuestas nuevas (`total` y `resumen`), sin cambiar sus selectores;
  - `npm run e2e` pasa completo.
- **Q3 — Medición de volumen:** se corre `CuentaClara.Volumen` y se registra el resultado en `docs/rendimiento/volumen.md`: fecha, máquina, tabla de p50 y p95, e índices agregados.
- **Q4 — Prueba real con los 2 roles:**
  - un script temporal de Playwright, fuera del repo, contra la API y la base de desarrollo;
  - como `qa.usuario` (sin rol, se trata como Cliente) recorre Importar (con un ejemplo), Historial (filtros, KPIs y panel) y Plan de cuentas (solo lectura);
  - como `qa.admin` recorre además Usuarios (las 2 vistas; crea, edita y borra `qa.temporal`) y Roles (crea, edita y borra `QaTemporal`), y deja la base como estaba;
  - saca capturas a 1440×900 y 390×844, en los 2 temas, para que las revise el usuario.
- **Q5 — Impeccable:**
  - `/impeccable critique` y `/impeccable audit` de las 5 pantallas, a 1440×900, 768×1024 y 390×844, en los 2 temas;
  - se registra la sección "SPEC 07" en `docs/impeccable/auditoria.md`.
- **Q6 — Documentación:**
  - `CLAUDE.md`:
    - la capa compartida (C1–C9) y sus parciales;
    - `avisar()`;
    - el contrato de paginado;
    - el resumen y las columnas guardadas;
    - las protecciones de admin;
    - `CuentaClara.Volumen`;
    - las claves nuevas de `localStorage`;
  - nuevas capturas `docs/images/liquidaciones.png`, `usuarios.png` y `roles.png`;
  - la política de cookies suma `cc-historial-periodo` y `cc-usuarios-vista`.

**Fuera de alcance (para specs futuros):**

- Login, pantallas `/auth/*`, sidebar, toolbar, pantalla de carga y política de cookies, salvo las 2 filas nuevas de la tabla.
- Borrar el código de las páginas demo, `DataService`, `form-popup` y los componentes que solo usan ellas.
- Export de usuarios y roles. Si vuelve, necesita un endpoint de exportación propio por el paginado.
- Export de Historial más allá de lo que ya existe en el panel (Excel y original por liquidación).
- Perfil propio, cambio de contraseña desde la app, recuperar contraseña real y forzar el cambio de contraseña en el primer ingreso.
- Activar o desactivar usuarios (bloqueo de Identity) y auditoría de cambios.
- Permisos más finos que Admin / Cliente, permisos por pantalla configurables y multiempresa.
- Aplicar un cambio de roles sin volver a iniciar sesión.
- Paleta de comandos (Ctrl+K), buscador global y notificaciones reales.
- Borrado o recategorización en lote.
- Grillas de Historial y Plan de cuentas adaptadas a celular más allá de que no haya scroll horizontal de página.
- Búsqueda de texto completo (full-text index). La búsqueda usa `LIKE`.

## Modelo de datos

Backend:

```csharp
// CuentaClara.Application/DTOs/Comun/ConsultaPagina.cs
public class ConsultaPagina
{
    public int Skip { get; set; }          // >= 0
    public int Take { get; set; } = 50;    // 1..200
    public string? Orden { get; set; }     // "campo" o "-campo", lista blanca por endpoint
    public string? Busqueda { get; set; }
}

// CuentaClara.Application/DTOs/Comun/Pagina.cs
public class Pagina<T>
{
    public IReadOnlyList<T> Items { get; init; } = [];
    public int Total { get; init; }
}

// CuentaClara.Application/DTOs/Liquidaciones/ConsultaLiquidaciones.cs
public class ConsultaLiquidaciones : ConsultaPagina
{
    public DateOnly? Desde { get; set; }
    public DateOnly? Hasta { get; set; }
    public Procesadora? Procesadora { get; set; }
    public bool ConPendientes { get; set; }
}

// CuentaClara.Application/DTOs/Liquidaciones/LiquidacionesPaginaDto.cs (respuesta de GET /api/Liquidaciones)
public class LiquidacionesPaginaDto
{
    public bool PuedeBorrar { get; init; }
    public IReadOnlyList<LiquidacionResumenDto> Items { get; init; } = [];
    public int Total { get; init; }
}

// CuentaClara.Application/DTOs/Liquidaciones/ResumenLiquidacionesDto.cs
public class ResumenLiquidacionesDto
{
    public int Cantidad { get; init; }
    public decimal ImporteNeto { get; init; }
    public int ConPendientes { get; init; }                  // liquidaciones con ConceptosSinClasificar > 0
    public List<ResumenProcesadoraDto> PorProcesadora { get; init; } = [];  // las 3, con 0 si no hay
    public List<ResumenMesDto> PorMes { get; init; } = [];   // a lo sumo 12, en orden
}
public record ResumenProcesadoraDto(Procesadora Procesadora, int Cantidad, decimal ImporteNeto);
public record ResumenMesDto(string Mes, decimal ImporteNeto); // Mes = "yyyy-MM"

// CuentaClara.Domain/Entities/Liquidaciones/Liquidacion.cs (suma)
public decimal TotalDeducciones { get; set; }      // suma de conceptos con Categoria != VentasBrutas
public int ConceptosSinClasificar { get; set; }    // conceptos con Categoria == SinClasificar

// CuentaClara.Application/DTOs/ConsultaUsuarios.cs
public class ConsultaUsuarios : ConsultaPagina
{
    public string? Rol { get; set; }   // "Admin" | "Cliente" | "sin-rol" | null
}

// CuentaClara.Application/DTOs/CreateUserDto.cs (cambia)
public class CreateUserDto
{
    public string UserName { get; set; } = null!;
    public string Email { get; set; } = null!;
    public string Password { get; set; } = null!;
    public string FirstName { get; set; } = null!;
    public string LastName { get; set; } = null!;
    public string PhoneNumber { get; set; } = null!;
    public string? ImageUrl { get; set; }
    public List<string> Roles { get; set; } = [];
}

// CuentaClara.Application/DTOs/Role/RolResumenDto.cs (respuesta de GET /api/Roles)
public class RolResumenDto
{
    public string Id { get; init; } = null!;
    public string Name { get; init; } = null!;
    public string Description { get; init; } = null!;
    public int CantidadUsuarios { get; init; }
    public List<UsuarioMiniaturaDto> Usuarios { get; init; } = [];  // hasta 5
    public bool DelSistema { get; init; }                          // Admin o Cliente
}
public record UsuarioMiniaturaDto(string Id, string Nombre, string? ImageUrl);
```

Endpoints:

| Endpoint | Antes | Después |
| --- | --- | --- |
| `GET /api/Liquidaciones` | todo, `{ puedeBorrar, items }` | paginado (B1, B2), `{ puedeBorrar, items, total }` |
| `GET /api/Liquidaciones/resumen` | no existe | `[Authorize]`, `ResumenLiquidacionesDto` |
| `GET /api/Users` | todo, `UserDto[]`, N+1 de roles | paginado (B1, B5), `{ items, total }` |
| `POST /api/Users/register` | sin roles; errores como `bool` | con `roles`; 400 con errores en español; 409 si está repetido |
| `PUT /api/Users/{id}` | sin protecciones | 409 de B7 |
| `DELETE /api/Users/{id}` | sin protecciones | 409 de B7 |
| `GET /api/Roles` | `RoleDto[]` | `RolResumenDto[]` |
| `POST /api/Roles` y `PUT /api/Roles/{id}` | sin reglas | 409 de B9 |
| `DELETE /api/Roles/{id}` | no existe | `Admin`; 204, 404 o 409 (B9) |

Migración: `TotalesLiquidacion` agrega las 2 columnas, las completa y crea los índices de B4.

Front:

```ts
// core/models/pagina.ts
export interface IPagina<T> { items: T[]; total: number; }
export interface IConsultaPagina { skip: number; take: number; orden?: string; busqueda?: string; }

// core/liquidaciones/liquidaciones.models.ts (cambia y suma)
export interface LiquidacionesListaDto { puedeBorrar: boolean; items: LiquidacionResumenDto[]; total: number; }
export type PeriodoHistorial = 'este-mes' | 'mes-anterior' | 'ultimos-3-meses' | 'este-anio' | 'todo';
export interface FiltrosLiquidaciones {
  periodo: PeriodoHistorial; procesadora: Procesadora | null; conPendientes: boolean; busqueda: string;
}
export interface ResumenLiquidacionesDto {
  cantidad: number; importeNeto: number; conPendientes: number;
  porProcesadora: { procesadora: Procesadora; cantidad: number; importeNeto: number }[];
  porMes: { mes: string; importeNeto: number }[];
}

// core/avisos/avisos.ts
export type TipoAviso = 'exito' | 'info' | 'aviso' | 'error';
export function avisar(mensaje: string, tipo?: TipoAviso): void;  // 'info' por defecto

// core/models/user/user-dto.ts (suma)
export interface ICreateUserDto {
  userName: string; email: string; password: string; firstName: string; lastName: string;
  phoneNumber: string; imageUrl: string | null; roles: string[];
}
export interface IRolResumen {
  id: string; name: string; description: string; cantidadUsuarios: number;
  usuarios: { id: string; nombre: string; imageUrl: string | null }[]; delSistema: boolean;
}
```

Conversión de períodos a `desde` / `hasta`. Se calcula en el front con la fecha local y se envía como `yyyy-MM-dd`.

| Período | `desde` | `hasta` |
| --- | --- | --- |
| `este-mes` | el día 1 del mes actual | hoy |
| `mes-anterior` | el día 1 del mes anterior | el último día del mes anterior |
| `ultimos-3-meses` | el día 1 de hace 2 meses | hoy |
| `este-anio` | el 1 de enero | hoy |
| `todo` | (sin enviar) | (sin enviar) |

Estado en `localStorage`. Las dos claves sobreviven al logout y, si el valor es inválido, se usa el valor por defecto:
- `cc-historial-periodo`: un `PeriodoHistorial`. Por defecto, `ultimos-3-meses`.
- `cc-usuarios-vista`: `'grilla' | 'tarjetas'`. Si falta, se decide por el ancho.

Componentes nuevos (NgModule en el mismo `.ts`, reexportados desde `components/index.ts`):
- `components/utils/encabezado-pagina/`: `EncabezadoPaginaComponent`, selector `cc-encabezado-pagina`, inputs `titulo` y `descripcion`, y slots `[acciones]` y `[filtros]`.
- `components/utils/estado-vacio/`: `EstadoVacioComponent`, selector `cc-estado-vacio`, inputs `tipo`, `titulo` y `texto`, y slot de acción.
- `components/utils/anillo/`: `AnilloComponent`, selector `cc-anillo`, inputs `estado` (`'girando' | 'cerrado'`) y `tamano` (en px).
- `components/utils/boton-estado/`: `BotonEstadoComponent`, selector `cc-boton-estado`, inputs `texto`, `icono`, `tipo` y `estado`, y output `pulsar`.
- `components/library/usuario-panel/`: `UsuarioPanelComponent`.
- `components/library/rol-popup/`: `RolPopupComponent`.

Se borran `components/library/user-panel-edit/` y `components/library/role-new-form/`, si quedan sin uso.

Estilos globales, por el budget de 10 kB por componente:
- **`theme/styles/_pantallas.scss`** (nuevo): encabezado, estados, avisos, KPIs, botón con estado, anillo, tarjetas, chips de rol y de tipo, sus reglas de movimiento reducido y de `forced-colors`.
- **`theme/styles/_admin.scss`** (nuevo): Usuarios, Roles, el panel y el popup.
- **`_liquidaciones.scss`:** suma la salida del paso, la ficha del archivo, los filtros y los KPIs de Historial, y el agrupado de Plan de cuentas.
- **`_motion.scss`:** suma `.cc-borde-vivo` (sale de `_auth.scss`), `cc-paso-sale`, `cc-skeleton-sale` y `cc-sale`.

Textos nuevos de UI: en español, marcados con `i18n` / `$localize` y traducidos a `en` y `pt`. Son:
- las etiquetas de filtros y períodos;
- los 4 KPIs;
- los estados ("No hay liquidaciones en este período", "No pudimos cargar el historial.", "Reintentar" y "Limpiar filtros", entre otros);
- en Usuarios:
  - "Grilla", "Tarjetas", "Todos los roles" y "Sin rol";
  - los textos del panel ("Nuevo usuario", "Contraseña inicial", "Generar", "Copiar", las 5 reglas, "Crear usuario" y "Borrar usuario");
  - los textos de las protecciones;
- en Roles: "Del sistema", "{n} usuarios", "Ver usuarios", "Nuevo rol" y "Editar rol";
- los avisos de éxito ("Usuario creado.", "Usuario actualizado.", "Usuario borrado.", "Rol creado.", "Rol actualizado.", "Rol borrado." y "Contraseña copiada.");
- "Guardando…";
- los 2 textos de la política de cookies:
  - `cc-historial-periodo`: "El período elegido en el historial de liquidaciones. Se conserva al cerrar sesión.";
  - `cc-usuarios-vista`: "Si la lista de usuarios se ve como grilla o como tarjetas. Se conserva al cerrar sesión.".

Las claves que dejan de usarse (`user-panel-edit`, `role-new-form`, los textos del export y "próximamente") se borran de `messages.en.json` y `messages.pt.json`.

Dependencias nuevas: ninguna en npm ni en NuGet. `CuentaClara.Volumen` usa solo los proyectos de la solución.

## Plan de implementación

**A. API escalable**

1. **Columnas guardadas (B4):**
   - Agregar `TotalDeducciones` y `ConceptosSinClasificar`, con la migración `TotalesLiquidacion` y los índices.
   - `LiquidacionService` las mantiene al guardar y al recategorizar.
   - `ListarAsync` las lee en lugar de las subconsultas.
   - Tests xUnit.
   - `dotnet ef database update` en la base de desarrollo: las liquidaciones existentes quedan con los mismos valores que antes.
2. **Liquidaciones paginadas (B1, B2):**
   - Crear `ConsultaPagina` y `Pagina<T>`, y `ConsultaLiquidaciones` con su lista blanca.
   - `GET /api/Liquidaciones` responde `{ puedeBorrar, items, total }`.
   - En el front, Historial pasa a un `CustomStore` remoto, todavía con el diseño actual.
   - Los mocks de `liquidaciones.spec.ts` y `layout.spec.ts` suman `total`.
   - Tests xUnit.
3. **Resumen (B3):** el endpoint con agregados en SQL y sus tests.
4. **Usuarios paginados (B5):**
   - Consulta sin N+1, con búsqueda, rol y orden.
   - En el front, la grilla de Usuarios pasa a un `CustomStore` remoto, todavía con el diseño actual.
   - Tests xUnit.
5. **Alta y protecciones (B6, B7):**
   - `CreateUserDto.Roles`.
   - `CreateAsync` con los errores de Identity y `DescriptorErroresIdentity`.
   - Las 3 protecciones en `UserService`.
   - Tests xUnit.
   - Ojo: `Program.cs` está en Windows-1252 con CRLF y hay que conservar esa codificación.
6. **Roles (B8–B10):**
   - El resumen de roles en 2 consultas como máximo.
   - `DELETE /api/Roles/{id}` y las reglas de nombre.
   - Los permisos por reflexión.
   - Tests xUnit.
   - En el front, la grilla actual de Roles lee `RolResumenDto` sin romperse.
7. **Volumen (B11, Q3):**
   - Crear `CuentaClara.Volumen` con `sembrar` y `medir`.
   - Sembrar `CuentaClara_Volumen`.
   - Levantar la API contra esa base con `ConnectionStrings__DefaultConnection`.
   - Medir y agregar índices hasta cumplir 300 ms de p95.
   - Registrar el resultado en `docs/rendimiento/volumen.md`.

**B. Capa compartida (front)**

8. **Avisos (C2):** `avisar()` con su región `aria-live` y su estilo en `_pantallas.scss`. Reemplazar los `notify` de las 5 pantallas, de sus paneles y de `RolGuardService`.
9. **Encabezado (C1):** `cc-encabezado-pagina` con la compactación por scroll y su respaldo. Ponerlo en las 5 pantallas, sacar los títulos de las barras de las grillas y mover sus herramientas al encabezado.
10. **Estados y transiciones (C3, C6):** `cc-estado-vacio`, la salida del skeleton, la cascada de las primeras filas, la salida de lo borrado y el giro de "Actualizar", en Historial, Usuarios y Roles.
11. **Anillo, botón y superficies (C4, C5, C7, C8):**
    - `cc-anillo` y `cc-boton-estado`.
    - La animación común de los popups con `Popup.defaultOptions`.
    - `.cc-borde-vivo` en `_motion.scss`; `login.spec.ts` sigue pasando.
    - El spotlight en las tarjetas.

**C. Liquidaciones**

12. **Importar (I1, C9):** la salida del paso, la ficha del archivo, la cascada de la cabecera, "Confirmar y guardar" con `cc-boton-estado` y el paso "Listo" con `cc-anillo`. `liquidaciones.spec.ts` pasa sin cambiar sus selectores.
13. **Historial (H1):** los filtros con el período recordado, los 4 KPIs con `resumen`, los estados y el panel (fundido, contadores y salida de la fila borrada).
14. **Plan de cuentas (P1):** el agrupado por tipo con chips, los tokens de tipo, la banda de solo lectura y el hito al guardar.

**D. Administración**

15. **Usuarios, listas (U1, U3):** la grilla nueva, las tarjetas con carga infinita, el selector de vista recordado y por ancho, el filtro por rol con `?rol=` y la búsqueda. Sin export.
16. **Panel de usuario (U2):**
    - `usuario-panel` con ver, editar, alta y borrar;
    - la contraseña con sus reglas, "Generar" y "Copiar";
    - las protecciones en el front y los errores en línea;
    - borrar `user-panel-edit` y sus reglas en `_motion.scss`.
17. **Roles (R1):** las tarjetas con avatares y cantidad, `rol-popup` con Morph, el borrado con sus reglas y la limpieza. Borrar `role-new-form` si queda sin uso.
18. **Traducciones y cookies:**
    - `npm run extract-i18n`.
    - Traducir las claves nuevas en en y pt y borrar las que quedaron sin uso.
    - Sumar las 2 filas a la política de cookies.
    - `npm run i18n:check`.

**E. Calidad y documentación**

19. **Impeccable (Q5):** critique y audit con la matriz de Q5. Corregir en estilo y movimiento, y registrar cada hallazgo como "Corregido" o "Descartado" con su motivo.
20. **e2e (Q2):** `e2e/pantallas.spec.ts` para los criterios marcados como e2e. Actualizar `support.ts` y correr `npm run e2e` completo.
21. **Prueba real (Q4):** el script temporal con `qa.usuario` y `qa.admin` contra la API y la base de desarrollo. Las capturas se le dan al usuario para que las revise.
22. **Documentación (Q6):** `CLAUDE.md`, `docs/images/liquidaciones.png`, `usuarios.png` y `roles.png` (1440×900, tema claro, como Admin).

## Criterios de aceptación

Backend
- [ ] `dotnet build CuentaClaraAPI.sln` y `dotnet test CuentaClaraAPI.sln` pasan, incluidos los tests nuevos de Q1.
- [ ] Después de `dotnet ef database update` en la base de desarrollo, `TotalDeducciones` y `ConceptosSinClasificar` de cada liquidación coinciden con la suma de sus conceptos.
- [ ] Al recategorizar un concepto de `SinClasificar` a otra categoría, `ConceptosSinClasificar` baja en 1 y `TotalDeducciones` se recalcula, en la misma respuesta.
- [ ] `GET /api/Liquidaciones?take=201`, `?skip=-1` y `?orden=foo` responden 400.
- [ ] `GET /api/Liquidaciones?take=10` devuelve 10 ítems como máximo y el `total` real. `orden=-sinClasificar` los devuelve en ese orden.
- [ ] `GET /api/Liquidaciones` filtra por `desde`/`hasta` (inclusivos), `procesadora`, `conPendientes` y `busqueda`, y `total` cuenta solo lo filtrado.
- [ ] `GET /api/Liquidaciones/resumen` con `qa.usuario` responde 200. `porProcesadora` siempre trae las 3 procesadoras y `porMes` tiene 12 elementos como máximo.
- [ ] `GET /api/Users?rol=sin-rol` devuelve solo usuarios sin roles, y `?rol=Admin` solo administradores, cada uno con sus `roles`.
- [ ] `POST /api/Users/register` con `roles: ["Cliente"]` crea el usuario con ese rol. Con la contraseña `abc`, responde 400 con `errors` en español. Con un nombre de usuario existente, responde 409.
- [ ] Con la cookie de `qa.admin`:
  - `DELETE /api/Users/{id de qa.admin}` responde 409 "No podés borrar tu propio usuario.";
  - un `PUT` sobre sí mismo sin `Admin` en `roles` responde 409, y sus roles no cambian.
- [ ] Un `PUT` o `DELETE` que deje 0 usuarios `Admin` responde 409 "Tiene que quedar al menos un administrador." (test xUnit).
- [ ] `GET /api/Roles` trae `cantidadUsuarios`, hasta 5 `usuarios` y `delSistema` en cada rol.
- [ ] `DELETE /api/Roles/{id}`:
  - responde 409 en `Admin`, en `Cliente` y en un rol con usuarios;
  - responde 204 en un rol sin usuarios;
  - con la cookie de `qa.usuario`, responde 403.
- [ ] `PUT /api/Roles/{id de Admin}` con otro nombre responde 409. Con solo otra descripción, responde 200.

Volumen
- [ ] `CuentaClara.Volumen sembrar` se niega a correr sobre una base cuyo nombre no termina en `_Volumen`.
- [ ] Con `CuentaClara_Volumen` sembrada (50.000 liquidaciones y 10.000 usuarios) y la API local apuntando a ella, `CuentaClara.Volumen medir` informa un p95 de 300 ms o menos en:
  - `GET /api/Liquidaciones`: primera página por defecto, `orden=-sinClasificar`, `busqueda=MP-1`, `conPendientes=true` y `skip=49900`;
  - `GET /api/Liquidaciones/resumen`: con `ultimos-3-meses` y con `todo`;
  - `GET /api/Users`: primera página, `busqueda=perez`, `rol=Admin` y `skip=9900`;
  - `GET /api/Roles`.
- [ ] `docs/rendimiento/volumen.md` tiene la fecha, la máquina, la tabla de p50 y p95 y los índices agregados.

Build y calidad de código
- [ ] `SITE_URL=http://localhost:8080 npm run build` termina sin errores, incluidos los de budget.
- [ ] `npx tsc --noEmit -p tsconfig.app.json` termina sin errores, y `npm run lint-angular` no reporta más errores que `main` antes del cambio.
- [ ] `npm run i18n:check` no reporta claves faltantes ni sobrantes.
- [ ] `git grep -n "notify(" -- packages/angular/src/app/pages/liquidaciones-* packages/angular/src/app/pages/plan-cuentas packages/angular/src/app/pages/admin-* packages/angular/src/app/components/library/liquidacion-panel packages/angular/src/app/components/library/usuario-panel packages/angular/src/app/components/library/rol-popup packages/angular/src/app/core/auth` no devuelve resultados.
- [ ] `git grep -nE "Enviar fax|Oportunidades|crm-contact-details|Users\.pdf|from 'console'|próximamente" -- packages/angular/src/app/pages/admin-* packages/angular/src/app/components/library/usuario-panel` no devuelve resultados.
- [ ] `git grep -n "user-panel-edit" -- packages/angular/src` no devuelve resultados.

Capa compartida
- [ ] (e2e) Las 5 pantallas tienen un solo `h1`, dentro de `cc-encabezado-pagina`, con su título.
- [ ] (e2e) En Chromium, al desplazar la grilla de Historial 300 px, la altura del encabezado baja. Arriba de todo, vuelve a la original.
- [ ] (e2e) Un error en `GET /api/Liquidaciones` muestra `cc-estado-vacio` de tipo `error`, con "Reintentar", y ningún `.dx-toast`. "Reintentar" vuelve a pedir la lista.
- [ ] (e2e) Con 0 liquidaciones en total se ve el estado `vacio`, con "Importar liquidación". Con 0 en el período pero más de 0 en total, se ve `sin-resultados`, con "Limpiar filtros".
- [ ] (e2e) Al guardar una cuenta del plan, un usuario o un rol:
  - aparece un `.dx-toast` abajo a la derecha;
  - la región `aria-live` contiene el mensaje;
  - la fila o tarjeta ejecuta `cc-fila-guardada`.
- [ ] (e2e) Mientras se guarda, el botón muestra `cc-anillo` y su nombre accesible incluye "Guardando…". Con éxito, el anillo pasa a `cerrado` y, a los 1,2 s, el botón vuelve a `inicial`.
- [ ] (e2e) Al terminar la carga, `grid-skeleton` ejecuta un fundido de 150 ms o menos antes de salir del DOM.
- [ ] (e2e) Las primeras filas de Historial ejecutan `cc-fade-up` con delays crecientes. Al desplazar y cargar otra página, las filas nuevas no animan.
- [ ] (e2e) 2 s después de cargar cada una de las 5 pantallas, sin interacción, `document.getAnimations()` no tiene animaciones en curso dentro de `.content`.
- [ ] (e2e) Los `dx-popup` de Roles y el diálogo de `confirm()` ejecutan una animación de entrada con escala al abrirse.
- [ ] (e2e) Al mover el mouse sobre una tarjeta de KPI, de procesadora, de usuario o de rol, `--cc-spot-x` cambia. El botón principal del encabezado tiene una animación en curso con hover y ninguna sin hover ni foco.

Importar
- [ ] `liquidaciones.spec.ts` pasa sin cambiar sus selectores (`cc-paso-entra`, `.cc-exito-*`, `aria-pressed`, los nombres de los botones y "Archivo leído: …").
- [ ] (e2e) Al pasar de "Procesadora" a "Archivo", el panel saliente ejecuta `cc-paso-sale` antes de que el entrante ejecute `cc-paso-entra`. Al volver, `cc-paso-sale-atras` y `cc-paso-entra-atras`.
- [ ] (e2e) Después de leer el archivo, se ve la ficha con el nombre, el tamaño y el formato, y "Cambiar archivo" vuelve a la zona de arrastre.
- [ ] (e2e) Al confirmar, "Confirmar y guardar" pasa por `cargando` y `exito` antes del paso "Listo", y el paso "Listo" muestra `cc-anillo` en estado `cerrado`.

Historial
- [ ] (e2e) Sin `cc-historial-periodo`, el período es "Últimos 3 meses" y la primera petición lleva el `desde` y el `hasta` de la tabla de períodos. Al elegir "Todo" y recargar, sigue en "Todo" y la petición no lleva fechas.
- [ ] (e2e) `cc-historial-periodo` sobrevive al logout.
- [ ] (e2e) Las peticiones a `GET /api/Liquidaciones` siempre llevan un `take` de 200 o menos. Con `total` de 50.000 en el mock, desplazar la grilla pide páginas con `skip` mayor que 0.
- [ ] (e2e) Ordenar por "Sin clasificar" envía `orden=sinClasificar` o `orden=-sinClasificar`. Buscar envía `busqueda`.
- [ ] (e2e) Los 4 KPIs muestran los valores del mock de `resumen` con `ccContador`. Cambiar el período o la procesadora vuelve a pedir `resumen` con los filtros nuevos.
- [ ] (e2e) El clic en "Con conceptos sin clasificar" activa "Solo con pendientes" y la petición lleva `conPendientes=true`. El clic en la barra de Payway filtra por `procesadora=Payway`.
- [ ] (e2e) Con el panel abierto, al abrir otra liquidación el contenido del panel ejecuta un fundido, y los totales del panel tienen el DOM de `ccContador`.
- [ ] (e2e) Como Admin, borrar desde el panel ejecuta `cc-sale` en la fila antes de recargar la lista.
- [ ] (e2e) Como Cliente, el panel no muestra "Borrar".

Plan de cuentas
- [ ] (e2e) La grilla muestra 4 grupos (Ventas, Ajustes, Gastos e Impuestos), expandidos y con su chip de tipo, y las 13 cuentas.
- [ ] (e2e) Como Cliente, se ve la banda `role="note"` de solo lectura y no hay celdas editables. Como Admin, la banda no está y la edición guarda con `avisar()` y el destello.

Usuarios (Admin)
- [ ] (e2e) Sin `cc-usuarios-vista`, a 1440×900 se ve la grilla y a 390×844 se ven las tarjetas. Al elegir "Tarjetas" a 1440×900 y recargar, siguen las tarjetas, y el botón "Tarjetas" tiene `aria-pressed="true"`.
- [ ] (e2e) En tarjetas, con `total` de 120 en el mock, llegar al final pide la página siguiente (`skip=48`, `take=48`).
- [ ] (e2e) En la grilla, la celda "Usuario" muestra las iniciales con `imageUrl` vacía, y la columna "Roles" muestra chips.
- [ ] (e2e) El filtro "Sin rol" envía `rol=sin-rol`. `#/admin-users-list?rol=Admin` abre con el filtro "Administrador" ya elegido.
- [ ] (e2e) El panel de usuario no tiene "Empresa", "Cargo", "Asignado a", "Llamar", "Enviar fax", "Detalles" ni "Oportunidades".
- [ ] (e2e) "Agregar usuario" abre el panel en modo alta.
  - Mientras se escribe, las 5 reglas de la contraseña se tildan.
  - "Generar" completa una contraseña que cumple las 5.
  - "Copiar" muestra "Contraseña copiada.".
  - "Crear usuario" envía `POST /api/Users/register` con `roles`.
- [ ] (e2e) Con un 409 en el alta, el panel muestra en un `role="alert"` "Ya existe un usuario con ese nombre de usuario o email.".
- [ ] (e2e) Sobre el usuario de la sesión, "Borrar usuario" está deshabilitado con "No podés borrar tu propio usuario." y el chip Admin no se puede quitar.
- [ ] (e2e) Borrar otro usuario pide confirmación, envía `DELETE /api/Users/{id}`, ejecuta `cc-sale` en su fila o tarjeta y muestra "Usuario borrado.".
- [ ] (e2e) La pantalla no tiene botones de export.

Roles (Admin)
- [ ] (e2e) Se ve una tarjeta por rol con nombre, descripción y cantidad de usuarios, con hasta 5 avatares y "+N" cuando hay más. `Admin` y `Cliente` llevan "Del sistema".
- [ ] (e2e) "Ver usuarios" lleva a `#/admin-users-list?rol=<nombre>`.
- [ ] (e2e) "Borrar" está deshabilitado en `Admin`, en `Cliente` y en los roles con usuarios. En un rol sin usuarios, pide confirmación, envía `DELETE /api/Roles/{id}`, ejecuta `cc-sale` en la tarjeta y muestra "Rol borrado.".
- [ ] (e2e) "Editar" en `Admin` abre `rol-popup` con el nombre de solo lectura. "Agregar rol" lo abre vacío. Un 409 se muestra en línea con `role="alert"`.

Por rol
- [ ] (e2e) Como Cliente, las 3 pantallas de Liquidaciones funcionan, y `#/admin-users-list` y `#/admin-role-list` vuelven a Importar con el aviso, ahora con `avisar()`.
- [ ] (e2e) Como Admin, las 5 pantallas cargan sin errores en la consola.

Movimiento
- [ ] `git diff main -- '*.scss' | grep -E '^\+.*(transition|animation)\s*:' | grep -v 'var(--ease-'` no devuelve líneas.
- [ ] (e2e) Con `page.emulateMedia({ reducedMotion: 'reduce' })`, en las 5 pantallas:
  - las animaciones nuevas (`cc-paso-sale`, `cc-skeleton-sale`, `cc-sale`, cascadas, anillo, popups y fundido del panel) tienen duración `0s`;
  - `ccContador` pinta el valor final;
  - `--cc-spot-x` no cambia al mover el mouse.
- [ ] (e2e) Las animaciones de uso diario medidas (salida del paso, salida del skeleton, salida de lo borrado y fundido del panel) tienen `delay + duration` de 240 ms o menos. El cierre de `cc-anillo` dura 600 ms o menos.
- [ ] `login.spec.ts` pasa completo después de mover el borde vivo a `.cc-borde-vivo`.

Accesibilidad
- [ ] (e2e) En los 2 temas, los títulos, las descripciones, los KPIs, los chips de rol y de tipo, los textos de los estados y los avisos tienen un contraste de 4,5:1 o más contra su fondo, medido con los colores computados.
- [ ] (e2e) Con teclado se pueden alcanzar y activar los filtros de Historial y de Usuarios, el selector de vista, las tarjetas de usuario y de rol (Enter abre su panel o popup), "Generar" y "Copiar".
- [ ] (e2e) Al cerrar el panel de usuario o el popup de rol, el foco vuelve al elemento que los abrió.
- [ ] (e2e) Las ilustraciones de `cc-estado-vacio`, `cc-anillo` y las mini curvas o barras de los KPIs llevan `aria-hidden="true"`, y cada KPI tiene su valor como texto accesible.
- [ ] (e2e) A 390×844 y a 320×568, en las 5 pantallas, `scrollWidth <= innerWidth`.
- [ ] (e2e) En Historial a 1440×900 sigue habiendo una sola barra de scroll vertical, con el encabezado y los KPIs.

Prueba real, Impeccable y documentación
- [ ] La prueba real de Q4 terminó sin errores con `qa.usuario` y `qa.admin`, y `qa.temporal` y `QaTemporal` no quedaron en la base.
- [ ] El usuario revisó las capturas de Q4.
- [ ] `docs/impeccable/auditoria.md` tiene la sección "SPEC 07" con los hallazgos del critique y del audit de las 5 pantallas. Cada hallazgo tiene el estado "Corregido" o "Descartado" con su motivo.
- [ ] `npm run e2e` pasa completo (`pantallas`, `liquidaciones`, `layout`, `login`, `marca`, `consent-analytics` y `sin-measurement-id`).
- [ ] `docs/images/liquidaciones.png`, `usuarios.png` y `roles.png` muestran las pantallas nuevas.
- [ ] `CLAUDE.md` documenta:
  - la capa compartida y sus parciales;
  - `avisar()`;
  - el contrato de paginado;
  - el resumen y las columnas guardadas;
  - las protecciones de admin;
  - `CuentaClara.Volumen`;
  - `cc-historial-periodo` y `cc-usuarios-vista`.
- [ ] La política de cookies lista `cc-historial-periodo` y `cc-usuarios-vista`.

## Decisiones

- **Sí:** un solo spec con las 5 pantallas, la capa compartida, el backend y las pruebas. Lo eligió el usuario. El plan se ordena para que cada paso deje la app funcionando.
- **No:** 2 specs (por área o por capa), aunque el trabajo es grande.
- **Sí:** rediseño visual completo. Lo eligió el usuario.
- **No:** solo movimiento y estados, ni movimiento con limpieza de admin.
- **Sí:** movimiento sobrio con hitos. Lo eligió el usuario:
  - 240 ms o menos y solo `transform` y `opacity` en el uso diario;
  - 600 ms o menos en los hitos;
  - nada en bucle.

  Son pantallas que tesorería tiene abiertas toda la jornada.
- **No:** el nivel expresivo del login en todas las pantallas, ni solo fundidos.
- **Sí:** las 4 familias de efectos (transiciones de estado, feedback de acciones, popups/paneles/avisos y superficies). Lo eligió el usuario.
- **Sí:** el hito es "la cuenta que cierra": el anillo de la marca se cierra con el check, más el destello de fila. Lo eligió el usuario. Es coherente con la pantalla de carga y el login.
- **No:** confeti, ni solo el check.
- **Sí:** `cc-anillo` es un componente nuevo que reutiliza los keyframes `cc-anillo-giro`. El login conserva su marcado, para no tocar `login.spec.ts` ni la sincronía con la pantalla de carga.
- **Sí:** `avisar()` sobre `notify` de DevExtreme, en pila abajo a la derecha y con duraciones fijas. Lo eligió el usuario.
- **No:** un sistema de toasts propio (DevExtreme ya resuelve la pila y el tema), ni solo un estilo global.
- **Sí:** `avisar()` también escribe en una región `aria-live`, para no depender del `role` que ponga `dx-toast`.
- **Sí:** encabezado común, con las herramientas de la grilla movidas a él y compactación por scroll-driven animations. Lo eligió el usuario.
- **No:** el título dentro de la barra de la grilla.
- **Sí:** la compactación no tiene respaldo en JS. Sin `animation-timeline`, el encabezado queda fijo: es un adorno, no una función.
- **Sí:** KPIs de Historial con un endpoint nuevo y un selector de período. Lo eligió el usuario.
- **No:** KPIs calculados en el front (con paginado no hay todas las filas), ni 12 meses fijos, ni todo el historial sin período.
- **Sí:** el período arranca en "Últimos 3 meses" y se recuerda en `cc-historial-periodo`. Lo eligió el usuario. "Este mes" queda vacío los primeros días.
- **Sí:** el resumen responde al período y a la procesadora, pero no a la búsqueda ni a "Solo con pendientes": los KPIs resumen el período, y la búsqueda es para encontrar una liquidación.
- **Sí:** paginado, orden y filtros en el servidor con un contrato propio (`skip`, `take`, `orden`, `busqueda` y filtros explícitos, con `{ items, total }` dentro de `ApiResult`). Lo eligió el usuario.
- **No:** `DevExtreme.AspNet.Data`, porque suma 2 dependencias, sale de `ApiResult` y expone `IQueryable` hasta el controlador.
- **Sí:** se quitan el header filter y los filtros de columna de las grillas paginadas. Se reemplazan por los filtros explícitos del encabezado, que la API sabe resolver con índices.
- **Sí:** `take` de 200 como máximo, para que ninguna petición traiga todo.
- **Sí:** se garantizan 50.000 liquidaciones y 10.000 usuarios con un p95 de 300 ms o menos, medido con la API y SQL Server locales. Lo eligió el usuario.
- **No:** 500.000 / 50.000, ni no fijar un número.
- **Sí:** `TotalDeducciones` y `ConceptosSinClasificar` pasan a ser columnas guardadas. Lo eligió el usuario. Así ordenar, filtrar por pendientes y el resumen salen de una sola tabla con índices.
- **No:** subconsultas con un índice cubriente, porque ordenar por esas columnas recorre todos los conceptos.
- **Sí:** las columnas las mantiene `LiquidacionService` en la misma transacción que guarda o recategoriza. Un test verifica que coinciden con los conceptos.
- **Sí:** herramienta de consola `CuentaClara.Volumen`, con una base aparte que debe terminar en `_Volumen`. Lo eligió el usuario. Nunca toca la base de desarrollo.
- **No:** un script SQL con medición manual.
- **Sí:** los 10.000 usuarios se siembran con un hash precalculado, sin `UserManager`, porque hashear 10.000 contraseñas tarda minutos.
- **Sí:** Importar conserva el asistente y se pule. Lo eligió el usuario. Se conservan los 4 pasos y los selectores de los e2e.
- **No:** un asistente a dos columnas.
- **Sí:** Plan de cuentas agrupado por tipo, con chips de color. Lo eligió el usuario.
- **No:** tarjetas por categoría, ni la misma grilla con estilo nuevo.
- **Sí:** Usuarios con 2 vistas (grilla y tarjetas), con un selector recordado en `cc-usuarios-vista`. Sin una elección previa, decide el ancho. Lo eligió el usuario.
- **Sí:** las tarjetas cargan de a 48 con un centinela (`IntersectionObserver`). Usan el mismo endpoint paginado que la grilla.
- **Sí:** el filtro de rol distingue "Sin rol" de "Cliente": un admin necesita ver qué usuarios no tienen rol asignado, aunque la app los trate como Cliente.
- **Sí:** Roles en tarjetas, con la cantidad de usuarios y avatares apilados. Lo eligió el usuario. Hay pocos roles.
- **No:** la grilla con una columna de cantidad.
- **Sí:** alta real, edición y borrado de usuarios, usuarios por rol y edición y borrado de roles, con los endpoints que faltan. Lo eligió el usuario.
- **Sí:** la contraseña inicial la escribe el admin, con las reglas visibles, "Generar" y "Copiar". Lo eligió el usuario.
- **No:** que la genere la API, ni un campo simple sin generador.
- **Sí:** las protecciones contra quedarse sin administradores están en la API (409) y también en el front. Lo eligió el usuario.
- **No:** solo en el front, porque `currentUser` se puede editar en el navegador; tampoco quedarse sin protección.
- **Sí:** `Admin` y `Cliente` son roles del sistema: no se borran ni se renombran, porque `NombresRoles`, `[Authorize(Roles = ...)]` y `SembradorRoles` dependen de sus nombres.
- **Sí:** los mensajes de la API quedan en español (`CLAUDE.md`). El front muestra sus propios textos traducidos en los casos que ya conoce (409 del alta y las protecciones) y el de la API solo como respaldo.
- **Sí:** `usuario-panel` reemplaza a `user-panel-edit` y se borra el viejo. Lo único que lo usaba era Usuarios, y sus rótulos eran de la plantilla.
- **Sí:** se quita el export de Usuarios y Roles. Venía de la plantilla, y con paginado en el servidor `exportDataGrid` pediría todo sin `take`. Si se necesita, va en otro spec con un endpoint propio.
- **Sí:** la animación de los popups se configura con `Popup.defaultOptions` (JS, como el `dx-drawer` del SPEC 06). Es la segunda excepción documentada a `var(--ease-...)`.
- **Sí:** `.cc-borde-vivo` sale de `_auth.scss` a `_motion.scss`, como la aurora pasó a `_aurora.scss` en el SPEC 06. Así no se duplica.
- **Sí:** estilos globales en `_pantallas.scss` y `_admin.scss`, por el budget de 10 kB por componente, como en los SPEC 02 a 06.
- **Sí:** las 4 capas de pruebas (e2e, xUnit, prueba real con los 2 roles e Impeccable), más la medición de volumen. Lo eligió el usuario.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| EF InMemory no valida que las consultas se traduzcan a SQL. Una consulta que pasa los tests puede evaluarse en memoria o fallar en SQL Server | `CuentaClara.Volumen medir` y la prueba real (Q4) corren contra SQL Server. Una evaluación en el cliente rompe el p95 o lanza excepción, y aparece antes de cerrar el spec. |
| Las columnas guardadas se desincronizan de los conceptos | Solo `LiquidacionService` las escribe, en la misma transacción que los conceptos. Hay tests al guardar y al recategorizar, y un criterio contra la base de desarrollo. |
| La búsqueda con `LIKE '%texto%'` no usa índices y supera los 300 ms | Con 50.000 y 10.000 filas, un recorrido de una sola tabla entra en el presupuesto. Si la medición falla, pasa a búsqueda por prefijo en esos campos y se registra en `docs/rendimiento/volumen.md`. |
| Un `skip` muy alto (49.900) es lento con `OFFSET` | El orden por defecto usa una columna con índice. Si no entra en 300 ms, se agrega un índice compuesto con el desempate por `Id`. Está medido en un criterio. |
| Un admin se deja sin administradores | Las 3 protecciones de B7 en la API, con tests, y las acciones deshabilitadas en el front. |
| Cambiar los contratos de `GET /api/Liquidaciones`, `/api/Users` y `/api/Roles` rompe los mocks de los e2e existentes | Los mocks se actualizan en el mismo paso que cada contrato (pasos 2, 4 y 6). `support.ts` compara por `pathname`, así que la query no afecta. |
| `animation-timeline` no existe en Firefox ni en Safari viejos | Hay un respaldo `@supports`: el encabezado queda fijo. El criterio de compactación se mide en Chromium. |
| `Popup.defaultOptions` cambia también los popups de las páginas demo | Las páginas demo no tienen ruta (SPEC 06), así que no se ven. |
| La salida del paso de Importar demora la navegación y rompe los tiempos de `liquidaciones.spec.ts` | Dura 150 ms o menos, y con movimiento reducido es instantánea. El e2e espera por el `aria-current` del paso, no por tiempos. |
| `user-panel-edit` o `role-new-form` se usan en algún otro lugar | Antes de borrarlos se busca con `git grep`. Si aparece otro uso, el componente queda y se registra. |
| Sembrar 50.000 liquidaciones con conceptos y archivos tarda mucho | Inserción por lotes con `AddRange` y `SaveChanges` cada 1.000 liquidaciones, con `AutoDetectChanges` apagado. Los archivos son de pocos bytes. |
| La prueba real deja datos de prueba en la base de desarrollo | El script borra `qa.temporal` y `QaTemporal` al final, también si falla (bloque `finally`), y hay un criterio que lo verifica. |
| Los estilos nuevos rompen el budget de 10 kB por componente | Todo va en parciales globales (`_pantallas.scss`, `_admin.scss` y `_liquidaciones.scss`). |
| Editar `Program.cs` rompe su codificación (Windows-1252 con CRLF) | Se edita conservando la codificación, y se revisa con `git diff` que solo cambien las líneas nuevas (`DescriptorErroresIdentity`). |
| `dotnet build` modifica los `obj/` versionados de Infrastructure | No incluirlos en el stage. |
| Un spec tan grande deja la app a medio camino | Cada paso deja la app funcionando: el backend primero, con el front adaptado al contrato nuevo sin rediseño, y después las pantallas una por una. |

## Lo que **no** está en este spec

- Cambios en el login, `/auth/*`, el sidebar, el toolbar, la pantalla de carga y la política de cookies, salvo sus 2 filas nuevas.
- Borrar las páginas demo, `DataService` y `form-popup`.
- Export de usuarios y roles, y export masivo de Historial.
- Perfil propio, cambio y recuperación de contraseña, y forzar el cambio en el primer ingreso.
- Activar o desactivar usuarios, y auditoría de cambios.
- Permisos más finos que Admin / Cliente y multiempresa.
- Aplicar cambios de rol sin volver a iniciar sesión.
- Paleta de comandos, buscador global y notificaciones reales.
- Acciones en lote.
- Grillas adaptadas a celular más allá de no tener scroll horizontal.
- Búsqueda de texto completo.

Cada uno de esos puntos, si se hace, va en su propio spec.
