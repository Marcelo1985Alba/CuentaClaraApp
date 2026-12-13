# Botones y grillas (SPEC 10)

La guía de los botones y las grillas de las pantallas internas de CuentaClara: qué variante usar, cómo ordenar las
acciones de cada zona y qué opciones lleva cada grilla. El login (`/auth/*`), `#/cookies` y el cartel de cookies del
login no siguen esta guía: conservan el esmeralda y el borde vivo del SPEC 05.

## Dónde está

| Qué | Archivo |
| --- | --- |
| Botones (variantes, medidas, estados, diálogos, filtros de 32 px) | `packages/angular/src/app/theme/styles/_botones.scss` |
| Grillas (encabezado, filas, fila elegida, paginador, superficie) | `packages/angular/src/app/theme/styles/_grillas.scss` |
| Tokens `--cc-boton-*` | `theme/styles/_palette.scss` (`$cc-modes`), publicados en `variables-mixin.scss` |
| Diálogo de confirmación | `core/avisos/confirmar.ts` (`confirmar()`) |
| Fila elegida de Usuarios y Clientes | `core/liquidaciones/filas.ts` (`FilaElegida`) |
| Skeleton de grilla | `components/utils/grid-skeleton` (input `alto`) |
| e2e | `packages/angular/e2e/botones-grillas.spec.ts` |

Los dos parciales tienen un mixin `reglas($mode)` que se incluye desde `variables-mixin.scss`. Así se compilan dentro de
los bundles `theme-light` / `theme-dark`, cargan después del CSS de DevExtreme y tienen los colores de cada tema sin
`!important`.

### Alcance: `html[data-zona="app"]`

`SideNavOuterToolbarComponent` (el layout interno) pone `data-zona="app"` en `<html>` al iniciar y lo quita al
destruirse. Todas las reglas cuelgan de ese atributo:

- alcanzan a los popups y diálogos, que DevExtreme dibuja en `<body>`, fuera del layout;
- no alcanzan a `/auth/*` ni a `#/cookies`, que usan otro layout.

### `dx-button.dx-button`

Las medidas y los colores se aplican al host de Angular de cada `<dx-button>` (también el de `cc-boton-estado`). Ese
selector no alcanza a los botones que DevExtreme arma por dentro: el desplegable de un select, el calendario, el
paginador o el ojo de una contraseña. Por eso un `dx-select-box` de un formulario conserva su alto compacto.

## Botones

### Variantes

Se eligen con los `type` y `stylingMode` de siempre; no hay un componente nuevo.

| Variante | `type` / `stylingMode` | Claro | Oscuro | Uso |
| --- | --- | --- | --- | --- |
| Primario | `default` / `contained` | fondo `#0F172A`, texto blanco; hover `#1E293B`; presionado `#020617` | fondo `#F1F5F9`, texto `#0F172A`; hover `#FFFFFF`; presionado `#E2E8F0` | la acción principal de la zona |
| Secundario | `normal` / `outlined` | superficie, borde `#CBD5E1`, texto `#0F172A`; hover `#F1F5F9` | superficie, borde `#334155`, texto `#E2E8F0`; hover `#1E293B` | Cancelar, Reintentar, Limpiar filtros, acciones alternativas |
| Terciario | `normal` / `text` | texto `#334155`; hover con fondo `#F1F5F9` | texto `#CBD5E1`; hover con fondo `#1E293B` | Actualizar, Columnas, acciones de tarjeta |
| Peligro | `danger` / `text` | texto `#B91C1C`; hover con fondo `#FEF2F2` | texto `#F87171`; hover con fondo `#450A0A` | Borrar en paneles y tarjetas |
| Peligro relleno | `danger` / `contained` | fondo `#B91C1C`, texto blanco; hover `#991B1B` | igual | solo el botón de acción de los diálogos de borrar |
| Solo ícono | terciario sin texto | 32 × 32 px, con `aria-label` obligatorio | igual | Cerrar de paneles (`cc-panel-cerrar`) y popups, ojo de contraseña (`cc-clave-ojo`) |

- Sombra: el primario lleva `0 1px 2px` del marino al 24 % y el secundario al 6 %, solo en claro.
- El esmeralda ya no es el color de las acciones: queda para el foco (anillo de 2 px), el éxito, la selección y los
  acentos.

### Medidas

- 32 px de alto y 8 px de radio. Tema e idioma del toolbar: 32 px con 10 px de radio.
- 12 px de aire a los costados; 10 px del lado del ícono.
- Ícono de 16 px, a 6 px del texto.
- Texto de 13 px: 600 en el primario y en peligro relleno, 500 en el resto.

### Estados

- Hover y presionado: los colores de la tabla. Presionado también escala a 0,97 (`_motion.scss`) con `--dur-fast` y
  `--ease-out` (sin resorte: un botón que rebota en cada clic cansa), salvo con `prefers-reduced-motion`.
- Foco de teclado: el anillo esmeralda de 2 px de siempre.
- Deshabilitado: opacidad 0,5, sin sombra ni hover.
- `cc-boton-estado` en `exito`: esmeralda mientras dura (1,2 s): `#047857` con texto blanco en claro, `#34D399` con
  texto `#0F172A` en oscuro. Después vuelve al primario.
- Colores forzados (`forced-colors: active`): todos los botones llevan un borde de 1 px `ButtonText`.

### Reglas de jerarquía

- Como máximo **un primario visible por zona**: encabezado, pie de panel, pie de popup, pie del asistente y estado
  vacío o de error.
- El alta ("Agregar …", "Importar liquidación") es el primario del encabezado.
- "Actualizar" y "Columnas" son terciarios.
- "Reintentar", "Limpiar filtros" y "Cancelar" son siempre secundarios. Un estado vacío o de error no repite el
  primario del encabezado: su acción es secundaria.
- "Borrar" es siempre de peligro y va separado de las demás acciones.
- "Agregar" usa siempre el ícono `plus`; volver un paso del asistente es siempre "Anterior".
- El borde vivo (`cc-borde-vivo`) es la firma del login: ningún botón interno lo lleva.

### Orden de los pies

- Paneles y popups: `[Borrar …]` a la izquierda, sola, y `[secundarios] [Cancelar] [Primario]` a la derecha. En el
  HTML, las acciones de la derecha van dentro de `.cc-panel-acciones-grupo`.
- La nota que explica por qué no se puede borrar va en su propia fila, debajo de todo, a lo ancho del pie
  (`.cc-usuario-borrar` es `display: contents` y la nota tiene `order: 2`). Así el orden del foco es el mismo que el
  visual: Borrar, el grupo de la derecha y la nota. Si el grupo no entra al lado de Borrar, baja entero a la línea de
  abajo, alineado a la derecha: el primario nunca se separa de su "Cancelar".
- El panel de liquidación sigue la misma regla: `[Borrar] … [Descargar original] [Descargar Excel]`.
- Las tarjetas de rol: `[Ver usuarios] [Editar] … [Borrar]`, con la nota de abajo reservada, así los pies de todas las
  tarjetas de una fila quedan a la misma altura.
- Asistente de Importar: "Anterior" a la izquierda y el primario a la derecha. En Revisión el pie es sticky al pie de
  la tarjeta (con 760 px de alto o más): "Confirmar y guardar" se ve sin bajar hasta el final de los conceptos.

### Diálogos de confirmación: `confirmar()`

```ts
import { confirmar, escaparHtml } from 'src/app/core/avisos/confirmar';

const confirmado = await confirmar({
  titulo: $localize`Borrar usuario`,
  mensaje: $localize`¿Borrar a ${nombre}:nombre:?`,     // la pregunta, en HTML: los datos van con escaparHtml()
  consecuencia: $localize`Ya no va a poder entrar…`,    // texto plano, en su propio párrafo (SPEC 13)
  accion: $localize`Borrar`,                             // el verbo, nunca "Sí"
  tono: 'peligro',                                       // 'peligro' (relleno rojo) | 'atencion' | 'neutro'
});
```

Desde el SPEC 13, `peligro: boolean` es `tono` y el diálogo suma ícono, consecuencia y "escribir para confirmar": ver
[Mensajes, combos y versión](mensajes-y-combos.md#diálogos-confirmar).

- Botones `[Cancelar] [Acción]`, alineados a la derecha. El foco inicial queda en "Cancelar", así que Enter no borra.
- "Cancelar" y Esc resuelven `false`; solo el botón de acción resuelve `true`.
- El diálogo es una tarjeta de 14 px de radio, sin divisores, con el título en `--font-display` y el mensaje con
  ancho de lectura (400 px como máximo).
- No hay que usar `confirm()` de DevExtreme directamente.

### Filtros del encabezado

- Los editores de `.cc-encabezado-filtros` y el selector de cliente del toolbar miden 32 px, como los botones de al
  lado. Solo cambia el aire del input: los botones internos del editor no crecen. Con etiqueta flotante, el borde lo
  dibujan las piezas de la etiqueta (`.dx-label-before` / `.dx-label-after`), que también llevan 8 px de radio.
- El borde de los filtros es el de los secundarios (`--cc-boton-borde`; `--cc-boton-borde-hover` con el mouse), con la
  línea de abajo en `--cc-boton-borde-fuerte` (`#64748B`, 3:1 o más contra la superficie en los dos temas): el mismo
  patrón de Fluent, sin su azulado, que no está en la paleta. El foco agrega la línea esmeralda y el error conserva el
  rojo.
- Los switches de los filtros ("Solo con pendientes", "Solo sin clasificar"), apagados, van en el color de etiqueta (el
  color texto con el mouse); encendidos, en el esmeralda de la selección.
- Los filtros se alinean por abajo (`align-items: flex-end`): un select con etiqueta flotante y una búsqueda sin
  etiqueta quedan a la misma altura.
- El selector de vista de Usuarios (`cc-vista-selector`) es un control segmentado de 32 px: segmentos de 26 px; los
  inactivos en el color de etiqueta y el activo como una superficie elevada, en color texto y semibold, con un anillo
  `--cc-boton-anillo` de 3:1 o más contra el riel (1.4.11). No es un tinte esmeralda.

## Grillas

### Opciones

Las 7 grillas propias (Historial, la vista previa de Importar, `liquidacion-panel`, Plan de cuentas, Usuarios, Clientes y
Registro) llevan:

```html
<dx-data-grid
  class="cc-grilla ..."
  [showBorders]="false"
  [showColumnLines]="false"
  [showRowLines]="true"
  [rowAlternationEnabled]="false"
></dx-data-grid>
```

Una grilla nueva lleva lo mismo. Los estilos se activan con la clase `cc-grilla`.

### Anatomía

- **Superficie:** en las pantallas (`.cc-grilla-zona > .cc-grilla`) la grilla es una superficie de 14 px de radio, el
  de las tarjetas, sin borde ni sombra, sobre el fondo de la página. Abraza las filas: con pocas filas termina en la
  última, con las esquinas redondeadas, en lugar de dejar una caja vacía hasta el pie. En `liquidacion-panel` y en
  Importar la grilla no tiene superficie propia.
- **Encabezado:** 36 px, con una línea inferior de 1 px `--border-color`. Etiquetas de 12 px, semibold, en el color de
  etiqueta (`#475569` / `#94A3B8`); la columna ordenada va en color texto. Van en tipo oración: en mayúsculas
  Historial truncaba la mitad de los títulos a 1440 px.
- **Filas:** texto de 13 px, 12 px de aire por lado y 16 px contra los bordes de la superficie. 44 px de alto en las
  filas de una línea y 56 px en Usuarios y Clientes (avatar o nombre más email). Crecen con el texto en Registro y en
  las grillas de conceptos. Separador de 1 px, sin cebra ni líneas verticales.
- **Hover:** neutro, el color del texto al 4 % en claro y al 6 % en oscuro (opaco sobre la superficie). Cuelga de
  `.dx-state-hover`, así que solo lo tienen las grillas con `hoverStateEnabled` (las que abren un panel o se editan):
  Registro, que solo se lee, no lo tiene. El cursor de mano solo en las filas que abren un panel.
- **Fila elegida:** el color del texto al 7 % y una barra de 3 px en `--dx-color-primary` en el borde izquierdo
  (`box-shadow` interior de la primera celda). En Historial es la fila enfocada de DevExtreme. En Usuarios y Clientes es
  la clase `cc-fila-elegida`, que pone `FilaElegida`: `revisar(grilla, clave)` en `ngDoCheck` y `preparar(fila, clave)`
  en `onRowPrepared`, que además le pone `aria-selected="true"` (y se lo saca al cerrar el panel). Con colores
  forzados, la barra pasa a `border-left` en `Highlight`.
- **Última fila:** en las grillas con superficie no tiene separador y lleva las esquinas de 14 px (se elige con
  `.dx-data-row:has(+ .dx-freespace-row)`, así no toca el scroll virtual).
- **Fechas:** día, mes y hora con dos dígitos (`28/11/2026, 07:00`), así la columna queda alineada, y el mismo dato se
  ve igual en la grilla y en su panel. En `core/liquidaciones/liquidaciones.formato.ts`: `FORMATO_FECHA` y
  `FORMATO_FECHA_HORA` para el `[format]` de las columnas, y `formatFecha()` / `formatFechaHora()` (y los pipes
  `ccFecha` / `ccFechaHora`) para el texto. Todos usan Intl en el idioma del build, no el `shortDate` de DevExtreme.
- **Números:** `tabular-nums` en toda la grilla; los importes y las cantidades van alineados a la derecha.
- **Grupos (Plan de cuentas):** 44 px, fondo `--background-gray-color`, el chip del tipo y la cantidad.
- **Paginador:** solo en las grillas de conceptos (Importar y `liquidacion-panel`), con `visible="auto"`: con una sola
  página no aparece. Números de 28 px en terciario; la página actual es neutra (el fondo del hover, un anillo de 1 px
  `--cc-boton-borde` y texto semibold), no un primario: el primario de la zona es el del pie.
- **Columnas ocultas:** cuando una columna no entra, DevExtreme la pasa al detalle de la fila. El botón que lo abre es
  un chevron de 28 px (`.dx-datagrid-adaptive-more` con el glifo `chevron-down`), en terciario, que gira 180° con la fila
  abierta. El "…" de DevExtreme se leía como un menú de acciones. Su nombre accesible ("Ver los datos ocultos de la
  fila" / "Ocultar los datos de la fila") se carga en `main.ts`, porque el paquete de idiomas de DevExtreme lo trae en
  inglés. Sin columnas ocultas la celda mide 0 y el botón queda oculto. Para que una columna importante no se esconda
  en escritorio, conviene darle `width` fijo a las de contenido corto (DevExtreme reparte el ancho en partes iguales
  entre las `auto` y esconde la que no llega a su `bestFitWidth`).
- **Conceptos** (Importar y `liquidacion-panel`): 10 px de aire por lado (12 contra los bordes), para que entren los
  títulos a 1440 px sin truncar, y las columnas cortas con `minWidth` (Referencia, Clasificación, Tipo y Cuenta). La
  cuenta es una sola columna, "código · nombre", en las dos grillas.
- **Estados** (`.cc-grilla-estado`: vacío, sin resultados, error): la misma superficie de 14 px, sin borde.
- Se conservan el ámbar de "sin clasificar", `cc-fila-guardada`, `cc-cascada`, `cc-sale`, la celda editable del Plan
  y la categoría con chevron.

### Skeleton

`grid-skeleton` calca la grilla: encabezado de 36 px más su línea, filas de `alto` px (44 por defecto, 56 en Usuarios y
Clientes y 48 en Registro) y 16 px a los costados. El brillo dura `--dur-shimmer` (1,2 s), como el de los demás
skeletons. Su primera fila cae donde aparece la primera fila real (±2 px, lo vigila el e2e).

## Tokens

```scss
// theme/styles/_palette.scss — $cc-modes → --cc-boton-* (variables-mixin.scss)
//                          claro      oscuro
boton-primario:          #0F172A    #F1F5F9
boton-primario-hover:    #1E293B    #FFFFFF
boton-primario-activo:   #020617    #E2E8F0
boton-primario-texto:    #FFFFFF    #0F172A
boton-borde:             #CBD5E1    #334155
boton-borde-hover:       #94A3B8    #475569
boton-borde-fuerte:      #64748B    #64748B   (línea de abajo de los filtros)
boton-anillo:            #64748B    #94A3B8   (segmento activo del selector de vista)
boton-secundario-texto:  #0F172A    #E2E8F0
boton-terciario-texto:   #334155    #CBD5E1
boton-hover:             #F1F5F9    #1E293B
boton-peligro:           #B91C1C    #B91C1C
boton-peligro-hover:     #991B1B    #991B1B
boton-peligro-suave:     #FEF2F2    #450A0A
boton-exito:             #047857    #34D399
boton-exito-texto:       #FFFFFF    #0F172A
```

El texto del peligro sin relleno usa `--cc-danger-text` (`#B91C1C` / `#F87171`).
