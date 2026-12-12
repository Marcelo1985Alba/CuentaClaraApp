# SPEC 10 — Botones y grillas modernas

> **Estado:** Implementado
> **Depende de:** SPEC 02, SPEC 05, SPEC 06, SPEC 07, SPEC 09
> **Fecha:** 2026-12-11
> **Objetivo:** Rediseñar con Impeccable los botones y las grillas de las pantallas internas (primario azul marino, una jerarquía de botones fija y grillas sobrias con filas de 44 px) para que se vean modernos y profesionales en los dos temas, sin cambiar funciones ni el login.

## Por qué existe este spec

**Botones.** Son los de Fluent compact: 24 px de alto, radio de 4 px y esmeralda. Y no siguen un criterio:
- "Reintentar" aparece de 3 formas: contained en los estados de error, text en los KPI y outlined al "cargar más" tarjetas.
- Hay dos primarios visibles a la vez:
  - en Historial vacío, "Importar liquidación" está en el encabezado y en el estado vacío;
  - en los estados de error, están el alta del encabezado y "Reintentar".
- En la tarjeta de rol, "Borrar" está pegado a "Editar", a 4 px. El pie de los paneles pone el primario primero, a la izquierda; el de los popups, a la derecha.
- Los 6 `confirm()` muestran "Sí" (relleno verde) y "No" (borde verde), aun para borrar.
- "Agregar" usa los íconos `plus`, `add` y `adduser`. "Anterior" y "Volver" nombran lo mismo en el asistente.
- "Elegir archivo" es el único contained gris de la app.
- Los radios en uso son 4, 8, 10 y 50 %.

**Grillas.** Tienen el marco de Fluent, filas de unos 34 px con texto de 12 px y un encabezado que se ve igual que las filas. El hover y la fila enfocada son esmeralda. El skeleton no coincide con la grilla real: 56 px de padding, encabezado de 40 px y filas de 44 px.

**Última auditoría (SPEC 07):** critique 26/40 y audit 16/20 (`docs/impeccable/auditoria.md`).

**Ramas.** El usuario pidió borrar las ramas mergeadas. Hoy solo existe `main`, local y remota: las `spec-06` a `spec-09` ya se borraron. Este spec deja la regla en su último paso.

En las preguntas el usuario eligió:
- **grillas sobrias tipo Linear/Stripe**: sin marco ni líneas verticales, encabezado de etiquetas chicas, hover tenue y fila elegida con una barra esmeralda;
- **densidad intermedia**: botones y filtros de 32 px, filas de 44 px;
- **primario azul marino**: el esmeralda queda para el foco, el éxito, la selección y los acentos. En oscuro va **invertido**: fondo claro con texto marino;
- **estilos más jerarquía**: estilos globales nuevos y la revisión de cada pantalla y panel, sin funciones nuevas.

## Alcance

**Incluido:**

Sistema de botones
- **B1 — Zona interna.**
  - `SideNavOuterToolbarComponent` (`layouts/side-nav-outer-toolbar`) pone `data-zona="app"` en `<html>` al iniciar y lo quita al destruirse.
  - Todas las reglas nuevas de botones y grillas cuelgan de `html[data-zona="app"]`. Así alcanzan a los popups y diálogos, que DevExtreme dibuja en `body`, y no alcanzan a `/auth/*`, `#/cookies` ni al cartel de cookies del login.
- **B2 — Variantes.** Se eligen con los `type` y `stylingMode` que ya existen; no hay componente nuevo.

  | Variante | `type` / `stylingMode` | Claro | Oscuro | Uso |
  | --- | --- | --- | --- | --- |
  | Primario | `default` / `contained` | fondo `#0F172A`, texto blanco; hover `#1E293B`; presionado `#020617` | fondo `#F1F5F9`, texto `#0F172A`; hover `#FFFFFF`; presionado `#E2E8F0` | la acción principal de la zona |
  | Secundario | `normal` / `outlined` | superficie, borde `#CBD5E1`, texto `#0F172A`; hover `#F1F5F9` | superficie, borde `#334155`, texto `#E2E8F0`; hover `#1E293B` | Cancelar, Reintentar, Limpiar filtros, acciones alternativas |
  | Terciario | `normal` / `text` | texto `#334155`; hover con fondo `#F1F5F9` | texto `#CBD5E1`; hover con fondo `#1E293B` | Actualizar, Columnas, acciones de tarjeta |
  | Peligro | `danger` / `text` | texto `#B91C1C`; hover con fondo `#FEF2F2` | texto `#F87171`; hover con fondo `#450A0A` | Borrar en paneles y tarjetas |
  | Peligro relleno | `danger` / `contained` | fondo `#B91C1C`, texto blanco; hover `#991B1B` | igual | solo el botón de acción de los diálogos de borrar |
  | Solo ícono | terciario sin texto | 32×32 px, con `aria-label` obligatorio | igual | Cerrar de paneles y popups, ojo de contraseña |

  - Sombra: el primario lleva `0 1px 2px` del marino al 24 % y el secundario al 6 %, solo en claro. El resto no lleva sombra.
- **B3 — Medidas.**
  - Alto de 32 px y radio de 8 px.
  - Padding horizontal de 12 px; 10 px a la izquierda cuando hay ícono.
  - Ícono de 16 px, a 6 px del texto.
  - Texto de 13 px: peso 600 en el primario y en peligro relleno, 500 en el resto.
  - Se aplican a:
    - `dx-button.dx-button`, el host de los `<dx-button>` de nuestros templates (incluido el de `cc-boton-estado`), que no alcanza a los botones internos de editores, calendario ni paginador;
    - los botones de `.dx-dialog`;
    - el `.dx-closebutton` de los popups;
    - `.dx-fileuploader-button`, que se ve como secundario;
    - los botones de tema e idioma de `.cc-toolbar-acciones`, que conservan el radio de 10 px del SPEC 06.
- **B4 — Estados.**
  - Hover: los colores de B2.
  - Presionado: la escala 0,97 que ya existe (`_motion.scss`).
  - Foco: el anillo esmeralda de 2 px que ya existe, sin cambios.
  - Deshabilitado: opacidad 0,5, sin sombra ni hover.
  - `cc-boton-estado` en `exito` se pinta de esmeralda mientras dura (1,2 s) y después vuelve al primario: `#047857` con texto blanco en claro, `#34D399` con texto `#0F172A` en oscuro.
- **B5 — Borde vivo.** `cc-borde-vivo` sale de los botones internos: "Importar liquidación" de Historial, "Agregar usuario", "Agregar rol", "Agregar cliente" y "Confirmar y guardar". Queda solo en "Iniciar sesión".
- **B6 — Filtros del encabezado.**
  - Los editores de `.cc-encabezado-filtros` miden 32 px, como los botones de al lado.
  - El selector de vista `cc-vista-selector` también mide 32 px en total.
  - El segmento activo: fondo de superficie con la sombra del secundario y texto en color texto (en lugar del tinte esmeralda).

Jerarquía en las pantallas
- **J1 — Reglas.**
  - Hay como máximo un primario visible por zona: encabezado, pie de panel, pie de popup, pie del asistente y estado vacío o de error.
  - El alta ("Agregar …", "Importar liquidación") es el primario del encabezado.
  - "Actualizar" y "Columnas" son terciarios.
  - "Reintentar", "Limpiar filtros" y "Cancelar" son siempre secundarios.
  - "Borrar" es siempre de peligro y va separado de las demás acciones.
  - "Agregar" usa siempre el ícono `plus`.
- **J2 — Orden de los pies.**
  - Paneles y popups: `[Borrar …]` a la izquierda, sola, y `[secundarios] [Cancelar] [Primario]` alineados a la derecha.
  - Asistente: "Anterior" a la izquierda y el primario a la derecha, como hoy.
- **J3 — Cambios concretos.**

  | Dónde | Cambio |
  | --- | --- |
  | Historial, estado vacío | "Importar liquidación" pasa a secundario: el encabezado ya tiene el primario. |
  | "Reintentar" en Historial, Usuarios (2), Roles, Clientes, Registro y KPIs | Pasa a secundario. |
  | `usuario-panel` | El pie queda `[Borrar usuario] … [Restablecer contraseña] [Editar]` al ver, y `[Borrar usuario] … [Cancelar] [Guardar]` al editar. |
  | `cliente-panel` | El pie queda `[Borrar cliente] … [Suspender/Reactivar] [Editar]` al ver, y `… [Cancelar] [Guardar]` al editar. "Agregar usuario" pasa de `adduser` a `plus`. |
  | Tarjeta de rol | "Editar" queda terciario, a la izquierda; "Borrar" queda de peligro, a la derecha, separado. |
  | Asistente de Importar | "Volver" (paso 3) pasa a "Anterior". "Importar otra" pasa de `add` a `upload`. "Elegir archivo" pasa a secundario. |
  | Cerrar de `usuario-panel`, `cliente-panel` y `liquidacion-panel` | Llevan la clase común `cc-panel-cerrar` (la de `liquidacion-panel` no tenía ninguna) y son "Solo ícono". El `.dx-closebutton` de los popups se ve igual. |
  | Ojo de contraseña de `usuario-panel` y `cambiar-clave-popup` | Clase `cc-clave-ojo` y estilo terciario de solo ícono, al alto del editor. |

- **J4 — Diálogos de confirmación.**
  - `confirmar(opciones)` en `core/avisos/confirmar.ts`, sobre `custom()` de `devextreme/ui/dialog`, reemplaza los 6 `confirm()`.
  - Los botones son `[Cancelar] [Acción]`, con el verbo de la acción.
  - Con `peligro: true`, el botón de acción es Peligro relleno y el foco inicial queda en "Cancelar".
  - Esc y "Cancelar" resuelven `false`. Los títulos y los mensajes no cambian.

  | Llamada | Botón de acción | Variante |
  | --- | --- | --- |
  | Borrar usuario, Borrar cliente, Borrar liquidación, Borrar rol | "Borrar" | Peligro relleno |
  | Suspender cliente / Reactivar cliente | "Suspender" / "Reactivar" | Primario |
  | Cambiar de cliente (Importar, con una liquidación leída) | "Cambiar de cliente" | Primario |

Grillas
- **G1 — Las 7 grillas:** Historial, la vista previa de Importar, `liquidacion-panel`, Plan de cuentas, Usuarios, Clientes y Registro.
  - Todas llevan la clase `cc-grilla`. Los estilos se activan con esa clase.
  - Opciones: `showBorders=false`, `showColumnLines=false`, `showRowLines=true` y `rowAlternationEnabled=false`.
  - Se quitan los radios de `.dx-bordered-*` de `src/styles.scss`.
- **G2 — Superficie.**
  - En las pantallas, `.cc-grilla-zona` es una superficie con radio de 12 px, sin borde ni sombra, sobre el fondo de la página.
  - En `liquidacion-panel` y en Importar, la grilla no tiene superficie propia.
- **G3 — Encabezado de columnas.**
  - Mide 36 px y tiene una línea inferior de 1 px `--border-color`.
  - Etiquetas de 11 px en mayúsculas, con espaciado de 0,06 em, peso 600 y el color de etiqueta (`#475569` / `#94A3B8`).
  - La columna ordenada va en color texto, con su flecha.
  - Los encabezados de columnas numéricas van a la derecha.
- **G4 — Filas.**
  - Texto de 13 px y padding horizontal de 16 px.
  - 44 px de alto en las filas de una línea.
  - 56 px en las de dos líneas: Usuarios (avatar más email) y Clientes (nombre más email).
  - En Registro y en las grillas de conceptos crecen con el texto (`wordWrap`).
  - Separador horizontal de 1 px `--border-color`, sin cebra.
- **G5 — Hover.**
  - Neutro: `color-mix(in srgb, var(--base-text-color) 4%, transparent)`. Reemplaza el esmeralda al 7 % de `_motion.scss`.
  - El cursor de mano queda solo en las grillas que abren un panel. Se corrige el `::ng-deep .dx-row` de Historial, que también tomaba la fila del encabezado.
- **G6 — Fila elegida.**
  - Tinte `color-mix(in srgb, var(--base-text-color) 7%, transparent)` y una barra de 3 px en `--dx-color-primary` en el borde izquierdo de la primera celda visible, con `box-shadow` interior.
  - Aplica en Historial (`focusedRow`, reemplaza el tinte esmeralda al 14 %).
  - Aplica también en la fila con el panel abierto en Usuarios y Clientes: clase `cc-fila-elegida` desde `onRowPrepared`, y `repaintRows` al abrir y al cerrar el panel.
- **G7 — Se conservan:**
  - `cc-row-sin-clasificar` (ámbar), `cc-row-con-pendientes` y `cc-col-sin-clasificar`;
  - `cc-fila-guardada`, `cc-cascada` y `cc-sale`;
  - la celda editable del Plan y la categoría con chevron;
  - el foco de celda en `#047857`.
- **G8 — Números.** Importes y cantidades con `tabular-nums` y alineados a la derecha. `.cc-cifra` (CUIT), que hoy no tiene reglas, también va con `tabular-nums`.
- **G9 — Filas de grupo (Plan).** Fondo `--background-gray-color`, la etiqueta con el estilo del encabezado (G3), el chip de tipo y la cantidad.
- **G10 — Paginador** (Importar y `liquidacion-panel`): los números de página son terciarios y la página actual lleva los colores del primario. Reemplaza la regla esmeralda de `_accesibilidad.scss`.
- **G11 — Chips en celdas** (rol, estado, acción, tipo): sin cambios de color, centrados en la fila.
- **G12 — Skeleton.** `grid-skeleton` pasa a encabezado de 36 px y filas de 44 px (56 px en Usuarios y Clientes, con un input nuevo `alto`), sin el padding de 56 px. Su primera fila coincide con la primera fila real.
- **G13 — Responsive:** sin cambios en `columnHidingEnabled` ni en `hidingPriority`.

Proceso con Impeccable
- **I1 — Antes.**
  - `impeccable context`, y `critique` y `audit` de las 7 pantallas:
    - Importar en el paso de revisión;
    - Historial con el panel abierto;
    - Plan de cuentas;
    - Usuarios en grilla;
    - Roles;
    - Clientes con el panel abierto;
    - Registro.
  - En claro y oscuro, a 1440×900 y 390×844.
  - `detect --json` de los templates.
  - Capturas en el scratchpad de la sesión.
- **I2 — Referencia.** Además se lee el `SKILL.md` del plugin `frontend-design` de Anthropic desde el clon del marketplace oficial (`~/.claude/plugins/marketplaces/claude-plugins-official/plugins/frontend-design/`), sin instalarlo.
- **I3 — Después.** `polish` de las 7 pantallas, solo sobre botones y grillas, y otra vez `critique`, `audit` y `detect`.
- **I4 — Registro.** Sección "SPEC 10" en `docs/impeccable/auditoria.md`: puntajes antes y después, hallazgos y qué se descartó y por qué.

Ramas
- **R1 — Al terminar.** Integrar `spec-10-botones-y-grillas-modernas` a `main` como los specs anteriores, hacer `git push` y borrar la rama local y la remota (si se publicó). Al final, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.

Documentación
- **D1 — `docs/diseno/botones-y-grillas.md`:** variantes, cuándo usar cada una, reglas de J1 y J2, `confirmar()`, opciones y clases de las grillas, y tokens.
- **D2 — `CLAUDE.md`:** sección "Botones y grillas (SPEC 10)", y actualización de "Diseño y movimiento" (hover neutro, borde vivo solo en el login, `data-zona`).

**Fuera de alcance (para specs futuros):**

- El login y las pantallas `/auth/*` (SPEC 05), `#/cookies` y el cartel de cookies del login.
- Los formularios (`dx-form` y editores de paneles y popups), salvo los filtros del encabezado.
- Las tarjetas (Usuarios en tarjetas, Roles, KPIs), salvo sus botones.
- El sidebar y el toolbar (SPEC 06), salvo los botones de tema e idioma.
- Acciones por fila (menú ⋯), selección múltiple, exportar desde las grillas y filtros de columna.
- Cambiar el tamaño global de Fluent (queda compact) o la fuente global.
- `DESIGN.md`.
- Las pantallas de la plantilla (`crm-*`, `planning-*`, `analytics-*`).
- Publicar en Azure: se hace cuando el usuario lo pida, con `tools/despliegue/publicar-azure.ps1`.

## Modelo de datos

No hay datos ni API nuevos. Lo que se agrega:

```scss
// theme/styles/_palette.scss — claves nuevas de $cc-modes (cc($mode, $name))
//                          claro      oscuro
boton-primario:          #0F172A    #F1F5F9
boton-primario-hover:    #1E293B    #FFFFFF
boton-primario-activo:   #020617    #E2E8F0
boton-primario-texto:    #FFFFFF    #0F172A
boton-borde:             #CBD5E1    #334155
boton-secundario-texto:  #0F172A    #E2E8F0
boton-terciario-texto:   #334155    #CBD5E1
boton-hover:             #F1F5F9    #1E293B
boton-peligro:           #B91C1C    #B91C1C
boton-peligro-hover:     #991B1B    #991B1B
boton-exito:             #047857    #34D399
boton-exito-texto:       #FFFFFF    #0F172A
```

- `variables-mixin.scss` las publica como `--cc-boton-*`.
- El hover y la fila elegida de las grillas usan `color-mix` con `--base-text-color` (4 % y 7 %), sin tokens nuevos.
- Atributo `html[data-zona="app"]` (B1).
- Clases nuevas: `cc-grilla`, `cc-fila-elegida`, `cc-panel-cerrar` y `cc-clave-ojo`.
- Parciales nuevos: `theme/styles/_botones.scss` y `theme/styles/_grillas.scss`, con un mixin `reglas($mode)` como el de `_accesibilidad.scss`. Se incluyen desde `variables-mixin.scss`, así se compilan dentro de `theme-light` / `theme-dark`, después del CSS de DevExtreme.

```ts
// core/avisos/confirmar.ts
export interface OpcionesConfirmar {
  titulo: string;
  mensaje: string;
  accion: string;      // verbo del botón: "Borrar", "Suspender"...
  peligro?: boolean;   // Peligro relleno y foco inicial en Cancelar
}
export function confirmar(opciones: OpcionesConfirmar): Promise<boolean>;
```

## Plan de implementación

Cada paso deja `npm start` funcionando y el e2e en verde.

1. **Antes (I1, I2).** `critique`, `audit`, `detect` y capturas de las 7 pantallas. Leer la guía de frontend-design.
2. **Tokens y zona (B1).** Claves en `$cc-modes`, variables `--cc-boton-*`, `data-zona` en el layout, y `_botones.scss` / `_grillas.scss` incluidos y todavía vacíos.
3. **Botones (B2–B6).**
   - Variantes, medidas y estados.
   - Toolbar, file uploader y cerrar de popups.
   - `cc-boton-estado` en éxito.
   - Quitar `cc-borde-vivo` de los botones internos.
   - El test del borde vivo de `pantallas.spec.ts` (`:1045-1067`, `:2063`) pasa a comprobar que no está en los botones internos y sigue en el login.
4. **Jerarquía (J1–J3)** en templates y estilos de los pies (`_admin.scss`, `_clientes.scss`, `_liquidaciones.scss`).
5. **Confirmaciones (J4).** `confirmar()` y las 6 llamadas. Se actualizan los e2e que hacían clic en "Sí" (`clientes.spec.ts`, `liquidaciones.spec.ts` y `pantallas.spec.ts`).
6. **Grillas (G1–G11).**
   - Opciones de las 7 grillas y `_grillas.scss`.
   - Sacar el hover de `_motion.scss` y los radios `.dx-bordered-*` de `styles.scss`.
   - `cc-fila-elegida` en Usuarios y Clientes.
   - Paginador.
7. **Skeleton (G12).**
8. **i18n:** `npm run extract-i18n`, traducir en y pt, `npm run i18n:check`.
9. **e2e:** `e2e/botones-grillas.spec.ts` (ver Criterios) y `npm run e2e` completo.
10. **Después (I3).** `polish`, y otra vez `critique`, `audit` y `detect`, hasta llegar a las metas.
11. **Prueba real local.** La API y un solo `ng serve` (`https://localhost:4200`) contra la base de desarrollo. Se recorren las 7 pantallas en los 2 temas con `qa.admin` y `qa.usuario`.
12. **Documentación (I4, D1, D2).**
13. **Ramas (R1).**

## Criterios de aceptación

Botones
- [ ] El primario de cada pantalla interna tiene, en claro, fondo `rgb(15, 23, 42)` y texto blanco; en oscuro, fondo `rgb(241, 245, 249)` y texto `rgb(15, 23, 42)`.
- [ ] Los `dx-button` de las pantallas internas, paneles, popups y diálogos miden 32 px de alto y tienen 8 px de radio. Tema e idioma miden 32 px, con 10 px de radio.
- [ ] Un `dx-select-box` y un `dx-date-box` de un panel conservan el alto de antes (sus botones internos no crecen).
- [ ] "Iniciar sesión" sigue siendo esmeralda, de 44 px y con borde vivo, y `login.spec.ts` pasa sin cambios.
- [ ] Ningún botón interno tiene `cc-borde-vivo`.
- [ ] En las 7 pantallas y en los 2 temas hay como máximo un primario visible en cada zona: encabezado, pie de panel, pie de popup, pie del asistente y estado vacío o de error.
- [ ] El texto de cada variante (primario, secundario, terciario, peligro y peligro relleno) tiene un contraste de 4,5:1 o más, en reposo y en hover, en claro y en oscuro.
- [ ] El foco de teclado sigue siendo el anillo esmeralda de 2 px, y `layout.spec.ts` pasa sin cambios.
- [ ] Los editores de `.cc-encabezado-filtros` y el selector de vista miden 32 px.
- [ ] Al guardar, `cc-boton-estado` se pinta de esmeralda durante `exito` y vuelve al primario.
- [ ] Los 6 diálogos muestran "Cancelar" y el verbo de la acción. Los 4 de borrar tienen el botón de peligro relleno con el foco inicial en "Cancelar". Esc cancela.
- [ ] "Reintentar" y "Limpiar filtros" son secundarios en todas las pantallas, y "Actualizar" y "Columnas" son terciarios.
- [ ] El pie de `usuario-panel` y de `cliente-panel` es `[Borrar …] … [Cancelar] [Primario]`.

Grillas
- [ ] Las 7 grillas no tienen marco, ni líneas verticales (los `td` tienen 0 de borde izquierdo y derecho), ni cebra.
- [ ] El encabezado de columnas mide 36 px, con texto de 11 px en mayúsculas y un contraste de 4,5:1 o más en los 2 temas.
- [ ] Las filas miden 44 px en Historial, Plan de cuentas y la vista previa de Importar (las de una línea), y 56 px en Usuarios y Clientes.
- [ ] El hover de fila no es esmeralda. La fila elegida tiene la barra de 3 px en Historial, Usuarios y Clientes.
- [ ] Los importes y las cantidades usan `tabular-nums` y van alineados a la derecha.
- [ ] Los tests existentes de `cc-row-sin-clasificar`, `cc-fila-guardada`, `cc-cascada` y `cc-sale` pasan.
- [ ] A 1440×900, la primera fila del skeleton coincide con la primera fila real (±2 px) en Usuarios, Clientes y Registro.
- [ ] Historial a 1440×900 sigue con una sola barra de scroll y con el encabezado y los KPIs enteros, y ninguna pantalla interna tiene scroll horizontal a 390 ni a 320 px (tests de `pantallas.spec.ts` y `layout.spec.ts`).
- [ ] El encabezado de la página se sigue compactando con el scroll de la grilla.

Impeccable
- [ ] `audit` de las 7 pantallas da 18/20 o más (antes: 16/20).
- [ ] `critique` da 32/40 o más (antes: 26/40), sin P0 ni P1 abiertos en botones ni grillas.
- [ ] `detect --json` sobre los templates tocados no suma hallazgos respecto de la corrida de antes.
- [ ] `docs/impeccable/auditoria.md` tiene la sección "SPEC 10".

Calidad
- [ ] `npm run i18n:check` pasa, y `npm run build` (con `SITE_URL`) compila los 3 idiomas dentro de los budgets.
- [ ] `npm run e2e` pasa, incluido `e2e/botones-grillas.spec.ts`.
- [ ] `npx ng lint` y `npm run lint-css` no suman errores.
- [ ] Con `prefers-reduced-motion`, los botones no escalan y las filas no animan.
- [ ] Con `forced-colors: active`, los botones tienen borde visible y la fila elegida se distingue.
- [ ] La prueba real local (paso 11) se hizo en los 2 temas con `qa.admin` y `qa.usuario`.

Ramas y documentación
- [ ] Al terminar, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.
- [ ] Existe `docs/diseno/botones-y-grillas.md`, y `CLAUDE.md` tiene la sección "Botones y grillas (SPEC 10)".

## Decisiones

- **Sí: Impeccable como herramienta.** Está instalado, tiene el contexto de `PRODUCT.md` y el historial de auditorías del proyecto. El frontend-design de Anthropic no está instalado (solo está en el clon del marketplace): se usa como lectura de referencia, sin instalarlo.
- **Sí: primario azul marino; el esmeralda queda para el foco, el éxito, la selección y los acentos.** Lo eligió el usuario.
- **Sí: el primario invertido en oscuro.** Lo eligió el usuario. Un marino sobre el fondo marino no se distingue.
- **Sí: grillas sobrias tipo Linear/Stripe y densidad de 32 / 44 px.** Lo eligió el usuario.
- **No: pasar Fluent de compact a default.** Sube todo a 14 px y 32 px, incluidos los formularios y el login, y arriesga la garantía de pantalla sin scroll del SPEC 05. Los 32 px van con reglas acotadas.
- **Sí: `html[data-zona="app"]` en lugar de acotar a `.layout-contenido`.** Los popups y los diálogos se dibujan en `body`, fuera del layout.
- **Sí: el selector `dx-button.dx-button`.** Es el host de Angular, así que no alcanza a los botones internos de DevExtreme (desplegables, calendario, paginador).
- **Sí: estilos en parciales del bundle del tema**, como `_accesibilidad.scss`. Cargan después del CSS de DevExtreme y tienen los colores de cada tema sin `!important`.
- **Sí: sin borde vivo en los botones internos.** El usuario eligió el marino sobrio en lugar de la opción con borde vivo, que queda como firma del login.
- **Sí: el éxito de `cc-boton-estado` en esmeralda.** Es el hito "la cuenta que cierra" del SPEC 07, en el color del éxito.
- **Sí: "Reintentar" secundario, y el estado vacío de Historial con la acción secundaria.** El primario de la pantalla sigue siendo el del encabezado.
- **Sí: pie `[Borrar] … [Cancelar] [Primario]`.** Es la convención de los diálogos de escritorio, y aleja lo destructivo del primario.
- **Sí: `confirmar()` con verbos.** "Sí" y "No" en verde no dicen qué pasa, y pintan como primario una acción destructiva.
- **Sí: hover y fila elegida mezclando el color del texto.** Funcionan igual en los dos temas sin tokens extra.
- **No: acciones por fila, cebra, líneas verticales ni cambiar la fuente global.** No los eligió el usuario.
- **No: `DESIGN.md`.** La guía queda en `docs/diseno/botones-y-grillas.md` y en `CLAUDE.md`, como el resto del sistema.

### Ajustes durante la implementación

Se midieron con las capturas y los e2e, y se aplicaron sin cambiar el alcance:

- **Encabezado de columnas en tipo oración (G3).** Con 11 px en mayúsculas y espaciado de 0,06 em, Historial truncaba 6 de sus 10 títulos a 1440 px ("FECHA DE LIQUI…", "COME…"); antes del cambio entraban todos. Va con 12 px, semibold, en el color de etiqueta. La guía de frontend-design también desaconseja las etiquetas en mayúsculas.
- **Aire de las celdas (G4): 12 px por lado y 16 px contra los bordes de la superficie.** Con 16 px en todas las celdas, Historial seguía truncando títulos a 1440 px.
- **Radio de la superficie de las grillas (G2): 14 px**, el de las tarjetas, los KPIs, los paneles y los estados de la grilla (`$radio-tarjeta`), en lugar de 12 px. Además, la superficie termina en la última fila: con pocas filas (Clientes, Registro) ya no queda una caja vacía hasta el pie.
- **Paneles de 460 px** (antes 440). Con 440 px, el pie `[Borrar usuario] … [Restablecer contraseña] [Editar]` no entraba en una línea. Si igual no entra (celular), el grupo de la derecha baja entero a la línea de abajo. La nota de "no se puede borrar" va en su propia fila, debajo de todo, así el orden del foco coincide con el visual (con `wrap-reverse` iba al revés).
- **Diálogos con formato de tarjeta (J4):** 14 px de radio, sin divisores, título en `--font-display` y mensaje de 400 px como máximo (antes el mensaje iba en una línea de 756 px).
- **Selector de cliente del toolbar a 32 px**, como los botones de tema e idioma de al lado (B3 los llevó a 32 px). De paso se corrigió un error que ya estaba: la marca del selector tapaba la primera letra del cliente, porque la regla de Fluent le ganaba al padding.
- **Token `boton-peligro-suave`** (`#FEF2F2` / `#450A0A`): el fondo del hover de "Peligro" de B2, que no estaba en la lista de tokens.
- **Sin `dx-date-box` en las pantallas internas:** el criterio de los editores que no crecen se verifica con el `dx-select-box` de `usuario-panel` y su botón desplegable.

Y con la segunda auditoría de Impeccable (paso 10):

- **Paginador (G10): la página actual es neutra**, no del color del primario (al lado de "Confirmar y guardar" se leían dos primarios), y el paginador lleva `visible="auto"`: con una sola página no aparece.
- **Columnas ocultas (G13 sigue sin cambios de `hidingPriority`):** el "…" de DevExtreme, en una grilla sobria, se leía como un menú de acciones de fila. Pasa a un chevron de 28 px que gira con la fila abierta, con su nombre accesible en español (el paquete de idiomas de DevExtreme lo trae en inglés). Además, algunas columnas llevan `width` o `minWidth` para que no se escondan ni trunquen a 1440 px: Roles en Usuarios (240), Última carga y Alta en Clientes (150), y Referencia, Clasificación, Tipo y Cuenta en las grillas de conceptos.
- **Grillas de conceptos con 10 px de aire por lado** (12 contra los bordes). Con 12 px, Revisión truncaba "Referencia" y "Clasificación" y partía filas en dos líneas.
- **Hover (G5): 6 % en oscuro** (al 4 % no se veía) y colgado de `.dx-state-hover`, así solo lo tienen las grillas con `hoverStateEnabled`. Registro, que solo se lee, no tiene hover.
- **Última fila (G2) sin separador**, con las esquinas de la superficie.
- **Pie sticky en Revisión (J2):** con muchos conceptos, "Confirmar y guardar" quedaba fuera de la vista. Va pegado al pie de la tarjeta con 760 px de alto o más (por debajo, el pie fijo taparía demasiado la grilla).
- **Panel de liquidación (J2):** `[Borrar] … [Descargar original] [Descargar Excel]`, como los demás paneles (antes estaba espejado).
- **Atajos del panel de cliente como terciarios** ("Agregar usuario", "Ver usuarios", "Ver registro"); "Operar como este cliente" queda secundario, aparte.
- **Selector de vista (B6):** el segmento activo lleva un anillo slate de 3:1 o más contra el riel (1.4.11) y los inactivos van en el color de etiqueta. Solo con la superficie elevada llegaba a 1,07:1 en oscuro.
- **Filtros (B6):** borde `--cc-boton-borde` con la línea de abajo en `--cc-boton-borde-fuerte` (slate, 3:1 o más; sin el azulado de Fluent, que no está en la paleta) y alineados por abajo. Los switches de los filtros, apagados, van en el color de etiqueta. Tokens nuevos: `boton-borde-hover`, `boton-borde-fuerte` y `boton-anillo`.
- **Revisión: "Código de cuenta" y "Cuenta" en una sola columna** ("código · nombre"), como ya estaba en el panel de liquidación. El plan modelo no trae códigos, así que la columna de código solía estar vacía y le quitaba el lugar a Referencia a 1440 px.
- **Registro: "Todo el período"** en el filtro de período (sin etiqueta flotante, "Todo" solo no decía de qué), y la búsqueda llega hasta el borde de la grilla.
- **Token `--dur-shimmer`** (1,2 s) para el brillo de todos los skeletons.
- **Tarjetas de rol:** el pie es una grilla con la nota reservada, así los pies de las tarjetas de una misma fila quedan a la misma altura.
- **Fila elegida con `aria-selected="true"`** en Usuarios y Clientes.
- **Fechas con día y mes de dos dígitos** (`28/11/2026, 07:00`) en grillas, paneles y fichas: en las grillas la columna queda alineada, y el mismo dato ya no se ve distinto en la grilla y en su panel. `FORMATO_FECHA` / `FORMATO_FECHA_HORA` (columnas) y `formatFecha` / `formatFechaHora` (texto) usan Intl en lugar del `shortDate` de DevExtreme. Reabre el S7-F32 del SPEC 07, que lo había descartado.
- **Presión sin resorte:** `--dur-fast` y `--ease-out` (con el resorte de 600 ms el botón rebotaba en cada clic). El brillo del skeleton usa el token de duración, y en Registro el skeleton mide 48 px por fila.
- **`escaparHtml` exportado desde `core/avisos/confirmar.ts`**, en lugar de 4 copias.
- **Descartado: cambiar las prioridades de ocultamiento** (Neto en lugar de N.º de liquidación en Historial a 390 px; Clasificación antes que Referencia en Revisión). El G13 las deja como estaban, y el orden de Historial es una decisión del SPEC 03.
- **Descartado: la sangría y "Sin código" del Plan de cuentas** (P3 de la auditoría). La sangría marca la jerarquía de los grupos y "Sin código" suma un texto que no aporta en una pantalla que se edita celda por celda.

## Verificación (2026-12-11)

No se corrió el agente `verificador-spec`.

**Verificado:**
- **`npm run e2e`:** 248 de 249 tests pasan en la corrida completa. El que falló (`pantallas.spec.ts`, movimiento reducido en Usuarios) cayó mientras el `ng serve` del e2e recompilaba por un cambio, y pasa al repetirlo.
  - Después de los últimos ajustes se repitieron `liquidaciones.spec.ts`, `botones-grillas.spec.ts` y `clientes.spec.ts`: 70 tests pasan, incluido el que había fallado.
  - Después, el test nuevo de la presión con movimiento reducido pasa.
  - `e2e/botones-grillas.spec.ts` tiene 29 tests: variantes, medidas, editores que no crecen, filtros, borde vivo, contraste, un primario por zona, pies, botón con estado, diálogos, grillas, hover, fila elegida, última fila, paginador, chevron, cifras, skeleton, presión y colores forzados.
- **Calidad:** `npm run build` de los 3 idiomas (con `SITE_URL`) sin avisos de budget, `npm run i18n:check` (511/511 en en y pt), `npx ng lint` y `stylelint` sobre los SCSS de `packages/angular`, todos sin errores.
- **Impeccable:** tres pasadas (ver `docs/impeccable/auditoria.md`, sección SPEC 10).
  - Critique: 25 → 30 → 34/40.
  - Audit: 13 → 15 → 18/20.
  - Sin P0 ni P1, y `detect --json` sobre los 13 templates en 0.
  - Después de la última pasada se corrigieron E1 a E4, más las fechas y la presión con movimiento reducido.
- **Prueba real local (paso 11):**
  - la API y un solo `ng serve` contra la base de desarrollo, recorriendo las 7 pantallas en los 2 temas con `qa.admin` (incluidos el panel de cliente, el de liquidación y el diálogo de borrar, que se canceló) y las 3 de Liquidaciones con `qa.usuario`;
  - no se escribieron datos.
- **Capturas antes y después** en claro, oscuro y celular. Las mediciones con Playwright a 1440×900 dan:
  - columnas visibles en Usuarios, Clientes, Registro e Historial;
  - filas de 44 px en Revisión, sin títulos truncados;
  - pie de Revisión a la vista;
  - filtros alineados (177–209 px);
  - borde inferior de los filtros en `#64748B`.

**Lo que quedaba pendiente (cerrado el 2026-12-12):** repetir `npm run e2e` completo con los últimos cambios (formato de fechas, columna Cuenta, bordes y switch de los filtros, y presión con movimiento reducido). La primera vez la corrida se cortó por falta de memoria en la PC antes de empezar.
- Se repitió durante el SPEC 11, con este spec y aquel juntos: **297 tests pasan** (18,5 min), incluidos los 29 de `e2e/botones-grillas.spec.ts`.
- Está publicado en Azure con el despliegue del SPEC 11 (commit `5903193`).

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| La regla de 32 px alcanza a un botón interno de DevExtreme y deforma un editor | Selector `dx-button.dx-button`. Un criterio mide un `dx-select-box` y un `dx-date-box`. |
| Con filas más altas entra menos, y se rompe la garantía de una sola barra de scroll en Historial | El test actual de `pantallas.spec.ts` la vigila. `.cc-grilla-zona` conserva su `min-height`. |
| El skeleton o `medirFilasGrilla()` quedan desalineados con el encabezado nuevo | Criterio de ±2 px. `medirFilasGrilla()` sigue corriendo en `onContentReady`. |
| `_accesibilidad.scss` o Fluent le ganan por especificidad a las reglas nuevas | Los parciales van en el bundle, después de DevExtreme, y `html[data-zona]` suma especificidad. |
| `custom()` no cierra con Esc igual que `confirm()` | Criterio explícito. Si no cierra, `confirmar()` lo maneja. |
| Un chip pierde contraste sobre el hover o la fila elegida | El test de contraste de `pantallas.spec.ts` sobre los chips de la grilla. |
| El hover global nuevo cambia las grillas de la plantilla | No tienen ruta (SPEC 06). |

## Lo que **no** está en este spec

- El login, `/auth/*`, `#/cookies` y el cartel de cookies del login.
- Los formularios, salvo los filtros del encabezado.
- Las tarjetas, salvo sus botones.
- El sidebar y el toolbar, salvo tema e idioma.
- Acciones por fila, selección múltiple, exportar desde las grillas y filtros de columna.
- El tamaño o la fuente global de Fluent.
- `DESIGN.md`.
- Las pantallas de la plantilla.
- Publicar en Azure.

Cada uno de esos puntos, si se hace, va en su propio spec.
