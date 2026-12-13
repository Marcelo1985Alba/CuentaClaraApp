# Mensajes, combos y versión (SPEC 13)

Esta guía cubre los mensajes de las pantallas internas de CuentaClara: avisos, diálogos, validación, alertas en
línea y notas. También cubre los combos, los botones internos de DevExtreme, los tooltips, los botones con estado y la
versión de la app.

Todo cuelga de `html[data-zona="app"]`, como el SPEC 10. El login (`/auth/*`), `#/cookies` y el cartel de cookies del
login no cambian.

## Dónde está

| Qué | Archivo |
| --- | --- |
| Avisos (`avisar()`, `accionReintentar()`) | `packages/angular/src/app/core/avisos/avisos.ts` |
| Aviso de un error (`avisoDeError()`) | `core/avisos/mensaje-error.ts` |
| Íconos de los mensajes (SVG) | `core/avisos/iconos.ts` |
| Diálogos (`confirmar()`) | `core/avisos/confirmar.ts` |
| Validación (`configurarValidacion()`, `enfocarPrimerInvalido()`) | `core/avisos/validacion.ts` |
| Alerta en línea (`cc-alerta`) | `components/utils/alerta/alerta.component.ts` |
| Combos (`configurarCombos()`, `botonesFiltro()`, `EDITOR_CATEGORIA`) | `core/combos/combos.ts` |
| Tooltips (`activarTooltips()`) | `core/tooltip/tooltips.ts` |
| Botón con estado (`cc-boton-estado`) | `components/utils/boton-estado/boton-estado.component.ts` |
| Versión (`versionApp()`, `versionCorta()`, `versionCompleta()`) | `core/version/version.ts` |
| Estilos de mensajes (avisos, diálogos, validación, `cc-alerta`, `cc-nota`) | `theme/styles/_mensajes.scss` |
| Estilos de combos (botones internos, lista, hoja, chips, tooltip) | `theme/styles/_combos.scss` |
| e2e | `packages/angular/e2e/mensajes-combos.spec.ts` |

Los dos parciales tienen el mixin `reglas($mode)` y se incluyen desde `variables-mixin.scss`. Así están en los 4
bundles (claro, oscuro y sus alto contraste), después del CSS de DevExtreme.

`configurarCombos()` y `configurarValidacion()` se llaman una vez en `AppComponent`, junto a `configurarPopups()`. La
validación va fuera de la zona de Angular: su `MutationObserver` no dispara la detección de cambios.
`activarTooltips()` se activa con el layout interno (`SideNavOuterToolbarComponent`).

## Avisos: `avisar()`

```ts
import { accionReintentar, avisar } from 'src/app/core/avisos/avisos';
import { avisoDeError } from 'src/app/core/avisos/mensaje-error';

avisar($localize`Cliente reactivado.`, 'exito');                 // un título, como antes
avisar({ titulo: $localize`Contraseña restablecida.`, detalle: $localize`Copiala y pasásela al usuario.` }, 'exito');
avisar({                                                          // un error con "Reintentar"
  ...avisoDeError($localize`No se pudo descargar el Excel.`, error),
  accion: accionReintentar(() => this.descargarExcel()),
}, 'error');
```

- **Tipos:** `exito`, `info`, `aviso` y `error`.
  - Cada uno tiene su ícono: check en círculo, "i", triángulo y cruz en círculo.
  - Éxito, aviso y error tienen colores fijos. Info sigue al acento.
- **Contenido:**
  - el título, en una línea: qué pasó;
  - el detalle (opcional), en una segunda línea: el mensaje de la API o una instrucción. No se muestra si repite el
    título;
  - la acción (opcional), un atajo. La misma acción tiene que existir en la pantalla, porque el aviso se va solo y
    llegar a él con el teclado es difícil;
  - la cruz "Cerrar aviso", que lo cierra al instante.
- **`avisoDeError(generico, error)`:** pone el genérico como título y el mensaje específico como detalle (el de la API,
  el de sin conexión o el del servidor). Se usa en todo error que antes juntaba un genérico con `mensajeApi()`.
- **Tiempo:**
  - 3 s para éxito e info, 5 s para aviso y 6 s para error; 8 s con una acción (`DURACION_AVISO_CON_ACCION`);
  - se pausa con el mouse encima o el foco adentro, y vuelve a correr entero al salir (WCAG 2.2.1);
  - `displayTime` de DevExtreme no se pausa: `avisar()` maneja su propio temporizador.
- **Lectores de pantalla:** `#cc-avisos-vivos` recibe "título. detalle.". Usa `polite` para éxito e info y
  `assertive` para aviso y error.
- **Superficie:** la elevada de la app, con borde de 1 px, 12 px de radio y `--shadow-lift`. El tinte del tipo va solo
  en el ícono.
- **Pila:** abajo a la derecha, con un ancho de `min(400px, 100vw - 32px)`.
  - Con un panel lateral abierto y lugar al costado, la pila va a la izquierda del panel: si no, tapaba su pie, y el
    mouse que iba a esos botones pausaba el aviso. Es desde 1024 px con `usuario-panel` / `cliente-panel` y desde
    1280 px con el panel de liquidación (`_mensajes.scss`). Nunca pasa el borde del sidebar expandido
    (`min(…, 100vw - 664px)`): donde no entra al costado, tapa el borde izquierdo del panel, lejos de su pie.
  - Con menos de 600 px de ancho, la pila va a 16 px de los bordes.
  - DevExtreme arma un `.dx-toast-message` vacío con `role="alert"` antes del template: `avisar()` lo quita.
- **Texto:** `.cc-aviso-texto` conserva la clase `.dx-toast-message`, así su `textContent` es "título. detalle.".

## Diálogos: `confirmar()`

```ts
const confirmado = await confirmar({
  titulo: $localize`Borrar cliente`,
  mensaje: $localize`¿Borrar a ${nombre}:nombre:?`,   // la pregunta, en HTML (los datos con escaparHtml)
  consecuencia: $localize`También se borra su plan de cuentas. Esta acción no se puede deshacer.`,
  accion: $localize`Borrar`,
  tono: 'peligro',
  escribir: cliente.nombre,                            // opcional: escribir para confirmar
});
```

| `tono` | Ícono | Botón de acción | Foco inicial | Cuándo |
| --- | --- | --- | --- | --- |
| `peligro` | papelera roja | peligro relleno | "Cancelar" | borrar algo |
| `atencion` | triángulo ámbar | primario | "Cancelar" | suspender, cambiar de cliente y perder lo leído, anuncio a todos |
| `neutro` | "i" en el acento | primario | la acción | reactivar |

- La consecuencia va en su propio párrafo (`.cc-dialogo-consecuencia`), en peso 500.
- **`escribir`:** solo lo usa "Borrar cliente".
  - El diálogo suma "Para confirmar, escribí «…»." y un campo.
  - La acción queda deshabilitada hasta que el texto coincide, sin distinguir mayúsculas ni los espacios de los
    extremos (las tildes sí cuentan).
  - El foco inicial va al campo, y Enter con el texto correcto confirma.
- Esc y "Cancelar" resuelven `false`, y al cerrarse el foco vuelve al botón que abrió el diálogo.

## Validación

- El mensaje va **debajo del campo, en el flujo**: el campo crece y empuja lo de abajo. Es un `<p class="cc-campo-error">`
  de 13 px en `--cc-danger-text`, con una cruz en círculo de 14 px.
- **Cómo funciona:** el mensaje de DevExtreme es un overlay con posición absoluta que tapaba el campo siguiente.
  - En la zona interna queda oculto (`visibility: hidden`), pero sigue siendo el `aria-describedby` del campo.
  - `configurarValidacion()` copia su texto al `<p>`, que se inserta justo después del editor.
  - DevExtreme pinta el texto también con `validationMessageMode: 'auto'`, así que el `<p>` se ve sin el foco y no
    hace falta cambiar el modo.
- **Filas de grilla o flex:** si dos campos comparten una fila (`cc-usuario-form-fila`, `cc-cuenta-campos`), cada uno
  va dentro de un `<div class="cc-campo">`. Si no, el `<p>` sería otra celda de la fila.
- **Formularios en columna con `gap`:** se compensa el `gap` en `_mensajes.scss` para que el texto quede a 6 px del
  campo.
- **Al guardar con errores:** `enfocarPrimerInvalido(resultado)` pone el foco en el primer campo inválido.
- **Grillas** (Plan de cuentas): la celda no tiene lugar debajo, así que queda el globo de DevExtreme con el color, el
  radio y el ícono nuevos. Un editor dentro de `[data-cc-sin-error-debajo]` también conserva el globo.

## Alertas en línea y notas

```html
<cc-alerta tipo="error"><p>{{ error }}</p></cc-alerta>
<cc-alerta tipo="info" icono="lock" rol="note">No tenés permiso para editar el plan de cuentas.</cc-alerta>
<cc-alerta tipo="aviso" titulo="La liquidación no cuadra" i18n-titulo>
  <p>…</p>
  <dx-button acciones text="Abrir liquidación existente" …></dx-button>
</cc-alerta>
```

- `tipo`: `info`, `exito`, `aviso` o `error`.
- `role`: `alert` para error y aviso, y `status` para info y éxito. `rol` lo cambia; el Plan usa `note`.
- `icono`: un ícono de DevExtreme en lugar del ícono del tipo (el candado del Plan).
- `aLaVista`: al aparecer, se desplaza su contenedor para que se vea. Lo usan los errores de `usuario-panel` y
  `cliente-panel`, que van arriba de un cuerpo con scroll.
- Superficie con el tinte del tipo al 6 %, borde de 1 px al 35 % y 10 px de radio. En alto contraste el borde va en
  el color pleno del tipo.
- Reemplaza a `cc-admin-alerta`, `cc-alerta-error` / `-aviso` / `-ok`, `cc-usuarios-mas-error`, `cc-kpis-error`,
  `cc-notificaciones-error`, `cc-cuenta-error` y `cc-banda-lectura`. Esas clases ya no existen.
- **Notas de ayuda:** `<p class="cc-nota">`, de 13 px en el color de etiqueta, con un `<i class="dx-icon-…">`
  opcional. Explican una acción deshabilitada o un campo de solo lectura.
- `banda-app` sigue siendo una banda de ancho completo, con el nivel de los mensajes (`data-nivel`):
  - "Sin conexión" es `aviso`;
  - "Hay una versión nueva" es `info`;
  - "irrecuperable" es `error`.

## Combos

Alcance:

- los `dx-select-box` de Historial, Usuarios, Clientes, Registro, `usuario-panel` (Cliente) y `anuncio-popup` (Para);
- el `dx-tag-box` de Roles;
- la categoría (`dxo-lookup`) de Revisión y del panel de liquidación;
- el selector de cliente.

`configurarCombos()` se engancha en el `onShowing` / `onShown` por defecto de los `Popup`. La lista de un combo es un
popup creado dentro del editor, y ningún combo de la app fija su propio `onShowing`. Fuera de la zona interna no hace
nada.

- **Lista:**
  - se abre 4 px debajo del campo, con 10 px de radio, borde y `--shadow-lift`;
  - opciones de 36 px, con 12 px de aire y 6 px de radio;
  - el hover y la opción enfocada llevan el tinte neutro de las grillas;
  - la opción elegida va en peso 500, con el tinte al 7 % y un check de 16 px en `--accent-color`.
- **Sin opciones:** "No hay opciones.". Con una búsqueda: "Sin resultados para «…».".
- **Al enfocar** un select box con búsqueda, su texto queda elegido: lo que se escribe busca desde cero (antes se
  sumaba al valor). Con el teclado se elige enseguida, y con el mouse después de soltar el botón, porque Chrome deshace
  en el `mouseup` una selección hecha en el foco. Un clic con el campo ya enfocado deja el cursor donde cae.
- **Búsqueda con resaltado:**
  - la coincidencia va en `<mark class="cc-coincidencia">`, en peso 700 y sin fondo;
  - usa el criterio del filtro de DevExtreme (`contains`, sin distinguir mayúsculas; las tildes cuentan);
  - se marca sobre los nodos de texto ya pintados, así que vale también para los templates propios (el punto de color
    del selector de cliente), y el texto del usuario nunca se interpreta como HTML.
- **Categoría:** `[editorOptions]="editorCategoria"` (`EDITOR_CATEGORIA`) la vuelve buscable.
  - `prepararEditorCategoria(e)`, en el `onEditorPreparing` de las dos grillas, ofrece solo las categorías asignables.
    Con un concepto sin clasificar arranca vacío, con "Elegí una categoría": `SinClasificar` no está en la lista, y el
    editor mostraba el código crudo y le sumaba lo que se escribía.
  - `[selectTextOnEditStart]="true"` en `dxo-editing`: con otra categoría, el texto queda elegido y lo que se escribe
    lo reemplaza.- **Cruz de los filtros del encabezado:**
  - `[buttons]="botonesFiltro(etiqueta, limpiar)"` suma una cruz `.cc-filtro-limpiar` antes del desplegable;
  - se ve solo cuando el editor lleva la clase `cc-filtro-con-valor`, que el template pone cuando el valor no es el de
    `limpiarFiltros()` (por ejemplo, `[class.cc-filtro-con-valor]="!!filtros.procesadora"`);
  - vuelve ese filtro a su valor, deja el foco en el campo y su `aria-label` es "Quitar el filtro \<etiqueta\>";
  - usa el ícono `close`, la misma × que la búsqueda ("Limpiar filtros" sigue con `clear`).
- **Hoja inferior:** con menos de 600 px de ancho **al abrir**, la lista es una hoja desde abajo (`.cc-combo-hoja`).
  - Ocupa el ancho completo y como máximo 70 dvh. Tiene 16 px de radio arriba, una manija decorativa y un velo.
  - Arriba van el nombre del campo como título y la búsqueda, si el combo la tiene. Las opciones miden 44 px.
  - Con búsqueda, mide siempre 70 dvh: así el campo no salta al filtrar.
  - Se cierra con Esc, al tocar el velo y al elegir. El tag box de Roles se cierra con "Listo", que es el primario de
    `_botones.scss` (`cc-combo-hoja-listo`) con 44 px de alto.
  - El foco queda adentro y vuelve al campo al cerrarse.
  - El nombre sale, en orden, de `label`, `aria-label`, `aria-labelledby`, `<label for>`, la etiqueta del `dx-form` o
    el encabezado de la columna. Si no hay ninguno, es "Elegí una opción".
- **Listas y scroll:** el desplegable se cierra con el scroll de sus contenedores (`hideOnParentScroll`). Por eso los
  ancestros del encabezado de pantalla llevan `overflow-anchor: none` (`_pantallas.scss`). El encabezado se compacta
  con el scroll, y el scroll anchoring generaba un evento `scroll` por cuadro que cerraba la lista al abrirla.
- **Esc en el cajón:** con una lista, una hoja o un popup abiertos, Esc los cierra a ellos y no al cajón.
- **Chips de Roles:** 24 px de alto, 6 px de radio, texto de 12 px en peso 500 y la cruz de 16 px. El Admin propio
  (`cc-tag-fijo`) conserva el candado.

## Botones internos de DevExtreme

Son el desplegable, la cruz de limpiar, la lupa y el ojo de las contraseñas (`cc-clave-ojo`).

- Miden 28 px de ancho y el alto del campo menos 4 px, con 6 px de radio.
- Tienen un ícono de 16 px en el color de etiqueta y el hover terciario.
- El chevron del desplegable gira 180° al abrir, salvo con movimiento reducido.

## Tooltips

`activarTooltips()` arma un solo `.cc-tooltip` por delegación (`aria-hidden`). Lo muestran:

- los botones de solo ícono (`.dx-button-has-icon:not(.dx-button-has-text)`), con su `aria-label`;
- el `.dx-closebutton` de los popups;
- cualquier elemento con `data-cc-tooltip`, con ese texto (la versión del sidebar y el botón "Apariencia").

Un `title` se pasa a `data-cc-tooltip` para que no aparezca también el tooltip nativo. Lo que está dentro de
`[data-cc-tooltip-no]` queda afuera.

- **Cuándo aparece:**
  - a los 500 ms con el mouse, o enseguida si ya había otro visible;
  - enseguida con el foco del teclado (`:focus-visible`);
  - nunca con el toque.
- **Cuándo se va:** al salir, al perder el foco, con Esc, al hacer clic, con el scroll y al cambiar el tamaño de la
  ventana. Al pasar el mouse del botón al tooltip no se va (WCAG 1.4.13).
- **Posición:** arriba si entra y si no abajo, con una flecha de 6 px. Es oscuro en los dos modos.
  - `data-cc-tooltip-lado="derecha"` lo pone a la derecha, centrado en alto, si entra. Lo usa la versión del sidebar:
    arriba tapaba "Contraer menú" y se quedaba con el primer clic.
- El tooltip del rail del sidebar sigue siendo el suyo (`dx-tooltip`).

## Íconos

Una acción usa siempre el mismo ícono en todas las pantallas internas:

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
| Importar liquidación, Elegir o Cambiar archivo, Importar otra | `upload` |
| Generar, Restablecer o Cambiar contraseña | `key` |
| Copiar | `copy` |
| Cambiar foto | `photooutline` |
| Ver en historial, Ver registro | `bulletlist` |
| Anterior, Siguiente | `chevronprev`, `chevronnext` |
| Enviar (anuncio, notificación de prueba) | `send` |

## Botones con estado

`cc-boton-estado` muestra el anillo de la marca mientras espera a la API y el check al terminar. Después de 1,2 s
vuelve solo a `inicial`.

- **Entradas:** `[(estado)]`, `texto`, `icono`, `tipo` y `modo` (las variantes del SPEC 10: primario, secundario,
  terciario y peligro), `textoCargando`, `deshabilitado`, `etiqueta` y `descripcion`.
  - `etiqueta` es el nombre accesible, cuando el texto visible no alcanza.
  - `descripcion` es el id de una nota para `aria-describedby`.
- **Colores:** el anillo toma el color del texto del botón. En los rellenos, el éxito pinta el fondo de esmeralda; en
  los demás, el anillo y el check se ponen esmeralda.
- **Durante la espera:** el botón no se deshabilita, para no perder el foco, y los clics se ignoran. Si la API falla,
  vuelve a `inicial` y aparece el aviso de error.
- **Acciones que cierran algo:** si la acción cierra un panel o quita una tarjeta (borrar), eso pasa recién cuando
  termina el éxito, con `(estadoChange)` en `inicial`.

| Dónde | Botón | `textoCargando` |
| --- | --- | --- |
| `liquidacion-panel` | Descargar Excel, Descargar original | "Descargando…" |
| `liquidacion-panel` | Borrar | "Borrando…" |
| Importar | Descargar Excel (resultado) y los ejemplos PDF / Excel | "Descargando…" |
| `usuario-panel` | Borrar usuario | "Borrando…" |
| `usuario-panel` | Restablecer (modo contraseña) | "Restableciendo…" |
| `usuario-panel` y Mi cuenta | Cambiar foto (mientras sube; `form-photo` emite `subida`) | "Subiendo…" |
| `cliente-panel` | Borrar cliente | "Borrando…" |
| `cliente-panel` | Suspender / Reactivar | "Suspendiendo…" / "Reactivando…" |
| Roles (tarjeta) | Borrar | "Borrando…" |
| Mi cuenta | Enviar una de prueba | "Enviando…" |
| Campana | Marcar todas como leídas | "Marcando…" |
| `banda-app` | Actualizar | "Actualizando…" |

No llevan estado "Reintentar", "Actualizar" (grillas) ni "Cargar más", porque su zona ya muestra el skeleton.
Tampoco lo llevan los botones que solo navegan o abren algo.

## Versión

- **Número:** `version` de `packages/angular/package.json`. El front lo toma al compilar.
- **Regla:**
  - al cerrar cada spec, el menor pasa al número del spec (`1.<N>.0`);
  - un arreglo publicado entre specs sube el parche (`1.13.1`);
  - el mayor queda en 1.

  Hay que actualizar también la entrada de `packages/angular` en el `package-lock.json` de la raíz.
- **Commit y fecha:** `tools/postbuild.mjs` completa `<meta name="cc-commit">` (`git rev-parse --short HEAD`) y
  `<meta name="cc-compilada">` (`AAAA-MM-DD`) en cada `index.html`.
  - Si git falla, escribe `desconocido` y no corta el build.
  - Con `ng serve` quedan los marcadores y la app dice "compilación local".
- **Dónde se ve:**
  - en el pie del sidebar expandido, `v1.13.0`, con el tooltip "Versión 1.13.0 · \<commit\> · compilada el
    dd/mm/aaaa";
  - en rail, en la segunda línea del tooltip del botón de rail;
  - en el cajón, al final del menú;
  - en Mi cuenta › App, entera.

  No es un link y no se enfoca.
