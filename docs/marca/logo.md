# Logo de CuentaClara

Guía de uso del logo (SPEC 04). La única fuente del logo es `packages/angular/tools/brand/logo.mjs`. `npm run brand` genera todo a partir de ahí; ningún archivo generado se edita a mano.

## Conceptos

Se exploraron 3 conceptos de símbolo con la paleta de la app. Están en [`conceptos.html`](conceptos.html), con su captura [`conceptos.png`](conceptos.png), y se regeneran con `npm run brand:conceptos`:

- **A — "C con check":** la C del nombre con un tilde de punteo.
- **B — "Columnas que cuadran":** tres columnas partidas en extracto y registros que suman lo mismo arriba y abajo.
- **C — "Cruce":** dos hojas que se cruzan, con la franja compartida (lo conciliado) en esmeralda.

Antes de mostrarlos se les pasó `/impeccable critique` (12/24). Los 31 hallazgos quedaron corregidos o descartados con su motivo en [`docs/impeccable/auditoria.md`](../impeccable/auditoria.md), sección "SPEC 04".

**Elegido: A, "C con check"** (el usuario, 2026-12-09).

- **Motivo:**
  - Es el único que se lee a 16 px en la pestaña del navegador, en el sidebar contraído (rail) y en el toolbar del celular, al lado del botón de menú.
  - Es la C de CuentaClara, así que el símbolo nombra el producto aun sin el texto.
  - Mantiene la continuidad con el favicon y las imágenes para compartir anteriores.
  - B podía leerse como un gráfico de barras y C seguía recordando el ícono "copiar".
- **Rondas de ajuste usadas:** 0 de 2. Se eligió tal como quedó después de las correcciones del critique.

## El símbolo

Está dibujado sobre una grilla de 100 × 100:

- **La C:** un arco de radio 35 con trazo 14, en esmeralda. Los cortes son rectos, a ±46°, paralelos al brazo largo del tilde.
- **El tilde de punteo:** `M38 54.5L45.5 62L63.5 43`, con trazo 12 y remates redondos. Va en blanco sobre fondo oscuro y en azul marino sobre fondo claro.
- **Caja visual:** de (8, 8) a (79,18, 92).
- **Círculo envolvente:** todo el símbolo entra en el círculo de radio 42 con centro en (50, 50).

## Nombre

"CuentaClara" en **Plus Jakarta Sans 800** (`@fontsource/plus-jakarta-sans`, OFL-1.1), pasado a trazos con `opentype.js` (`tools/brand/wordmark.mjs`).

- Tracking: −0,03 em.
- Kerning ajustado a mano por pares (`AJUSTES_KERNING`).
- Siempre en **un solo color**: el esmeralda queda solo en el símbolo.
- Los SVG no tienen `<text>` ni dependen de fuentes, así que se ven iguales en GitHub, en las imágenes y en la app.

## Archivos

El kit está en `packages/angular/src/assets/brand/`:

| Archivo | Composición | Cuándo usarlo |
| --- | --- | --- |
| `cuentaclara-horizontal-fondo-oscuro.svg` | símbolo + nombre en línea | Sobre fondos oscuros (azul marino, fotos oscuras); README en modo oscuro; imágenes OpenGraph |
| `cuentaclara-horizontal-fondo-claro.svg` | ídem | Sobre blanco o grises claros; README en modo claro; documentos y presentaciones |
| `cuentaclara-horizontal-mono.svg` | ídem | Impresión o sellos de un solo color; fondos donde el esmeralda no contrasta |
| `cuentaclara-vertical-fondo-oscuro.svg` | símbolo arriba, nombre abajo | Espacios cuadrados o altos sobre fondo oscuro (portadas, pantallas de bienvenida) |
| `cuentaclara-vertical-fondo-claro.svg` | ídem | Ídem sobre fondo claro |
| `cuentaclara-vertical-mono.svg` | ídem | Ídem en un solo color |
| `cuentaclara-simbolo-fondo-oscuro.svg` | solo el símbolo | Avatares y perfiles sobre fondo oscuro; cuando el nombre ya está escrito al lado |
| `cuentaclara-simbolo-fondo-claro.svg` | ídem | Ídem sobre fondo claro |
| `cuentaclara-simbolo-mono.svg` | ídem | Marcas de agua y sellos |

`npm run brand` también genera:

| Archivo | Qué es |
| --- | --- |
| `src/favicon.svg` y `src/favicon.ico` (16, 32 y 48 px) | El símbolo al 80 % sobre un cuadrado azul marino redondeado |
| `src/assets/icons/apple-touch-icon.png` (180 px) | El símbolo al 66 %, a sangre sobre azul marino: iOS aplica su propia máscara |
| `src/assets/icons/icon-192.png` e `icon-512.png` | Íconos del web manifest: el símbolo al 66 % sobre el cuadrado redondeado |
| `src/assets/icons/icon-maskable-512.png` | Ícono maskable a sangre. El generador falla si algo queda fuera del círculo seguro |
| `src/assets/og/og-image-{es,en,pt}.png` | Imágenes para compartir (1200 × 630) con el logo horizontal |
| `src/app/components/utils/logo/logo-paths.ts` | Geometría para el componente `cc-logo` |
| Bloque `cc-splash` de `src/index.html` | Símbolo de la pantalla de carga (la C como anillo y el tilde) |

## Colores por tono

| Tono | Acento del símbolo (la C) | Neutro del símbolo (el tilde) | Nombre |
| --- | --- | --- | --- |
| `fondo-oscuro` | `#34D399` | `#FFFFFF` | `#FFFFFF` |
| `fondo-claro` | `#059669` | `#0F172A` | `#0F172A` |
| `mono` | `#0F172A` | `#0F172A` | `#0F172A` |

En el componente, el tono `mono` usa `currentColor`, es decir, el color del texto que lo rodea.

## Proporciones, resguardo y tamaños mínimos

- **Horizontal:**
  - el símbolo mide 1,52 veces la altura de las mayúsculas del nombre y va centrado en ellas;
  - lo separa del nombre un 40 % de su alto.
- **Vertical:** el símbolo mide 2,8 mayúsculas y va centrado arriba del nombre, con un 26 % de su alto de separación.
- **Área de resguardo:** la mitad del alto del símbolo en los 4 lados. Ahí no va ningún otro texto, ícono ni borde.
- **Tamaños mínimos en pantalla:**
  - horizontal: 120 px de ancho;
  - vertical: 64 px de ancho;
  - símbolo: 16 px.

  Por debajo de esos tamaños se usa el símbolo solo.
- **Ícono maskable:** el símbolo entra en el círculo central del 80 % (410 px de diámetro sobre 512).

## En la app: `cc-logo`

El componente `LogoComponent` (`cc-logo`, en `components/utils/logo/`) dibuja el SVG inline a partir de `logo-paths.ts`. Sus inputs:

| Input | Valores | Default |
| --- | --- | --- |
| `variante` | `horizontal`, `vertical`, `simbolo` | `horizontal` |
| `tono` | `fondo-oscuro`, `fondo-claro`, `mono` | `fondo-oscuro` |
| `movimiento` | `ninguno`, `entrada`, `hover` | `ninguno` |
| `alto` | px (el ancho sale del viewBox) | `32` |

- El host tiene `role="img"` y `aria-label="CuentaClara"`, sin traducir porque es un nombre propio. El `<svg>` interno es `aria-hidden`.
- Los colores y las animaciones están en `theme/styles/_brand.scss`.

Dónde se usa:
- **Sidebar (SPEC 06):** horizontal, 24 px, tono `fondo-oscuro` (el sidebar es azul marino en los dos temas), con `hover`. Con el sidebar contraído (rail) queda solo el símbolo. Es un link a la pantalla inicial (`/liquidaciones/importar`).
- **Toolbar en celular y tablet (SPEC 06):** con menos de 1024 px el sidebar es un cajón y el toolbar muestra el símbolo de 24 px al lado del botón de menú, en el tono del tema (`fondo-claro` o `fondo-oscuro`). No es un link.
- **Autenticación** (login, registro, recuperar y cambiar contraseña): vertical, 104 px, con `entrada`; el tagline va debajo.
- **Política de cookies:** horizontal, 24 px (el mismo alto que en el sidebar), con `hover`, dentro del link a `/`.
- **Pantalla de carga** (`#cc-splash` en `src/index.html`): el símbolo de 64 px, con el fondo según el tema guardado (`app-theme`). Aparece al abrir la app y otra vez al entrar después del login; la retira `ocultarSplash()` cuando la app está lista.
- **Botón "Iniciar sesión"**: mientras se valida muestra la C como anillo (22 px, del color del texto del botón).

## Movimiento

Todo usa los tokens de `_motion.scss`. Con `prefers-reduced-motion: reduce` no se anima nada.

- **Entrada (autenticación):** la C y el tilde se dibujan con `stroke-dashoffset` (`--dur-slow`, `--ease-out`, el tilde 80 ms después). Después aparece el nombre, con un fundido y un ascenso de 4 px (`--dur-base`, desde los 360 ms). Termina antes de los 700 ms y corre una sola vez. El tagline aparece al final (termina a los 640 ms).
- **Hover (sidebar y política de cookies):** el tilde "se puntea": al pasar el mouse se vuelve a trazar con `stroke-dashoffset` en `--dur-base` (240 ms) con `--ease-out`, el mismo gesto que la entrada. La C no se mueve.
- **Pantalla de carga: "la cuenta que cierra".** La C es un anillo abierto, armado con dos arcos de 156° del mismo color. Mientras la app carga, giran a distinto ritmo (dos vueltas cada 2,4 s; uno parejo y el otro acelerando y frenando), así que juntos crecen casi hasta cerrar el anillo (291°) y se vuelven a abrir. El tilde no está: todavía no hay nada que puntear.
  - Solo se anima `transform`, que el navegador compone en la GPU: el giro sigue fluido aunque la app esté ocupada arrancando. No animar el largo del trazo (`stroke-dasharray`) ni girar el `<svg>`: eso se traba.
  - Cuando la app está lista, los dos arcos frenan superpuestos justo en la C, siempre hacia adelante (360 ms, `--ease-out`). Después se traza el tilde (200 ms) y la pantalla se funde (`--dur-base`). El check aparece solo cuando la carga terminó de verdad: si el arranque falla, hay fundido sin check.
  - Al entrar después del login, la pantalla se abre en círculo desde el botón. El anillo del botón vuela al centro y crece hasta 64 px, en la misma fase de giro, y la cuenta cierra cuando la app terminó de navegar.
  - Con movimiento reducido, la pantalla inicial es el logo quieto y se quita sin fundido, al entrar no aparece y el anillo del botón queda quieto como la C.
  - Tiene su propio `view-transition-name` (`cc-splash`), por encima del resto de los grupos: así ninguna view transition la funde ni la tapa.
- **Alto contraste** (`forced-colors: active`): el logo y la pantalla de carga pasan a un solo color (`CanvasText`), como el tono `mono`.

## Usos incorrectos

- **Cambiar los colores:** ni el nombre en esmeralda, ni el bicolor "Cuenta/Clara" anterior, ni colores fuera de la tabla de tonos.
- **Escribir el nombre con una fuente:** siempre se usan los trazos del kit.
- **Deformar o rotar el logo:** no estirarlo, no comprimirlo y no inclinarlo. Siempre se escala de forma proporcional.
- **Cambiar la composición:** no separar el símbolo del nombre, no reordenarlos ni cambiar su tamaño relativo o su separación.
- **Usar el tono equivocado:** no usar `fondo-claro` sobre fondo oscuro ni `fondo-oscuro` sobre fondo claro. Tampoco poner el logo sobre fotos o degradados donde no contraste; en ese caso va el `mono`.
- **Agregar efectos:** ni sombras, ni contornos, ni brillos, ni degradados.
- **Usar el símbolo dentro de otro contenedor:** en los íconos, el único fondo es el cuadrado azul marino del kit.
- **Invadir el resguardo o usarlo chico:** respetar el área de resguardo y los tamaños mínimos.

## Cómo cambiar el logo

1. Editar `packages/angular/tools/brand/logo.mjs` (símbolo, colores o proporciones) o `wordmark.mjs` (kerning).
2. Correr `npm run brand` en `packages/angular`. Si no está el Chromium de Playwright, usar `PW_CHANNEL=chrome npm run brand`.
3. Revisar los SVG, los íconos y las imágenes OG, y versionarlos junto con `logo-paths.ts` y `src/index.html`.

Dos corridas seguidas de `npm run brand` no dejan cambios en los SVG, en `logo-paths.ts` ni en `src/index.html`.
