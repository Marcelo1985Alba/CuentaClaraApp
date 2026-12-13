# Tema y colores (SPEC 12)

Cómo se ve CuentaClara: el modo (claro, oscuro o el del sistema), el alto contraste y el color de acento. Cada usuario
lo elige en Mi cuenta → "Apariencia" o en el botón "Apariencia" del toolbar. El color de un cliente lo elige el
administrador en `cliente-panel`.

## Dónde está

| Qué | Archivo |
| --- | --- |
| Paleta: acentos (`$cc-acentos`) y modos de alto contraste (`light-contrast`, `dark-contrast`) | `packages/angular/src/app/theme/styles/_palette.scss` |
| Tokens propios por acento (`--cc-acento*`, `--cc-muestra-<id>`, `--cc-esmeralda-texto`) | `theme/styles/variables-mixin.scss` |
| Reglas de alto contraste | `theme/styles/_alto-contraste.scss` (mixin `reglas($mode)`) |
| Tokens de alto contraste | `theme/styles/variables-light-contrast.scss` y `variables-dark-contrast.scss` |
| CSS de DevExtreme generado (no se edita a mano) | `theme/generado/dx-{light,dark,light-contrast,dark-contrast}.css` |
| Generador | `packages/angular/tools/temas/generar.mjs` (`npm run temas`) |
| Tipos, caché y migración de `app-theme` | `core/apariencia/apariencia.ts` |
| Los 6 acentos (ids y nombres) | `core/apariencia/acentos.ts` |
| Motor (preferencias, prioridad, bundles, `<html>`) | `core/apariencia/apariencia.service.ts` (`AparienciaService`) |
| Menú del toolbar | `components/library/theme-switcher` |
| Sección de Mi cuenta | `components/library/apariencia-ajustes` |
| Muestras de color (Mi cuenta y cliente) | `components/utils/selector-acento` |
| Estilos de la interfaz | `theme/styles/_apariencia.scss` |
| Pantalla de carga | script inline de `src/index.html` (lo escribe `tools/brand/generate.mjs`) |
| API | `PUT /api/Users/me/apariencia`; `UserDto.apariencia` y `clienteAcento`; `Cliente.Acento` |
| e2e | `packages/angular/e2e/apariencia.spec.ts` |

## Preferencias

| Preferencia | Valores | Quien nunca eligió |
| --- | --- | --- |
| Modo | `Claro`, `Oscuro`, `Sistema` (`prefers-color-scheme`, en vivo) | `Sistema` |
| Alto contraste | `null` (según el sistema: `prefers-contrast: more`, en vivo), `true`, `false` | `null` |
| Acento | `null` (predeterminado) o uno de los 6 | `null` |

- **En la cuenta:** columnas `AparienciaModo`, `AparienciaAcento` y `AparienciaAltoContraste` de `Users`. `AparienciaModo`
  en `null` es una cuenta que nunca guardó. El login y `GET /api/Users/me` las devuelven en `UserDto.apariencia`.
- **Caché:** `localStorage['cc-apariencia']` = `{ v: 1, modo, acento, altoContraste, pendiente?: { usuarioId } }`. Es
  la del último usuario del dispositivo. La lee la pantalla de carga antes de que arranque Angular. El logout la
  conserva y el evento `storage` la sincroniza entre pestañas.
- **Migración:** sin `cc-apariencia` y con el `app-theme` de antes (`dark` o `light`), se crea con `Oscuro` o `Claro` y
  `pendiente: { usuarioId: null }`, y se borra `app-theme`.
- **Al entrar y en cada `/me`:** si la caché tiene `pendiente` de ese usuario (o sin usuario), gana la caché y se sube
  con el PUT. Si no, gana la cuenta. Una cuenta que nunca guardó da los valores por defecto, sin escribir en ella.
- **Un cambio:** se aplica al instante y queda en la caché con `pendiente`. El PUT sale a los 300 ms (de varios cambios
  seguidos, solo el último) y, si responde bien, se quita `pendiente`. Si falla, aparece "No se pudo guardar la
  apariencia en tu cuenta. Quedó en este dispositivo." y se reintenta en el próximo ingreso. No hay aviso de éxito.

## Acento efectivo

El primero que corresponda:

1. con alto contraste, ninguno: el acento fijo del alto contraste (`#1E40AF` en claro, `#FACC15` en oscuro);
2. Admin con un cliente elegido que tiene color: el color de ese cliente;
3. el acento que eligió el usuario;
4. usuario de un cliente con color: el color de su cliente;
5. esmeralda.

El acento propio del Admin vale en "Todos los clientes" y con un cliente sin color.

### Los 6 acentos

| Id | Claro: relleno | Claro: texto y hover | Oscuro: acento | Oscuro: hover |
| --- | --- | --- | --- | --- |
| `esmeralda` | `#059669` | `#047857` | `#34D399` | `#6EE7B7` |
| `cian` | `#0891B2` | `#0E7490` | `#22D3EE` | `#67E8F9` |
| `azul` | `#2563EB` | `#1D4ED8` | `#60A5FA` | `#93C5FD` |
| `indigo` | `#4F46E5` | `#4338CA` | `#818CF8` | `#A5B4FC` |
| `violeta` | `#7C3AED` | `#6D28D9` | `#A78BFA` | `#C4B5FD` |
| `grafito` | `#64748B` | `#475569` | `#94A3B8` | `#CBD5E1` |

En claro, el texto del acento da entre 5,36:1 y 7,90:1 sobre el blanco, igual que el blanco sobre él. En oscuro, el
acento da entre 5,98:1 y 11,16:1 sobre `#0F172A` y `#020617`. No hay rojo, rosa, naranja ni ámbar, porque se confunden
con el error y con los pendientes.

### Qué sigue al acento

- El anillo de foco, los editores enfocados, las casillas, los switches y los radios marcados.
- La selección: la barra de la fila elegida, el ítem activo y el indicador del sidebar, los segmentos y las pestañas
  activas.
- El sidebar entero (ver abajo).
- Los enlaces y los textos de acento (`--accent-color`).
- El fondo de las iniciales de `user-avatar` y `form-photo`, y el contador de la campana (`--cc-acento-relleno`).

### Qué no cambia

- La marca: el logo, la pantalla de carga, `/auth/*` (con el botón "Iniciar sesión" y su borde vivo), la aurora y
  `#/cookies`. Los bloques de los acentos cuelgan de `html[data-zona="app"][data-acento]`, así que fuera del layout
  interno todo queda en esmeralda.
- El botón primario azul marino (SPEC 10) y el éxito de `cc-boton-estado`.
- Los colores con significado: éxito, error, el ámbar de los pendientes y los chips de tipo, rol, estado y acción
  (`--cc-esmeralda-texto` en el chip de Admin y en las acciones sobre clientes).
- La paleta de los gráficos y los colores de cada procesadora.

## Tokens

| Variable | Qué es |
| --- | --- |
| `--accent-color` | Texto del acento (4,5:1 o más), como antes del SPEC 12 |
| `--cc-acento` / `--cc-acento-hover` | Relleno y hover del acento en el modo del tema |
| `--cc-acento-relleno` (`-hover`, `-activo`) | Fondo para texto (avatar, iniciales, insignia de la campana), igual en los dos modos. Con alto contraste oscuro es el amarillo fijo |
| `--cc-acento-relleno-texto` | El texto sobre ese fondo: blanco, o negro con alto contraste oscuro |
| `--cc-acento-sobre-marino` | El valor oscuro del acento, para el sidebar en modo oscuro |
| `--cc-muestra-<id>` | El color de cada acento en el modo, para las muestras y los puntos de los clientes |
| `--cc-esmeralda-texto` | Esmeralda fijo para los colores con significado (con alto contraste, el verde de éxito) |
| `--cc-dx-a<N>` | Internas de los CSS generados: los colores de DevExtreme que dependen del acento |

## Atributos de `<html>` y bundles

- `data-tema="claro|oscuro"` (el modo resuelto), `data-acento="<id>"` (el efectivo, siempre presente) y
  `data-contraste="alto"` (solo con alto contraste).
- Hay 4 bundles y queda activo uno solo:

  | Bundle | Archivos | Se inyecta |
  | --- | --- | --- |
  | `theme-light` | `generado/dx-light.css` + `variables-light.scss` | sí |
  | `theme-dark` | `generado/dx-dark.css` + `variables-dark.scss` | sí |
  | `theme-light-contrast` | `generado/dx-light-contrast.css` + `variables-light-contrast.scss` | no |
  | `theme-dark-contrast` | `generado/dx-dark-contrast.css` + `variables-dark-contrast.scss` | no |

- Cambiar el acento solo cambia `data-acento`: no hay descarga.
- Para pasar a un bundle de alto contraste que todavía no se cargó, `AparienciaService` crea su `<link>`, espera el
  `load` y recién entonces desactiva el anterior (`CSSStyleSheet.disabled`). Si no carga, queda el bundle sin
  contraste del mismo modo. Con la caché en alto contraste, la pantalla de carga ya lo pide antes de que arranque
  Angular.
- `AparienciaService` reconoce cada bundle por el nombre completo del archivo (`theme-light` no es `theme-light-contrast`).
- En el service worker, los dos de alto contraste están en el grupo lazy `temas-contraste`: instalar la PWA no los
  descarga.
- `<meta name="theme-color">` sigue a la superficie: `#FFFFFF` en claro, `#0F172A` en oscuro, `#FFFFFF` y `#000000` con
  alto contraste.

## El generador: `npm run temas`

DevExtreme Fluent compila el acento como colores fijos (`--dx-color-primary` no se usa en su CSS). Por eso:

1. Compila Fluent compact una vez por acento y modo (12 veces), con una plantilla en memoria que configura
   `_palette.scss` (`$acento`, `$contraste`).
2. En cada modo compara los CSS de los 6 acentos: tienen que tener la misma estructura y diferir solo en colores. Cada
   color que varía pasa a `var(--cc-dx-a<N>)`.
3. Escribe el CSS con las variables, los valores de esmeralda en `:root` y un bloque por cada otro acento.
4. **Verifica** que, con los valores de cada acento, el CSS sea exactamente el compilado (12 de 12). Si no, falla sin
   escribir nada.
5. Escribe los dos de alto contraste, sin variables.
6. Reescribe las fuentes de íconos (`icons/dxiconsfluent.*`) para que apunten a `devextreme/dist/css/icons`.

También falla si los ids de `$cc-acentos`, de `ACENTOS` (`acentos.ts`) y del enum `Acento` de la API no son los mismos
y en el mismo orden. `npm run temas -- --verificar` no escribe nada y falla si algún archivo cambiaría.

**Cuándo correrlo:** al cambiar `_palette.scss` (acentos, modos o alto contraste) y **siempre al actualizar
DevExtreme**. Después, `npm run temas -- --verificar` tiene que decir "Temas al día". Los 4 CSS generados se versionan.

`_palette.scss` lleva solo comentarios `//` de una línea: Sass copia los `/* */` al CSS, así que cambiarían los temas
generados (y la lectura de los ids de `$cc-acentos`). Los CSS generados están en `.stylelintignore`.

## Cómo agregar un acento

1. `_palette.scss`: sumar el id a `$cc-acentos`, con `accent`, `accent-hover`, `accent-text`, `relleno-hover` y
   `relleno-activo` en claro y `accent`, `accent-hover` y `accent-text` en oscuro. Medir los contrastes: el texto de
   claro, 4,5:1 o más sobre el blanco (y el blanco sobre él); el acento de oscuro, 4,5:1 o más sobre `#0F172A`.
2. `core/apariencia/acentos.ts`: sumarlo a `ACENTOS` (mismo lugar), con su nombre en `$localize`, y a `IDS_ACENTO` y
   `IdAcento` de `apariencia.ts`.
3. API: sumarlo al enum `Acento` (`Domain/Entities/Apariencia/Acento.cs`, mismo lugar) y su nombre en
   `MensajesClientes.NombreColor`. Se guarda como texto: no hace falta migración.
4. `npm run temas`, `npm run extract-i18n` y traducir el nombre en en y pt.

## Sidebar

El sidebar sigue al modo y al acento. Sus colores son variables de `<html>` definidas en `theme/styles/_navegacion.scss`
(`--cc-sb-fondo`, `-texto`, `-texto-fuerte`, `-texto-tenue`, `-activo`, `-activo-texto`, `-indicador-a` / `-b` /
`-borde`, `-linea`, `-hover`, `-barra`, `-spot` y `-sombra`), y el alto contraste las pisa.

| | Oscuro | Claro |
| --- | --- | --- |
| Fondo | Azul marino `#0F172A` con la aurora del acento y grano | Blanco, con un velo del acento detrás del logo |
| Texto | `#CBD5E1` (12,0:1); secciones `#94A3B8` (6,96:1) | `#334155` (10,35:1); secciones `#64748B` (4,76:1) |
| Ítem activo | El acento oscuro (`--cc-acento-sobre-marino`) | El acento con un 20 % de azul marino |
| Indicador | El activo al 18 % → 7 % | El acento al 9 % → 4 % |
| Logo | Tono `fondo-oscuro` | Tono `fondo-claro` |

- Con los 6 acentos, el ítem activo queda en 4,5:1 o más sobre el indicador (`e2e/apariencia.spec.ts`).
- En claro no hay brillos detrás del texto: con la aurora, las secciones bajaban de 4,5:1.
- El tooltip del rail es oscuro (`#1E293B`) en los dos modos.
- El selector de cliente del cajón sigue el tema, como el del toolbar.

## Alto contraste

- Texto a 7:1 o más (`#000000` / `#FFFFFF`, etiquetas `#374151` / `#D1D5DB`).
- Bordes de editores, botones secundarios, tarjetas, paneles y separadores de grilla a 4,5:1 o más, con 1 px.
- Foco de 3 px en el acento fijo, también en las tarjetas de procesadora y de rol y en las celdas de grilla.
- Sin transparencias: el toolbar sin `backdrop-filter` y sin vidrio en `/auth/*`.
- Sidebar plano, sin aurora ni grano: negro con texto blanco y el indicador en `#FACC15` en oscuro, y blanco con texto
  negro y el indicador en `#1E40AF` en claro.
- Enlaces subrayados; hover de fila al 10 % del texto; la fila elegida con la barra de 3 px en el acento. El marco de
  la grilla va sobre el contenido (encabezado, costados y la última fila), no hasta el pie.
- Lo que no sigue al acento tampoco lo toma acá: el chip Admin y las acciones sobre clientes usan el verde de éxito,
  y en oscuro el ámbar es naranja (`#FB923C`, 9,28:1), para no confundirse con el amarillo del foco y la selección.
- El relleno del acento (avatar, iniciales, insignia de la campana) es el acento fijo: azul con texto blanco en
  claro y amarillo con texto negro en oscuro.
- Chips con el texto en el color de texto sobre su tinte y un borde de 1 px en el color del tipo.
- En `/auth/*`, el formulario va en alto contraste; el panel de marca queda marino, sin aurora, sin grano y sin la
  escena.
- Con `forced-colors: active` rigen las reglas de colores forzados: las de alto contraste van dentro de
  `@media (forced-colors: none)`.
