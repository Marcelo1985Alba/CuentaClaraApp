# Impeccable — instalación y auditoría de la UI

Registro del uso de [Impeccable](https://github.com/pbakaus/impeccable) en CuentaClara (SPEC 03, I1–I4).

## Instalación

| Dato | Valor |
| --- | --- |
| Versión de los skills | 4.13.2 (`.claude/skills/impeccable/SKILL.md`) |
| Motor | `impeccable` v0.1.36 (binario en `~/.impeccable/bin`, descargado por el instalador) |
| Licencia | Apache-2.0. Verificada en el `LICENSE` del repositorio oficial y en npm (`license = 'Apache-2.0'`). No exige pago para uso comercial. El texto completo está en `.claude/skills/impeccable/LICENSE`, copiado del paquete npm 4.13.2 (Apache §4a); el paquete no trae `NOTICE`. |
| Comando | `npx impeccable@4.13.2 install --project --providers=claude-code --no-hooks -y` |
| Alcance | Proyecto: `.claude/skills/impeccable/` y los agentes `.claude/agents/impeccable-*.md`, versionados para todo el equipo. |
| Hooks | No instalados (`--no-hooks`): Impeccable no revisa cada edición automáticamente. Se pueden activar con `.claude/skills/impeccable/scripts/impeccable hooks on`. |
| Telemetría | Desactivada (`npx impeccable telemetry off`, en `~/.impeccable/config.json` de cada desarrollador). |

Comandos disponibles (se invocan como `/impeccable <comando>`):

- Diseño nuevo: `shape`.
- Evaluación: `audit` y `critique`.
- Estilo y movimiento: `animate`, `bolder`, `colorize`, `delight`, `layout`, `overdrive`, `quieter` y `typeset`.
- Contenido y adaptación: `adapt`, `clarify` y `distill`.
- Terminación: `harden`, `onboard`, `optimize` y `polish`.
- Sistema: `init`, `document`, `extract`, `live` y `generate`.

CLI auxiliar (desde `packages/angular`):
- `../../.claude/skills/impeccable/scripts/impeccable detect --json <archivos|url>`: detector mecánico de antipatrones;
- `... context`: carga del contexto de producto y diseño.

## Contexto de diseño (I2)

- `packages/angular/PRODUCT.md`: usuarios, propósito, voz (voseo profesional), principios y compromiso WCAG 2.1 AA. Lo escribe `init` con las respuestas del usuario.
- La identidad visual existente es la autoridad de diseño. No hay `DESIGN.md`: la definen `theme/styles/_palette.scss`, `theme/styles/_motion.scss`, las fuentes `--font-display` / `--font-sans` y el SPEC 02.
- Reglas para todo pase de Impeccable en este repo:
  - toda `transition`/`animation` usa `var(--ease-*)` y `var(--dur-*)`;
  - se respeta `prefers-reduced-motion`;
  - los estilos grandes van en parciales globales (budget de 10 kB por componente);
  - en las rutas existentes solo se cambian estilo y movimiento, sin reorganizar layouts.

## Auditoría (I4)

Paso 17 del SPEC 03: `audit` y después `polish` de Impeccable 4.13.2 sobre las 18 rutas del SPEC 02 y `#/cookies`, en tema claro y oscuro. Las 3 rutas de Liquidaciones se auditan aparte (ver "Rutas de Liquidaciones", al final).

### Metodología

- **Rutas (19):**
  - `#/auth/login`, `#/auth/reset-password`, `#/auth/create-account`, `#/auth/change-password/:id`;
  - `#/admin-role-list`, `#/admin-users-list`;
  - `#/crm-contact-list`, `#/crm-contact-details`;
  - `#/planning-task-list`, `#/planning-task-details`, `#/planning-scheduler`;
  - `#/analytics-dashboard`, `#/analytics-sales-report`, `#/analytics-geography`;
  - `#/sign-in-form`, `#/sign-up-form`, `#/reset-password-form`, `#/user-profile`;
  - `#/cookies`.
- **Recorrido:**
  - `ng serve --configuration development` (es) y Chromium de Playwright con `--remote-debugging-port`;
  - sesión simulada con `localStorage.currentUser` y la API mockeada con `page.route`;
  - por ruta y tema: captura, `axe-core` (WCAG 2.0/2.1 A y AA) e `impeccable detect --cdp <puerto> --target <ruta> --json`;
  - además, `impeccable detect --json src/app` sobre el código;
  - sondas a mano: recorrido con Tab (foco visible y nombre accesible), viewport de 390 px y `prefers-reduced-motion: reduce`.
- **Contrastes:** se calcularon con la fórmula de WCAG sobre los colores computados. El criterio es 4,5:1 para texto y 3:1 para componentes no textuales y foco.
- **Capturas y scripts:** temporales, fuera del repo (scratchpad de la sesión `paso17/`).
  - `before/{light,dark}` y `after/{light,dark}`: PNG y JSON por ruta;
  - `before-banner/`: cartel de cookies;
  - `before/mobile/`: 390 px;
  - `focus/`: foco con teclado.
- **Sustitución en el flujo de `audit`/`polish`:** los pasos de Impeccable que piden confirmar con el usuario (prioridades y alcance del polish) se resolvieron con las decisiones del SPEC 03, porque el pase lo hizo un agente sin acceso al usuario:
  - P0/P1 primero (contraste en ambos temas, foco y teclado), después P2 y pocos P3;
  - en estas rutas solo cambian `.scss` y atributos `class`/`aria-*` de los `.html`;
  - todo lo estructural se descarta con motivo.

  No se ejecutaron `init`, `document` ni `live`, no se creó `DESIGN.md` y no se activaron hooks.

### Puntaje

Escala de `reference/audit.md`: cada dimensión vale de 0 a 4, y el total sobre 20 define la banda (18–20 Excelente, 14–17 Bueno, 10–13 Aceptable).

| Dimensión | Antes | Después | Qué cambió |
| --- | :---: | :---: | --- |
| Accesibilidad | 2 | 3 | Sin violaciones de contraste de axe ni del detector en ningún tema. Hay foco visible en checkbox, grupos de botones, pestañas y desplazables, y los botones de ícono tienen nombre. Quedan los inputs sin etiqueta (N° 16). |
| Rendimiento | 3 | 4 | El fondo de auth anima `transform` en lugar de `background-position`, y el ancho del panel usa el token de curva. |
| Theming | 2 | 3 | Hay tokens de estado, éxito y peligro por tema; los neutros de Fluent (label, icon, disabled) pasan a la paleta slate y el primario es apto para texto en claro. Quedan colores fijos de la plantilla (cabecera de la política, gráficos demo). |
| Responsive | 3 | 3 | Sin cambios: las grillas a 390 px requieren configuración (N° 26). |
| Antipatrones | 3 | 3 | Se corrigieron la tarjeta anidada, la medida de lectura y los textos de 10 px. Quedan el contenido demo de la plantilla (N° 32) y el rebote del SPEC 02 (N° 19). |
| **Total** | **13/20, Aceptable** | **16/20, Bueno** | |

### Hallazgos

Severidad según Impeccable: P0 bloquea, P1 incumple WCAG AA o es grave, P2 es importante y P3 es menor. Los valores son de la pasada "antes".

| N° | Ruta(s) | Hallazgo | Categoría | Sev. | Estado | Motivo / acción |
| --- | --- | --- | --- | :---: | --- | --- |
| 1 | Auth (4), sign-in/sign-up/reset-password-form, usuarios, roles, crm-contact-list/details, planning-task-list/details, scheduler, analytics (3), cartel de cookies | Botón primario: texto blanco sobre `#059669` da 3,76:1 en claro | Accesibilidad (contraste) | P1 | Corregido | En claro, el botón contained default usa `#047857` (5,48:1), con hover `#065f46` y active `#064e3b` (`_accesibilidad.scss`). En oscuro no cambia. |
| 2 | Auth, sign-in/sign-up/reset-password-form, cookies, cartel, crm-contact-details, planning-task-details | Enlaces y textos esmeralda `#059669` en claro, de 3,43 a 3,76:1 (enlaces, `.policy-back`, valores de acento, botones outlined/text) | Accesibilidad (contraste) | P1 | Corregido | `--accent-color` toma el token `accent-text` de cada tema (`#047857` en claro, `#34d399` en oscuro). Los enlaces de la tipografía de Fluent y los botones outlined/text default usan `#047857` en claro. |
| 3 | `#/auth/login`, `#/auth/reset-password`, `#/auth/create-account` | Tarjeta de vidrio gris (`#cfd1d4`) en claro, con enlaces a 2,5:1 | Accesibilidad (contraste) | P1 | Corregido | La mezcla del vidrio pasa a ser un token por tema (`--cc-glass-mix`): 94 % en claro y 80 % en oscuro. |
| 4 | crm-contact-list/details, planning-task-list/details, user-profile, kanban | Colores de estado y prioridad de 2,2 a 4,1:1 en claro y de 3,35 a 4,35:1 en oscuro | Accesibilidad (contraste) / Theming | P1 | Corregido | Nuevo mapa `$cc-status` por tema → `--cc-status-*`, usado en `styles.scss` y en `task-kanban-card`. |
| 5 | Todas (oscuro), sobre todo crm-contact-list, planning-task-details y user-profile | Etiquetas, placeholders y textos secundarios `#5c7daa` sobre `#0f172a`: 4,22:1 | Accesibilidad (contraste) | P1 | Corregido | `$base-label-color` y `$texteditor-placeholder-color` de Fluent pasan a slate (`#94a3b8` en oscuro, `#475569` en claro). |
| 6 | `#/analytics-dashboard` | Variación de los tickers: verde 2,88:1 y rojo 4,0:1 en claro, rojo 3,44:1 en oscuro | Accesibilidad (contraste) | P1 | Corregido | `ticker-card` usa `--cc-success-text` / `--cc-danger-text` por tema. |
| 7 | analytics-dashboard, analytics-sales-report, analytics-geography (oscuro) | Ejes, selector de rango y porcentajes de los gráficos a 4,2:1 | Accesibilidad (contraste) | P1 | Corregido | `fill` slate en oscuro, con `!important` porque DevExtreme escribe el `fill` en un `style` en línea. |
| 8 | `#/planning-scheduler` | Horario de las citas a 10 px con opacidad 0,7: de 4,1 a 4,3:1 | Accesibilidad (contraste/tamaño) | P1 | Corregido | 11 px y opacidad 1 en `planning-scheduler.component.scss`. |
| 9 | Login, grillas, calendarios | El checkbox no muestra foco visible con teclado | Accesibilidad (teclado) | P1 | Corregido | `.dx-checkbox:focus-visible` se suma al anillo de foco de `_motion.scss`. |
| 10 | Exportar, "Acciones", menús de tarjetas, idioma, vistas del scheduler | Grupos de botones y dropdowns sin foco visible | Accesibilidad (teclado) | P1 | Corregido | `.dx-buttongroup:focus-visible` se suma al mismo anillo. |
| 11 | Grillas, paneles y listas | Contenedores desplazables enfocables sin indicador de foco | Accesibilidad (teclado) | P2 | Corregido | Contorno interior de 2 px para `.dx-scrollable-container:focus-visible`, con `cc-focus-in` y tokens. |
| 12 | crm-contact-details, planning-task-details, user-profile | El foco de las pestañas casi no se ve | Accesibilidad (teclado) | P2 | Corregido | Contorno interior en `.dx-tabs:focus-visible .dx-tab.dx-state-focused`. |
| 13 | Cabecera, crm-contact-details, planning-task-details, paneles, kanban, tarjetas de notas/mensajes, tooltip del scheduler | Botones de solo ícono con el nombre del ícono en inglés ("bell", "arrowleft", "close", "pin", "overflow"...) | Accesibilidad (nombre) | P2 | Corregido | `aria-label` en español con `i18n-aria-label` (Notificaciones, Volver, Fijar panel, Cerrar panel, Editar tarea, Más acciones, Mostrar u ocultar el panel), `[attr.aria-pressed]`/`[attr.aria-expanded]` y `aria-hidden` en los íconos decorativos del tooltip. Traducidos en en/pt. |
| 14 | `#/planning-scheduler` | axe `aria-toggle-field-name`: los checkboxes de "Mis calendarios" no tienen nombre | Accesibilidad (nombre) | P1 | Corregido | `[attr.aria-label]="item.text"` en el `dx-check-box` de `calendar-list`. |
| 15 | Menú, selector de tema, "info" de la contraseña, dropdowns de tarjetas | Botones configurados por `[options]` o en templates de TS, sin nombre en español | Accesibilidad (nombre) | P2 | Descartado | Requiere cambiar opciones o código TS, que no se pueden tocar en estas rutas (fuera de alcance del SPEC 03). |
| 16 | `#/auth/reset-password`, `#/reset-password-form`, `#/user-profile` ("Estado", "Supervisor") | axe `label`: inputs sin etiqueta accesible | Accesibilidad (nombre) | P1 | Descartado | Requiere `editorOptions.inputAttr` con texto en TS: cambia componentes (fuera de alcance del SPEC 03). Queda como recomendación para un spec de accesibilidad. |
| 17 | Grillas, calendario, formularios | Textos internos de DevExtreme sin traducir en es ("Show filter options for column…", "Previous month", "Display additional data") | Integridad / i18n | P2 | Descartado | Requiere completar `loadMessages` en `main.ts` (TS), fuera de alcance del SPEC 03. |
| 18 | Todas | `prefers-reduced-motion` corta toda duración a 0,01 ms | Movimiento | P3 | Descartado | Es una decisión del SPEC 02, que tiene criterios con duración 0. Se verificó que con `reduce` los estados finales quedan visibles (tarjetas y `.cc-stagger`). |
| 19 | Auth (tarjeta), cartel de cookies, token `--ease-spring` (detectado en `body`) | Detector `bounce-easing`: `cubic-bezier(0.34, 1.56, 0.64, 1)` / `cc-spring-in` | Movimiento | P3 | Descartado | Es la decisión M3 del SPEC 02 (entrada con resorte en la tarjeta de auth y en el cartel), con su propio criterio de aceptación. No es un error de detección, pero cambiarla contradice el SPEC 02. |
| 20 | Auth (4) | El fondo animaba `background-position` a pantalla completa en bucle (repinta, y además está detrás de un `backdrop-filter`) | Rendimiento | P2 | Corregido | `@keyframes cc-gradient` anima `transform: translate3d(-19%, 0, 0)` sobre una capa con `inset: -60%`. Mantiene la escala y el recorrido (del 8–54 % al 46–92 % del degradado) con `var(--ease-in-out)`. |
| 21 | Paneles `user-panel-edit` y `contact-panel` | Animan `right` en lugar de `transform` | Rendimiento | P3 | Descartado | Pasarlo a `transform` arriesga el Morph M4(d) del SPEC 02, que mide la posición del panel. El costo es menor, porque solo ocurre al abrir. |
| 22 | Paneles laterales de planning y crm | `left-side-panel` animaba `width` sin el token de curva | Movimiento | P3 | Corregido | `transition: width var(--transition) var(--ease-out)`. |
| 23 | Todas | Neutros de Fluent azulados (label `#37549a`/`#5c7daa`, icon `#2f4884`, disabled `#93a7d8`) fuera de la paleta slate | Theming | P2 | Corregido | `$base-label-color`, `$base-icon-color` y `$base-foreground-disabled` se toman de `palette.cc()` en `dx-theme-*.scss` y en `variables-mixin.scss`. |
| 24 | Todas (footer) | Los enlaces del footer tenían colores distintos (la regla de Fluent ganaba por especificidad) | Theming | P3 | Corregido | Selector `.footer-links a` en `_layout.scss`. |
| 25 | `#/planning-scheduler` | Días de la semana del calendario a 10 px | Tipografía | P3 | Corregido | `.dx-calendar .dx-calendar-body thead th { font-size: 11px }` en `_layout.scss`. |
| 26 | `#/admin-users-list`, `#/admin-role-list` (390 px) | Grillas aplastadas en móvil | Responsive | P2 | Descartado | Requiere `columnHidingEnabled` o columnas adaptativas: configuración del componente (fuera de alcance del SPEC 03). |
| 27 | `#/cookies` (móvil) | La tabla de cookies se desplaza en horizontal sin pista visual | Responsive | P3 | Descartado | Requiere cambiar el marcado (sombra o indicador de desplazamiento) o la tabla (fuera de alcance del SPEC 03). |
| 28 | Todas | Objetivos de 24 px (tema compact) y filtros de columna de 20 px | Responsive | P3 | Descartado | El tamaño compact es una decisión del SPEC 02, para una app de escritorio, y cumple WCAG 2.5.8 (24 px). Los filtros de 20 px son internos de DevExtreme. |
| 29 | planning-task-details, crm-contact-details | Detector `nested-cards`: cada actividad era una tarjeta con sombra y barra lateral dentro de otra tarjeta | Antipatrón | P3 | Corregido | `.activity` sin sombra ni `border-left`: fondo `--background-gray-color` y radio de 8 px. |
| 30 | `#/cookies` | Detector `line-length`: ~107 caracteres por línea | Tipografía | P3 | Corregido | `section > p { max-width: 62ch; text-wrap: pretty; }`. Con 68ch quedaban ~86 caracteres y palabras sueltas (`straggler`); 62ch da ~78. |
| 31 | `#/cookies` | Flecha Unicode "←" como ícono en "Volver a CuentaClara" | Antipatrón | P3 | Descartado | Requiere cambiar el texto o el marcado (fuera de alcance del SPEC 03). |
| 32 | CRM, Planning y Analytics (11 rutas) | Contenido demo de la plantilla, en inglés y ajeno a la conciliación | Antipatrón / Integridad | P2 | Descartado | Requiere cambiar la estructura (fuera de alcance del SPEC 03). |
| 33 | crm-contact-details, user-profile | Errores de consola 431 y `ERR_CONNECTION_RESET` | Integridad | P3 | Descartado | Falso positivo para la UI: son imágenes de la API demo externa de DevExpress que rechaza los encabezados. No hay nada de estilo para corregir. |
| 34 | Toda lista de DevExtreme: lookup y select box (también en Liquidaciones), menús desplegables, "Mis calendarios" del scheduler | El nombre accesible de cada opción empieza con "_ " ("_ Arancel / comisión"). El `.dx-list-item-content::before` de DevExtreme (`widgets/base/list`) tiene `content: "_"` transparente para fijar la línea base, y Chrome suma el contenido generado al nombre. Lo encontró el agente de e2e. | Accesibilidad (nombre) | P2 | Corregido | `content: "_" / ""` en `_accesibilidad.scss`, para ambos temas: el texto alternativo vacío saca el "_" del árbol de accesibilidad y conserva la caja. Se probó en Chrome: el nombre pasa de "_ Arancel / comisión" a "Arancel / comisión" y el alto de la opción no cambia (20 px). |

**Resumen:**

| Severidad | Hallazgos | Corregidos | Descartados |
| --- | :---: | :---: | :---: |
| P0 | 0 | 0 | 0 |
| P1 | 12 | 11 | 1 |
| P2 | 10 | 6 | 4 |
| P3 | 12 | 5 | 7 |
| **Total** | **34** | **22** | **12** |

**Pasada "después" (mismas 19 rutas y ambos temas):**
- axe no encuentra violaciones de contraste. Solo quedan las `label` del N° 16, que están descartadas.
- El detector ya no da `low-contrast`, `undersized-ui-text`, `nested-cards` ni `line-length`. Solo queda `bounce-easing` (N° 19).
- El N° 34 apareció después de esa pasada y se verificó aparte, con el árbol de accesibilidad de Chrome.

### Archivos del pase

- **Estilos globales** (`src/app/theme/styles/`):
  - `_accesibilidad.scss` (nuevo): reglas por tema y nombre accesible de las listas;
  - `_palette.scss`: tokens `accent-text`, `label`, `icon`, `disabled`, `success-text`, `danger-text`, `glass`, mapa `$cc-status`, `$cc-primary-strong` y `$cc-primary-deep`;
  - `dx-theme-light.scss`, `dx-theme-dark.scss` y `variables-mixin.scss`;
  - `_motion.scss`: foco y `cc-gradient`;
  - `_layout.scss`: footer, vidrio y calendario;
  - `src/styles.scss`: estados con `var(--cc-status-*)`.
- **`.scss` de componentes:**
  - `task-kanban-card`, `ticker-card`, `card-activities`, `cookie-consent` y `left-side-panel`;
  - `layouts/single-card`;
  - `pages/cookie-policy` y `pages/planning-scheduler`.
- **Atributos `aria-*` en `.html`:**
  - `app-header`, `card-messages`, `card-notes`, `contact-panel`, `user-panel-edit`, `task-kanban-card` y `scheduler-tooltip`;
  - `calendar-list`, `left-side-panel` y `right-side-panel`;
  - `pages/crm-contact-details` y `pages/planning-task-details`.
- **Traducciones:** `src/locale/messages{,.en,.pt}.json`, con 6 claves nuevas.

### Rutas de Liquidaciones

`#/liquidaciones/importar`, `#/liquidaciones/historial` y `#/liquidaciones/plan-cuentas`, en claro y oscuro, después del pulido del paso 16.

#### Critique del paso 16

Impeccable 4.13.2, `critique` delegado. Es de menor confianza, porque corrió en un solo contexto (`DEGRADED: single-context`).

**Puntaje (heurísticas de Nielsen, 0–4):** H1 3, H2 3, H3 3, H4 2, H5 3, H6 3, H7 2, H8 3, H9 3 y H10 3, o sea **28/40 (Good)**.

**Aplicados:**

| N° | Cambio |
| --- | --- |
| F1 | Títulos pisados por la especificidad (22/18 px) |
| F2 | Contraste en oscuro: `--cc-liq-muted`, de 4,22 a 8,32:1 (ver L6) |
| F3 | Zona de arrastre propia: el input cubre la zona y el botón queda por encima |
| F4 | A1 |
| F5 | Tilde en "Diferencia 0,00" y en "0 sin clasificar" |
| F6 | Grilla de la cabecera `auto-fit minmax(140px)` |
| F7 | `minWidth` 96 en el código de cuenta |
| F8 | Anillo de foco en la tarjeta de procesadora, con `:has(:focus-visible)` |
| F10 | A7 |
| F11 | A2 |
| F12 | A6 con `repaintChangesOnly` |
| F13 | Cabecera del panel `minmax(120px)` |
| — | `side-tab` del detector: se quitó la franja de 3 px de `.cc-row-sin-clasificar` |
| — | Halo de selección: pasa a borde inset |
| — | Switch "Solo sin clasificar": nombre accesible por `aria-labelledby` |

**Descartados:**
- F14, "Volver" descarta sin avisar: el spec (P2) fija ese comportamiento;
- F15, código vacío sin pista en el plan de cuentas: requiere un `cellTemplate`, que es estructura;
- totales con forma de hero metric: los pide el brief (A5 y el cuadre).

**F9:** no hay registro. El agente del critique lo armó en su razonamiento interno, y esa parte se perdió cuando la sesión se compactó por los reinicios de la PC. No se sabe si fue un salto de numeración o uno de los dos ítems sin número (el halo de selección, aplicado, o los totales con forma de hero metric, descartado). No se completa para no inventarlo.

**Detector:** 7 avisos `bounce-easing` de tipo `advisory`, por `--ease-spring` (token M3 del SPEC 02). Se mantienen como decisión; uno es un falso positivo por el nombre `--dur-spring`.

#### Audit (I4)

**Metodología:** la misma que en las rutas existentes, con el mock de la API del paso 16 (`page.route`). Se recorrieron 13 estados por tema:
- asistente:
  - paso 1, procesadora;
  - paso 2: archivo, leído, error 400 y duplicada 409;
  - paso 3: revisión que cuadra y descuadre;
  - paso 4, guardada;
- historial: lista, panel abierto con `puedeBorrar` en true y panel en solo lectura;
- plan de cuentas: `puedeEditar` en true y en false.

Además:
- sonda de teclado: orden de Tab, nombre e indicador de foco;
- medición de contraste del texto sobre su fondo real;
- foco de la grilla y del switch;
- `prefers-reduced-motion: reduce`.

**Puntaje (misma escala que el resto de la app):**

| Dimensión | Antes | Después | Qué cambió |
| --- | :---: | :---: | --- |
| Accesibilidad | 3 | 4 | "Borrar" llega a AA en oscuro y el switch muestra el foco. El foco de las grillas pasa de 2,86 a 5,48:1 en claro. axe da 0 violaciones en los 26 estados, y el texto secundario mínimo es 6,38:1. |
| Rendimiento | 4 | 4 | Animaciones con `transform`/`opacity` y `repaintChangesOnly`. Solo la línea de progreso transiciona `background-size` (L13). |
| Theming | 3 | 4 | El rojo de descuadre usa el token apto para texto, y `--cc-liq-muted` vuelve a ser el label de la paleta. |
| Responsive | 3 | 3 | A 390 px funcionan el asistente, los totales a 2 columnas y el panel a pantalla completa. La grilla de conceptos se desplaza en horizontal (L15). |
| Antipatrones | 3 | 3 | Quedan las tarjetas de totales y el resorte M3, que son decisiones del brief y del SPEC 02. |
| **Total** | **16/20, Bueno** | **18/20, Excelente** | |

**Hallazgos:**

| N° | Ruta(s) | Hallazgo | Categoría | Sev. | Estado | Motivo / acción |
| --- | --- | --- | --- | :---: | --- | --- |
| L1 | Historial, panel (oscuro) | Botón "Borrar" (`type="danger"`, modo texto): `#dc2626` sobre `#0f172a`, 3,69:1 (axe y detector) | Accesibilidad (contraste) | P1 | Corregido | `_accesibilidad.scss`, en oscuro: el texto y el ícono de los botones de peligro en modo texto o contorno usan `danger-text` (`#f87171`). Hover y foco conservan el rosa de Fluent. |
| L2 | Importar, paso 3 (ambos temas) | El switch "Solo sin clasificar" no muestra foco visible con teclado | Accesibilidad (teclado) | P1 | Corregido | `.dx-switch:focus-visible` se suma al anillo de foco de `_motion.scss`. Verificado con captura en ambos temas. |
| L3 | Las 3 rutas y toda grilla de la app (usuarios, roles, contactos, tareas) en claro | El foco de las grillas (cabecera, celda enfocada, filtros) es `#37ab87`: 2,86:1 sobre blanco. WCAG 1.4.11 pide 3:1. | Accesibilidad (teclado/contraste) | P2 | Corregido | `$datagrid-focused-border-color` = `#047857` (5,48:1) en `dx-theme-light.scss`. En oscuro (`#2dad83`, 6,4:1) no cambia. |
| L4 | Importar (paso 3) y panel: lookup de categoría | El nombre accesible de las opciones empieza con "_ " | Accesibilidad (nombre) | P2 | Corregido | Es el N° 34 de las rutas existentes (`content: "_" / ""`). |
| L5 | Importar, descuadre | El valor de "Diferencia" en `#dc2626` da 4,4:1 en claro y 3,59:1 en oscuro sobre el tinte. Pasa como texto grande (20 px, 700), pero justo. | Accesibilidad (contraste) | P3 | Corregido | `color: var(--cc-danger-text, var(--error-color))`. |
| L6 | Las 3 rutas | `--cc-liq-muted` quedó redundante. Medición en 5 estados × 2 temas: con `--subtitle-text-color` (label slate) el mínimo es 6,38:1 en oscuro (chip "PDF", 11 px) y 6,91:1 en claro, mientras que la mezcla lo subía a 8,1–9,4:1 y achicaba la distancia con el texto principal. | Theming | P3 | Corregido | `--cc-liq-muted: var(--subtitle-text-color)`. Se mantiene el token para no tocar sus 13 usos. |
| L7 | Importar, paso 4 | Detector `straggler`: "conceptos." solo en la última línea | Tipografía | P3 | Corregido | `text-wrap: pretty` en `.cc-exito-texto`. |
| L8 | Importar, paso 2 | Detector `nested-cards` en la zona de arrastre | Antipatrón | P3 | Descartado | Falso positivo: es un área de soltar con borde punteado, no una tarjeta. |
| L9 | Importar (paso 3) y panel | Detector `nested-cards` en los totales | Antipatrón | P3 | Descartado | Decisión del brief (A5 y el cuadre, igual que en el critique): el borde de "Diferencia" muestra el estado (cuadra o no). |
| L10 | Historial con el panel abierto | Detector `text-occlusion`: el panel tapa celdas de la grilla | Antipatrón | P3 | Descartado | Falso positivo: el panel es un cajón superpuesto a propósito (Morph M4). La grilla vuelve a verse al cerrarlo. |
| L11 | Importar y panel (`body`) | Detector `bounce-easing` (`var(--dur-spring)`) | Movimiento | P3 | Descartado | Decisión M3 del SPEC 02 (N° 19). En `body` es falso positivo por el nombre `--dur-spring`. |
| L12 | Importar, errores 400/409 | Errores de consola "Failed to load resource" | Integridad | P3 | Descartado | Falso positivo: son las respuestas de error del mock, y la UI las muestra con `role="alert"`. |
| L13 | Importar (indicador de pasos) | La línea de progreso transiciona `background-size` (no lo hace el compositor) | Rendimiento | P3 | Descartado | Costo despreciable: una línea de 2 px, una vez por paso. Pasarla a `transform` requiere otro elemento (marcado). |
| L14 | Historial y panel | Textos internos de DevExtreme en inglés ("Show filter options for column 'Procesadora'") | Integridad / i18n | P3 | Descartado | Igual que el N° 17: requiere `loadMessages` en `main.ts` (TS). |
| L15 | Importar (paso 3) y panel, a 390 px | La grilla de conceptos se desplaza en horizontal | Responsive | P3 | Descartado | Es el comportamiento de `dx-data-grid`. Ocultar columnas requiere `columnHidingEnabled` (configuración en TS), como el N° 26. |

| Severidad | Hallazgos | Corregidos | Descartados |
| --- | :---: | :---: | :---: |
| P0 | 0 | 0 | 0 |
| P1 | 2 | 2 | 0 |
| P2 | 2 | 2 | 0 |
| P3 | 11 | 3 | 8 |
| **Total** | **15** | **7** | **8** |

**Verificado sin hallazgos:**
- teclado:
  - orden de Tab en los 4 pasos (tarjetas de procesadora con `aria-pressed`, ejemplos con nombre, "Elegir archivo", "Anterior" y "Siguiente"), en el historial y en el plan de cuentas;
  - el anillo de la tarjeta de procesadora se ve;
- avisos: `role="alert"` en el 400, la duplicada y el descuadre, y `role="status"` en la lectura;
- `reduce`: el panel del paso entra con duración 0 y los totales muestran el valor final sin contar.

**Pasada "después":**
- axe: 0 violaciones en los 26 estados;
- contraste: no queda texto por debajo de 4,5:1;
- detector: solo L8–L11.

**Archivos:** `theme/styles/_liquidaciones.scss` (L5, L6 y L7). Las correcciones globales de esta pasada (`_accesibilidad.scss`: L1; `_motion.scss`: L2; `dx-theme-light.scss`: L3) también rigen en las rutas existentes.

#### Ajustes después de la prueba con la app real

La prueba de punta a punta (API y SQL Server reales, sin mocks) no encontró errores funcionales. Sí encontró tres detalles visuales, que se corrigieron:

| N° | Ruta(s) | Hallazgo | Sev. | Estado | Acción |
| --- | --- | --- | :---: | --- | --- |
| R1 | Las 3 rutas | Importes de 4 dígitos sin separador de miles ("-4000,00" junto a "100.000,00"): en `es`, Intl agrupa recién desde 5 dígitos (`minimumGroupingDigits` 2) | P2 | Corregido | `FORMATO_IMPORTE` y `formatImporte` usan `Intl.NumberFormat` con `useGrouping: 'always'` en el idioma del build (`core/liquidaciones/liquidaciones.formato.ts`), como el Excel. |
| R2 | Historial | "Subido por" (H3) quedaba oculta por `hidingPriority` a 1440 px con el menú abierto | P2 | Corregido | Se reordenaron las prioridades: se ocultan primero "Comercio" y "Fecha de carga". |
| R3 | Toda la app (títulos en Plus Jakarta Sans) | Con `letter-spacing` negativo, el espacio entre palabras medía ~3 px ("Revisá los conceptos" se leía casi pegado) | P3 | Corregido | `word-spacing: 0.08em` en la regla global de títulos (`styles.scss`) y en el mixin `header` (`variables.scss`). |

## SPEC 04 — Logo y kit de marca

### Critique de la página de conceptos (Q1, primer pase)

Impeccable 4.13.2, `critique` sobre `docs/marca/conceptos.html` (D1), antes de mostrarle los conceptos al usuario. Corrió en dos subagentes aislados:
- A: revisión de diseño, sin ver el detector;
- B: el detector (`impeccable detect`), sobre el archivo y en el navegador a 1440 y 390 px.

El snapshot está en `.impeccable/critique/` (ignorado por git).

**Puntaje (A, heurísticas de Nielsen, 0–4):** H2 2, H4 2, H5 2, H6 2, H8 2 y H10 2, o sea **12/24 (50 %, Acceptable)**. H1, H3, H7 y H9 son n/a: es una página estática, sin estados ni errores.

**Hallazgos de la revisión de diseño (A):**

| N° | Dónde | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | --- | :---: | --- | --- |
| F1 | B | Las columnas no sumaban lo mismo (112 contra 122): la idea es "todo cuadra" y la geometría no cuadraba | P1 | Corregido | Arriba 51 / 24 / 37,5 y abajo 24 / 51 / 37,5: 112,5 = 112,5. |
| F2 | B en el header | Junto al ☰ se leía como un segundo menú | P1 | Corregido | Columnas verticales en lugar de barras horizontales apiladas. |
| F3 | B a 16 px | Ilegible | P1 | Corregido | Columnas de 22, separación 9 y radio 6. |
| F4 | B en el logo horizontal | Demasiado denso al lado del nombre | P2 | Corregido | 1,32 mayúsculas (`proporciones` del símbolo). |
| F5 | B en un color | El corte entre extracto y registros dependía solo del color | P2 | Corregido | La separación de 9 marca el corte sin color. |
| F6 | B | Se aparta del spec, que habla de "dos barras" | P2 | Descartado | El spec describe la idea (extracto y registros que cuadran), no la geometría. Si se elige B, se anota en `docs/marca/logo.md`. |
| F7 | C | Era el ícono "copiar" que la app ya usa (`icon="copy"` en user-profile y crm-contact-details) | P1 | Corregido | Hojas verticales de 46 × 60 con la franja compartida debajo de los contornos. Riesgo residual: el desfase vertical, necesario para que se lean dos hojas, todavía recuerda a "copiar". Se le informa al usuario al elegir. |
| F8 | C | El relleno de la intersección parecía una hoja vegetal | P2 | Corregido | La franja es un rectángulo redondeado (la intersección real de las dos hojas). |
| F9 | C | Trazo fino | P2 | Corregido | Trazo 12. |
| F10 | C | Los "documentos" eran cuadrados | P3 | Corregido | Proporción de hoja (46 × 60). |
| F11 | A | Check genérico, igual al glifo de éxito de la app | P2 | Corregido | Tilde de punteo más corto y cortes rectos de la C, paralelos al tilde (±46°). |
| F12 | A | La punta del check tocaba la C | P2 | Corregido | `M38 54.5L45.5 62L63.5 43`, trazo 12. |
| F13 | A en el logo horizontal | Se leía "C CuentaClara" | P3 | Corregido | Separación 0,40 del símbolo y tamaño óptico 1,52. |
| F14 | A, texto | "Apunta a la salida" no coincidía con el dibujo | P3 | Corregido | Texto reescrito. |
| F15 | Íconos | El símbolo ocupaba poco del cuadrado a 16–48 px | P2 | Corregido | 80 % del cuadrado hasta 48 px (66 % en el ícono de app), `rx` 20. |
| F16 | Página | No había comparación lado a lado | P1 | Corregido | Matriz "Los tres, lado a lado" arriba de todo: pestaña real a 16 px (clara y oscura), píxeles de 16 y 32 px ampliados ×4, header de escritorio y de celular, inicio de sesión, un solo color y animación. |
| F17 | Logos | Cada símbolo necesita su tamaño óptico | P2 | Corregido | A 1,52, B 1,32 y C 1,45 mayúsculas. |
| F18 | Página | No decía cómo elegir ni que hay rondas de ajuste | P2 | Corregido | Bloque "Cómo elegir". |
| F19 | Página | No mostraba la animación de entrada (M1) | P2 | Corregido | Vista previa por concepto con "Repetir animación"; respeta `prefers-reduced-motion`. |
| F20 | Página | Numerar los conceptos 1–3 | P3 | Descartado | El spec los nombra A, B y C; la letra va en un distintivo en la matriz y en cada sección. |
| F21 | Página | Jerga: Lockup, OG, Mono, SPEC | P3 | Corregido | "Logo horizontal (símbolo + nombre)", "Un solo color", "imágenes para compartir"; la referencia al SPEC quedó en el pie. |
| F22 | Página | Faltaban el un color invertido, la superficie esmeralda y los 48 px | P3 | Corregido | Blanco sobre azul marino y sobre esmeralda, 48 px y pestaña oscura. En lugar de una pestaña a DPR 2, se muestran los píxeles ampliados ×4. |
| F23 | Página | Usaba las fuentes del sistema del visor | P3 | Corregido | Inter y Plus Jakarta Sans incrustadas en base64: la página no hace requests. |
| F24 | Rótulos h3 | Contraste al límite | P3 | Corregido | `#475569` (ver D1). |
| F25 | Comparación | Sin rótulos | P3 | Corregido | Rótulo con explicación por fila y `figcaption` en los píxeles. |
| F26 | Logo vertical | Símbolo chico sobre el nombre | P3 | Corregido | 2,8 mayúsculas (`PROPORCIONES.vertical` en `logo.mjs`). |
| F27 | Figuras | `aria-label` genérico | P3 | Corregido | Cada SVG nombra el concepto y el contexto. |

**Detector (B):**

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| D1 | Rótulos h3 `#64748b` sobre `#f1f5f9` a 4,34:1 (×12) | P2 | Corregido | `#475569`. |
| D2 | `figcaption` de `.referencia` a 4,4:1 por `opacity: .85` | P3 | Corregido | Sin opacidad. |
| D3 | `p.bajada` de ~125 caracteres por línea | P3 | Corregido | `max-width: 720px`. |
| D4 | Palabra suelta "conciliado." en el texto de C | P3 | Corregido | `text-wrap: pretty`. |
| D5 | 1,6–1,7:1 en el degradado `.auth` | — | Descartado | Falso positivo: el análisis estático promedia el radial esmeralda, pero el texto está sobre la zona azul marino (verificado en la captura). |
| D6 | `em-dash-overuse` | — | Descartado | Es el título real del producto en la pestaña ("CuentaClara — Conciliación bancaria…"). |
| D7 | `body-text-viewport-edge` a 390 px | — | Descartado | La página es un lienzo fijo de 1440 px para la captura, no una página responsive. |
| D8 | `cramped-padding` en la maqueta del header (segunda pasada) | — | Descartado | La maqueta tiene alto fijo de 60 px y los hijos centrados con flex, como el header real. |
| D9 | `overused-font`: Plus Jakarta Sans e Inter (segunda pasada) | — | Descartado | Son las fuentes del sistema (SPEC 02); el brief manda. |

### Critique de la integración (Q1, segundo pase)

Fecha: 2026-12-09. Alcance: el logo integrado en el header, las pantallas de autenticación, `#/cookies` y la pantalla de carga, en tema claro y oscuro, a 1440 y 375 px. Método: dos evaluaciones aisladas (A, revisión de diseño; B, detector sobre archivos, URL, CDP e inyección) y síntesis.

**Puntaje: 18/24 (Bueno).** H5, H6, H9 y H10 no aplican a un logo. El detector no marcó nada dentro de `cc-logo`, `.auth-brand`, `.policy-logo` ni `.header-title`, en ningún tema ni ancho.

**Revisión de diseño (A):**

| N° | Dónde | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | --- | :---: | --- | --- |
| F1 | Header | Al agrandar la ventana entre 576 y 600 px, el buscador tapaba parte del nombre: `dx-toolbar` medía el ítem con la variante anterior (solo el símbolo) | P2 | Corregido | Al cambiar de variante, `detectChanges()` y `repaint()` del toolbar (`app-header.component.ts`). e2e de 375 → 580, 590, 600 y 640 px sin superposición. |
| F2 | Header | El tilde reacciona al hover pero el logo no es un link | P2 | Descartado | El spec deja afuera convertir el logo del header en un link, y el hover en el header lo eligió el usuario. Queda como pregunta abierta. |
| F3 | Todas | Con colores forzados (alto contraste) desaparecían el nombre y el tilde: Chrome no fuerza el `color` de los paths del SVG | P2 | Corregido | `@media (forced-colors: active)` con `CanvasText` en `_brand.scss` y en el `<style>` de la pantalla de carga. e2e con `forcedColors: 'active'`. |
| F4 | Pantalla de carga → login | La view transition de la primera navegación incluía la pantalla de carga en la captura "vieja" de la raíz y la fundía sobre el login: dos símbolos a la vez | P2 | Corregido | `view-transition-name: cc-splash`: la pantalla de carga tiene su propio grupo (verificado con `getAnimations()`: `::view-transition-old(cc-splash)` / `new(cc-splash)`). El salto de color claro → oscuro se mantiene: es la decisión del usuario registrada en el spec. |
| F5 | `#/cookies` | El logo es un link pero no reaccionaba al hover | P3 | Corregido | `movimiento="hover"`. |
| F6 | Header | El hover (`scale(1.15)` del tilde) lo apretujaba contra la C y casi no se percibía | P3 | Corregido | El tilde se vuelve a trazar con `stroke-dashoffset` (`--dur-base`, `--ease-out`), el mismo gesto que la entrada. Sin `transform`. |
| F7 | Login | La entrada del logo compite con el resorte de la tarjeta | P3 | Descartado | La animación de la tarjeta es del SPEC 02. Este spec corrige solo el estilo y el movimiento del logo. |
| F8 | Login | El bloque de marca duraba 820 ms por el tagline | P3 | Corregido | Tagline con `--dur-base`: termina a los 640 ms. |
| F9 | Pantalla de carga | El fundido no llegaba a pintarse: arrancaba justo al resolver el bootstrap, con el hilo principal ocupado | P3 | Corregido | `ocultarSplash()` lo inicia dos cuadros después (`requestAnimationFrame` doble) y conserva el margen de 600 ms. |
| F10 | Header | El logo era lo más pesado del header (26 px) | P3 | Corregido | 24 px. |
| F11 | Header y `#/cookies` | El logo tenía tamaños y posiciones distintos en las dos barras | P3 | Corregido (alto) | 24 px en las dos barras. La posición (x = 24 contra 48) queda: es el layout de `.policy-header`, no el logo. |

**Detector (B):**

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| D1 | `bounce-easing` en la tarjeta del login (`cc-spring-in`) | — | Descartado | No es el logo: es la animación de la tarjeta del SPEC 02, con el token `--ease-spring` del sistema. |
| D2 | `bounce-easing` en `body` con la pantalla de carga congelada | — | Descartado | Falso positivo: atribuye a `body` la declaración global de `--ease-spring`; la pantalla de carga usa `--ease-in-out` y `--ease-out`. |
| D3 | `straggler` en la nota legal de `#/cookies` a 390 px | — | Descartado | No es el logo: texto legal del SPEC 02. |
| D4 | `bounce-easing` en el cartel de cookies | — | Descartado | No es el logo. |
| D5 | `straggler` en el texto del cartel de cookies a 390 px | — | Descartado | No es el logo. |

El `--ease-spring` de `cc-logo-revelado` no se usa con el concepto A: sus dos formas son de trazo.

## SPEC 05 — Login moderno, responsive y sin scroll

### Critique del login y las rutas `/auth/*` (paso 12)

Fecha: 2026-12-09. Alcance: `#/auth/login` a 1440×900, 768×1024 y 390×844, en tema claro y oscuro, más 1920×1080, 1280×540, 1024×768, 360×640 y 740×360. También se revisaron las rutas hermanas (crear cuenta, restablecer y cambiar contraseña) y estos estados: carga, éxito, 401, 500, validación vacía, foco por teclado, ojo, hover del botón, reduced motion, primer ingreso sin consentimiento y la transición login → app.

Método: dos evaluaciones aisladas en sub-agentes y una síntesis.
- A, revisión de diseño con capturas de Playwright y la API mockeada.
- B, el detector sobre los archivos y sobre las URLs (solo en tema claro: el detector no puede sembrar `app-theme`). El overlay no se inyectó porque no hay una pestaña de navegador visible para el usuario.

**Puntaje de A, antes de las correcciones: 26/40 (Aceptable).** Visibilidad del estado 2, mundo real 3, control 3, consistencia 2, prevención de errores 3, reconocimiento 3, flexibilidad 3, estética 3, recuperación de errores 3, ayuda 1.

**Especificidad:**
- El contenido es propio. La escena es una liquidación de Mercado Pago con las categorías del SPEC 03 que cuadra en "Diferencia $ 0,00 ✓"; a eso se suman el titular y el voseo.
- El marco (pantalla dividida, aurora con grano, spotlight y borde vivo) es el repertorio habitual de los logins SaaS. Lo eligió el usuario y no se reabre.
- Lo que sostiene la identidad es la escena: si alguna vez hay que recortar, es lo último que se va.

**Revisión de diseño (A):**

| N° | Dónde | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | --- | :---: | --- | --- |
| F1 | Restablecer contraseña | El destino de "¿Olvidaste tu contraseña?" confirma un correo que nunca se envía (`resetPassword` es un stub) | P1 | Descartado | Fuera de alcance: L6 congela la lógica y los textos de restablecer. Queda para un spec propio, donde hay que decidir si la contraseña la restablece un administrador o un correo real. |
| F2 | Login, carga | Todo el `dx-form` quedaba deshabilitado: el botón se volvía gris casi blanco y los campos se lavaban | P2 | Corregido | `[readOnly]` en lugar de `[disabled]`. El botón sigue esmeralda y el spinner toma el color del texto del botón. |
| F3 | Login, éxito | El check se trazaba en gris sobre el botón deshabilitado (~1,3:1) | P2 | Corregido | Mismo arreglo que F2: el check va en blanco en claro y en `#020617` en oscuro, sobre el esmeralda. |
| F4 | Login, carga y error | El foco caía a `body` y el botón quedaba sin nombre accesible | P2 | Corregido | Los editores de solo lectura conservan el foco, el formulario lleva `aria-busy` y el botón dice "Iniciando sesión…" / "Sesión iniciada" para los lectores de pantalla (`.cc-sr-only`). |
| F5 | Botón "Iniciar sesión" | El borde vivo no se veía nunca: el `overflow: hidden` del tema recortaba el `::before` | P2 | Corregido | `overflow: visible` en el botón y recorte en `.dx-button-content`. En claro el degradado es `#059669` → `#34d399`. |
| F6 | Crear cuenta, restablecer, cambiar contraseña | Botones de 24 px con texto de 15 px | P2 | Corregido | `min-height: 44px` para todo `.auth-panel .dx-button-default`. |
| F7 | Restablecer | La etiqueta flotante decía "Email", el nombre del campo | P2 | Corregido | `<dxo-label text="Correo electrónico">`. El texto ya existía y estaba traducido. Con etiqueta flotante no se puede ocultar la etiqueta. |
| F8 | Cambiar contraseña | `<h1>` vacío: el título salía del último segmento de la URL, que es el código | P2 | Corregido | `unauthenticated-content.ts` lee el segmento que sigue a `/auth`, y el `h1` lleva `*ngIf`. |
| F9 | Crear cuenta | Las contraseñas vienen cargadas (`value: 'password'`) | P2 | Descartado | L6: los formularios hermanos no cambian sus campos ni su lógica. Queda para el spec de crear cuenta. |
| F10 | Login | "Recordarme" puede leerse como "recordar el usuario" | P2 | Descartado | El rótulo lo eligió el usuario (bloque 2) y la política de cookies explica qué hace. Queda como pregunta abierta. |
| F11 | Login, envío vacío | Los mensajes de validación solo aparecían al enfocar cada campo | P2 | Corregido | Si la validación falla, el foco va al primer campo inválido, que muestra su mensaje. |
| F12 | Primer ingreso | El cartel de cookies tapa el botón a 390×844 y cruza la costura en escritorio | P2 | Descartado | El cartel es del SPEC 02 y pide una decisión una sola vez. Anclarlo al panel queda para un spec del cartel. |
| F13 | Login → app | Después de entrar se llega al CRM demo (`crm-contact-list`) | P2 | Descartado | Fuera de alcance (ruta por defecto de la app). Recomendado para el próximo spec: redirigir a Liquidaciones. |
| F14 | Pie | "Política de cookies" salía esmeralda y "Preferencias de cookies" gris | P3 | Corregido | Los dos en `--auth-texto-sec` (una regla global de `a` pisaba el `inherit`). |
| F15 | Login | Ritmo vertical invertido: los campos más separados que el título y la fila del botón | P3 | Corregido | A 1440×900: título → campo 32 px, entre campos 18, contraseña → fila 10 y fila → botón 26. Se achica con `clamp` en pantallas bajas. La regla del tema que suma 8 px arriba de cada ítem tenía la misma especificidad y ganaba por orden. |
| F16 | Login | Asteriscos sin leyenda en un formulario donde todo es obligatorio | P3 | Corregido | `[showRequiredMark]="false"`. |
| F17 | Login | Sin foco inicial | P3 | Corregido | El foco va a "Usuario" al cargar, solo con `(pointer: fine)` y si nada tiene el foco (en táctil no abre el teclado). |
| F18 | Login, 401 | El mensaje no dice qué hacer | P3 | Descartado | Los mensajes los fija la tabla del spec, y el e2e los verifica. Es una enmienda posible junto con F1. |
| F19 | Login, error | El bloque centrado se mueve unos 29 px al aparecer el mensaje | P3 | Descartado | El centrado vertical es la composición del spec, y el salto ocurre al llegar la respuesta, no bajo el puntero. El clic perdido se resolvió aparte (ver "Ajustes encontrados por los e2e"). |
| F20 | 1920×1080 | 750 px vacíos entre el contenido de marca y el formulario | P3 | Corregido | Desde 1600 px, `.auth-marca-contenido` mide como máximo 720 px y queda centrado en su panel. |
| F21 | 768×1024 | Franja chica y mucho aire arriba y abajo del formulario | P3 | Descartado | El formulario centrado es el mismo en los tres tramos. El aire es el costo de entrar sin scroll desde 600×540. |
| F22 | Escena | "•••" de mockup en la cabecera | P3 | Corregido | Se quitaron los puntos. |
| F23 | Escena | El concepto y el chip dicen casi lo mismo | P3 | Descartado | Los conceptos son el modelo de datos del spec (E1). |
| F24 | Panel de marca | La aurora sigue en bucle mientras se escribe | P3 | Corregido | Es la mitigación prevista en Riesgos: un ciclo de ida y vuelta (~32 s), y después queda quieta. |
| F25 | Titular | Palabras apretadas (`<p>`, sin el `word-spacing` de los h1–h4) | P3 | Corregido | Tracking −0,03 em y `word-spacing: 0.1em`. |
| F26 | Título del formulario | Declaraba 700 y se veía en 600 | P3 | Corregido | `.auth-shell .auth-title`. |
| F27 | "¿Olvidaste tu contraseña?" | Peso 600 para la acción menos frecuente | P3 | Corregido | 500. |
| F28 | Celular | Objetivos táctiles de 17–19 px de alto | P3 | Corregido | Con `(pointer: coarse)`, los links y "Recordarme" ganan 10 px arriba y abajo (≈37 px) sin mover el layout. WCAG 2.5.8 (24 px) ya se cumplía. |
| F29 | Pie | `<nav>` sin nombre | P3 | Corregido | `aria-label="Cookies"`, traducido. |
| F30 | Crear cuenta | Los links de términos y privacidad apuntan al login | P3 | Descartado | L6 (stub). |
| F31 | Login → app | Dos "Español" superpuestos en el fundido | P3 | Corregido | `view-transition-name: cc-idioma` en los dos selectores, y el panel de marca se va con `--dur-fast`. |
| F32 | 740×360 (respaldo) | La franja de marca se comía el 20 % del alto | P3 | Corregido | En el respaldo con ancho de 600 px o más, sin panel de marca y con el logo arriba del formulario, como en celular. |
| F33 | Login | Borde del checkbox azulado (Fluent) | P3 | Corregido | `var(--auth-borde-campo)`. |
| F34 | Crear cuenta y restablecer | Textos de 12 px | P3 | Corregido | 13 px y `--auth-texto-sec` en los SCSS de los dos componentes (solo estilo, como permite L6). |

**Detector (B):** no hubo hallazgos principales; solo dos reglas dieron advisories, `bounce-easing` y `straggler`.

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| D1 | `bounce-easing` en `_auth.scss` (aurora y borde vivo) y en `body` | — | Descartado | Falso positivo: lo dispara el nombre del token de duración `--dur-spring`. Los easings son `--ease-in-out` y `--ease-linear`. |
| D2 | `bounce-easing` en `.escena` y `.escena-chip` (`--ease-spring`) | — | Descartado | Es el token del sistema (SPEC 02). Con `linear()` sobrepasa ~1,7 %, que no se percibe. En navegadores sin `linear()` el fallback `cubic-bezier` sobrepasa ~10 %, pero también es del sistema. |
| D3 | `bounce-easing` en el trazo del check (`cc-check-trazo`) | — | Corregido | `--ease-out`: un rebote en `stroke-dashoffset` no aporta nada. |
| D4 | `straggler` en la descripción de restablecer, a 1440×900 ("contraseña." sola en la última línea) | — | Corregido | `text-wrap: pretty` en `.auth-description`: la última línea queda con "tu contraseña." (verificado en la captura). |
| D5 | `bounce-easing` y `straggler` en el cartel de cookies | — | Descartado | Es el cartel del SPEC 02, fuera de alcance. |
| D6 | No se dispararon `overused-font` ni `radial-halo` | — | Descartado | Las fuentes son las del sistema (SPEC 02), y la aurora es el efecto que eligió el usuario. |

**Preguntas abiertas (para el usuario):**
- Quien entra todos los días, ¿necesita ver la escena cada mañana, o desde la segunda visita debería aparecer directo en el estado final?
- En una app interna donde las cuentas las da un administrador, ¿no sería más honesto que la ayuda del login diga "Pedile a un administrador" en lugar de simular un circuito de correo (F1, F18)?
- ¿"Mantener la sesión iniciada" en lugar de "Recordarme" (F10)?

### Audit técnico (paso 12)

**Metodología:**
- Los e2e de `e2e/login.spec.ts`: 10 tamaños × 4 rutas × 2 temas sin scroll, contraste medido sobre los colores computados, orden de foco, reduced motion y `aria-hidden`.
- Medición de los objetivos táctiles a 390×844 con `hasTouch`, y del texto al 200 % de la fuente raíz (sin scroll horizontal).
- El detector con `--changed`.
- La revisión del código de `_auth.scss`, `login-form`, `auth-escena` y `spotlight.directive.ts`.

Puntaje después de las correcciones del critique:

| Dimensión | Puntaje | Clave |
| --- | :---: | --- |
| Accesibilidad | 4 | Contraste ≥ 4,5:1 en los dos temas (e2e), orden de foco del spec, `role="alert"`, `aria-pressed`, `aria-busy`, nombre del botón en cada estado, decorados con `aria-hidden`, reduced motion con alternativa (la escena aparece en su estado final) y `forced-colors`. |
| Rendimiento | 3 | La escena y los botones animan `transform`, `opacity` y `stroke-dashoffset`; el spotlight escribe 2 variables por cuadro con rAF fuera de Angular. La aurora repinta el panel durante su ciclo (AU1). |
| Theming | 3 | El panel del formulario usa las variables `--auth-*` por tema (`data-tema`) y `--dx-color-primary`. El panel de marca va con colores fijos a propósito, porque es azul marino en los dos temas. |
| Responsive | 4 | Sin scroll en la matriz del spec, respaldo con scroll por debajo del piso, tres tramos y zonas táctiles ampliadas con puntero grueso. |
| Integridad | 3 | Es coherente con los tokens del SPEC 02 y del SPEC 04. Patrón: varios estilos perdían contra reglas del tema DevExtreme o globales con igual o mayor especificidad (F5, F14, F15, F26). Todos se corrigieron, pero cualquier regla nueva en `_auth.scss` tiene que verificarse en el render. |
| **Total** | **17/20, Bueno** | |

**Hallazgos:**

| N° | Hallazgo | Categoría | Sev. | Estado | Acción o motivo |
| --- | --- | --- | :---: | --- | --- |
| AU1 | La aurora anima la posición de 3 `radial-gradient` con `@property`: es un repintado del panel de marca por cuadro, no una composición en GPU | Rendimiento | P3 | Descartado | Queda limitado a un ciclo de ~32 s (F24) y se detiene con reduced motion. Si se mide un costo real en equipos lentos, pasar a capas con `transform`. |
| AU2 | `backdrop-filter: blur(12px)` en la tarjeta de la escena, sobre la aurora animada | Rendimiento | P3 | Descartado | La tarjeta mide unos 440×340 px y la aurora se detiene a los 32 s. |
| AU3 | El comentario de `--ease-spring` en `_motion.scss` decía "sobrepasa ~6 %" (con `linear()` es 1,7 %) | Integridad | P3 | Corregido | Comentario actualizado, con el dato del fallback. |
| AU4 | Selector de idioma de 80×24 px | Responsive | P3 | Descartado | Es un componente del SPEC 02 y cumple el mínimo de WCAG 2.5.8 (24 px). |
| AU5 | Los formularios hermanos siguen con asteriscos sin leyenda | Accesibilidad | P3 | Descartado | L6: no cambian sus campos. |

### Ajustes encontrados por los e2e

| N° | Hallazgo | Sev. | Estado | Acción |
| --- | --- | :---: | --- | --- |
| E1 | Después de un 401, el reintento no enviaba la petición. `dx-text-box` actualizaba `formData` en `change`, o sea en el blur que provoca el `mousedown` sobre "Iniciar sesión". Entonces el mensaje de error desaparecía, el botón subía y el `mouseup` caía fuera de él. | P1 | Corregido | `valueChangeEvent: 'input'` en Usuario y Contraseña: el mensaje se va mientras se escribe. El e2e del 401 ahora verifica el segundo intento. |
| E2 | Con el viewport emulado de Playwright más grande que la ventana headless, achicarlo con la página abierta dejaba el alto viejo en `.auth-shell` (`100dvh`) | — | Descartado | No es un bug del producto: con una ventana real (CDP `Browser.setWindowBounds`) se recalcula bien. El e2e carga cada tamaño desde cero. |

## SPEC 06 — Sidebar y toolbar por rol

### Critique del layout (paso 13)

Fecha: 2026-12-09. Alcance: el layout con sesión (sidebar, toolbar, menú de usuario y footer) contra la app real (API + base), como `qa.admin` y como `qa.usuario`, en:
- 1440×900 expandido y en rail, en los dos temas;
- 768×1024 y 390×844 con el cajón cerrado y abierto, en los dos temas;
- el menú de usuario abierto, en los dos temas.

Método: revisión de diseño sobre las capturas de control (Playwright con el Chrome instalado, fuera del repo) y el detector de Impeccable sobre los archivos del layout. El overlay no se inyectó porque no hay una pestaña visible para el usuario.

**Puntaje antes de las correcciones: 30/40 (Bueno).** Visibilidad del estado 3, mundo real 4, control 3, consistencia 3, prevención de errores 3, reconocimiento 4, flexibilidad 3, estética 3, recuperación de errores 3, ayuda 1.

**Especificidad:** el sidebar reutiliza el lenguaje del panel de marca del login (azul marino, aurora con grano, spotlight y esmeralda) en vez de un menú genérico de plantilla, y el menú muestra solo las pantallas reales. El toolbar se vacía a propósito (ubicación, idioma, tema y usuario): lo que identifica a la app es el sidebar.

| N° | Dónde | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | --- | :---: | --- | --- |
| S6-1 | Cajón (<1024 px) | Al tocar el botón de menú el cajón se abría y se cerraba en el mismo clic: `closeOnOutsideClick` del `dx-drawer` escucha el clic en todo el contenido, botón incluido | P1 | Corregido | `closeOnOutsideClick` es una función que excluye `.cc-toolbar-menu`. |
| S6-2 | Cajón | El panel medía 0 px: en `overlap` + `slide` DevExtreme toma el ancho del contenido, y el sidebar tenía `width: 100%` | P1 | Corregido | En el tramo cajón, `side-navigation-menu` lleva el ancho explícito (280 px o el 85 % del ancho). La sombra pasa al `.cc-sidebar`. |
| S6-3 | Rail | Los íconos quedaban cortados contra el borde: `dx-treeview-expander-icon-stub` reservaba 28 px a la izquierda | P1 | Corregido | El stub se oculta y el ícono mide 20 px: queda centrado en los 68 px. |
| S6-4 | Menú, clic | Después de un clic con el mouse quedaba el contorno de foco sobre el ítem (`dx-state-focused`) | P2 | Corregido | El contorno esmeralda solo va con `:focus-visible`. |
| S6-5 | Cajón, teclado | Con el cajón cerrado, Tab entraba al sidebar fuera de pantalla; al abrirlo, el foco quedaba en el botón de menú, tapado por el panel | P1 | Corregido | `inert` en el sidebar mientras el cajón está cerrado, y el foco pasa al menú (la pantalla actual) al abrirlo. Esc lo devuelve al botón de menú. |
| S6-6 | Menú, teclado | Las flechas del `dx-tree-view` pasaban por los títulos de sección (deshabilitados) y el foco arrancaba en "Liquidaciones" | P2 | Corregido | Flechas, Inicio y Fin propios (`registerKeyHandler`) que recorren solo las pantallas; el foco arranca en la pantalla actual. |
| S6-7 | Botón de usuario | El lector de pantalla leía "dropdownbutton": DevExtreme le pone ese `aria-label` al botón | P2 | Corregido | `aria-label="Menú de usuario"` en el `contentReady` del `dx-drop-down-button`. |
| S6-8 | Layout | Dos landmarks `banner`: el toolbar y el encabezado de cada pantalla | P2 | Corregido | El área de contenido es `<main class="content">`: los `<header>` de las pantallas quedan dentro del landmark principal. |
| S6-9 | Menú de usuario | "Cerrar sesión" mandaba `POST /api/Users/logout` dos veces: el `dx-list` ya ejecuta el `onClick` del ítem y `user-menu-section` lo volvía a llamar | P2 | Corregido | Se quitó el `(onItemClick)`. Venía de la plantilla. |
| S6-10 | Toolbar y pantalla | La ubicación ("Liquidaciones › Historial") repite el título de la pantalla ("Historial de liquidaciones") | P3 | Descartado | Fuera de alcance: el spec no cambia el contenido de las 5 pantallas ni sus títulos. Si se repasan las pantallas, el título propio puede achicarse. |
| S6-11 | Cajón abierto | No hay un botón para cerrar dentro del cajón: el de menú queda debajo del panel | P3 | Descartado | Se cierra tocando el fondo oscurecido, eligiendo una pantalla o con Esc, que es el patrón esperado en un cajón. |
| S6-12 | Toolbar | El selector de tema mide 24×24 px | P3 | Descartado | Cumple el mínimo de WCAG 2.5.8 (24 px), como el selector de idioma (AU4 del SPEC 05). |

**Detector:**

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S6-D1 | `side-tab`: franja de 3 px a la izquierda del indicador activo | P2 | Corregido | Se quitó la franja: el indicador es una píldora con tinte esmeralda y borde interno, como dice el spec (M3). |
| S6-D2 | `bounce-easing` en `_navegacion.scss:75` | — | Descartado | Falso positivo: la regla es la deriva de la aurora con `var(--ease-out)`; el detector lee "spring" en `--dur-spring`. El indicador sí usa `--ease-spring` (M3), con un sobrepaso de 1,7 % en la versión `linear()`. |

### Audit técnico (paso 13)

**Metodología:** `e2e/layout.spec.ts` (46 tests), con:
- contraste medido sobre los colores computados en los dos temas (los fondos translúcidos se componen);
- recorrido por teclado;
- cajón a 768 y 390 px;
- sin scroll horizontal a 390 y 320 px;
- movimiento reducido;
- View Transitions.

A eso se suman las pruebas con `curl` de los permisos de la API real (403 para `qa.usuario` y 200 para `qa.admin`), el detector y la revisión del código.

| Dimensión | Puntaje | Clave |
| --- | :---: | --- |
| Accesibilidad | 4 | `nav` "Navegación principal", `aria-selected`, `aria-expanded` en el botón de rail y en el de menú, tooltips en rail también con foco, Esc y vuelta del foco, `inert` en el cajón cerrado, contraste ≥ 4,5:1 (e2e), `main` como landmark, movimiento reducido y `forced-colors`. |
| Rendimiento | 3 | El indicador anima `transform`. La aurora repinta solo durante la deriva (≤ 1,2 s) y queda quieta, y el spotlight escribe 2 variables por cuadro fuera de Angular. El `backdrop-filter` cubre solo los 60 px del toolbar. |
| Theming | 4 | El toolbar, el menú de usuario y el footer usan las variables del tema; el sidebar va con colores fijos a propósito, porque es azul marino en los dos temas. |
| Responsive | 4 | Dos tramos (escritorio con rail recordado, cajón con menos de 1024 px), sin scroll horizontal a 320 px y la ubicación abreviada con menos de 600 px. |
| Integridad | 3 | Todo con tokens `--ease-*` / `--dur-*`. El `dx-drawer` y el `dx-tree-view` necesitaron 5 ajustes contra su comportamiento por defecto (S6-1, S6-2, S6-3, S6-6 y S6-7): están comentados en el código y cubiertos por los e2e. |
| **Total** | **18/20, Excelente** | |

### Ajustes encontrados por los e2e y las pruebas manuales

| N° | Hallazgo | Sev. | Estado | Acción |
| --- | --- | :---: | --- | --- |
| S6-E1 | Al sacar los módulos demo de `AppModule` desapareció el `HttpClientModule` (llegaba con `PlanningTaskListModule`) y la app no arrancaba | P0 | Corregido | `HttpClientModule` explícito en `AppModule`, así rige el `AuthInterceptor`. |
| S6-E2 | La tabla de roles real es `AspNetRoles`, no `Roles` (que es la del `IdentityRole` base, sin uso) | — | Documentado | `CLAUDE.md` lo aclara. No se cambia el esquema en este spec. |

## SPEC 07 — Pantallas modernas

### Critique de las 5 pantallas (paso 19, Q5)

Fecha: 2026-12-10. Alcance: Importar (`#/liquidaciones/importar`), Historial (`#/liquidaciones/historial`), Plan de cuentas (`#/liquidaciones/plan-cuentas`), Usuarios (`#/admin-users-list`) y Roles (`#/admin-role-list`), en 1440×900, 768×1024 y 390×844, en los dos temas. Además, los estados:
- Importar: procesadora elegida, archivo vacío, ficha del archivo, Revisión y Listo;
- Historial: panel abierto, error, vacío, sin resultados y encabezado compacto;
- Plan de cuentas como Cliente (solo lectura);
- Usuarios: tarjetas, alta, ver y aviso de "Copiar";
- Roles: popup de editar y de alta (segunda apertura).

Método:
- **Corrida delegada, sin acceso al usuario.** Las preguntas de Impeccable no se hicieron ("Questions skipped: delegated run"): las decisiones que necesitan al usuario quedan como Descartado con su motivo o en "Preguntas abiertas".
- **Dos evaluadores aislados:** A hizo la revisión de diseño sobre el código y unas 45 capturas, sin ver el detector. B corrió el detector y juntó la evidencia del navegador.
- **Evidencia:**
  - capturas con la API mockeada (Playwright con el Chrome instalado y el `ng serve` de la configuración `e2e`);
  - el detector de Impeccable por CDP sobre 78 estados (`detect --cdp`) y por CLI sobre los archivos del SPEC 07;
  - axe-core en cada estado;
  - sondas propias: columnas visibles, padres ARIA, foco, colores forzados y segunda apertura del popup.
- Las capturas y los scripts quedaron fuera del repo. El spec temporal se borró.

**Puntaje antes de las correcciones: 26/40 (Aceptable).** Visibilidad del estado 3, mundo real 3, control 3, consistencia 2, prevención de errores 3, reconocimiento 2, flexibilidad 2, estética 3, recuperación de errores 3, ayuda 2. Después de las correcciones no se volvió a puntuar con un evaluador aislado.

**Especificidad:** "la mitad es propia y la otra mitad es intercambiable".
- **Lo propio está en Liquidaciones:** la banda de cuadre, que cierra en "Diferencia 0,00" con un tilde (una forma, no solo un color); el ámbar como único hilo de "sin clasificar"; y el anillo de la marca como indicador de carga y como hito.
- **Lo intercambiable estaba en Administración:** barras laterales de color, una etiqueta encima del título y avatares que recortaban las iniciales.
- **Lo que tapaba la capa propia eran valores por defecto de DevExtreme:** columnas en "…", la fila enfocada en menta o en azul Fluent y el globo de validación encima de las reglas.

Las correcciones van sobre esos dos últimos frentes.

| N° | Dónde | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | --- | :---: | --- | --- |
| S7-F1 | Roles · popup | En la segunda apertura por Morph, el diálogo quedaba invisible (`opacity: 0` en línea, que deja el fundido del cierre porque `toPopup` pone `animation: null`). El foco iba a un campo invisible | P0 | Corregido | `MorphService.toPopup` quita el `opacity` en línea del contenido antes y después del Morph. `pantallas.spec.ts` comprueba la opacidad 1 en la segunda apertura. |
| S7-F2 | Usuarios · alta · contraseña | El globo "La contraseña no cumple las reglas." tapaba la primera regla mientras se escribía | P1 | Corregido | Las reglas dejan 36 px con `.dx-invalid`. El campo usa `validationMessageMode="always"`: el mensaje y su lugar no dependen del foco (ver S7-E1). |
| S7-F3 | Importar · Revisión · 390 | Los importes se partían entre dígitos ("1.284.500,5 / 0") por `overflow-wrap: anywhere` | P1 | Corregido | `.cc-total-valor` con `white-space: nowrap` y `clamp(16px, 4.2vw, 20px)`. `.cc-totales` usa `auto-fit` con `minmax(min(100%, 164px), 1fr)`. |
| S7-F4 | Historial · grilla · 1440 | "Comercio" no entra y cada fila muestra el "…" de la columna adaptativa | P2 | Descartado | El orden en que se ocultan las columnas es la decisión R2 del SPEC 03 (primero "Comercio" y "Fecha de carga"). El "…" abre la fila de detalle de DevExtreme y "Comercio" sigue disponible en "Columnas". |
| S7-F5 | Usuarios · grilla · 1440 | "Teléfono" (U1) se ocultaba: el ancho óptimo de "Usuario" la mandaba al "…" | P2 | Corregido | "Usuario" lleva `[width]` 340 desde 600 px (`matchMedia`, sin desbordar a 390) y `minWidth` 220. La sonda lo confirma: las 4 columnas a 1440. |
| S7-F6 | Panel de liquidación · conceptos | "Cuenta" y "Clasificación" se ocultan y aparece "…" junto a la celda editable | P2 | Descartado | Es la grilla de conceptos del SPEC 03 (columnas y prioridades), que este spec no rediseña. |
| S7-F7 | Revisión y panel · Categoría | La única celda editable no tenía ninguna señal de que es un selector | P2 | Corregido | Un chevron con máscara SVG en `currentcolor` (avance neto 0, así no baja solo de línea) y, en la fila sin clasificar, el texto subrayado con guiones. |
| S7-F8 | Plan de cuentas · Admin | Las celdas de código y nombre se editan, pero solo cambiaba el cursor | P2 | Corregido | Con `hover: hover`, tinte esmeralda al 6 % y borde interno al 45 % sobre `cc-col-editable`. |
| S7-F9 | Plan · "Otros cargos" | La categoría sin código no se marca y exporta sin cuenta | P2 | Descartado | Necesita contenido nuevo (texto "Sin código", regla en `onRowPrepared`): lo decide el usuario. Ver "Preguntas abiertas". |
| S7-F10 | Plan · banda de solo lectura | `border-left` de 4 px (franja lateral, prohibida por el piso de oficio) | P2 | Corregido | Se quitó la franja: quedan el borde de 1 px, el fondo y el candado. |
| S7-F11 | Avisos `.cc-aviso` | `border-left` de 4 px | P2 | Corregido | Borde completo de 1 px al 45 % del color del aviso, fondo al 6 % y `padding` parejo. |
| S7-F12 | `.cc-admin-alerta` | `border-left` de 4 px | P2 | Corregido | Se quitó la franja: el borde completo pasa al 45 % y el ícono se queda. |
| S7-F13 | Panel de usuario | `.cc-usuario-panel-modo`, una etiqueta encima del `h2` (en el alta decía "Nuevo usuario" dos veces) | P2 | Corregido | El `<p>` queda solo para lectores de pantalla (`cc-sr-only`) y se borró su estilo visual. |
| S7-F14 | Roles · avatares apilados | Con −8 px de solapamiento, "AP" se leía "AI" | P2 | Corregido | El solapamiento baja a −4 px. |
| S7-F15 | Usuarios · tarjetas | Los emails se cortaban en cualquier carácter | P2 | Corregido | Una línea con puntos suspensivos y el email completo en `title` (en la tarjeta y en la celda de la grilla). |
| S7-F16 | Importar · Listo | El hito aparecía con el encabezado compactado, porque se arrastraba el scroll de Revisión | P2 | Corregido | `irAPaso` vuelve arriba en los contenedores con scroll (`volverArriba()`). |
| S7-F17 | Morph (fila a panel, tarjeta o botón a popup) | `::view-transition-group(cc-morph)` duraba 600 ms con resorte en la acción diaria (C10: 240 ms o menos) | P2 | Corregido | `--dur-base` con `--ease-out` en `_motion.scss`. |
| S7-F18 | Panel de liquidación | Resorte de 600 ms contra los 240 ms del panel de usuario | P2 | Corregido | Los dos paneles usan `transform var(--dur-base) var(--ease-out)`, y la sombra queda fija (sin transición). |
| S7-F19 | Encabezado común | La entrada duraba unos 500 ms y movía el título dos veces (cascada más `cc-page-in`) | P2 | Corregido | `cc-encabezado-entra`: solo opacidad, en `--dur-base`, con 0 s en movimiento reducido. |
| S7-F20 | Encabezado · compactación | Anima `padding` y `grid-template-rows` atados al scroll | P3 | Descartado | C1 pide que el encabezado baje de altura, así que es inherente. Los e2e del C1 no muestran saltos en la grilla. |
| S7-F21 | Estados de error | Muestran el mensaje de la API tal cual (en español aunque la interfaz esté en otro idioma, o vacío sin conexión) | P2 | Descartado | Los mensajes de la API van siempre en español (CLAUDE.md). Traducirlos por status cambia la lógica de error de 3 pantallas: queda en "Preguntas abiertas". |
| S7-F22 | Roles · descripción | Los roles propios ("Auditor") prometen permisos que la app no aplica | P2 | Descartado | Es un texto nuevo sobre el modelo de permisos: lo decide el usuario. |
| S7-F23 | Panel de usuario · roles | No avisa que los roles se aplican en el próximo inicio de sesión | P2 | Descartado | Texto nuevo; depende de la decisión de S7-F22. |
| S7-F24 | Revisión · 1440 | 10 columnas con `wordWrapEnabled`: filas de 3 o 4 líneas | P2 | Descartado | Grilla de conceptos del SPEC 03. |
| S7-F25 | Revisión · prioridades | "Cuenta" se ocultaba después que "Código de cuenta" | P3 | Descartado | Grilla de conceptos del SPEC 03. |
| S7-F26 | Historial · fila enfocada | Menta saturado en claro y azul Fluent en oscuro, fuera de la paleta | P3 | Corregido | Tinte esmeralda al 14 % con el borde del mismo tinte. Si la celda tiene pendientes, conserva el ámbar al 22 %. |
| S7-F27 | Historial · "Sin clasificar" | Los 0 pesaban lo mismo que los pendientes | P3 | Corregido | Los 0 van en `--cc-liq-muted`. |
| S7-F28 | Historial · KPI | "Ver solo esas" con 0 pendientes se veía como acción | P3 | Corregido | Atenuado (`--cc-liq-muted`, 500) cuando no hay alerta ni filtro activo. El contraste sigue cumpliendo AA (e2e). |
| S7-F29 | KPI "Neto acreditado" | Con 3 puntos y la escala desde 0, la curva es casi plana | P3 | Descartado | Es decorativa; cambiar la escala es lógica nueva del KPI. |
| S7-F30 | Filtros | Etiqueta flotante en Historial y sin etiqueta en Usuarios | P3 | Descartado | Las etiquetas vienen del tema Fluent compacto y de lo que pide el spec para cada pantalla. |
| S7-F31 | Encabezado y Listo | Palabras solas en la última línea | P3 | Corregido | `text-wrap: pretty` en la descripción y en el texto de los estados; `balance` en el título de los estados. `.cc-exito-texto` ya lo tenía (L7). |
| S7-F32 | Historial · fechas | Sin cero inicial, la columna no alinea | P3 | Descartado | Es el formato `shortDate` de DevExtreme para cada idioma, y los e2e lo verifican. |
| S7-F33 | Importar · "Siguiente" | El chevron quedaba a la izquierda (`iconPosition` no existe en devextreme-angular 24.2.5) | P3 | Corregido | `.dx-button[iconposition="right"] .dx-button-content { flex-direction: row-reverse }` con el margen del ícono invertido. |
| S7-F34 | Importar · pasos 2 y 3 | "Anterior" y "Volver" nombran lo mismo | P3 | Descartado | Textos del spec (I1); los e2e buscan "Anterior". |
| S7-F35 | Importar · Revisión | "Confirmar y guardar" al final de la grilla | P3 | Descartado | La Revisión se recorre entera antes de confirmar; fijar la barra tapa filas en pantallas bajas. |
| S7-F36 | Importar · guardado y Listo | El hito ocurre dos veces (botón y Listo) | P3 | Descartado | C9 e I1 piden los dos hitos. Ver "Preguntas abiertas". |
| S7-F37 | Importar · ficha | "Archivo leído" más chico que el resumen | P3 | Descartado | Textos y jerarquía de la ficha que define I1. |
| S7-F38 | Importar · stepper en Listo | El paso 4 queda como actual | P3 | Descartado | Es correcto: Listo es el paso actual (`aria-current`) y la ficha de éxito lo cierra. |
| S7-F39 | Importar · 390 · procesadoras | Tarjetas altas | P3 | Descartado | Las tarjetas de procesadora son del SPEC 03. |
| S7-F40 | Usuarios · tarjetas | "Sin rol" quedaba 8 px más arriba | P3 | Corregido | `margin-top: 8px` en `.cc-usuario-tarjeta > .cc-chip-rol-vacio`. |
| S7-F41 | Avatares | Todos del mismo verde | P3 | Descartado | Es el color único del avatar del SPEC 06 (T4). |
| S7-F42 | Alta · foto | "Cambiar foto" sin foto | P3 | Descartado | `form-photo` es compartido y su texto es anterior a este spec. |
| S7-F43 | Panel de usuario y popup de rol | El orden del botón primario cambia | P3 | Descartado | Es la convención de cada patrón (panel contra diálogo), y reordenar con `order` rompe el orden del foco. |
| S7-F44 | Usuarios · 390 · panel | El panel queda debajo del encabezado | P3 | Descartado | Pasarlo a `position: fixed` rompe el Morph y tapa el toolbar (SPEC 06). |
| S7-F45 | Selector de vista · menos de 480 px | Solo íconos, sin tooltip | P3 | Descartado | El `title` no se ve en táctil, que es justo ese tramo, y el nombre accesible ya es el texto. |
| S7-F46 | Roles · tarjetas | Los pies quedan a distinta altura | P3 | Descartado | La diferencia es la nota de "no se puede borrar" debajo de los botones en los roles del sistema; el arreglo propuesto no la alinea. |
| S7-F47 | Roles y Usuarios · foco de la tarjeta | Anillo del navegador en `article[tabindex]` | P3 | Corregido | `.cc-tarjeta[tabindex]:focus-visible` con el contorno esmeralda de 2 px y `cc-focus-in`. |
| S7-F48 | Popup de rol · nombre de solo lectura | Se veía igual que un campo editable | P3 | Corregido | Borde punteado y fondo gris (`dx-state-readonly`). |
| S7-F49 | Roles · "Ver usuarios" | Domina sobre la acción de la tarjeta | P3 | Descartado | Subjetivo: es el vínculo con Usuarios que pide el spec. |
| S7-F50 | Borde vivo con foco | Giraba sin fin mientras el botón tuviera el foco | P3 | Corregido | Con foco y sin hover da una sola vuelta (solo dentro de `main.content`: el login no cambia). |
| S7-F51 | Skeletons | El brillo anima `background-position` | P3 | Descartado | Es un indicador de carga: dura lo que tarda la respuesta. |
| S7-F52 | `ccContador` | Cuenta 420 ms en cada cambio de filtro | P3 | Descartado | El contador lo pide el spec. |
| S7-F53 | `.dx-button` global | Presión de 600 ms con resorte | P3 | Descartado | Es global (SPEC 02) y alcanza al login, que está fuera de alcance. |
| S7-F54 | Transición de página | Dos `h1` superpuestos en el fundido cruzado | P3 | Descartado | Transición del SPEC 02; en uso real dura 240 ms. En la captura es un artefacto de sacarla a mitad de la transición. |
| S7-F55 | Superficies | Sin `::selection` ni `scrollbar-color` | P3 | Descartado | Es del tema global, no de estas pantallas. |
| S7-F56 | Plan · chip "Gastos" | Rojo rosado, como los errores | P3 | Descartado | Paleta de tipos del SPEC 03. |
| S7-F57 | Plan · columnas | "Categoría" y "Nombre de la cuenta" repiten el texto | P3 | Descartado | Atenuar las coincidencias necesita lógica nueva en la grilla. |
| S7-F58 | Historial · 390 | "Neto" se oculta antes que la fecha | P3 | Descartado | Orden de R2 (SPEC 03). |
| S7-F59 | Historial · 390 | "Columnas" ocupa una fila sola | P3 | Descartado | Menor: con el encabezado compacto, los datos se ven al desplazar. |
| S7-F60 | Historial · 390 · KPIs | El carrusel no indica que hay más | P3 | Descartado | Ya muestra el 78 % de cada tarjeta y asoma la siguiente. |
| S7-F61 | Historial | Varios nombres para "pendiente" | P3 | Descartado | Textos del spec. |
| S7-F62 | Cuadre y KPIs | Nada explica "Neto informado" contra "Neto calculado" | P3 | Descartado | Contenido nuevo: lo decide el usuario. |
| S7-F63 | Historial · búsqueda | El placeholder no dice qué busca | P3 | Descartado | Texto del spec. |
| S7-F64 | Panel de liquidación | Falta "Solo sin clasificar" | P3 | Descartado | Comportamiento nuevo. |
| S7-F65 | Panel de liquidación | Paginador con una sola página | P3 | Descartado | Grilla de conceptos del SPEC 03. |
| S7-F66 | Panel de usuario · ver | Nombre y usuario repetidos | P3 | Descartado | Es el bloque de identidad del panel (U2). |
| S7-F67 | Panel de liquidación · 390 | "Categoría" fuera de vista | P3 | Descartado | Grilla de conceptos del SPEC 03. |
| S7-F68 | Popup de rol | "Editar rol" no dice cuál | P3 | Descartado | El nombre se ve en el primer campo. |

**Detector (evaluador B):**

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S7-D1 | `side-tab` en `.cc-banda-lectura` | P2 | Corregido | = S7-F10. |
| S7-D2 | `side-tab` en `.cc-aviso .dx-toast-content` | P2 | Corregido | = S7-F11. |
| S7-D3 | `side-tab` en `.cc-admin-alerta` | P2 | Corregido | = S7-F12. |
| S7-D4 | `low-contrast`: etiqueta inválida en oscuro, #dc2626 sobre #0f172a, 3,7:1 | P1 | Corregido | `.dx-invalid .dx-texteditor-label .dx-label span` con `danger-text` del tema oscuro, en `_accesibilidad.scss` (unos 6,4:1). |
| S7-D5 | `low-contrast`: mensaje de validación en oscuro, 4,35:1 con 12 px | P2 | Corregido | `.dx-invalid-message > .dx-overlay-content` con fondo `danger-text` (unos 7,6:1). |
| S7-D6 | `straggler` en la descripción del encabezado | — | Corregido | = S7-F31. |
| S7-D7 | `straggler` en `.cc-estado-texto` | — | Corregido | `text-wrap: pretty`. |
| S7-D8 | `unbalanced-heading` en `.cc-estado-titulo` | — | Corregido | `text-wrap: balance`. |
| S7-D9 | `straggler` en `.cc-rol-tarjeta-descripcion` | — | Corregido | `text-wrap: pretty`. |
| S7-D10 | `bounce-easing` (`--ease-spring`) | — | Descartado | Decisión M3 (N° 19, L11, D2). El SPEC 07 además pide resorte en la ficha y en los avisos. |
| S7-D11 | `nested-cards` en `.cc-total` | — | Descartado | Ya conocido (L9). |
| S7-D12 | `text-occlusion` del panel del Historial | — | Descartado | Falso positivo ya conocido (L10): el panel es un cajón superpuesto. |
| S7-D13 | `bounce-easing` por el nombre `--dur-spring` con otro easing | — | Descartado | Falso positivo (L11, D1, S6-D2). |
| S7-D14 | `text-occlusion`: el estado vacío tapa los encabezados | — | Descartado | Es a propósito: el estado cubre la zona de la grilla, que además queda `inert` (S7-AU1). |
| S7-D15 | `text-occlusion`: el panel de usuario tapa las tarjetas | — | Descartado | Panel superpuesto, como L10. |
| S7-D16 | `text-overflow` en `div.dx-switch-on` | — | Descartado | Pieza interna de `dx-switch`; en Fluent ese texto es transparente. |
| S7-D17 | `nested-cards` en `.cc-ficha-archivo` | — | Descartado | Es la ficha que pide I1: una superficie teñida, sin sombra (criterio de L8 y L9). |
| S7-D18 | `repeating-stripes-gradient` | — | Descartado | Son los renglones del ícono de hoja de 40×50 px. |
| S7-D19 | `cramped-padding` en `.dx-tag-content` | — | Descartado | El `padding` vertical en 0 es de Fluent compact; un tag sin plantilla se ve igual. |
| S7-D20 | `radial-spotlight-glow` en `.cc-sidebar-fondo` | — | Descartado | Fuera de alcance: es la aurora del sidebar (SPEC 06). |

**Pasada de verificación (mismos 78 estados después de corregir):**
- **Detector:** `side-tab` pasa de 4 a 0; `low-contrast`, de 4 a 0; `straggler`, de 22 a 0; y `unbalanced-heading`, de 2 a 0.
- **`text-occlusion` sube de 122 a 134.** Son los mismos falsos positivos (S7-D12 y S7-D15) con otros ids de DevExtreme, más las tarjetas compactas del celular que quedan debajo del panel y el aviso de "Copiar" (paso nuevo) todavía visible en la captura siguiente. Ese aviso también suma 2 `bounce-easing` (M3).
- **Las demás reglas no cambian:** `radial-spotlight-glow` 78, `text-overflow` 22, `nested-cards` 12, `repeating-stripes-gradient` 4 y `cramped-padding` 4.
- **El CLI sobre los archivos tocados** solo marca los 20 `bounce-easing` conocidos.
- **axe** pasa de 10 violaciones a 4: los 2 `color-contrast` y los 4 `aria-required-parent` del Historial vacío desaparecen. Quedan los 4 de "sin resultados" (S7-AU1).

### Audit técnico (paso 19)

**Metodología:**
- axe-core en cada estado;
- sondas en el navegador:
  - columnas visibles y ancho óptimo de la grilla de Usuarios;
  - padres ARIA de la grilla vacía;
  - foco con teclado en las tarjetas;
  - `forced-colors` en los dos temas;
  - segunda apertura del popup;
  - grilla de Usuarios a 390, 768 y 1024 px;
  - contraseña inválida sin foco;
- desbordes horizontales y cantidad de `h1` en cada estado;
- revisión de los bucles de animación.

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S7-AU1a | `aria-required-parent` con error o vacío: DevExtreme pone `role=grid` solo si hay datos, así que la fila de encabezados queda con `role=row` sin padre | P2 | Corregido | El estado tapa la grilla y la grilla lleva `inert` (Historial y Usuarios). |
| S7-AU1b | `aria-required-parent` en "sin resultados" (misma causa) | P2 | Descartado | Los encabezados tienen que seguir operables (ordenar), así que la grilla no se puede volver inerte. Es un bug de DevExtreme. |
| S7-AU2 | Contraste en oscuro de la contraseña inválida | P1 | Corregido | = S7-D4 y S7-D5. |
| S7-AU3 | `forced-colors`: el switch "Solo con pendientes" no se veía (Fluent pinta `.dx-switch-on/off` con `color: transparent`) | P2 | Corregido | La manija en `CanvasText` (`Highlight` cuando está activado) y los textos internos ocultos. |
| S7-AU4 | Foco de la tarjeta de rol | P3 | Corregido | = S7-F47. |
| S7-AU5 | "Teléfono" oculta a 1440 | P2 | Corregido | = S7-F5. |
| S7-AU6 | La sombra del panel de usuario se animaba junto con el `transform` | P3 | Corregido | Sombra fija; solo se anima el `transform` (C10). |
| S7-AU7 | Tarjetas de usuario a 390: avatar de 64 px centrado y tarjetas muy altas en una sola columna | P3 | Corregido | Con menos de 600 px, la tarjeta es compacta: avatar de 48 px a la izquierda y texto a la derecha (también el skeleton). |
| S7-AU8 | Objetivos de menos de 24 px: la flecha del select (16×22) y la cruz del tag (16×13) | P3 | Descartado | Están dentro de editores de 32 px. Además, WCAG 2.5.8 es de 2.2, y el objetivo del proyecto es 2.1 AA. |
| S7-AU9 | Textos de menos de 12,5 px | P3 | Descartado | Son los 12 px de Fluent compacto y las etiquetas flotantes de 10 px; WCAG no fija un tamaño mínimo. |
| S7-AU10 | Bucles | — | Descartado | Sin problema: solo `cc-borde-vivo` con hover (el mouse quedó sobre "Agregar usuario"). Con foco ya da una sola vuelta (S7-F50). |
| S7-AU11 | Desbordes y títulos | — | Descartado | Sin problema: no hay scroll horizontal en ningún estado ni tamaño, y hay un solo `h1` por pantalla. |

| Dimensión | Antes | Después | Clave |
| --- | :---: | :---: | --- |
| Accesibilidad | 2 | 3 | Popup visible en la segunda apertura, contraste en oscuro, foco visible en las tarjetas, switch en `forced-colors` e `inert` en las grillas tapadas. Queda S7-AU1 en "sin resultados". |
| Rendimiento | 3 | 3 | Morph y paneles en 240 ms, solo con `transform`, y sin bucles en el uso diario. Quedan el brillo de los skeletons (S7-F51) y la compactación del encabezado (S7-F20). |
| Theming | 3 | 4 | La fila enfocada con la paleta propia, el contraste del tema oscuro y `forced-colors`. |
| Responsive | 2 | 3 | Importes enteros a 390, tarjetas compactas, "Teléfono" visible a 1440 y sin desbordes. Quedan los "…" de las columnas adaptativas (S7-F4 y S7-F6) y el panel de usuario a 390 (S7-F44). |
| Integridad | 2 | 3 | Sin franjas laterales ni etiquetas encima del título; todo con `--ease-*` / `--dur-*`. Los ajustes contra DevExtreme (chevron, switch, globo de validación y opacidad del popup) están comentados en el código. |
| **Total** | **12/20** | **16/20, Bueno** | El "antes" se puntuó al cerrar el paso con la misma evidencia. |

### Ajustes encontrados por las verificaciones

| N° | Hallazgo | Sev. | Estado | Acción |
| --- | --- | :---: | --- | --- |
| S7-E1 | La primera versión de S7-F2 dejaba el lugar del globo con `.dx-state-focused`. Al hacer clic en "Copiar" o "Generar", el blur subía los botones entre el mousedown y el mouseup y se perdía el clic | P1 | Corregido | El lugar depende solo de `.dx-invalid`, y el campo usa `validationMessageMode="always"`, así que el mensaje se ve mientras haya lugar. Una sonda lo verificó: sin foco, el mensaje no tapa las reglas, los botones no se mueven y "Copiar" y "Generar" responden al primer clic. |
| S7-E2 | El chevron de S7-F7 bajaba solo a la línea siguiente con una categoría larga ("Retención de Ingresos Brutos") | P3 | Corregido | El chevron avanza 0 px (`margin-right: -16px`) y la celda le reserva el lugar con `padding-right: 24px`. |
| S7-E3 | El ancho fijo de 340 px en "Usuario" (S7-F5) desbordaba 22 px la grilla a 390 | P2 | Corregido | Ancho fijo solo desde 600 px (`matchMedia`); por debajo es automático, con `minWidth` 220. |

### Preguntas abiertas (para el usuario)

1. **Historial:** ¿muestra qué liquidaciones no cuadran sin abrirlas, con una columna o un KPI de diferencia?
2. **Hito:** ¿"la cuenta que cierra" tiene que pasar dos veces (en el botón y en Listo) o alcanza con un solo cierre? (S7-F36)
3. **Roles:** ¿muestra qué permite cada rol y avisa que un rol propio entra como Cliente y que los cambios se aplican en el próximo inicio de sesión? (S7-F22 y S7-F23)
4. **Plan de cuentas:** ¿marca las categorías que exportan sin código? (S7-F9)
5. **Estados de error:** ¿traducen el mensaje por status (sin conexión, error del servidor) como el login y el popup de rol, en lugar de mostrar el texto de la API? (S7-F21)

## SPEC 10 — Botones y grillas modernas

### Método

Fecha: 2026-12-11. Alcance: solo los botones y las grillas de la zona interna, en 7 pantallas:
- Historial, con el panel abierto y el diálogo de borrar;
- Importar, en los pasos Archivo y Revisión;
- Plan de cuentas;
- Usuarios, al ver y al editar;
- Roles;
- Clientes, con el panel abierto;
- Registro.

Quedan afuera el login, el sidebar, el toolbar (salvo tema, idioma y selector de cliente) y los formularios (salvo los filtros del encabezado).

- **Corridas delegadas, de solo lectura**, con `critique-rubric.md` y `audit.md`. La revisión de diseño se cerró antes de leer el detector.
- **Tres pasadas:** ANTES (sobre `main`), DESPUÉS 1 (con los pasos 2 a 9 implementados) y DESPUÉS 2 (con las correcciones de la primera).
- **Evidencia:**
  - en cada pasada, 31 capturas con la API mockeada: 14 estados en claro y oscuro a 1440×900, y 3 a 390×844 en claro;
  - muestreo de píxeles con Pillow;
  - contrastes calculados sobre los tokens;
  - `impeccable detect --json` sobre los 13 templates tocados.
- También se leyó el `SKILL.md` de frontend-design (Anthropic) desde el clon del marketplace, sin instalarlo. De ahí sale, entre otras cosas, que las etiquetas no van en mayúsculas (G3).
- Las capturas, los informes y el spec temporal de capturas quedaron fuera del repo.

### Puntaje

| | Antes | Después 1 | Después 2 | Meta |
| --- | :---: | :---: | :---: | :---: |
| Critique (Nielsen, 10 heurísticas) | 25/40 | 30/40 | **34/40** | 32 |
| Audit (5 dimensiones) | 13/20 | 15/20 | **18/20** | 18 |
| P0 / P1 abiertos | 2 P1 | 0 / 0 | **0 / 0** | 0 |
| `detect --json` sobre los templates | 0 | 0 | **0** | no sumar |

Detalle de la DESPUÉS 2:
- **Critique.** Visibilidad 4, mundo real 4, control 3, consistencia 3, prevención de errores 4, reconocimiento 3, flexibilidad 2, estética 4, recuperación 4 y ayuda 3.
  - Control queda en 3 porque no hay "Deshacer", que está fuera de alcance.
  - Flexibilidad queda en 2 porque las acciones por fila y los atajos también están fuera de alcance.
- **Audit.** Accesibilidad 4, rendimiento 4, theming 3, responsive 3 e integridad 4.

Después de la DESPUÉS 2 se aplicaron E1 a E4 (ver abajo), que apuntan a theming y responsive. No se volvió a puntuar.

### Hallazgos del ANTES (F)

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S10-F1 | Los 6 `confirm()` decían "Sí"/"No" en esmeralda, con el foco en "Sí", aun para borrar | P1 | Corregido | `confirmar()`: `[Cancelar] [Verbo]`, peligro relleno al borrar, foco en "Cancelar" y Esc cancela (J4). |
| S10-F2 | Botones de 24 px, texto de 12 px y radio de 4 px en toda la zona interna | P1 | Corregido | 32 px, 13 px y radio de 8 px con `dx-button.dx-button` (B3). |
| S10-F3 | Grillas de 12 px y un encabezado igual a las filas | P2 | Corregido | Encabezado de etiquetas de 36 px y filas de 44 / 56 px (G3, G4). |
| S10-F4 | Dos primarios visibles por zona | P2 | Corregido | Un primario por zona; el estado vacío de Historial queda en secundario (J1). |
| S10-F5 | "Reintentar" con 3 aspectos | P2 | Corregido | Siempre secundario. |
| S10-F6 | El secundario se leía como texto suelto (borde de 1,23:1) y "Elegir archivo" era un gris único | P2 | Corregido | Borde `--cc-boton-borde`; "Elegir archivo" es secundario. |
| S10-F7 | La fila elegida no se marcaba y el hover oscuro no se veía | P2 | Corregido | Barra esmeralda de 3 px y tinte del texto al 7 %; hover del texto al 4 % (6 % en oscuro). |
| S10-F8 | El "…" adaptativo a 1440 parecía un menú de acciones, y "Teléfono" estaba oculta | P2 | Corregido | Chevron de 28 px con nombre accesible. "Teléfono" y "Alta" se ven a 1440 (anchos fijos en las columnas cortas). |
| S10-F9 | Marco de grilla vacío hasta el pie | P2 | Corregido | La superficie termina en la última fila, sin separador y con las esquinas de 14 px. |
| S10-F10 | El paginador de conceptos pesaba más que la acción | P2 | Corregido | `visible="auto"` y página actual neutra. |
| S10-F11 | Esmeralda en todo; en oscuro, el primario en menta saturado | P2 | Corregido | Primario marino, invertido en oscuro; el esmeralda queda para foco, éxito y selección. |
| S10-F12 | 7 acciones del mismo peso en el panel de cliente | P2 | Corregido | Atajos terciarios; "Operar como este cliente" queda secundario. |
| S10-F13 | "Borrar" a 4 px de "Editar" en la tarjeta de rol | P2 | Corregido | Borrar a la derecha, separado; pie en grilla con la nota reservada. |
| S10-F14 | El borde vivo del login en 5 botones de uso diario | P2 | Corregido | Solo "Iniciar sesión" (B5). |
| S10-F15 | El skeleton no coincidía con la grilla | P2 | Corregido | Mismas medidas, con el input `alto` (56 en Usuarios y Clientes, 48 en Registro); ±2 px en el e2e. |
| S10-F16 | Tres convenciones de orden en los pies | P3 | Corregido | `[Borrar] … [secundarios] [Cancelar] [Primario]` en paneles y popups, incluido el panel de liquidación. |
| S10-F17 | Tres íconos de alta y "Anterior"/"Volver" para lo mismo | P3 | Corregido | `plus` y "Anterior". |
| S10-F18 | 9 radios distintos | P3 | Corregido | Escala de 8 / 14 / 999 (10 en el toolbar). |
| S10-F19 | Filtros de 24 y 30 px con etiquetas desparejas | P3 | Corregido | 32 px, alineados por abajo, borde slate y "Todo el período" en Registro. |
| S10-F20 | Filas de 37 a 53 px | P3 | Corregido | 44 px como mínimo común; Revisión entra en una línea a 1440. |
| S10-F21 | Plan de cuentas: sangría vacía y celdas editables sin marca | P3 | Descartado | La sangría marca la jerarquía de los grupos. Un "Sin código" sumaría texto nuevo (ya estaba en las preguntas abiertas del SPEC 07, S7-F9). |
| S10-F22 | Presión de 600 ms con resorte | P3 | Corregido | `--dur-fast` con `--ease-out`. |
| S10-F23 | "Borrar" en claro con unos 4,4:1 en hover | P3 | Corregido | `#B91C1C` sobre `#FEF2F2` (token `boton-peligro-suave`). |
| S10-F24 | Fechas sin cero inicial ni cifras tabulares | P3 | Corregido | `tabular-nums` en las grillas, y día y mes con dos dígitos en grillas, paneles y fichas (`FORMATO_FECHA` / `FORMATO_FECHA_HORA` y `formatFecha` / `formatFechaHora`, con Intl). Reabre el S7-F32. |
| S10-F25 | "Confirmar y guardar" cortado por el pie en Revisión | P3 | Corregido | Pie sticky dentro de la tarjeta, con 760 px de alto o más. |

### Hallazgos de las pasadas DESPUÉS (D y E)

Los D1 a D20 de la DESPUÉS 1 son, en su mayoría, los F que quedaban a medias:
- D1 paginador, D2 "…", D3 títulos truncados en Revisión, D4 pie de Revisión, D5 orden del panel de liquidación y D6 atajos del panel de cliente;
- D7 anillo del selector de vista, D8 foco del pie, D9 línea bajo la última fila y D11/D12 filtros;
- D13 hover, D14 tarjetas de rol, D15 skeleton, D16 presión, D17 `escaparHtml`, D18 estados de grilla, D19 `aria-selected` y D20 fechas.

Todos quedaron corregidos salvo D10 (= S10-F21, descartado). Lo que cambió el diseño acordado está en "Ajustes durante la implementación" del spec. La DESPUÉS 2 sumó estos:

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S10-E1 | Revisión a 1440 escondía Referencia y Clasificación y dejaba visible "Código de cuenta", casi siempre vacía | P2 | Corregido | Código y nombre en una sola columna "Cuenta" ("código · nombre"), como en el panel. Referencia vuelve a entrar. Clasificación sigue en el detalle, porque no se cambian prioridades (G13). |
| S10-E2 | El switch de los filtros seguía con el azulado de Fluent, y `_botones.scss` tenía hex sueltos | P3 | Corregido | Switch apagado en el color de etiqueta; tokens `boton-borde-hover`, `boton-borde-fuerte` y `boton-anillo`. |
| S10-E3 | El contorno de los filtros quedaba por debajo de 3:1 | P3 | Corregido | Línea de abajo en `--cc-boton-borde-fuerte` (`#64748B`), como el patrón de Fluent. |
| S10-E4 | El brillo del skeleton derivaba de `--dur-spring` (falso positivo `bounce-easing`) | P3 | Corregido | Token `--dur-shimmer` (1,2 s) en los 3 skeletons. |
| S10-E5 | A 390 px, Historial muestra N.º en lugar de Neto, y Clientes no muestra Estado | P3 | Descartado | Son las prioridades de ocultamiento: el G13 las deja como estaban, y el orden de Historial es una decisión del SPEC 03. |
| S10-E6 | Las filas de conceptos del panel de liquidación crecen a 64 px con conceptos largos | P3 | Descartado | El panel mide unos 760 px. Con más `minWidth`, la grilla escondería la Fecha antes que el Tipo. Las grillas de conceptos crecen con el texto a propósito (G4). |

## SPEC 11 — PWA, notificaciones y Mi cuenta

### Método

Fecha: 2026-12-12. Alcance: las superficies nuevas del SPEC 11:
- el panel de la campana (con ítems, vacío, con error y "Cargar más");
- Mi cuenta, como Cliente y como Admin, con push y sin push;
- la banda de estado ("Sin conexión", "Hay una versión nueva" y la de versión irrecuperable);
- el popup "Enviar anuncio", con la validación y la confirmación.

- **Corridas delegadas, de solo lectura**, con `critique-rubric.md` y `audit.md`. La revisión de diseño se cerró antes de leer el detector.
- **Tres pasadas:** ANTES (con los pasos 1 a 15 implementados), DESPUÉS 1 (con el pulido) y DESPUÉS 2 (con las correcciones de la DESPUÉS 1).
- **Evidencia:** el build de producción servido con `http-server` y la API mockeada con `page.route`, en Chrome real; claro y oscuro a 1440×900 y 390×844, más 320, 360, 1280×600 y 844×390 donde importaba. Se midieron contrastes con los colores calculados, el foco con el teclado real, la rueda y el tacto (eventos táctiles crudos por CDP), movimiento reducido y colores forzados. `impeccable detect --json` sobre los templates y estilos del SPEC 11, y sobre el DOM renderizado.
- Las capturas y los informes quedaron fuera del repo.

### Puntaje

| | Antes | Después 1 | Después 2 | Meta |
| --- | :---: | :---: | :---: | :---: |
| Critique (Nielsen, 10 heurísticas) | 29/40 | 33/40 | **35/40** | 32 |
| Audit (5 dimensiones) | 16/20 | 17/20 | **18/20** | 18 |
| P0 / P1 abiertos | 1 / 0 | 1 / 0 | 0 / 1 (corregido después) | 0 / 0 |
| `detect --json` sobre las fuentes | 0 | 0 | **0** | no sumar |

Detalle de la DESPUÉS 2:
- **Critique.** Visibilidad 3, mundo real 4, control 3, consistencia 4, prevención de errores 3, reconocimiento 4, flexibilidad 3, estética 4, recuperación 3 y ayuda 4.
  - Control queda en 3 por la decisión S11-D6 (Esc descarta el anuncio escrito).
  - Visibilidad, prevención y flexibilidad bajaban por S11-E1; recuperación, por S11-E2.
- **Audit.** Accesibilidad 3, rendimiento 4, theming 4, responsive 4 e integridad 3.
- **Meta:** los puntajes la cumplen, pero quedaba un P1 (S11-E1), que lo había introducido el arreglo de S11-D2. Según la evaluación, con E1 corregido quedaba en 36/40 y 18/20, y con E2 también, en 37/40 y 19/20.

Después de la DESPUÉS 2 se corrigieron E1 a E4 (ver abajo), cada uno con su e2e. No se volvió a puntuar.

### Hallazgos del ANTES

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S11-01 | La lista del panel de la campana no se desplazaba con la rueda: una regla de DevExtreme (`display: flow-root`) le ganaba al `flex` del panel, y "Cargar más" quedaba fuera de alcance | P0 | Corregido | Regla con más especificidad y alto máximo; scrollea el cuerpo con la cabecera fija. e2e con `page.mouse.wheel` a 1366 y 390 px. |
| S11-02 | Esc no cerraba "Enviar anuncio" con el foco en un campo o en el botón cerrar | P2 | Corregido | `cerrarConEscape()` (`core/avisos/cerrar-con-escape.ts`), también en `cambiar-clave-popup` y `rol-popup`. |
| S11-03 | El botón cerrar de los popups se anunciaba "Cerca" (paquete español de DevExtreme) | P2 | Corregido | "Cerrar" / "Close" / "Fechar" en `main.ts`. |
| S11-04 | Con el panel abierto, el foco salía a la página | P2 | Corregido | Tab y Shift+Tab en los bordes cierran el panel y vuelven a la campana; el foco que sale a otro control lo cierra. |
| S11-05 | El glifo `bell` de Fluent trae un punto fijo: con 0 sin leer parecía haber novedades | P2 | Corregido | `belloutline` en la campana y en Mi cuenta. |
| S11-06 | El título de un anuncio era más chico que su mensaje | P2 | Corregido | 14 px / 600 (en la DESPUÉS 1 pasó a Inter, ver S11-D8). |
| S11-07 | A 320 px la campana dejaba la ubicación del toolbar en una letra | P2 | Corregido | Por debajo de 400 px el idioma queda solo con el globo (con su nombre accesible). |
| S11-08 | Al entrar a Mi cuenta desde el menú de usuario, el sidebar dejaba "Importar" resaltado | P2 | Corregido | Además de `unselectAll()`, `focusedElement` en `null`. |
| S11-09 | En claro no se veía que la campana estaba abierta (1,0:1) | P3 | Corregido | Fondo del texto al 8 %. |
| S11-10 | Abierto con el mouse, el primer ítem mostraba el anillo de foco | P3 | Corregido | El foco va al primer ítem (F2) sin anillo; vuelve con la primera tecla. |
| S11-11 | Con error, "Marcar todas" seguía habilitado; vacío, ocupaba la cabecera | P3 | Corregido | "Marcar todas" solo con ítems. El punto final del estado vacío se mantiene, como en los otros estados vacíos. |
| S11-12 | "N.º 0001-48213" se cortaba en el guion | P3 | Corregido | Guion que no corta (U+2011) y espacio duro. |
| S11-13 | Sin foto, Mi cuenta mostraba un círculo gris | P3 | Corregido | Input `iniciales` en `form-photo`. |
| S11-14 | El switch del push quedaba a 670 px de su etiqueta, y la etiqueta no lo activaba | P3 | Corregido | Al lado de la etiqueta, que lo alterna y lo enfoca. |
| S11-15 | La casilla de "Contraseña cambiada" tenía el tilde en 2,4:1 | P3 | Corregido | Sin la opacidad de Fluent, con candado y "Siempre se avisa.". |
| S11-16 | "Guardar" siempre habilitado y el teléfono aceptaba letras | P3 | Corregido | "Guardar" solo con cambios; `mode="tel"`, formato y largo (6 a 20). |
| S11-17 | Editores de 24 px con etiquetas de 10 px en Mi cuenta y en el anuncio | P3 | Descartado | Decisión del SPEC 10: los formularios siguen compactos. |
| S11-18 | Anuncio: "si la activaron", Título sin contador, la confirmación no decía a cuántos llegaba y el tooltip tapaba el Mensaje | P3 | Corregido | "si las activaron", contador, "…de los N clientes activos." y validación debajo del campo (`mantenerDescripcion()` conserva el contador en `aria-describedby`). |
| S11-19 | La banda en claro casi no se distinguía (1,02:1) y en colores forzados el ícono quedaba marrón | P3 | Corregido | Fondo al 15 % del acento, borde de 6,47:1, texto corto en celular y `CanvasText`. |

### Hallazgos de la DESPUÉS 1

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S11-D1 | Enter y Espacio no activaban `cc-boton-estado` ("Guardar", "Enviar", "Cambiar contraseña" y, fuera del SPEC 11, los demás botones con estado). Con `template`, DevExtreme hace `click()` sobre un nodo que Angular ya reemplazó. Venía del SPEC 07 | P0 | Corregido | El componente atiende Enter y Espacio (`alTeclear`); un solo `pulsar` por evento. e2e con `keyboard.press`. |
| S11-D2 | Las casillas de tipos perdían el foco al guardar (`disabled` hace que DevExtreme quite el `tabindex`) | P2 | Corregido | No se deshabilitan: revierten un cambio de mientras tanto. Lo mismo el switch del push (con `aria-busy`). e2e. |
| S11-D3 | "Marcar todas como leídas" fallaba en silencio | P3 | Corregido | Aviso de error; el botón no se deshabilita mientras marca. |
| S11-D4 | Si "Cargar más" fallaba, el foco caía a `<body>` | P3 | Corregido | No se deshabilita (el método ya ignora los clics mientras carga). |
| S11-D5 | Al cancelar `confirmar()`, el foco caía a `<body>` (sistémico del SPEC 10) | P3 | Corregido | `confirmar()` devuelve el foco a donde estaba. |
| S11-D6 | Esc o un clic afuera descartan el anuncio escrito sin avisar | P3 | Descartado | El cierre con Esc es lo que pidió S11-02 y el anuncio es un texto corto (80 + 500 caracteres); pedir confirmación sumaría un diálogo a cada cierre. |
| S11-D7 | Los íconos de la banda medían 18 y 14 px | P3 | Corregido | Los glifos de DevExtreme a 18 px, como el SVG. |
| S11-D8 | Plus Jakarta 600 a 14 px dejaba espacios de 2,4 px en el título del anuncio | P3 | Corregido | Inter 14 / 600. |

### Hallazgos de la DESPUÉS 2

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S11-E1 | Si se tocaba una casilla de tipos mientras se guardaba otra, el cambio no llegaba al servidor pero la casilla quedaba cambiada (DevExtreme ignora la reversión dentro de `onValueChanged`) | P1 | Corregido | Los guardados se encolan: un cambio de mientras tanto se guarda al terminar el anterior, gana el último, y un error vuelve a lo último confirmado. e2e con dos casillas seguidas y con un 500. |
| S11-E2 | Un 500 mostraba el mensaje de la excepción, en inglés ("An exception has been raised…"), en la campana, en "Marcar todas" y en el anuncio | P2 | Corregido | `ErrorHandlerMiddleware` responde un texto fijo en el 500 (el detalle queda en el log; test xUnit), y el front usa `mensajeError()` (`core/avisos/mensaje-error.ts`: mensaje propio para sin conexión y 5xx). |
| S11-E3 | El foco caía a `<body>` en "Quitar foto" (desaparece), en "Enviar una de prueba" (se deshabilitaba) y en "Guardar" después del éxito | P3 | A medias | "Quitar foto" pasa el foco a "Cambiar foto"; "Enviar una de prueba" no se deshabilita (lleva `aria-busy`). "Guardar" se deshabilita sin cambios a propósito (S11-16); Chrome conserva el punto de partida y el Tab siguiente cae bien. |
| S11-E4 | "Cargar más" no mostraba nada mientras cargaba | P3 | Corregido | Dice "Cargando…" y lleva `aria-busy`. |

## SPEC 12 — Tema y colores

### Método

Fecha: 2026-12-12.
- **ANTES (M1):** `critique` y `audit` de Mi cuenta y del toolbar (el botón de tema de la plantilla), en claro y oscuro, a 1440×900 y 390×844.
- **DESPUÉS (M2):**
  - `critique` de Mi cuenta (con "Apariencia") y del menú "Apariencia";
  - `audit` de las 7 pantallas del SPEC 10 en alto contraste claro, alto contraste oscuro y violeta oscuro (y violeta claro, de yapa);
  - `polish` de "Apariencia", del menú y del campo "Color";
  - `detect --json` sobre los 9 templates tocados.
- **Corridas delegadas, de solo lectura**, con `critique-rubric.md`, `critique.md` y `audit.md`. La revisión de diseño se cerró antes de leer el detector.
- **Evidencia:** `ng serve` (configuración e2e) con la API mockeada por `e2e/support.ts`, en Chrome real, con 147 capturas y un medidor propio:
  - contraste de cada texto contra su fondo efectivo, componiendo las capas con alfa;
  - bordes de editores, secundarios, separadores y tarjetas;
  - búsqueda de los esmeraldas (`#059669`, `#047857`, `#34D399`, `#6EE7B7`) en todas las propiedades de color, incluidos `::before` y `::after`;
  - foco: ancho, offset y contraste, con Tab real.
- **No se hizo:**
  - no se usaron lectores de pantalla reales;
  - no se probaron `forced-colors: active` ni el zoom al 200 %;
  - las 7 pantallas a 390 se revisaron solo en capturas.
- Las capturas y los informes quedaron fuera del repo.

### Puntaje

| | Antes | Después | Meta |
| --- | :---: | :---: | :---: |
| Critique de Mi cuenta + menú "Apariencia" (Nielsen) | 30/40 | **36/40** | 32 |
| Audit de Mi cuenta + toolbar | 15/20 | **17/20** | — |
| Audit de las 7 pantallas, alto contraste claro | — | **18/20** | 18 |
| Audit de las 7 pantallas, alto contraste oscuro | — | **18/20** | 18 |
| Audit de las 7 pantallas, violeta oscuro | — | **19/20** | 18 |
| P0 / P1 en los temas pedidos | 0 / 0 | **0 / 0** | 0 / 0 |
| `detect --json` sobre los templates | 0 | **0** | no sumar |

- **Critique (DESPUÉS).** Visibilidad 3, mundo real 4, control 4, consistencia 4, prevención 3, reconocimiento 3, flexibilidad 4, estética 4, recuperación 4 y ayuda 3. Reconocimiento y ayuda quedaban en 3 por la falta de tooltip (S12-F2) y por la bajada de Mi cuenta (S12-D8), que después se corrigieron.
- **Audit de las 7 pantallas.** Alto contraste: accesibilidad 4, rendimiento 4, theming 3 (D3 y D4), responsive 3 e integridad 4. Violeta oscuro: theming 4, porque no quedó ningún esmeralda fuera de lo que A3 deja fijo (logo, chip Admin, chip Venta, gráficos y muestras).
- **Mediciones del DESPUÉS:**
  - en alto contraste, textos de 7:1 o más (la cifra de 24 px del KPI de pendientes en claro da 6,27:1, que es texto grande), bordes de 7,56:1 o más y foco de 3 px;
  - en violeta oscuro, el texto más bajo da 5,46:1 y el foco, de 6,1 a 7,1:1.
- **Después del DESPUÉS** se corrigieron D1 a D8 y los detalles de polish de abajo, cada uno con su comprobación en el e2e cuando era medible. No se volvió a puntuar.

### Hallazgos del ANTES

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S12-F1 | Sin "Según el sistema": quien nunca eligió veía claro con el sistema en oscuro | P2 | Corregido | Modo `Sistema` por defecto, con `prefers-color-scheme` en vivo. |
| S12-F2 | El botón de tema no decía el estado ni tenía tooltip, y el ícono mostraba el destino | P2 | Corregido | Botón "Apariencia" con menú (`menuitemradio`); el ícono muestra el modo en uso y el tooltip dice cuál es y si sale del sistema ("Apariencia: oscuro, según el sistema"). |
| S12-F3 | La apariencia no estaba en Mi cuenta | P2 | Corregido | Sección "Apariencia" entre Notificaciones y App, y "Más opciones de apariencia" en el menú. |
| S12-F4 | Sin alto contraste | P2 | Corregido | Bundles de alto contraste y `prefers-contrast: more`. |
| S12-F5 | El tema vivía en el navegador; en una PC compartida se heredaba | P3 | Corregido | Se guarda en la cuenta; `pendiente.usuarioId` evita la herencia. |
| S12-F6 | En claro, el hover de los botones del toolbar no se veía (1,00:1) | P3 | Corregido | En el toolbar claro, `--cc-boton-hover` es el texto al 8 %. e2e. |
| S12-F7 | El lector de pantalla no confirmaba el cambio | P3 | A medias | El estado está en `aria-checked` y en los radios de Mi cuenta, y el tooltip pasa a ser la descripción del botón. Elegir en el menú lo cierra sin anunciar: es el patrón de un menú. |
| S12-F8 | `theme-color` fijo | P3 | Corregido | Sigue al modo y al alto contraste. |
| S12-F9 | Otra pestaña no se enteraba | P3 | Corregido | Evento `storage`. e2e. |
| S12-F10 | El anillo de foco quedaba pegado al avatar (y en alto contraste se montaba sobre él) | P3 | Corregido | 4 px más de aire antes del menú de usuario, desde 400 px de ancho. |
| S12-F11 | El Admin no distinguía en qué cliente operaba | P3 | Corregido | La app toma el color del cliente, con el punto en el selector y en la grilla. |
| S12-F12 | Mi cuenta no podía llevar a una sección | P3 | Corregido | `?seccion=apariencia`, con `scroll-margin-top` para que el título no quede debajo del encabezado (D2). |
| S12-F13 | El Admin leía que sus datos "los cambia un administrador" | P3 | Corregido | "Estos datos se cambian en Administración › Usuarios." e2e. |

### Hallazgos del DESPUÉS

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S12-D1 | La etiqueta flotante del campo enfocado usaba el relleno del acento: 3,77:1 con esmeralda y 3,68:1 con cian a 10 px. Venía de antes del spec (el Fluent compilado ya lo hacía), y el SPEC 12 lo extendía a cian | P1 (anterior) | Corregido | En claro, la etiqueta enfocada, los enlaces de grilla y el "texto de acento" de DevExtreme usan `--accent-color` (5,36:1 o más con los 6 acentos; `_accesibilidad.scss`). e2e con esmeralda y cian. |
| S12-D2 | "Más opciones de apariencia" a 390 dejaba el título enfocado debajo del encabezado sticky | P2 | Corregido | `scroll-margin-top: 96px` en las tarjetas de Mi cuenta. El e2e comprueba con `elementFromPoint` que nada lo tape, a 1440 y a 390. |
| S12-D3 | Alto contraste: el borde de la grilla llegaba hasta el pie y dejaba un marco vacío (regresión de S10-F9) | P3 | Corregido | El marco va en el encabezado, los costados de las filas y el pie de la última fila. |
| S12-D4 | Alto contraste: el chip Admin y las acciones sobre clientes tomaban el acento fijo, y en oscuro el ámbar y el acento eran el mismo amarillo (1,16:1) | P3 | Corregido | `--cc-esmeralda-texto` es `success-text` con alto contraste, y el ámbar del alto contraste oscuro pasa a naranja `#FB923C` (9,28:1 sobre el negro). |
| S12-D5 | Alto contraste: el foco de 3 px no llegaba a la tarjeta de procesadora, las tarjetas de rol ni las celdas de grilla | P3 | Corregido | Sumados a las reglas de foco de `_alto-contraste.scss` (los encabezados con `outline-offset: -3px` y la celda enfocada con la línea de 3 px). |
| S12-D6 | Los nombres sin punto de color quedaban 18 px corridos | P3 | Corregido | El lugar del punto se reserva siempre (`.cc-punto-color-vacio`, oculto). |
| S12-D7 | `theme-*-contrast.css` se publicaba sin hash ni `Cache-Control` | P3 | Corregido | `CacheFront` los revalida (`no-cache`, con ETag); test xUnit. |
| S12-D8 | La bajada de Mi cuenta no nombraba la apariencia | P3 | Corregido | "Tus datos, la seguridad, los avisos y cómo se ve CuentaClara." |

También, a partir de las capturas del DESPUÉS: en el alto contraste oscuro, el avatar, las iniciales de la foto y la insignia de la campana salían en el azul del claro (2,1:1 sobre el negro). Ahora usan el amarillo fijo con texto negro (`--cc-acento-relleno-texto`).

### Polish

- **Aplicados:**
  - tooltip del botón "Apariencia";
  - aire entre el botón y el avatar;
  - las muestras de acento en columnas parejas (en Mi cuenta, en el panel de 460 px y a 390);
  - los radios del alto contraste uno debajo del otro por debajo de 480 px;
  - el borde de las tarjetas de modo con `--cc-boton-borde`, para que se lean como control.
- **No aplicados:**
  - el ícono propio para "Según el sistema" en el botón: el I1 del spec pide el ícono del modo resuelto, y el tooltip ya lo dice;
  - la altura pareja de las tarjetas de modo a 390 y la diagonal de la miniatura "Sistema": son detalles visuales sin impacto en el uso.
- **Fuera de alcance (anterior al spec):** en Importar, el círculo de las tarjetas de procesadora sin elegir casi no se ve en oscuro (1,2–1,7:1). La tarjeta se reconoce por su texto.

## SPEC 13 — Mensajes, botones y combos

### Método

Fecha: 2026-12-13.
- **ANTES (I1) y DESPUÉS (I2):** `critique` y `audit` de 13 estados en claro y oscuro, a 1440×900 y 390×844:
  - un aviso de error;
  - el diálogo de borrar cliente;
  - la validación de `usuario-panel` (al guardar, sin foco y con foco);
  - el filtro de rol y su búsqueda;
  - la categoría de Revisión;
  - las alertas de Importar y del Plan;
  - el sidebar y el rail;
  - el selector de cliente con búsqueda;
  - los chips de Roles.

  En el DESPUÉS se sumaron:
  - 6 de esos estados en alto contraste oscuro y en violeta oscuro, a 1440;
  - la pila de avisos con el panel abierto, a 1280;
  - el tooltip del cerrar.
- **Corridas delegadas, de solo lectura,** en un solo contexto, con `critique-rubric.md`, `critique.md` y `audit.md`. La evaluación de diseño (A) se escribió antes de abrir el detector y axe (B).
- **Evidencia:**
  - el build estático de la configuración `e2e` (http-server), con la API mockeada por `e2e/support.ts`, en Chrome real;
  - 95 capturas en el DESPUÉS;
  - medición de cajas, contraste con las capas de alfa compuestas y la duración del aviso con y sin el mouse;
  - `impeccable detect --cdp` y axe-core 4.10.2 (WCAG 2.0/2.1 A y AA) sobre 29 estados abiertos;
  - `detect --json` sobre los 21 templates del antes, más `alerta`, `boton-estado` y `banda-app`.
- **No se hizo:**
  - lectores de pantalla reales;
  - `forced-colors: active` ni el zoom al 200 % (el primero lo cubre el e2e);
  - el alto contraste claro ni los otros 4 acentos;
  - táctil real.
- Las capturas y los informes quedaron fuera del repo.

### Puntaje

| | Antes | Después | Meta |
| --- | :---: | :---: | :---: |
| Critique (Nielsen) | 26/40 | **33/40** | 32 |
| Audit, claro y oscuro | 14/20 | **18/20** | 18 |
| Audit, alto contraste oscuro | — | **18/20** | 18 |
| Audit, violeta oscuro | — | **18/20** | 18 |
| P0 / P1 | 0 / 2 | **0 / 0** | 0 / 0 |
| axe (violaciones) | — | **0** | 0 |
| `detect --json` sobre los templates | 0 | **0** | no sumar |

- **Critique (DESPUÉS).** Visibilidad 3, mundo real 3, control 4, consistencia 3, prevención 3, reconocimiento 4, flexibilidad 3, estética 3, recuperación 4 y ayuda 3. Lo que más subió:
  - reconocimiento: errores visibles sin foco, check en la elegida, búsqueda resaltada y tooltips;
  - recuperación: título, detalle y "Reintentar"; el foco va al primer inválido;
  - control: el aviso se pausa y se cierra, los filtros tienen cruz y Esc cierra la lista y la hoja.
- **Audit (DESPUÉS).** Accesibilidad 4, rendimiento 4, theming 4, responsive 3 e integridad 3. El 4 de accesibilidad dependía de D10 y D11 (ninguno incumple un criterio AA, pero una lectura estricta los contaría): los dos se corrigieron.
- **Mediciones del DESPUÉS:**
  - el aviso de error dura 8 s sin el mouse, sigue con el mouse encima y se va 8,5 s después de salir; la cruz lo cierra en 256 ms;
  - en alto contraste oscuro, textos de 14,25:1 a 21:1, íconos de 8,75:1 a 12,76:1 y bordes de aviso, diálogo y lista de 8,27:1;
  - en violeta oscuro, el check da 5,58:1 y los íconos, de 5,52:1 a 9,65:1.
- **Después del DESPUÉS** se corrigieron D1, D2 y D4 a D11, y lo que faltaba de F15, cada uno con su comprobación en el e2e cuando era medible. No se volvió a puntuar.

### Hallazgos del ANTES

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S13-F1 | La lista de la categoría no se abría con la página a mitad de desplazamiento | P1 | Corregido | El encabezado que se compacta y el scroll anchoring generaban un evento `scroll` por cuadro, y `hideOnParentScroll` cerraba la lista. `overflow-anchor: none` en los ancestros del encabezado. e2e (0 eventos en 500 ms y la lista abierta). |
| S13-F2 | El aviso de error no se pausaba ni se cerraba (WCAG 2.2.1) | P1 | Corregido | `avisar()` maneja el tiempo: pausa con mouse o foco y cruz "Cerrar aviso" (M1). e2e. |
| S13-F3 | Los mensajes de validación solo se veían con el foco | P2 | Corregido | `configurarValidacion()` copia el texto a un `<p class="cc-campo-error">` en el flujo (M4). |
| S13-F4 | El globo de validación tapaba el campo siguiente y a 390 salía del panel | P2 | Corregido | Mensaje en el flujo, a 6 px del campo; el globo queda solo en las grillas. |
| S13-F5 | El error de descarga perdía qué había fallado | P2 | Corregido | `avisoDeError()`: título genérico, detalle de la API y "Reintentar" (M1 y M2). |
| S13-F6 | El diálogo de borrar no tenía ícono, mezclaba la consecuencia y no pedía el nombre | P2 | Corregido | `confirmar()` con `tono`, `consecuencia` y `escribir` (M3). El título cortado que apareció después es D1. |
| S13-F7 | La lista era la de fábrica: opciones de 24 px, sin check ni borde | P2 | Corregido | C2: 36 px, check, borde, 4 px del campo y radio 10. |
| S13-F8 | A 390, la lista de la categoría cortaba los nombres | P2 | Corregido | Hoja inferior con opciones de 44 px (C5); en escritorio los nombres pasan a dos renglones. |
| S13-F9 | El editor de la categoría mostraba "SinClasificar" (el código) | P2 | Corregido (con D5) | Estaba fuera de alcance, pero rompía la búsqueda (D5). Con un concepto sin clasificar, el editor arranca vacío, con "Elegí una categoría" (`prepararEditorCategoria`). |
| S13-F10 | Chips de Roles de 15 px con texto de 10 px | P2 | Corregido | C6: 24 px, 12 px, radio 6 y cruz de B1. |
| S13-F11 | Alertas en línea dispersas: 8 clases, tintes distintos y roles mezclados | P2 | Corregido | `cc-alerta` única (M5). El `status` del panel de liquidación queda como decisión: no interrumpe al abrir. |
| S13-F12 | "Seleccionar Todo" en el tag box de Roles | P2 | Fuera de alcance | Anotado para otro spec. |
| S13-F13 | Sin estado de trabajo en descargas, borrados y "Enviar prueba" | P2 | Corregido | `cc-boton-estado` en la tabla de B2, con `aria-busy` y el foco conservado. |
| S13-F14 | Botones de solo ícono sin tooltip | P2 | Corregido | `activarTooltips()` (B3). |
| S13-F15 | El toast no tenía ícono y a 390 tenía márgenes desparejos | P3 | Corregido | Ícono por tipo (M1); a 390 el DESPUÉS medía 22 y 10 px, y ahora la pila va a 16 px de los bordes. |
| S13-F16 | La búsqueda no resaltaba la coincidencia | P3 | Corregido | `mark.cc-coincidencia` (C3), también en la hoja. |
| S13-F17 | Botones internos de fábrica y filtros sin cruz | P3 | Corregido | B1 (28 px, radio 6, giro del chevron) y C4. El glifo de la cruz se unificó en D7. |
| S13-F18 | Íconos fuera de la tabla B4 | P3 | Corregido | "Cambiar archivo" → `upload`, "Enviar una de prueba" → `send`. "Instalar app" y los ejemplos conservan los suyos (documentado en el spec). |
| S13-F19 | No había versión visible | P3 | Corregido | `v1.13.0` en el sidebar, el rail, el cajón y Mi cuenta › App (V3 y V4). |
| S13-F20 | A 390, el diálogo iba de borde a borde | P3 | Fuera de alcance | Anotado para otro spec. |
| S13-F21 | A 390, `usuario-panel` dejaba poco alto útil | P3 | Fuera de alcance | Anotado para otro spec. |

### Hallazgos del DESPUÉS

| N° | Hallazgo | Sev. | Estado | Acción o motivo |
| --- | --- | :---: | --- | --- |
| S13-D1 | El título de los diálogos con ícono quedaba cortado ("Borrar" en vez de "Borrar cliente"): DevExtreme mide el `max-width` del título antes de que `confirmar()` le sume el ícono | P2 | Corregido | `max-width: none` en el título de `.cc-dialogo`. El e2e mira que ningún elemento que recorta desborde, en los 8 diálogos. |
| S13-D2 | El tooltip de la versión tapaba "Contraer menú" y se quedaba con el primer clic | P2 | Corregido | La versión pide el tooltip a la derecha (`data-cc-tooltip-lado="derecha"`) y mide solo el texto (`width: fit-content`). e2e: el centro del botón queda libre y el primer clic contrae. |
| S13-D3 | El mensaje del campo Cliente fuera del `aria-describedby` | — | Descartado | Error de medición: el mensaje sí está. |
| S13-D4 | Con un panel abierto, la pila de avisos quedaba sobre el sidebar | P3 | Corregido | `right: min(808px, 100vw - 664px)` (y `508px` con usuario o cliente): sin pasar el borde del sidebar. Donde no entra al costado, tapa el borde izquierdo del panel, lejos de su pie. e2e. |
| S13-D5 | En escritorio, lo que se escribía en la categoría se sumaba al valor ("SinClasificarret") | P2 | Corregido | La causa era F9: `SinClasificar` no está entre las asignables, así que el editor no encontraba el ítem. Arranca vacío para un concepto sin clasificar; con otra categoría, `selectTextOnEditStart` deja el texto elegido. "Sin resultados para «…»." pasa a dos renglones. e2e en Revisión y en el panel. |
| S13-D6 | La hoja con búsqueda cambiaba de alto al filtrar | P3 | Corregido | Alto fijo (70 dvh) cuando tiene búsqueda. |
| S13-D7 | Dos glifos para limpiar: ⊗ en los filtros y × en la búsqueda | P3 | Corregido | `icon: 'close'` en `botonesFiltro()`. "Limpiar filtros" sigue con `clear`. |
| S13-D8 | En alto contraste, el borde de las alertas daba 1,9:1 y 2,32:1 | P3 | Corregido | En `_alto-contraste.scss`, el borde de `cc-alerta` toma el color pleno del tipo. El criterio de bordes se lee con K2: los bordes de superficie de M1 y C2 son decorativos (`--border-color`), y el 4,5:1 del alto contraste vale para lista, hoja, avisos, diálogos y alertas. |
| S13-D9 | "Listo" de la hoja del tag box quedaba fuera del sistema (43 × 24 px, esmeralda) | P3 | Corregido | `cc-combo-hoja-listo`: el primario de `_botones.scss`, con 44 px de alto en la hoja. |
| S13-D10 | Las reglas de la contraseña salían del `aria-describedby` mientras el campo era inválido (venía de antes) | P3 | Corregido | `mantenerDescripcion()` en los dos campos de contraseña de `usuario-panel`. |
| S13-D11 | A 390, el error de guardado de `usuario-panel` quedaba fuera de la vista | P2 | Corregido | `cc-alerta` con `[aLaVista]="true"` se desplaza a la vista al aparecer (usuario y cliente). |

Observaciones menores del DESPUÉS, sin cambios en este spec:
- el selector de cliente del cajón mide 24 px de alto (viene del SPEC 09);
- en oscuro, los chips de Roles son más oscuros que el campo;
- la cruz de los chips no tiene nombre accesible (se borran con Retroceso, como en DevExtreme);
- el error de guardado de los paneles no tiene título, a diferencia de los avisos.
