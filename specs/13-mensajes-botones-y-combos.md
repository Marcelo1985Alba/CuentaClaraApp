# SPEC 13 — Mensajes, botones y combos modernos

> **Estado:** Implementado
> **Depende de:** SPEC 02, SPEC 06, SPEC 07, SPEC 10, SPEC 11, SPEC 12
> **Fecha:** 2026-12-13
> **Objetivo:** Modernizar, reestilando DevExtreme, los avisos, los diálogos, la validación, las alertas en línea, los botones internos y con estado y los combos de las pantallas internas, y mostrar la versión de la app en el sidebar.

## Por qué existe este spec

El SPEC 10 dejó modernos los botones de nuestros templates y las grillas. Lo demás sigue con el aspecto de fábrica de Fluent o con estilos sueltos:

- **Avisos (`avisar()`).** Un solo texto, sin ícono, sin botón para cerrar y sin pausa: un error de 6 s se va aunque el mouse esté encima. Los errores juntan el mensaje genérico y el de la API en una sola línea, o muestran solo uno de los dos.
- **Diálogos (`confirmar()`).** Título, texto y dos botones. No hay ícono, y lo que se pierde ("También se borran sus conceptos y el archivo original") va mezclado con la pregunta.
- **Validación.** Es el globo rojo de DevExtreme, que flota encima del campo de abajo. Solo `anuncio-popup` lo pone debajo (S11-18), y `usuario-panel` lo deja siempre visible en dos campos.
- **Alertas en línea.** Hay 8 estilos para lo mismo: `cc-admin-alerta` (6 templates), `cc-alerta-error` / `-aviso` / `-ok` (Importar), `cc-usuarios-mas-error`, `cc-kpis-error`, `cc-notificaciones-error`, `cc-cuenta-error`, `cc-banda-lectura` (Plan de cuentas) y `cc-banda` (`banda-app`). Las notas de ayuda usan 4 clases: `cc-admin-nota`, `cc-ap-nota`, `cc-cuenta-nota` y `cc-cuenta-tipo-nota`.
- **Botones.**
  - Los internos de DevExtreme quedaron como estaban: la flecha de los combos, la cruz de limpiar, la lupa, la cruz de los chips.
  - `cc-boton-estado` está solo en 7 botones de guardar. Descargar, borrar, suspender o enviar una prueba no muestran que están trabajando.
  - Los botones de solo ícono no tienen tooltip (hay un solo `hint` en las pantallas propias).
- **Combos.** La lista de Fluent: opciones de unos 28 px, la elegida con relleno, sin check, la búsqueda sin resaltar y el texto genérico de DevExtreme cuando no hay opciones. En el celular se abre igual que en el escritorio, pegada al campo.
- **Versión.** No hay: `packages/angular/package.json` dice `0.1.0`, no hay tags y la API no tiene `<Version>`. Nadie sabe qué versión está mirando.

En las preguntas, el usuario eligió:
- en mensajes: **avisos, diálogos, validación y alertas en línea**;
- en botones: **lo que quedó afuera del SPEC 10** y **estados e íconos**, con **cargando y éxito en todas las acciones**;
- en combos: **los select box propios, el tag box de Roles, la categoría de las grillas y el selector de cliente**;
- **reestilar DevExtreme**, sin componentes propios en lugar de sus widgets;
- en los avisos: **ícono por tipo, botón cerrar y pausa, acción y título con detalle**;
- en los diálogos: **ícono por tipo, consecuencia destacada y escribir para confirmar** (al borrar un cliente);
- en la validación: **el texto debajo del campo**;
- en los combos: **la lista renovada, la búsqueda con resaltado, el botón limpiar y la hoja inferior en el celular**;
- **el login afuera**;
- la versión: **SemVer a mano más el commit**, en el **pie del sidebar** (y en Mi cuenta › App), sin link.

## Alcance

**Incluido:**

Versión
- **V1 — Número.**
  - La fuente única es `version` de `packages/angular/package.json`. Con este spec pasa de `0.1.0` a `1.13.0`.
  - Regla: al cerrar cada spec el menor pasa al número del spec (`1.<N>.0`). Un arreglo publicado entre specs sube el parche (`1.13.1`). El mayor queda en 1 (la app está en producción desde el SPEC 08).
  - El front lo toma al compilar con `import { version } from '<ruta>/package.json'` (`resolveJsonModule` ya está activo).
- **V2 — Commit y fecha.**
  - `src/index.html` suma `<meta name="cc-commit" content="__CC_COMMIT__">` y `<meta name="cc-compilada" content="__CC_COMPILADA__">`.
  - `tools/postbuild.mjs` los reemplaza en cada idioma con `git rev-parse --short HEAD` y la fecha del build (ISO, `AAAA-MM-DD`). Ya recalcula el hash de `index.html` en `ngsw.json`, así que el service worker no cambia.
  - Si `git` falla, escribe `desconocido`, avisa por consola y no corta el build.
  - Con `ng serve` los marcadores quedan sin reemplazar: el front los trata como "compilación local".
- **V3 — Sidebar.**
  - Expandido: `v1.13.0` debajo del botón de rail, en 12 px y el color de etiqueta, con `aria-label` "Versión 1.13.0". Al pasar el mouse, el tooltip dice "Versión 1.13.0 · 7241d84 · compilada el 13/12/2026" (o "compilación local").
  - En rail: no se ve. El tooltip del botón de rail suma una segunda línea, "v1.13.0".
  - En el cajón (<1024 px), que no tiene el pie del rail: al final del menú, con el mismo estilo.
  - No es un link y no se puede enfocar: el detalle está en Mi cuenta.
- **V4 — Mi cuenta › App.** Una línea "Versión 1.13.0 · 7241d84 · compilada el 13/12/2026" (con `ccFecha`), visible para todos.

Mensajes
- **M1 — Avisos (`avisar()`).**
  - `avisar()` acepta un texto, como hoy, o un `ContenidoAviso` (ver "Modelo de datos"): título, detalle opcional y acción opcional.
  - **Contenido:** ícono de 20 px del tipo, título en 14 px peso 600, detalle en 13 px con el color de etiqueta, la acción como botón terciario de 28 px y la cruz de cerrar de 28 px (solo ícono, `aria-label` "Cerrar aviso"), arriba a la derecha.
  - **Íconos:** éxito, un check en círculo; info, una "i"; aviso, un triángulo; error, una cruz en círculo. Van en el color del tipo, con 3:1 o más sobre la superficie del aviso.
  - **Superficie:** la elevada de la app, con un borde de 1 px `--border-color`, radio de 12 px y `--shadow-lift`. El tinte del tipo queda solo en el ícono (sin fondo tintado).
  - **Tiempo:** las duraciones de hoy (3, 3, 5 y 6 s); con una acción, 8 s. El tiempo se pausa mientras el mouse está encima o el foco está adentro, y vuelve a correr entero al salir.
  - **Lugar:** abajo a la derecha, con el ancho `min(400px, 100vw - 32px)`, en la misma pila (`up-push`).
  - **Región viva:** se anuncia "título. detalle." en el nivel de hoy (`polite` / `assertive`).
  - **La acción siempre existe también en la pantalla.** El aviso es un atajo, no el único camino (no hay que llegar al toast con el teclado para hacer algo).
- **M2 — Usos.**

  | Aviso | Cambio |
  | --- | --- |
  | Todo error que hoy junta un genérico con `mensajeApi(error)` o `mensajeError(error, …)` | Título: el genérico ("No se pudo descargar el Excel."). Detalle: el mensaje específico (de la API, sin conexión o del servidor), si es distinto del título. Helper `avisoDeError(generico, error)` en `core/avisos/mensaje-error.ts`. |
  | Errores de `usuario-panel` y `cliente-panel` (`mensajes.join(' ')`) | Título "No se pudo guardar el usuario." / "No se pudo guardar el cliente." y los mensajes en el detalle. |
  | "Contraseña restablecida. Copiala y pasásela al usuario." | Título "Contraseña restablecida." y detalle "Copiala y pasásela al usuario.". |
  | "No se pudo copiar la contraseña. Seleccionala y copiala a mano." | Título y detalle, partido en el punto. |
  | "No se pudo guardar la apariencia en tu cuenta. Quedó en este dispositivo." | Título y detalle, con la acción "Reintentar". |
  | Fallas al descargar (Excel y original en `liquidacion-panel`; Excel y ejemplos en Importar) | Acción "Reintentar". |
  | "No se pudieron marcar como leídas", "No se pudo enviar la notificación de prueba" y "No se pudieron guardar las preferencias" | Acción "Reintentar". |
  | El resto | Un solo título, como hoy. |

- **M3 — Diálogos (`confirmar()`).**
  - `peligro?: boolean` pasa a `tono: 'peligro' | 'atencion' | 'neutro'` (por defecto `neutro`).
  - **Ícono** de 20 px en un círculo de 40 px con el tinte del tono, arriba a la izquierda, al lado del título: papelera roja (`peligro`), triángulo ámbar (`atencion`) e "i" en `--accent-color` (`neutro`).
  - **Consecuencia:** `consecuencia` va en su propio párrafo, debajo de la pregunta, en peso 500 y color texto.
  - **Botón de acción:** peligro relleno con `peligro` (como hoy) y primario con `atencion` y `neutro`. Foco inicial en "Cancelar" con `peligro` y `atencion`.
  - **Escribir para confirmar** (`escribir`):
    - el diálogo suma la etiqueta "Para confirmar, escribí «\<texto\>»." y un campo de texto;
    - el botón de acción queda deshabilitado hasta que el campo coincide, sin distinguir mayúsculas ni los espacios de los extremos (sí las tildes);
    - el foco inicial va al campo, y Enter con el texto correcto confirma.
  - Esc y "Cancelar" siguen resolviendo `false`, y el foco vuelve a donde estaba.

  | Llamada | `tono` | Pregunta | `consecuencia` | `escribir` |
  | --- | --- | --- | --- | --- |
  | Borrar usuario | `peligro` | ¿Borrar a {nombre}? | Ya no va a poder entrar a CuentaClara. Esta acción no se puede deshacer. | — |
  | Borrar cliente | `peligro` | ¿Borrar a {nombre}? | También se borra su plan de cuentas. Esta acción no se puede deshacer. | el nombre del cliente |
  | Borrar liquidación | `peligro` | ¿Borrar la liquidación {número}? | Se borran sus {n} conceptos y el archivo original. Esta acción no se puede deshacer. | — |
  | Borrar rol | `peligro` | ¿Borrar el rol {nombre}? | Esta acción no se puede deshacer. | — |
  | Suspender cliente | `atencion` | ¿Suspender a {nombre}? | Sus usuarios no van a poder entrar hasta que lo reactives. Sus datos no se tocan. | — |
  | Reactivar cliente | `neutro` | ¿Reactivar a {nombre}? | Sus usuarios van a poder volver a entrar. | — |
  | Cambiar de cliente (Importar) | `atencion` | ¿Cambiar de cliente? | Vas a perder la liquidación leída. | — |
  | Enviar a todos los clientes (anuncio) | `atencion` | ¿Enviar el anuncio a todos los clientes? | El texto de hoy de `mensajeTodos()` ("…de los N clientes activos."). | — |

- **M4 — Validación de campos** (paneles, popups y Mi cuenta; las 6 pantallas con `dx-validator`: `usuario-panel`, `cliente-panel`, `rol-popup`, `cambiar-clave-popup`, `anuncio-popup` y `mi-cuenta`).
  - El mensaje va **debajo del campo, en el flujo**: el campo crece y empuja lo de abajo, sin globo ni flecha, y no tapa el campo siguiente.
  - Texto de 13 px en el color de error de texto (`danger-text` de la paleta), con un ícono de 14 px (cruz en círculo) a la izquierda. El borde del campo queda rojo, como hoy.
  - Se ve mientras el campo es inválido (`validationMessageMode: 'always'`), no solo con el foco. Aparece al salir del campo con un valor inválido o al guardar.
  - Al guardar con errores, el foco va al primer campo inválido.
  - El mensaje queda en el `aria-describedby` del campo, sin pisar las descripciones propias (`mantenerDescripcion()` del SPEC 11).
  - Se configura una vez para todos los editores de la zona interna (`defaultOptions` en `configurarValidacion()`), no campo por campo.
  - **Grilla del Plan de cuentas:** la celda no tiene lugar debajo; conserva el globo de DevExtreme, con el color, el radio y el ícono nuevos.
- **M5 — Alertas en línea.**
  - Componente `cc-alerta` (`components/utils/alerta`): `tipo` (`info`, `exito`, `aviso`, `error`), `titulo` opcional, el texto como contenido y el slot `[acciones]`. Ícono por tipo (los de M1, o `icono` para otro, como el candado del Plan), superficie con el tinte del tipo al 6 % y borde de 1 px al 35 %, radio de 10 px.
  - `role`: `alert` para `error` y `aviso`, `status` para `info` y `exito`, salvo que se pase `rol` (el Plan usa `note`).
  - Reemplaza a `cc-admin-alerta`, `cc-alerta-error` / `-aviso` / `-ok`, `cc-usuarios-mas-error`, `cc-kpis-error`, `cc-notificaciones-error`, `cc-cuenta-error` y `cc-banda-lectura`. Sus estilos se borran.
  - `banda-app` queda como banda de ancho completo, con los íconos y colores de los tipos: "Sin conexión" es `aviso`, "Hay una versión nueva" es `info` e "irrecuperable" es `error`.
  - **Notas de ayuda:** una clase común `cc-nota` (13 px, color de etiqueta, ícono opcional de 14 px) reemplaza a `cc-admin-nota`, `cc-ap-nota`, `cc-cuenta-nota` y `cc-cuenta-tipo-nota`.

Botones
- **B1 — Botones internos de DevExtreme** (en `html[data-zona="app"]`):
  - el desplegable de select box, tag box y la categoría de las grillas;
  - la cruz de limpiar de los editores;
  - la lupa de las búsquedas;
  - el ojo de las contraseñas (`cc-clave-ojo`, que el SPEC 10 ya acomodó) para que mida igual que los demás.

  Todos miden 28 px de ancho y el alto del campo menos 4 px, con radio de 6 px, ícono de 16 px en el color de etiqueta y el hover terciario (`--cc-boton-hover`). El desplegable es un chevron que gira 180° al abrir (`--dur-fast`, `--ease-out`; sin giro con movimiento reducido). La cruz de los chips (M7) y las cruces de avisos y diálogos siguen la misma regla.
- **B2 — Cargando y éxito en todas las acciones.**
  - Todo `dx-button` cuya acción espera a la API pasa a `cc-boton-estado`, con su `textoCargando`:

    | Dónde | Botón | `textoCargando` |
    | --- | --- | --- |
    | `liquidacion-panel` | Descargar Excel, Descargar original | "Descargando…" |
    | `liquidacion-panel` | Borrar liquidación | "Borrando…" |
    | Importar | Descargar Excel (resultado) y los ejemplos PDF / Excel | "Descargando…" |
    | `usuario-panel` | Borrar usuario | "Borrando…" |
    | `usuario-panel` | Restablecer contraseña | "Restableciendo…" |
    | `usuario-panel` y Mi cuenta | Cambiar foto (mientras sube) | "Subiendo…" |
    | `cliente-panel` | Borrar cliente | "Borrando…" |
    | `cliente-panel` | Suspender / Reactivar | "Suspendiendo…" / "Reactivando…" |
    | Roles (tarjeta) | Borrar | "Borrando…" |
    | Mi cuenta | Enviar prueba | "Enviando…" |
    | Campana | Marcar todas como leídas | "Marcando…" |
    | `banda-app` | Actualizar | "Actualizando…" |

  - El éxito es el de hoy: el anillo cierra con el check y a los 1,2 s vuelve a `inicial`. Si la acción cierra el panel o el popup (borrar), se cierra cuando termina el éxito, como `cambiar-clave-popup`.
  - Si falla, vuelve a `inicial` y aparece el aviso de error.
  - `cc-boton-estado` acepta los `tipo` / `modo` de las variantes del SPEC 10 (secundario, terciario y peligro), con el anillo en el color del texto del botón y el éxito en esmeralda.
  - **Quedan afuera:** "Reintentar", "Actualizar" (grillas) y "Cargar más", porque su zona ya muestra el skeleton; y los botones que solo navegan o abren algo ("Abrir liquidación existente", "Ver en historial", "Operar como este cliente", "Agregar …").
  - Como dice el SPEC 11, ninguno se deshabilita mientras trabaja: ignora los clics.
- **B3 — Tooltips en los botones de solo ícono.**
  - `activarTooltips()` (`core/tooltip/tooltips.ts`), que se activa con la zona interna (`SideNavOuterToolbarComponent`), muestra un tooltip para:
    - todo `dx-button` sin texto (`.dx-button-has-icon:not(.dx-button-has-text)`), con su `aria-label`;
    - el `.dx-closebutton` de los popups;
    - cualquier elemento con `data-cc-tooltip` (texto propio, como la versión de V3).
  - Aparece a los 500 ms con el mouse y enseguida con el foco del teclado (`:focus-visible`). Se va al salir, al perder el foco y con Esc, y no se va mientras el mouse pasa del botón al tooltip (WCAG 1.4.13). No aparece con el toque.
  - Estilo: el del tooltip del rail (oscuro en los dos modos), con 12 px de texto, radio de 6 px y una flecha de 6 px. Uno solo a la vez.
  - El tooltip es solo visual (`aria-hidden`): el nombre accesible sigue siendo el `aria-label`.
  - El del botón "Apariencia" (SPEC 12) pasa a este mecanismo. El del rail del sidebar queda como está.
- **B4 — Íconos coherentes.** Una acción, un ícono, en todas las pantallas internas:

  | Acción | Ícono |
  | --- | --- |
  | Agregar … | `plus` |
  | Editar | `edit` |
  | Borrar … | `trash` |
  | Cerrar | `close` |
  | Limpiar filtros | `clear` |
  | Actualizar, Reintentar | `refresh` |
  | Descargar Excel | `exportxlsx` |
  | Descargar original | `download` |
  | Importar liquidación, Elegir archivo, Importar otra | `upload` |
  | Generar, Restablecer o Cambiar contraseña | `key` |
  | Copiar | `copy` |
  | Cambiar foto | `photooutline` |
  | Ver en historial, Ver registro | `bulletlist` |
  | Anterior, Siguiente | `chevronprev`, `chevronnext` |

  El relevamiento del paso 1 lista lo que se sale de la tabla, y se corrige.

Combos
- **C1 — Alcance:** los `dx-select-box` de Historial, Usuarios, Clientes, Registro, `usuario-panel` (Cliente) y `anuncio-popup` (Para); el `dx-tag-box` de Roles de `usuario-panel`; la categoría (`dxo-lookup`) de Revisión y de `liquidacion-panel`; y el selector de cliente (`selector-cliente`).
- **C2 — Lista renovada** (`configurarCombos()` en `core/combos/combos.ts`, llamada en `main.ts` como `configurarPopups()`, más `theme/styles/_combos.scss`):
  - la lista se abre 4 px debajo del campo, con al menos su ancho, radio de 10 px, borde de 1 px `--border-color`, `--shadow-lift` y 4 px de aire;
  - opciones de 36 px, con 12 px de aire y radio de 6 px;
  - hover y opción enfocada con el teclado: el tinte neutro de las grillas (el texto al 4 % en claro y al 6 % en oscuro);
  - la opción elegida, en peso 500, con un check de 16 px en `--accent-color` a la derecha y el tinte al 7 %;
  - sin opciones: "No hay opciones." (en lugar del texto genérico de DevExtreme);
  - la apertura funde y baja 4 px en `--dur-fast` (sin movimiento con movimiento reducido).
- **C3 — Búsqueda con resaltado** (los combos que hoy tienen `searchEnabled`: el selector de cliente, el filtro de cliente de Usuarios y Registro, Cliente de `usuario-panel` y Para de `anuncio-popup`; además, la categoría pasa a `searchEnabled`):
  - la parte del texto que coincide va en peso 700 (`<mark class="cc-coincidencia">`, sin fondo), con el mismo criterio que el filtro de DevExtreme (sin distinguir mayúsculas);
  - sin resultados: "Sin resultados para «\<texto\>»."
  - el texto del usuario se escapa antes de armar el HTML de la opción.
- **C4 — Botón limpiar en los filtros del encabezado.**
  - Los select box de `.cc-encabezado-filtros` muestran una cruz (B1) cuando su valor no es el que deja `limpiarFiltros()` de esa pantalla (por ejemplo, en Historial: período "Todo" y procesadora "Todas").
  - La cruz vuelve ese filtro a ese valor, con `aria-label` "Quitar el filtro \<etiqueta\>".
  - Después, el foco vuelve al campo.
- **C5 — Hoja inferior en el celular.**
  - Con menos de 600 px de ancho **al abrir**, la lista de cualquier combo de C1 se abre como una hoja desde abajo:
    - ancho completo y alto máximo de 70 dvh;
    - radio de 16 px arriba y una manija decorativa de 32 × 4 px;
    - el nombre del campo como título;
    - la búsqueda arriba, si el combo la tiene;
    - opciones de 44 px;
    - un velo sobre la página.
  - Se cierra con Esc, al tocar el velo y al elegir (el tag box queda abierta hasta "Listo", un botón primario al pie).
  - Entra subiendo en `--dur-base` con `--ease-out`; con movimiento reducido, sin animar.
  - El foco queda dentro de la hoja mientras está abierta y vuelve al campo al cerrarse.
- **C6 — Tag box de Roles.**
  - Chips de 24 px de alto con radio de 6 px, texto de 12 px peso 500 y la cruz de 16 px (B1).
  - El chip fijo (`cc-tag-fijo`, el Admin propio) conserva el candado.
  - Los colores de los chips de rol no cambian (SPEC 12, A3).
- **C7 — Selector de cliente:** la lista de C2, la búsqueda de C3 y la hoja de C5 (en el cajón), con el punto de color de cada cliente (SPEC 12).

Alcance común
- **K1 — Zona interna.** Todas las reglas nuevas cuelgan de `html[data-zona="app"]`, como las del SPEC 10: no alcanzan a `/auth/*`, `#/cookies` ni al cartel de cookies del login.
- **K2 — Temas.** Todo funciona en los 4 bundles (claro, oscuro y sus alto contraste) y con los 6 acentos. Con alto contraste:
  - los íconos de avisos, diálogos y alertas tienen 4,5:1 o más;
  - los textos, 7:1 o más;
  - los bordes de la lista de los combos, de la hoja y de los avisos, 4,5:1 o más.
- **K3 — Colores con significado.** Éxito, error, ámbar, los chips de tipo, rol y estado no siguen al acento (SPEC 12, A3). Solo siguen al acento el check de la opción elegida, el ícono de `neutro` y el de `info`.
- **K4 — `forced-colors: active`.** Avisos, diálogos, alertas, la lista y la hoja tienen borde visible (`CanvasText`), y el ícono no es la única pista del tipo (el título lo dice).

Proceso con Impeccable
- **I1 — Antes.**
  - `critique` y `audit` de estos estados, en claro y oscuro, a 1440×900 y 390×844:
    - un aviso de error con detalle;
    - el diálogo de borrar cliente;
    - `usuario-panel` con errores de validación;
    - un combo abierto (filtro de Usuarios y categoría de Revisión);
    - las alertas en línea de Importar y del Plan de cuentas;
    - el sidebar.
  - `detect --json` de los templates que se van a tocar.
  - Capturas en el scratchpad de la sesión.
- **I2 — Después.** `polish` de esos estados, y otra vez `critique`, `audit` (también en alto contraste oscuro y en violeta oscuro) y `detect`.
- **I3 — Registro.** Sección "SPEC 13" en `docs/impeccable/auditoria.md`.

Ramas y publicación
- **R1 — Al terminar.** Integrar `spec-13-mensajes-botones-y-combos` a `main` como los specs anteriores, hacer `git push` y borrar la rama local y la remota (si se publicó). Al final, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.
- **R2 — Azure.** Publicar con `tools/despliegue/publicar-azure.ps1` (sin migraciones: no hay cambios de base). En https://cuentaclara.azurewebsites.net el sidebar muestra `v1.13.0` con el commit publicado.

Documentación
- **D1 — `docs/diseno/mensajes-y-combos.md`:**
  - `avisar()` (contenido, tipos, acción y cuándo poner detalle);
  - `confirmar()` (tonos, consecuencia y escribir para confirmar);
  - la validación;
  - `cc-alerta` y `cc-nota`;
  - los combos (lista, búsqueda, limpiar y hoja);
  - los tooltips;
  - la tabla de íconos;
  - qué botones usan `cc-boton-estado`.
- **D2 — `CLAUDE.md`:**
  - sección "Mensajes, combos y versión (SPEC 13)";
  - en "Pantallas y APIs paginadas (SPEC 07)", los cambios de `avisar()`, `cc-estado-vacio` / `cc-alerta` y `cc-boton-estado`;
  - en "Botones y grillas (SPEC 10)", `confirmar()` con `tono`;
  - la regla de la versión (V1).

**Fuera de alcance (para specs futuros):**

- El login y `/auth/*` (errores, validación y su garantía sin scroll del SPEC 05), `#/cookies` y el cartel de cookies.
- "Novedades de la versión" o un changelog, y el número de la versión nueva en "Hay una versión nueva".
- La versión de la API como dato aparte (en Azure se publica en el mismo zip que el front).
- "Deshacer" en los avisos (necesita cambios en la API).
- Un resumen de errores arriba de los formularios.
- Componentes propios en lugar de los widgets de DevExtreme.
- `dx-date-box`, `dx-number-box` y otros editores que las pantallas internas no usan.
- Cambios de API o de base.
- Las pantallas de la plantilla (`crm-*`, `planning-*`, `analytics-*`).
- `DESIGN.md`.

## Modelo de datos

No hay datos ni API nuevos. Lo que se agrega en el front:

```ts
// core/avisos/avisos.ts
export interface ContenidoAviso {
  titulo: string;                                  // ya traducido; una línea
  detalle?: string | null;                         // bajada opcional (mensaje de la API, instrucción)
  accion?: { texto: string; alPulsar: () => void }; // atajo: la misma acción existe en la pantalla
}
export function avisar(contenido: string | ContenidoAviso, tipo?: TipoAviso): void;
export const DURACION_AVISO_CON_ACCION = 8000;

// core/avisos/mensaje-error.ts
export function avisoDeError(generico: string, error: unknown): ContenidoAviso;
```

```ts
// core/avisos/confirmar.ts
export type TonoConfirmar = 'peligro' | 'atencion' | 'neutro';
export interface OpcionesConfirmar {
  titulo: string;
  mensaje: string;          // la pregunta, en HTML, con los datos escapados (escaparHtml)
  consecuencia?: string;    // texto plano: se escapa adentro
  accion: string;
  tono?: TonoConfirmar;     // reemplaza a peligro?: boolean; por defecto 'neutro'
  escribir?: string;        // texto que hay que escribir para habilitar la acción
}
```

```ts
// components/utils/alerta/alerta.component.ts — <cc-alerta>
export type TipoAlerta = 'info' | 'exito' | 'aviso' | 'error';
@Input() tipo: TipoAlerta = 'info';
@Input() titulo = '';
@Input() icono = '';                                // ícono de DevExtreme en lugar del del tipo
@Input() rol: 'alert' | 'status' | 'note' | null = null; // null: según el tipo (M5)
```

```ts
// core/version/version.ts
export interface VersionApp {
  numero: string;           // '1.13.0', de package.json
  commit: string | null;    // de <meta name="cc-commit">; null con ng serve o 'desconocido'
  compilada: string | null; // AAAA-MM-DD, de <meta name="cc-compilada">
}
export function versionApp(): VersionApp;
```

- Funciones de configuración nuevas, llamadas en `main.ts` junto a `configurarPopups()`:
  - `configurarCombos()` (`core/combos/combos.ts`);
  - `configurarValidacion()` (`core/avisos/validacion.ts`).
- `activarTooltips()` (`core/tooltip/tooltips.ts`) se activa con la zona interna.
- Parciales nuevos: `theme/styles/_mensajes.scss` (avisos, diálogos, validación, `cc-alerta` y `cc-nota`) y `theme/styles/_combos.scss` (botones internos, lista, hoja y chips). Usan el mixin `reglas($mode)`, como `_botones.scss`, y se incluyen desde `variables-mixin.scss`, así quedan en los 4 bundles después del CSS de DevExtreme.
- Clases nuevas: `cc-alerta`, `cc-nota`, `cc-coincidencia`, `cc-combo-hoja` y `cc-sidebar-version`.
- Marcadores nuevos en `src/index.html`: `__CC_COMMIT__` y `__CC_COMPILADA__`.

## Plan de implementación

Cada paso deja `npm start` funcionando y el e2e en verde.

1. **Antes (I1).** `critique`, `audit`, `detect` y capturas. Relevamiento de íconos contra la tabla de B4 y de los `dx-button` que esperan a la API (B2).
2. **Versión (V1–V4).**
   - `package.json` a `1.13.0`, `core/version/version.ts` y los `<meta>`.
   - `postbuild.mjs` con el commit y la fecha.
   - El pie del sidebar (expandido, rail y cajón) y Mi cuenta › App.
3. **Parciales y zona.** `_mensajes.scss` y `_combos.scss` incluidos y vacíos, y `activarTooltips()` sin objetivos.
4. **Alertas en línea (M5).** `cc-alerta`, reemplazo de las 8 clases, `cc-nota` y los tipos de `banda-app`. Se borran los estilos viejos.
5. **Avisos (M1, M2).**
   - `avisar()` con `ContenidoAviso`, ícono, cerrar, pausa y acción.
   - `avisoDeError()` y los usos de M2.
   - Se actualizan los e2e que leen `.dx-toast-message`.
6. **Diálogos (M3).** `confirmar()` con `tono`, `consecuencia` y `escribir`, y las 8 llamadas de la tabla. Se actualizan los e2e de borrar cliente (escribir el nombre).
7. **Validación (M4).** `configurarValidacion()`, estilos, foco al primer campo inválido al guardar, y el globo de la grilla del Plan.
8. **Combos (C1–C4, C6, C7).** `configurarCombos()`, la lista, la búsqueda con resaltado, la cruz de los filtros, los chips y el selector de cliente.
9. **Hoja inferior (C5).**
10. **Botones internos, tooltips e íconos (B1, B3, B4).**
11. **Botones con estado (B2).** `cc-boton-estado` con las variantes del SPEC 10 y los botones de la tabla.
12. **i18n:** `npm run extract-i18n`, traducir en y pt, `npm run i18n:check`.
13. **e2e:** `e2e/mensajes-combos.spec.ts` (ver Criterios) y `npm run e2e` completo. Después, `npm run e2e:pwa`.
14. **Después (I2).** `polish`, `critique`, `audit` y `detect`, hasta llegar a las metas.
15. **Prueba real local.**
    - La API y un solo `ng serve` (`https://localhost:4200`) contra la base de desarrollo, con `qa.admin` y `qa.usuario`, en los 2 modos y a 390 px.
    - Se recorren: un aviso con acción, el diálogo de borrar cliente (cancelado), errores de validación en `usuario-panel`, los combos con búsqueda y la hoja, una descarga con estado y la versión del sidebar.
    - No se escriben datos.
16. **Documentación (I3, D1, D2).**
17. **Ramas y publicación (R1, R2).**

## Criterios de aceptación

Versión
- [x] `packages/angular/package.json` tiene `"version": "1.13.0"` y el sidebar expandido muestra `v1.13.0`.
- [x] En el build (`npm run build` con `SITE_URL`), el `index.html` de cada idioma tiene `cc-commit` con el commit corto de `HEAD` y `cc-compilada` con la fecha del build, y `npm run e2e:pwa` pasa (el hash de `ngsw.json` coincide).
- [x] Con `ng serve`, el tooltip de la versión dice "compilación local".
- [x] En rail, el pie no muestra la versión y el tooltip del botón de rail la incluye. En el cajón (<1024 px), la versión está al final del menú.
- [x] Mi cuenta › App muestra la versión, el commit y la fecha.

Avisos
- [x] Cada aviso tiene el ícono de su tipo, la cruz "Cerrar aviso" y el título. Con detalle, el detalle va en una segunda línea.
- [x] Con el mouse encima o el foco adentro, un aviso de error sigue visible después de 6 s, y se va 6 s después de salir.
- [x] La cruz cierra el aviso al instante.
- [x] Una descarga que falla muestra "Reintentar", y pulsarlo repite la descarga.
- [x] Un aviso con acción dura 8 s.
- [x] Un error con mensaje de la API muestra el genérico como título y el de la API como detalle; un error sin conexión, el genérico y el texto de sin conexión.
- [x] La región `#cc-avisos-vivos` recibe "título. detalle.".

Diálogos
- [x] Los 8 diálogos de la tabla de M3 tienen el ícono, el tono y la consecuencia en su propio párrafo.
- [x] En "Borrar cliente", "Borrar" está deshabilitado hasta escribir el nombre del cliente (también en mayúsculas o con espacios en los extremos), el foco inicial está en el campo y Enter con el nombre correcto borra.
- [x] Esc cancela en todos, y el foco vuelve al botón que abrió el diálogo.

Validación
- [x] En `usuario-panel`, `cliente-panel`, `rol-popup`, `cambiar-clave-popup`, `anuncio-popup` y Mi cuenta, el mensaje de error está debajo del campo, dentro del flujo: la caja del campo siguiente empieza debajo del mensaje (no se superponen).
- [x] El mensaje se ve sin el foco en el campo, y está en su `aria-describedby`.
- [x] Guardar con errores pone el foco en el primer campo inválido.
- [x] En la grilla del Plan de cuentas, el error de una celda se ve con el globo nuevo.
- [x] `login.spec.ts` pasa sin cambios.

Alertas en línea
- [x] Ningún template interno usa `cc-admin-alerta`, `cc-alerta-error`, `cc-alerta-aviso`, `cc-alerta-ok`, `cc-usuarios-mas-error`, `cc-kpis-error`, `cc-notificaciones-error`, `cc-cuenta-error` ni `cc-banda-lectura`, y sus estilos no existen.
- [x] Ningún template usa `cc-admin-nota`, `cc-ap-nota`, `cc-cuenta-nota` ni `cc-cuenta-tipo-nota`: todas son `cc-nota`.
- [x] `cc-alerta` de tipo `error` tiene `role="alert"`, la de `info` `role="status"` y la del Plan `role="note"`.

Botones
- [x] Los botones de la tabla de B2 muestran el anillo mientras esperan (con `aria-busy` y su `textoCargando`) y el check al terminar, y vuelven a `inicial` si la API falla.
- [x] Ninguno de esos botones pierde el foco mientras trabaja.
- [x] El desplegable, la cruz de limpiar, la lupa y el ojo miden 28 px de ancho y el alto del campo menos 4 px, con 6 px de radio, en los filtros y en los paneles.
- [x] El chevron del desplegable gira al abrir, salvo con `prefers-reduced-motion`.
- [x] Todo botón de solo ícono de las pantallas internas (incluidos los `.dx-closebutton`) muestra un tooltip con su `aria-label` al pasar el mouse (a los 500 ms) y al enfocarlo con Tab, y Esc lo oculta.
- [x] No hay dos tooltips a la vez.
- [x] Cada botón con un texto de la tabla de B4 usa su ícono.

Combos
- [x] Las opciones de la lista miden 36 px (44 px en la hoja), y la elegida tiene el check y el tinte.
- [x] El hover de las opciones no es esmeralda ni del acento.
- [x] Al buscar "cli" en el selector de cliente, la coincidencia de cada opción está en un `mark.cc-coincidencia`. Sin coincidencias aparece "Sin resultados para «…».".
- [x] Un nombre de cliente con `<b>` se ve como texto, sin interpretarse.
- [x] La categoría de Revisión y de `liquidacion-panel` se puede buscar.
- [x] En Historial, la cruz del filtro de procesadora aparece al elegir "Payway", vuelve a "Todas" y deja el foco en el campo.
- [x] A 390 px, los 4 tipos de combo de C1 se abren como hoja: Esc la cierra y el foco vuelve al campo; en Roles, "Listo" la cierra.
- [x] A 1440 px, se abren pegados al campo.
- [x] Los chips de Roles miden 24 px, y el Admin propio conserva el candado.

Temas y accesibilidad
- [x] En claro, oscuro y los 2 alto contraste, los textos de avisos, diálogos, alertas, validación y listas tienen 4,5:1 o más (7:1 o más en alto contraste), y sus íconos y bordes, 3:1 o más (4,5:1 o más en alto contraste).
- [x] Con violeta, el check de la opción elegida y el ícono `neutro` son violetas, y los íconos de éxito, aviso y error no cambian.
- [x] Con `forced-colors: active`, avisos, diálogos, alertas, la lista y la hoja tienen borde visible.
- [x] Con `prefers-reduced-motion`, ni los avisos, ni la lista, ni la hoja, ni el chevron se animan.

Impeccable
- [x] `audit` de los estados de I1 da 18/20 o más, sin P0 ni P1.
- [x] `critique` da 32/40 o más.
- [x] `detect --json` sobre los templates tocados no suma hallazgos respecto de la corrida de antes.
- [x] `docs/impeccable/auditoria.md` tiene la sección "SPEC 13".

Calidad
- [x] `npm run i18n:check` pasa, y `npm run build` (con `SITE_URL`) compila los 3 idiomas dentro de los budgets.
- [x] `npm run e2e` pasa, incluido `e2e/mensajes-combos.spec.ts`, y `npm run e2e:pwa` pasa.
- [x] `npx ng lint` y `npm run lint-css` no suman errores.
- [x] `login.spec.ts` y `botones-grillas.spec.ts` pasan sin cambios en sus aserciones, salvo las de `confirmar()` que pasan de `peligro` a `tono`.
- [x] La prueba real local (paso 15) se hizo con `qa.admin` y `qa.usuario`, sin escribir datos.

Ramas, publicación y documentación
- [x] Al terminar, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.
- [x] https://cuentaclara.azurewebsites.net muestra `v1.13.0` en el sidebar, con el commit de `main`.
- [x] Existe `docs/diseno/mensajes-y-combos.md`, y `CLAUDE.md` tiene la sección "Mensajes, combos y versión (SPEC 13)" y la regla de la versión.

## Decisiones

- **Sí: un solo spec para mensajes, botones, combos y versión.** Lo pidió el usuario. Es el mismo trabajo (reestilar los widgets de DevExtreme de la zona interna) y la versión es chica. Si hubiera que partirlo, el corte natural es "mensajes y versión" por un lado y "botones y combos" por otro.
- **Sí: reestilar DevExtreme, sin componentes propios.** Lo eligió el usuario. Se conservan el teclado, la búsqueda y la accesibilidad de los widgets, y los estilos van en el bundle del tema, como en el SPEC 10.
- **Sí: SemVer a mano, con el menor igual al número del spec.** Lo eligió el usuario. Dice cuánto cambió entre una versión y otra, y el commit da la exactitud.
- **Sí: el número desde `package.json` y el commit desde `postbuild`.** El número tiene que verse también con `ng serve` y en el e2e. El commit no lo sabe `ng build`, y `postbuild` ya reescribe `index.html` y recalcula su hash para el service worker.
- **No: la fecha del build como versión.** No dice cuánto cambió, y no la eligió el usuario.
- **No: "Novedades" en la versión.** Pide mantener un changelog en 3 idiomas: es otro spec.
- **No: la versión de la API aparte.** En Azure, la API y el front se publican en el mismo zip.
- **Sí: la versión no se enfoca.** Es un dato, no una acción. Con el teclado está entera en Mi cuenta › App.
- **Sí: la acción de un aviso siempre existe también en la pantalla.** Llegar a un toast con el teclado es difícil y el aviso se va solo. Así el aviso es un atajo y nadie depende de él.
- **Sí: el tiempo del aviso se pausa con el mouse o el foco**, y vuelve a correr entero. Es la técnica de WCAG 2.2.1 para un mensaje que se va solo.
- **Sí: sin fondo tintado en los avisos, el tinte solo en el ícono.** Con título, detalle y acción, el tinte entero cansaba y bajaba el contraste del detalle. Las alertas en línea sí llevan tinte, porque conviven con el contenido y tienen que destacarse.
- **No: "Deshacer" en los avisos.** Necesita borrados diferidos en la API.
- **Sí: `tono` en lugar de `peligro: boolean`.** Suspender y cambiar de cliente no son destructivos, pero tampoco son neutros: el ámbar los distingue del borrado.
- **Sí: escribir para confirmar solo en "Borrar cliente".** Es lo que se propuso y eligió en las preguntas. Se consideró sumarlo a "Borrar liquidación", que borra más (conceptos y archivo original), pero se usa seguido para corregir una importación y la fricción pesaría.
- **Sí: el mensaje de validación debajo del campo y dentro del flujo.** Lo eligió el usuario. El globo tapaba el campo de abajo, justo el que se va a completar después.
- **Sí: el globo en la grilla del Plan de cuentas.** Una celda no tiene lugar debajo, y hacer crecer la fila movería toda la grilla.
- **Sí: el login afuera.** Lo eligió el usuario. Tiene su propio manejo de errores y la garantía sin scroll del SPEC 05, que un mensaje debajo del campo pondría en riesgo.
- **Sí: `cc-alerta` como componente y `cc-nota` como clase.** La alerta tiene ícono, rol y acciones (estructura), y la nota es solo texto de ayuda.
- **Sí: cargando y éxito en todas las acciones**, lo eligió el usuario. Quedan afuera "Reintentar", "Actualizar" y "Cargar más", porque su zona ya muestra el skeleton, y los botones que solo navegan, porque no esperan a nadie.
- **Sí: el panel que se cierra al borrar espera el éxito**, como `cambiar-clave-popup`. Así el check se alcanza a ver.
- **Sí: tooltips por delegación en lugar de una directiva por botón.** Alcanzan a los botones internos de DevExtreme (`.dx-closebutton`) y a los que se agreguen después, sin tocar cada template.
- **Sí: la hoja inferior se decide al abrir, por el ancho.** Un celular que gira o una ventana que se achica abren bien la próxima vez, sin escuchar el `resize`.
- **Sí: el resaltado con el mismo criterio que el filtro de DevExtreme.** Si resaltara con otro criterio (por ejemplo, sin tildes), marcaría letras en opciones que no explican por qué aparecen.
- **No: resumen de errores arriba de los formularios.** Los formularios de la app son cortos; no lo eligió el usuario.
- **No: máximo de avisos en pila ni barra de tiempo.** No los pidió el usuario.

### Ajustes durante la implementación

Se aplicaron sin cambiar el alcance:

- **Validación (M4), con la mitigación del riesgo:** el mensaje de DevExtreme es un overlay absoluto y el CSS no lo mete en el flujo.
  - En la zona interna queda oculto (`visibility: hidden`), pero sigue siendo el `aria-describedby` del campo.
  - `configurarValidacion()` (un `MutationObserver` sobre `<body>`, fuera de la zona de Angular) copia su texto a un `<p class="cc-campo-error">` justo después del editor.
  - No hace falta `validationMessageMode: 'always'`: DevExtreme pinta el texto también en `auto`, así que el `<p>` se ve sin el foco.
- **Validación en filas:** en `cc-usuario-form-fila` y `cc-cuenta-campos` (dos o tres campos en una fila), cada editor va en un `<div class="cc-campo">`. Si no, el `<p>` sería otra celda de la fila. En los formularios en columna con `gap`, `_mensajes.scss` compensa el `gap` para que el texto quede a 6 px del campo.
- **Dónde se configuran:** `configurarCombos()` y `configurarValidacion()` se llaman en `AppComponent`, junto a `configurarPopups()` (que ya estaba ahí, no en `main.ts`).
- **Combos:** se enganchan en el `onShowing` / `onShown` por defecto de `Popup` (la lista de un combo es un popup creado dentro del editor), no en los `defaultOptions` de cada editor. El resaltado marca los nodos de texto ya pintados, así que no hace falta un `itemTemplate` propio y vale también dentro del template del selector de cliente.
- **Avisos:** el texto del aviso conserva la clase `.dx-toast-message` y separa el título del detalle con un espacio, así su `textContent` es "título. detalle." (lo que leen los e2e y la región viva).
- **`cc-boton-estado`:** suma `etiqueta` (el nombre accesible, para los ejemplos de Importar, cuyo texto visible es solo "PDF" o "Excel") y `descripcion` (el `aria-describedby` de la nota de "Borrar" deshabilitado). La clase de la pantalla queda en el host, y los e2e buscan el botón interno (`.cc-x .dx-button`).
- **`form-photo`:** emite `(subida)` (`inicio`, `ok`, `error`) para que "Cambiar foto" muestre el estado. Se quitó un `console.log` que quedaba en `onUploadStarted`.
- **Íconos (B4):** "Instalar app" conserva `download`, porque descarga la app. Los ejemplos de Importar conservan `pdffile` / `xlsxfile`, porque distinguen el formato. Además del cambio de "Cambiar archivo" (`refresh` → `upload`), "Enviar una de prueba" pasó de `belloutline` a `send`.
- **Versión:** `core/version/version.ts` importa el `package.json` entero (`import paquete from …`). El import con nombre (`import { version }`) da un aviso de webpack en el build.
- **Tooltip de "Apariencia":** usaba `hint` (el `title` nativo). Ahora usa `data-cc-tooltip`, para que no aparezcan dos.
- **Avisos, nodo vacío:** DevExtreme arma un `.dx-toast-message` vacío con `role="alert"` (y su ícono) antes de pintar el `contentTemplate`. `avisar()` los quita: el texto y el ícono son los propios y el anuncio lo hace `#cc-avisos-vivos`.
- **Avisos y paneles laterales:** con título y detalle, el aviso tapaba el pie de `usuario-panel` / `cliente-panel` ("Listo", "Guardar"), y el mouse que iba a esos botones lo pausaba (M1), así que no se iba más. Con un panel lateral abierto y lugar al costado, la pila va a su izquierda (`_mensajes.scss`: desde 1024 px con los paneles de usuario y cliente, y desde 1280 px con el de liquidación).
- **S13-F1 (la categoría no se abría con la página desplazada):** el encabezado que se compacta con el scroll cambia de alto, el scroll anchoring del navegador corregía el desplazamiento, eso cambiaba el avance de la animación y el alto otra vez, y quedaba un evento `scroll` por cuadro. El `hideOnParentScroll` del desplegable lo cerraba al instante. `_pantallas.scss` pone `overflow-anchor: none` en los ancestros del encabezado.
- **Esc en el cajón:** con una lista, una hoja o un popup abiertos dentro del cajón (<1024 px), Esc también cerraba el cajón. El layout mira en la fase de captura si el Esc iba a un desplegable abierto (`aria-expanded`), a un popup o a un diálogo, y en ese caso no cierra el cajón.
- **`rol-popup`:** con el Morph, `onShown` llegaba antes de que Angular actualizara `@ViewChild('formulario')` (primera apertura) o mientras volvía a crear los campos (las siguientes). No se enfocaba "Nombre" y Esc no cerraba. El formulario ahora sale del contenido del popup y el foco espera un cuadro. Venía de antes del spec.
- **`cc-boton-estado`:** `aria-busy` se manda siempre (`'true'` o `null`), porque DevExtreme no borra un atributo que deja de estar en `elementAttr`.
- **Hoja inferior:** `cc-combo-hoja` va por `wrapperAttr` (en `onShowing` el contenido todavía no está dentro de su envoltorio), y el envoltorio de la hoja es `fixed` sin `transform` (el del desplegable es del ancho del campo y contenía a la hoja).
- **Botones internos:** el desplegable (`.dx-dropdowneditor-button`) y la lupa no tomaban las medidas de B1; la regla alcanza ahora al botón mismo.
- **Del "después" de Impeccable (I2), corregidos** (detalle en `docs/impeccable/auditoria.md`):
  - D1: el título de los diálogos con ícono quedaba cortado; `max-width: none` en el título de `.cc-dialogo`.
  - D2: el tooltip de la versión tapaba "Contraer menú"; ahora va a la derecha (`data-cc-tooltip-lado="derecha"`, que `tooltips.ts` atiende) y solo sobre el texto.
  - D4: con un panel abierto, la pila de avisos no pasa el borde del sidebar (`min(…, 100vw - 664px)`), y a menos de 600 px va a 16 px de los bordes (lo que faltaba de F15).
  - D5 (y F9, que era su causa): `SinClasificar` no está entre las categorías asignables, así que el editor no encontraba el ítem, mostraba el código crudo y lo escrito se le sumaba. `prepararEditorCategoria()` (`core/combos/combos.ts`, el `onEditorPreparing` de las dos grillas de conceptos) lo arranca vacío, con "Elegí una categoría", y `selectTextOnEditStart` deja elegido el texto de las demás. "Sin resultados para «…»." pasa a dos renglones.
  - D6: la hoja con búsqueda tiene alto fijo (70 dvh).
  - D7: la cruz de los filtros usa `close`, la misma × que la búsqueda.
  - D8: en alto contraste, el borde de `cc-alerta` toma el color pleno del tipo. El criterio de bordes de "Temas y accesibilidad" se lee con K2: los bordes de superficie de M1 y C2 (`--border-color`) son decorativos; el 3:1 vale para los íconos y el 4,5:1 del alto contraste, para lista, hoja, avisos, diálogos y alertas.
  - D9: "Listo" de la hoja es el primario de `_botones.scss` (`cc-combo-hoja-listo`), con 44 px de alto.
  - D10: las reglas de la contraseña de `usuario-panel` siguen en el `aria-describedby` (`mantenerDescripcion()`).
  - D11: `cc-alerta` suma `aLaVista`, y los errores de `usuario-panel` y `cliente-panel` se desplazan a la vista al aparecer.
- **Combos con búsqueda (prueba real del paso 15):** el clic dejaba el cursor en el medio del valor y lo escrito se le sumaba ("Todos los clieclintes" en el selector de cliente). `configurarCombos()` elige el texto al enfocar un select box con búsqueda: con el teclado enseguida y con el mouse después de soltar el botón. Un clic con el campo ya enfocado deja el cursor donde cae.
- **Del "antes" de Impeccable, fuera de alcance y anotado para otro spec:** S13-F12 ("Seleccionar Todo" en el tag box de Roles), S13-F20 (el diálogo de borde a borde a 390 px) y S13-F21 (el alto útil de `usuario-panel` a 390 px). S13-F9 se resolvió con D5.

### Verificación (2026-12-13)

- **Front:**
  - `npx ng lint`, `npm run lint-css` y `tsc --strict` sobre los e2e tocados pasan;
  - `npm run i18n:check` da 658/658 en en y pt.
- **Build de producción** (`SITE_URL`, 3 idiomas): sin avisos de budget (99 s).
  - Cada `index.html` lleva `cc-commit` con el commit corto de `HEAD` y `cc-compilada` con la fecha.
  - `npm run e2e:pwa`: 12/12, también con la versión final.
- **e2e** (sobre builds estáticos servidos con http-server, para no levantar dos `ng serve` y quedarse sin memoria):
  - la primera corrida completa dio 373/386; las fallas eran selectores viejos, el nodo vacío del aviso y la pila de avisos sobre el pie de los paneles (ver "Ajustes");
  - después de los arreglos de Impeccable, 385/388: las 3 fallas eran la aserción del SPEC 07 "el aviso está a la derecha" con `usuario-panel` abierto, que ahora acepta la pila a la izquierda del panel;
  - con la versión final, `npm run e2e` dio **389/389**, con los 53 de `mensajes-combos.spec.ts`.
- **API:** no cambia en este spec.
- **Impeccable (I1 / I2):**
  - critique 26/40 → **33/40**;
  - audit 14/20 → **18/20** en claro y oscuro, 18/20 en alto contraste oscuro y 18/20 en violeta oscuro, sin P0 ni P1;
  - axe da 0 violaciones y `detect` da 0 en los templates;
  - D1, D2 y D4–D11 corregidos (ver `docs/impeccable/auditoria.md`).
- **Prueba real local (paso 15):**
  - API + el build de desarrollo servido por HTTPS en https://localhost:4200, contra la base de desarrollo;
  - con `qa.admin` en claro y oscuro a 1440, y `qa.usuario` a 390;
  - automatizada con Playwright fuera del repo.

  Se recorrieron:
  - la versión y su tooltip a la derecha;
  - el diálogo de suspender cliente, con el título entero, la consecuencia y Esc;
  - "Borrar cliente" deshabilitado con su nota (todos los clientes de la base tienen datos);
  - el selector de cliente con búsqueda y resaltado;
  - el alta vacía de usuario: 6 mensajes debajo de los campos y el foco en el primero;
  - una descarga sin conexión: "No se pudo descargar el Excel." más el detalle y "Reintentar", a la izquierda del panel;
  - la hoja del filtro de procesadora a 390;
  - una descarga real del Excel: `cargando` → `exito` → `inicial`, con el foco en el botón.

  De ahí salió el arreglo de los combos con búsqueda (ver "Ajustes"). Los únicos pedidos que escribieron fueron los 3 inicios de sesión: no se guardaron datos.
- **Ramas y publicación:**
  - `main` avanzó a `ba14d87` y se subió; la rama del spec se borró, y `git branch -a` y `git ls-remote --heads origin` muestran solo `main`;
  - `publicar-azure.ps1` publicó sin migraciones;
  - en https://cuentaclara.azurewebsites.net, el `index.html` de es, en y pt lleva `cc-commit` `ba14d87` y `cc-compilada` 2026-12-13, y el bundle trae la versión 1.13.0;
  - el login carga sin errores de JS y `/api/Users/me` responde 401 sin sesión;
  - el sidebar no se miró con una sesión de producción: es el mismo bundle que los e2e verifican.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El mensaje de validación de DevExtreme es un overlay con posición absoluta y no entra en el flujo solo con CSS | Criterio de "no se superponen". Si el CSS no alcanza, `configurarValidacion()` oculta el overlay en la zona interna y escribe un `<p class="cc-campo-error">` propio debajo del editor (con `onValidated`), y se registra en "Ajustes durante la implementación". |
| Un mensaje debajo del campo mueve los pies de los paneles y popups | Los paneles ya tienen scroll en el cuerpo. La prueba real local recorre `usuario-panel` con todos los errores a 390 px. |
| La pausa del aviso exige manejar el tiempo a mano (`displayTime` de DevExtreme no se pausa) | `avisar()` maneja su propio temporizador y llama a `hide()`. Hay criterios para la pausa y la cruz. |
| El botón deshabilitado de "Borrar cliente" pierde el `tabindex` al habilitarse (SPEC 11) | El foco está en el campo mientras se escribe, no en el botón. Hay un criterio de Enter con el nombre correcto. |
| Cambiar `cc-boton-estado` por `dx-button` rompe selectores de e2e (`dx-button` con `text`) | El paso 11 actualiza los e2e que buscan esos botones. El nombre accesible sigue siendo el texto visible. |
| Los e2e que leen `.dx-toast-message`, `.dx-invalid-message` o las clases de alerta viejas fallan | Los pasos 4 a 7 los actualizan (`pantallas`, `clientes`, `liquidaciones`, `mi-cuenta`, `notificaciones`, `botones-grillas`). `login.spec.ts` no se toca. |
| `defaultOptions` de combos o validación alcanza al login | Los estilos cuelgan de `html[data-zona="app"]`, y las opciones que cambian el comportamiento (posición del mensaje, hoja) se aplican solo con esa zona activa. `login.spec.ts` lo vigila. |
| El `itemTemplate` del resaltado pisa los templates propios (el punto de color del selector de cliente) | El resaltado se aplica dentro del template propio cuando existe (`selector-cliente`), y por defecto en los demás. Hay un criterio con el selector de cliente. |
| Los estilos nuevos pasan el budget de 10 kB por componente | Van en parciales globales del bundle del tema, no en los componentes. |
| `git` no está en la PC que compila y el build falla | `postbuild` escribe `desconocido` y sigue. |
| Se olvida subir la versión al cerrar un spec | La regla queda en `CLAUDE.md` (D2) y el paso de ramas del próximo spec la incluye. |

## Lo que **no** está en este spec

- El login, `/auth/*`, `#/cookies` y el cartel de cookies.
- "Novedades de la versión" y un changelog.
- La versión de la API aparte.
- "Deshacer" en los avisos.
- El resumen de errores arriba de los formularios.
- Componentes propios en lugar de los widgets de DevExtreme.
- Editores que las pantallas internas no usan.
- Cambios de API o de base.
- Las pantallas de la plantilla.
- `DESIGN.md`.

Cada uno de esos puntos, si se hace, va en su propio spec.
