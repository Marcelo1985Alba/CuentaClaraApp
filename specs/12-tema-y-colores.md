# SPEC 12 — Tema y colores

> **Estado:** Implementado
> **Depende de:** SPEC 02, SPEC 04, SPEC 05, SPEC 06, SPEC 09, SPEC 10, SPEC 11
> **Fecha:** 2026-12-12
> **Objetivo:** Que cada usuario elija el modo (claro, oscuro o según el sistema), el alto contraste y un color de acento, que el administrador le dé un color a cada cliente, y que todo se guarde en la cuenta y se aplique al instante.

## Por qué existe este spec

Hoy el tema es una sola cosa: claro u oscuro.

- **Modo.** El botón de luna o sol del toolbar alterna entre los dos. La elección vive en `localStorage['app-theme']`, solo en ese dispositivo. Nadie sigue a `prefers-color-scheme`: quien nunca eligió ve la app en claro aunque su sistema esté en oscuro.
- **Contraste.** No hay un tema de alto contraste. Solo están las reglas de `forced-colors` de `_accesibilidad.scss`.
- **Acento.** Es siempre esmeralda, y no se puede cambiar con una variable CSS:
  - DevExtreme Fluent compila el acento como un color fijo. En su CSS de fábrica (`dx.fluent.blue.light.compact.css`, 723 KB), el azul de Fluent aparece 94 veces y `var(--dx-color-primary)` ninguna.
  - Compilar el tema de CuentaClara (`dx-theme-light.scss`) tarda 9,7 s y da 899 KB.
  - Con 6 acentos por 2 modos, más 2 temas de alto contraste, serían 14 bundles: minutos más en cada `ng serve` y en cada build, y la PWA precargaría los 14.
- **Clientes.** El Admin solo distingue en qué cliente opera por el nombre en el selector del toolbar.

En las preguntas, el usuario eligió:
- las 4 partes: modo "Según el sistema", acento elegible, colores por cliente y alto contraste, todo en **un solo spec**;
- la preferencia **en la cuenta**, con una caché local para la pantalla de carga;
- elegir en **Mi cuenta** (sección nueva "Apariencia") y en el **toolbar** (un menú con los 3 modos);
- que quien nunca eligió vea la app **según el sistema**;
- que el color del cliente sea el **predeterminado de sus usuarios**, que pueden elegir otro;
- que el **Admin vea la app con el color del cliente** mientras opera como ese cliente;
- el alto contraste como un **interruptor que se combina** con claro, oscuro o sistema.

Las 899 vulnerabilidades que avisa GitHub en las dependencias de `main` quedan para un spec propio.

## Alcance

**Incluido:**

Preferencias
- **P1 — Qué se elige.**
  - **Modo:** `Claro`, `Oscuro` o `Sistema`. `Sistema` sigue a `prefers-color-scheme` y cambia en vivo, sin recargar.
  - **Alto contraste:** `null` (según el sistema: `prefers-contrast: more`, también en vivo), `true` o `false`. Se combina con el modo.
  - **Acento:** `null` (predeterminado) o uno de los 6 de A1.
  - Quien nunca eligió tiene `Sistema`, `null` y `null`.
- **P2 — Acento efectivo.** Es el primero que corresponda:
  1. con alto contraste, ninguno: se usa el acento fijo del tema de alto contraste (C1);
  2. Admin con un cliente elegido que tiene color: el color de ese cliente;
  3. el acento que eligió el usuario;
  4. usuario de un cliente con color: el color de su cliente;
  5. esmeralda.

  El acento propio del Admin vale en "Todos los clientes" y con un cliente sin color. Al volver a "Todos", vuelve el suyo.
- **P3 — En la cuenta.**
  - `Users` suma `AparienciaModo`, `AparienciaAcento` y `AparienciaAltoContraste`, nullables. `AparienciaModo` en `null` significa que la cuenta nunca guardó una apariencia.
  - `PUT /api/Users/me/apariencia` la guarda (E2).
  - El login y `GET /api/Users/me` la devuelven en `UserDto.apariencia`, junto con `clienteAcento` (E3).
- **P4 — Caché local.**
  - `localStorage['cc-apariencia']` guarda las preferencias del último usuario del dispositivo (ver "Modelo de datos"). La lee la pantalla de carga antes de que arranque Angular (I5).
  - **Migración:** si no existe y `app-theme` vale `dark` o `light`, se crea con `Oscuro` o `Claro`, `pendiente: { usuarioId: null }`, y se borra `app-theme`.
  - El logout la conserva, como hoy `app-theme`.
  - Si otra pestaña la cambia, esta se entera por el evento `storage` y aplica el cambio.
- **P5 — Al entrar y en `/me`.**
  - Si la caché tiene `pendiente` del mismo usuario (o con `usuarioId: null`), la caché gana: se manda con el PUT y, si responde bien, se quita `pendiente`.
  - Si no, gana la cuenta, que reemplaza a la caché.
  - Con la cuenta en `null` y sin `pendiente`, se aplican los valores por defecto (P1) y no se escribe nada en la cuenta.
- **P6 — Guardar un cambio.**
  - Se aplica al instante y se escribe en la caché. El PUT va de fondo.
  - Si el PUT falla, la caché queda con `pendiente: { usuarioId }`, y aparece `avisar('No se pudo guardar la apariencia en tu cuenta. Quedó en este dispositivo.', 'aviso')`. Se reintenta en el próximo ingreso o `/me` (P5).
  - Si llegan varios cambios seguidos, solo se manda el último (300 ms de espera).

Acentos
- **A1 — Los 6 acentos.** El primero es el de la marca y el predeterminado.

  | Id | Nombre | Claro: relleno | Claro: texto y hover | Oscuro: acento | Oscuro: hover |
  | --- | --- | --- | --- | --- | --- |
  | `esmeralda` | Esmeralda | `#059669` | `#047857` | `#34D399` | `#6EE7B7` |
  | `cian` | Cian | `#0891B2` | `#0E7490` | `#22D3EE` | `#67E8F9` |
  | `azul` | Azul | `#2563EB` | `#1D4ED8` | `#60A5FA` | `#93C5FD` |
  | `indigo` | Índigo | `#4F46E5` | `#4338CA` | `#818CF8` | `#A5B4FC` |
  | `violeta` | Violeta | `#7C3AED` | `#6D28D9` | `#A78BFA` | `#C4B5FD` |
  | `grafito` | Grafito | `#64748B` | `#475569` | `#94A3B8` | `#CBD5E1` |

  Contrastes medidos:
  - **Claro.** El relleno da entre 3,36:1 y 6,29:1 sobre el fondo `#F1F5F9` y sobre el blanco. El texto da entre 5,36:1 y 7,90:1 sobre el blanco, igual que el blanco sobre él.
  - **Oscuro.** El acento da entre 5,98:1 y 11,16:1 sobre `#0F172A` y `#020617`.
- **A2 — Qué sigue al acento efectivo:**
  - el anillo de foco;
  - la selección:
    - la barra de la fila elegida (SPEC 10, G6);
    - el ítem activo y el indicador del sidebar (`--cc-acento-sobre-marino`, el valor oscuro del acento; desde el ajuste "Sidebar que sigue el tema", en claro, `--accent-color`);
    - los segmentos y las pestañas activas;
  - los editores enfocados, las casillas, los switches y los radios marcados;
  - los enlaces y textos de acento (`--accent-color`);
  - el fondo de las iniciales de `user-avatar` y `form-photo` (el texto del acento en claro, en los dos modos, con letras blancas);
  - el contador de la campana.
- **A3 — Qué no cambia con el acento:**
  - la marca: logo, pantalla de carga, `/auth/*` (incluido el botón "Iniciar sesión" con su borde vivo), aurora y `#/cookies`;
  - el botón primario azul marino (SPEC 10);
  - el esmeralda de `cc-boton-estado` en `exito`, que es el color del éxito;
  - los colores con significado: éxito, error y el ámbar de los pendientes, y los chips de tipo, rol, estado y acción;
  - la paleta de gráficos (`viz-palette.ts`) y los colores de cada procesadora en los KPIs.

Motor de temas
- **T1 — Generador** `tools/temas/generar.mjs` (`npm run temas`, con `sass` del repo):
  - Compila DevExtreme Fluent compact una vez por acento y modo (12 compilaciones). Usa una plantilla en memoria con la misma lista de módulos y la misma configuración que hoy tienen `dx-theme-light.scss` y `dx-theme-dark.scss`, que se borran.
  - En cada modo compara los CSS de los 6 acentos:
    - la estructura tiene que ser idéntica: solo cambian valores de color;
    - cada color que varía entre acentos pasa a `var(--cc-dx-a<N>)`, con una variable por cada combinación distinta de valores.
  - Escribe `src/app/theme/generado/dx-light.css` y `dx-dark.css`. Cada uno tiene:
    - el CSS de Fluent con las variables;
    - un bloque `:root` con los valores de esmeralda;
    - un bloque `html[data-acento="<id>"]` por cada uno de los otros 5 acentos.
  - Escribe `dx-light-contrast.css` y `dx-dark-contrast.css`, compilados con la paleta de alto contraste (C1), sin variables.
  - **Verificación:** reemplazar las variables por los valores de cada acento tiene que dar exactamente el CSS compilado con ese acento (12 de 12). Si no da, falla sin escribir nada.
  - Falla también si los ids de `$cc-acentos` (`_palette.scss`), de `ACENTOS` (`core/apariencia/acentos.ts`) y del enum `Acento` (C#) no son los mismos y en el mismo orden (sin distinguir mayúsculas).
  - `npm run temas -- --verificar` genera en memoria y falla si algún archivo cambiaría. Dos corridas seguidas no dejan cambios.
  - Los 4 CSS generados se versionan y no se editan a mano. Se regeneran al cambiar `_palette.scss` o la versión de DevExtreme.
- **T2 — Bundles** (`angular.json`):

  | Bundle | Archivos | `inject` |
  | --- | --- | --- |
  | `theme-light` | `generado/dx-light.css` + `variables-light.scss` | sí |
  | `theme-dark` | `generado/dx-dark.css` + `variables-dark.scss` | sí |
  | `theme-light-contrast` | `generado/dx-light-contrast.css` + `variables-light-contrast.scss` | no |
  | `theme-dark-contrast` | `generado/dx-dark-contrast.css` + `variables-dark-contrast.scss` | no |

  - Angular ya no compila el SCSS de DevExtreme: solo los tokens propios.
  - En `ngsw-config.json`, los dos de alto contraste van en un grupo `temas-contraste` (`installMode: lazy`), declarado antes de `app`. Instalar la PWA no los descarga.
- **T3 — Tokens propios por acento.**
  - `variables-mixin.scss` publica, en `:root` (esmeralda) y en `html[data-acento="<id>"]`:
    - `--accent-color` (el texto del acento, como hoy);
    - `--cc-acento` y `--cc-acento-hover`;
    - `--cc-acento-relleno` (fondo con texto blanco);
    - `--cc-acento-sobre-marino`;
    - `--cc-muestra-<id>` (las muestras de I2 e I3; están siempre, para cualquier acento elegido).
  - Se reemplazan los esmeraldas escritos a mano que siguen al acento (A2):
    - `user-avatar.component.scss` y `form-photo.component.scss` (`#047857`);
    - `$activo` de `_navegacion.scss`;
    - el respaldo `#059669` de `--cc-borde-vivo-1` en `_motion.scss`;
    - las reglas de foco y selección de `_accesibilidad.scss`, `_botones.scss` y `_grillas.scss` que usan `palette.cc(..., "accent")` o `palette.$cc-primary*`.
  - Lo que no sigue al acento (A3) queda como está.
- **T4 — Atributos en `<html>`.**
  - `data-tema="claro|oscuro"`: el modo ya resuelto.
  - `data-contraste="alto"`: solo con alto contraste.
  - `data-acento="<id>"`: el efectivo (P2), siempre presente.
  - Queda activo uno solo de los 4 bundles.
- **T5 — Cambio sin parpadeo.**
  - Cambiar el acento solo cambia `data-acento`: no hay descarga.
  - Para pasar a un bundle `inject: false` que todavía no se cargó, se crea su `<link>`, se espera el `load` y recién entonces se desactiva el anterior.
  - El tema de los gráficos de DevExtreme se refresca como hoy (`currentTheme` / `refreshTheme`), en claro u oscuro.
- **T6 — `<meta name="theme-color">`** sigue a la superficie: `#FFFFFF` en claro, `#0F172A` en oscuro, `#FFFFFF` en claro de alto contraste y `#000000` en oscuro de alto contraste. El `theme_color` del manifest no cambia.

Alto contraste
- **C1 — Paleta.** `$cc-modes` suma `light-contrast` y `dark-contrast`, con todas las claves de los modos actuales (incluidas las `boton-*` del SPEC 10).

  | Clave | Claro alto contraste | Oscuro alto contraste |
  | --- | --- | --- |
  | `bg` / `surface` | `#FFFFFF` / `#FFFFFF` | `#000000` / `#000000` |
  | `text` | `#000000` (21:1) | `#FFFFFF` (21:1) |
  | `label` / `icon` | `#374151` (10,31:1) | `#D1D5DB` (14,25:1) |
  | `border` | `#4B5563` (7,56:1) | `#9CA3AF` (8,27:1) |
  | `accent` / `accent-text` | `#1E40AF` (8,72:1; blanco encima 8,72:1) | `#FACC15` (13,71:1; negro encima 13,71:1) |
  | `danger-text` | `#991B1B` (8,31:1) | `#FCA5A5` (11,06:1) |
  | `success-text` | `#14532D` | `#86EFAC` |
  | `boton-primario` / `-texto` | `#000000` / `#FFFFFF` | `#FFFFFF` / `#000000` |

  El resto de las claves `boton-*` se derivan de esta tabla y cumplen las reglas de C2.
- **C2 — Reglas** (`theme/styles/_alto-contraste.scss`, mixin `reglas($mode)` incluido solo en los dos modos de alto contraste):
  - el texto tiene un contraste de 7:1 o más;
  - los bordes de los editores, botones secundarios, tarjetas, paneles y separadores de grilla, 4,5:1 o más, con 1 px;
  - el foco mide 3 px (2 px en los otros temas), en el acento de alto contraste;
  - no hay transparencias: sin `backdrop-filter` en el toolbar ni vidrio en `/auth/*`;
  - el sidebar es plano, sin aurora ni grano: negro con texto blanco y el indicador en `#FACC15` en oscuro (en claro, blanco con texto negro y el indicador en `#1E40AF`, desde el ajuste "Sidebar que sigue el tema");
  - los enlaces van subrayados;
  - el hover de fila es el texto al 10 %, y la fila elegida lleva la barra de 3 px en el acento;
  - los chips llevan el texto en el color de texto (`#000000` / `#FFFFFF`) sobre su tinte, con un borde de 1 px en el color del tipo.
- **C3 — En `/auth/*`:** el panel del formulario va en alto contraste. El panel de marca queda marino, sin aurora, sin grano y sin la escena animada.
- **C4** — Las reglas de `forced-colors: active` no cambian, y le ganan a todo.

Interfaz
- **I1 — Menú del toolbar.** `theme-switcher` pasa a ser el botón "Apariencia":
  - El ícono es `sun` o `moon`, según el modo resuelto.
  - Lleva `aria-label` "Apariencia", `aria-haspopup="menu"` y `aria-expanded`.
  - El menú sigue el patrón del menú de usuario (`user-menu-section`):
    - "Claro", "Oscuro" y "Según el sistema", con `role="menuitemradio"` y `aria-checked`;
    - un separador;
    - "Más opciones de apariencia", que lleva a `/mi-cuenta?seccion=apariencia` y hace scroll hasta la sección.
  - Con el teclado: las flechas se mueven entre las opciones, Enter y Espacio eligen, y Esc cierra y devuelve el foco al botón.
- **I2 — Mi cuenta, sección "Apariencia".**
  - Es el componente `components/library/apariencia-ajustes`, entre "Notificaciones" y "App".
  - **Modo:** 3 tarjetas con una miniatura del tema hecha con CSS, en un `role="radiogroup"` que se recorre con las flechas.
  - **Alto contraste:** `dx-radio-group` con "Según el sistema", "Activado" y "Desactivado".
  - **Acento:**
    - Es un `radiogroup` de muestras de 32 px, con el nombre visible debajo de cada una: el color no es la única pista.
    - La primera opción (`null`) dice "Predeterminado (Esmeralda)" o, para el usuario de un cliente con color, "El de tu empresa (\<nombre del color\>)".
    - Con alto contraste, las muestras siguen elegibles y aparece la nota "Con alto contraste se usa un acento fijo. Tu elección vuelve al desactivarlo.".
    - Para el Admin, la nota "Cuando operás como un cliente con color, la app usa el color de ese cliente.".
  - Cada cambio se guarda solo (P6): no hay botón "Guardar" ni aviso de éxito.
  - Los radios son elementos nativos con estilo propio, no widgets de DevExtreme: deshabilitarlos o pasarlos a solo lectura no les quita el foco (SPEC 11).
- **I3 — Color del cliente.**
  - `cliente-panel` suma el campo "Color" al crear y al editar: "Sin color" y las 6 muestras, con el mismo `radiogroup` de I2. Al ver un cliente, la ficha muestra el punto y el nombre del color.
  - La grilla de Clientes muestra un punto de 10 px con el color, antes del nombre.
  - El selector de cliente muestra el mismo punto en el campo y en cada opción.
  - Los puntos llevan `aria-hidden="true"` y un borde de 1 px en `--cc-boton-borde-fuerte`.
  - Si el Admin cambia el color del cliente elegido, la app lo aplica al instante (`ClienteSeleccionadoService` actualiza el acento, como hoy el nombre).
- **I4 — `IClienteElegido`** suma `acento`. Lo guardan `cc-admin-cliente` y la lista del selector (`GET /api/Clientes` lo trae, E4).
- **I5 — Pantalla de carga.**
  - El script inline que escribe `tools/brand/generate.mjs` lee `cc-apariencia` (o `app-theme` si todavía no existe).
  - Resuelve `Sistema` con `matchMedia` y pone `data-tema` y `data-contraste` en `#cc-splash`.
  - Con alto contraste, el fondo es `#FFFFFF` o `#000000`. El logo no cambia.
  - `npm run brand` solo cambia ese bloque de `index.html`.

API
- **E1 — Modelo.**
  - Enums `ModoApariencia` y `Acento` en `Domain/Entities/Apariencia`, guardados como texto (`nvarchar(16)`), como los demás enums.
  - `AppUser` suma `AparienciaModo`, `AparienciaAcento` y `AparienciaAltoContraste`, y `Cliente` suma `Acento`. Todos son nullables.
  - Una migración, `Apariencia`, sin datos: todos quedan en `null`.
- **E2 — `PUT /api/Users/me/apariencia`.**
  - Lleva `[Authorize]` sin rol: cualquier sesión.
  - Body `AparienciaDto`; responde 200 con el `AparienciaDto` guardado y el mensaje "Apariencia guardada.".
  - Un `modo` faltante o un valor de enum desconocido dan 400.
  - No deja nada en el registro de acciones: es una preferencia, no un dato del cliente.
  - El test de permisos por reflexión (`CuentaClara.Tests/Seguridad`) suma la acción.
- **E3 — `UserDto`** suma `apariencia` (`null` si la cuenta nunca la guardó) y `clienteAcento`. Los traen el login y `GET /api/Users/me`, y `UserRepository` los lee en la misma consulta que `ClienteNombre`.
- **E4 — Clientes.**
  - `GuardarClienteDto` y `ClienteResumenDto` (y por herencia `ClienteDto`) suman `acento`.
  - El alta y la edición lo guardan, y el `ClienteEditado` del registro lo incluye como cualquier otro campo.
  - Un valor desconocido da 400.
  - Los textos de los mensajes van en `MensajesClientes`.

Proceso con Impeccable
- **M1 — Antes.** `critique` y `audit` de Mi cuenta y del toolbar, en claro y oscuro, a 1440×900 y 390×844, con capturas en el scratchpad de la sesión.
- **M2 — Después.**
  - `polish` de "Apariencia", del menú del toolbar y del campo "Color".
  - `audit` de las 7 pantallas del SPEC 10, en claro y oscuro de alto contraste y en violeta oscuro (para encontrar esmeraldas que quedaron).
  - `detect --json` de los templates tocados.
- **M3 — Registro.** Sección "SPEC 12" en `docs/impeccable/auditoria.md`.

Ramas
- **R1 — Al terminar.** Integrar `spec-12-tema-y-colores` a `main` como los specs anteriores, hacer `git push` y borrar la rama local y la remota (si se publicó). Al final, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.

Documentación
- **D1 — `docs/diseno/tema-y-colores.md`:**
  - preferencias y prioridad del acento;
  - qué sigue al acento y qué no;
  - tokens nuevos;
  - cómo agregar un acento: `_palette.scss`, `acentos.ts`, el enum `Acento` y `npm run temas`;
  - cuándo correr `npm run temas`;
  - reglas del alto contraste.
- **D2 — `CLAUDE.md`:**
  - sección "Tema y colores (SPEC 12)";
  - en "Diseño y movimiento", los bundles y los atributos de `<html>`;
  - en "Consentimiento y analítica", que el logout conserva `cc-apariencia` y que `app-theme` ya no existe;
  - en "Comandos", `npm run temas`.
- **D3 — `docs/operacion/clientes.md`:** el campo "Color" y su efecto en los usuarios del cliente y en el Admin.

**Fuera de alcance (para specs futuros):**

- Las 899 vulnerabilidades de las dependencias de `main` (spec propio).
- Un color libre (cualquier hex) o un logo por cliente: la marca blanca completa.
- Cambiar los colores de la marca: logo, pantalla de carga, `/auth/*`, aurora, borde vivo y `#/cookies`.
- La paleta de gráficos y los colores con significado (procesadoras, tipos, estados, roles, éxito, error y pendientes).
- La densidad, el tamaño de letra y la fuente.
- Una animación al cambiar de tema.
- Elegir el tema en `/auth/*`, programarlo por horario o por idioma.
- Eventos de analítica del cambio de apariencia.
- Las pantallas de la plantilla (`crm-*`, `planning-*`, `analytics-*`).
- Publicar en Azure (con la migración `Apariencia`): se hace cuando el usuario lo pida, con `tools/despliegue/publicar-azure.ps1`.

## Modelo de datos

```csharp
// Domain/Entities/Apariencia/ModoApariencia.cs
public enum ModoApariencia { Claro, Oscuro, Sistema }

// Domain/Entities/Apariencia/Acento.cs — mismos ids y orden que $cc-acentos y ACENTOS
public enum Acento { Esmeralda, Cian, Azul, Indigo, Violeta, Grafito }

// Infrastructure/Models/AppUser.cs (columnas nuevas de Users) y Domain/Entities/ApplicationUser.cs
public ModoApariencia? AparienciaModo { get; set; }      // null: la cuenta nunca guardó una apariencia
public Acento? AparienciaAcento { get; set; }            // null: predeterminado (P2)
public bool? AparienciaAltoContraste { get; set; }       // null: según el sistema
// ApplicationUser suma además (leído con el cliente, como ClienteNombre):
public Acento? ClienteAcento { get; set; }

// Domain/Entities/Clientes/Cliente.cs (columna nueva de Clientes)
public Acento? Acento { get; set; }                      // null: sin color

// Application/DTOs/AparienciaDto.cs
public class AparienciaDto
{
    public ModoApariencia Modo { get; set; }             // obligatorio en el PUT
    public Acento? Acento { get; set; }
    public bool? AltoContraste { get; set; }
}

// UserDto suma:            AparienciaDto? Apariencia; Acento? ClienteAcento
// GuardarClienteDto y ClienteResumenDto suman: Acento? Acento
```

En JSON los enums viajan como texto (`"Sistema"`, `"Violeta"`), por el `JsonStringEnumConverter` que ya existe.

```ts
// core/apariencia/apariencia.ts
export type ModoApariencia = 'Claro' | 'Oscuro' | 'Sistema';
export type IdAcento = 'Esmeralda' | 'Cian' | 'Azul' | 'Indigo' | 'Violeta' | 'Grafito';

export interface IApariencia {
  modo: ModoApariencia;
  acento: IdAcento | null;
  altoContraste: boolean | null;
}

// localStorage['cc-apariencia']
export interface AparienciaGuardada extends IApariencia {
  v: 1;
  pendiente?: { usuarioId: string | null };   // cambios que no llegaron a la cuenta (P5, P6)
}

// Lo que se aplica (T4)
export interface AparienciaResuelta {
  tema: 'claro' | 'oscuro';
  altoContraste: boolean;
  acento: IdAcento;                            // el efectivo (P2)
}

// core/apariencia/acentos.ts — ids en el orden de $cc-acentos; nombres con $localize
export const ACENTOS: readonly { id: IdAcento; nombre: string }[];
```

```ts
// core/apariencia/apariencia.service.ts — reemplaza a services/theme.service.ts
@Injectable({ providedIn: 'root' })
export class AparienciaService {
  readonly preferencias$: Observable<IApariencia>;
  readonly resuelta$: Observable<AparienciaResuelta>;
  readonly oscuro$: Observable<boolean>;           // reemplaza a ThemeService.isDark
  aplicarDeCuenta(usuario: IUsuario): void;        // login y /me (P5)
  cambiar(cambio: Partial<IApariencia>): void;     // I1, I2 (P6)
}
```

```scss
// theme/styles/_palette.scss
$cc-acentos: (
  "esmeralda": ("light": ("accent": #059669, "accent-hover": #047857, "accent-text": #047857),
                "dark":  ("accent": #34d399, "accent-hover": #6ee7b7, "accent-text": #34d399)),
  // ... cian, azul, indigo, violeta, grafito (tabla de A1)
);
// $cc-modes suma "light-contrast" y "dark-contrast" (C1).
```

- Archivos nuevos de estilos:
  - `theme/styles/variables-light-contrast.scss` y `variables-dark-contrast.scss`;
  - `theme/styles/_alto-contraste.scss`;
  - `theme/generado/*.css` (generados, T1).
- Atributos de `<html>`: `data-tema`, `data-contraste` y `data-acento` (T4).
- Variables CSS nuevas:
  - `--cc-acento`, `--cc-acento-hover`, `--cc-acento-relleno`, `--cc-acento-sobre-marino` y `--cc-muestra-<id>`;
  - `--cc-dx-a<N>`, internas de los CSS generados.
- `ThemeService` desaparece. Sus usos pasan a `AparienciaService`: `app.component.ts`, `app-header`, `single-card`, `theme-switcher` y el índice de `services/`. `status-select-box` (de la plantilla) usa `current()` de `devextreme/ui/themes` directo, en lugar de `isFluent()`.

## Plan de implementación

Cada paso deja `npm start` funcionando y el e2e en verde.

1. **Antes (M1).** `critique` y `audit` de Mi cuenta y del toolbar, con capturas. Se mide cuánto tardan `npm run build` (con `SITE_URL`) y el arranque de `ng serve`.
2. **Paleta.** `$cc-acentos` y los modos `light-contrast` / `dark-contrast` en `_palette.scss`. Todavía no los usa nadie.
3. **Generador (T1) con esmeralda.**
   - `tools/temas/generar.mjs`, `npm run temas` y los 4 CSS generados.
   - `angular.json` pasa a los CSS generados (T2) y se borran `dx-theme-*.scss`.
   - La app se ve igual que antes: con esmeralda, el CSS resuelto es el mismo.
4. **Tokens por acento (T3)** en `variables-mixin.scss`, y reemplazo de los esmeraldas escritos a mano. Sin `data-acento`, todo sigue en esmeralda.
5. **Alto contraste (C1–C4).** `variables-*-contrast.scss`, `_alto-contraste.scss`, los bundles `inject: false` y el grupo `temas-contraste` de `ngsw-config.json`. Se prueba poniendo los atributos a mano.
6. **Motor en el front (P1, P2, P4, T4–T6).**
   - `core/apariencia/` y `AparienciaService` (con `matchMedia`, el evento `storage` y la migración de `app-theme`).
   - Se borra `ThemeService` y se actualizan sus usos.
   - El botón del toolbar sigue alternando entre claro y oscuro hasta el paso 9.
7. **Pantalla de carga (I5).** Generador de `tools/brand` y `npm run brand`.
8. **API (E1–E4).**
   - Enums, columnas, migración `Apariencia`, DTOs, `PUT /api/Users/me/apariencia`, `UserDto` y Clientes.
   - Tests xUnit en `CuentaClara.Tests/Apariencia/`:
     - guardar y leer la apariencia;
     - 400 con un valor desconocido;
     - `/me` con `clienteAcento`;
     - acento del cliente en el alta y la edición;
     - el PUT de otro usuario no existe (siempre es el de la sesión);
     - permisos por reflexión.
9. **Persistencia y prioridad en el front (P3, P5, P6, I4).**
   - `IUsuario` suma `apariencia` y `clienteAcento`, y `IClienteElegido` suma `acento`.
   - La subida de `pendiente` y el acento del cliente elegido por el Admin.
   - `e2e/support.ts` mockea `PUT /api/Users/me/apariencia` (devuelve el body), así los e2e existentes no reciben avisos.
10. **Interfaz (I1–I3).** Menú del toolbar, sección "Apariencia", campo "Color" de `cliente-panel`, y los puntos en la grilla de Clientes y en el selector.
11. **i18n:** `npm run extract-i18n`, traducir en y pt, `npm run i18n:check`.
12. **e2e:** `e2e/apariencia.spec.ts` (ver Criterios) y `npm run e2e` completo. Después, `npm run e2e:pwa`.
13. **Después (M2).** `polish`, `audit` y `detect`, hasta llegar a las metas.
14. **Prueba real local.**
    - La API y un solo `ng serve` (`https://localhost:4200`) contra la base de desarrollo, con `qa.admin` y `qa.usuario`.
    - Se recorren los 3 modos, el alto contraste, un acento distinto y el color de un cliente.
    - Al terminar se deja la apariencia de los dos usuarios y el color del cliente como estaban.
15. **Documentación (M3, D1–D3).**
16. **Ramas (R1).**

## Criterios de aceptación

Preferencias y persistencia
- [x] Sin `cc-apariencia` ni `app-theme`, con `prefers-color-scheme: dark`, la app abre con `data-tema="oscuro"` y el bundle `theme-dark` activo. Con `light`, en claro.
- [x] Con el modo `Sistema`, cambiar `prefers-color-scheme` con la app abierta cambia el tema sin recargar.
- [x] Con `app-theme=dark` y sin `cc-apariencia`, la app abre en oscuro. Después `cc-apariencia` tiene `modo: 'Oscuro'` y `pendiente: { usuarioId: null }`, y `app-theme` ya no existe.
- [x] Al entrar con una cuenta sin apariencia y una caché `pendiente`, se hace un PUT con la caché y se quita `pendiente`. Sin `pendiente`, no hay PUT.
- [x] Al entrar con una cuenta que tiene apariencia y sin `pendiente`, se aplica la de la cuenta y reemplaza a la caché.
- [x] Si el PUT falla, el cambio queda aplicado, aparece el aviso de P6 y la caché queda con `pendiente` del usuario.
- [x] Cambiar la apariencia en una pestaña la cambia en otra pestaña abierta sin recargar.
- [x] El logout conserva `cc-apariencia`.
- [x] Con la caché en oscuro de alto contraste, `#cc-splash` tiene `data-tema="oscuro"` y `data-contraste="alto"` antes de que arranque Angular.

Prioridad del acento (P2)
- [x] Usuario sin acento, de un cliente sin color: `data-acento="esmeralda"`.
- [x] Usuario sin acento, de un cliente con color azul: `data-acento="azul"`. Si elige violeta: `violeta`.
- [x] Admin con acento cian en "Todos los clientes": `cian`. Al elegir un cliente violeta: `violeta`. Con un cliente sin color: `cian`. Al volver a "Todos": `cian`.
- [x] Con alto contraste activado, cualquiera de los casos anteriores usa el acento fijo (`rgb(30, 64, 175)` en claro, `rgb(250, 204, 21)` en oscuro).
- [x] Si el Admin cambia el color del cliente elegido en `cliente-panel`, `data-acento` cambia sin recargar.

Acentos
- [x] En los 6 acentos y los 2 modos, `--accent-color` tiene 4,5:1 o más sobre la superficie, y el anillo de foco y la barra de la fila elegida, 3:1 o más sobre la superficie y el fondo.
- [x] Con violeta, en Historial, Usuarios, Clientes, Mi cuenta y el sidebar, ni el anillo de foco, ni los switches marcados, ni la fila elegida, ni el indicador del sidebar, ni el avatar usan un valor esmeralda (`#059669`, `#047857`, `#34D399` o `#6EE7B7`).
- [x] Con violeta, el botón "Iniciar sesión", el logo, la pantalla de carga, el éxito de `cc-boton-estado` y los chips de tipo siguen con sus colores de antes.
- [x] Cambiar el acento no descarga ningún archivo (sin pedidos de red).

Alto contraste
- [x] Con alto contraste en claro y en oscuro, el texto de las 7 pantallas del SPEC 10, de Mi cuenta y del login tiene 7:1 o más (muestras de títulos, celdas, etiquetas, chips y botones).
- [x] Los bordes de los editores, botones secundarios y separadores de grilla tienen 4,5:1 o más, y el foco mide 3 px.
- [x] El toolbar no tiene `backdrop-filter`, y el sidebar no tiene aurora ni grano.
- [x] Con el alto contraste "Según el sistema" y `prefers-contrast: more`, la app activa el alto contraste, y lo quita en vivo al volver a `no-preference`.
- [x] Pasar al alto contraste no muestra la página sin estilos: el bundle nuevo se activa recién con su `load`.
- [x] En el `ngsw.json` del build, los bundles `theme-*-contrast` están en un grupo lazy.

Interfaz
- [x] El botón del toolbar abre un menú con "Claro", "Oscuro" y "Según el sistema" (`menuitemradio`, uno con `aria-checked="true"`) y "Más opciones de apariencia".
- [x] El menú se usa entero con el teclado, y Esc devuelve el foco al botón.
- [x] "Más opciones de apariencia" abre Mi cuenta con la sección "Apariencia" a la vista.
- [x] "Apariencia" está en Mi cuenta entre "Notificaciones" y "App", con los 3 grupos de I2, cada uno con nombre accesible y manejable con las flechas.
- [x] Cada muestra de acento tiene su nombre visible.
- [x] El usuario de un cliente con color ve "El de tu empresa (…)" como primera opción.
- [x] Con alto contraste, las muestras siguen con foco y aparece la nota de I2.
- [x] `cliente-panel` guarda el color en el alta y en la edición. La grilla de Clientes y el selector muestran el punto del color.

API
- [x] `PUT /api/Users/me/apariencia` con `{ "modo": "Oscuro", "acento": "Violeta", "altoContraste": null }` responde 200, y un `GET /api/Users/me` posterior lo devuelve.
- [x] Un `modo` faltante o `"acento": "Rosa"` dan 400.
- [x] El login y `/me` de un usuario de un cliente azul traen `clienteAcento: "Azul"`.
- [x] `dotnet test CuentaClaraAPI.sln` pasa, incluidos los tests de `Apariencia/` y el de permisos por reflexión.
- [x] La migración `Apariencia` se aplica sobre la base de desarrollo y deja todo en `null`.

Motor de temas
- [x] `npm run temas` termina sin errores, con la verificación de 12 de 12 acentos y modos, y `npm run temas -- --verificar` no encuentra cambios.
- [x] Cambiar un id en `acentos.ts` sin cambiarlo en `_palette.scss` hace fallar `npm run temas`.
- [x] `angular.json` ya no tiene `dx-theme-light.scss` ni `dx-theme-dark.scss`.
- [x] `npm run build` de producción no tarda más que antes del spec (medido en el paso 1).

Impeccable
- [x] `audit` de las 7 pantallas en alto contraste (claro y oscuro) y en violeta oscuro da 18/20 o más, sin P0 ni P1.
- [x] `critique` de Mi cuenta da 32/40 o más.
- [x] `detect --json` sobre los templates tocados no suma hallazgos respecto de la corrida de antes.
- [x] `docs/impeccable/auditoria.md` tiene la sección "SPEC 12".

Calidad
- [x] `npm run i18n:check` pasa, y `npm run build` (con `SITE_URL`) compila los 3 idiomas dentro de los budgets.
- [x] `npm run e2e` pasa, incluido `e2e/apariencia.spec.ts`, y `npm run e2e:pwa` pasa.
- [x] `npx ng lint` y `npm run lint-css` no suman errores.
- [x] `login.spec.ts`, `layout.spec.ts` y `botones-grillas.spec.ts` pasan sin cambios en sus aserciones de color, salvo las del sidebar de `layout.spec.ts` (fondo en claro y color del foco), que cambiaron con el ajuste "Sidebar que sigue el tema".
- [x] Con `prefers-reduced-motion`, nada nuevo se anima.
- [x] La prueba real local (paso 14) se hizo con `qa.admin` y `qa.usuario`, y los datos quedaron como estaban.

Ramas y documentación
- [x] Al terminar, `git branch -a` y `git ls-remote --heads origin` muestran solo `main`.
- [x] Existe `docs/diseno/tema-y-colores.md`, `CLAUDE.md` tiene la sección "Tema y colores (SPEC 12)", y `docs/operacion/clientes.md` explica el campo "Color".

## Decisiones

- **Sí: las 4 partes en un solo spec.** Lo eligió el usuario. Los colores por cliente salen baratos una vez que existe el motor de acentos: una columna, un campo y una regla de prioridad.
- **Sí: "Según el sistema" por defecto.** Lo eligió el usuario. Quien ya eligió claro u oscuro lo conserva por la migración de `app-theme`.
- **Sí: en la cuenta, con caché local.** Lo eligió el usuario. La caché hace falta porque la pantalla de carga y `/auth/*` pintan antes de saber quién es el usuario.
- **Sí: `pendiente` con el `usuarioId`.** Sin él, un cambio sin conexión se perdería en el próximo `/me`. Con él, en un dispositivo compartido, la elección de un usuario no se sube a la cuenta de otro.
- **Sí: el color del cliente como predeterminado de sus usuarios.** Lo eligió el usuario. Cada usuario puede elegir otro y volver a "El de tu empresa".
- **Sí: el Admin ve el color del cliente en el que opera.** Lo eligió el usuario. Es una señal fuerte de en qué cliente está, por ejemplo antes de importar. Con un cliente sin color conserva el suyo.
- **Sí: alto contraste como interruptor que se combina con el modo**, y "Según el sistema" con `prefers-contrast: more`. Lo eligió el usuario.
- **Sí: el alto contraste ignora el acento.** Su acento fijo (azul `#1E40AF` y amarillo `#FACC15`) está elegido para llegar a 7:1. Un acento a elección no lo garantiza.
- **Sí: 6 acentos fijos.** Se descartaron el rojo, el rosa, el naranja y el ámbar porque se confunden con el error y con los pendientes. Todos tienen contrastes medidos en los dos modos.
- **No: color libre (cualquier hex).** DevExtreme deriva sombras del acento al compilar. Un color arbitrario necesitaría compilar en el navegador o en la API, y no garantiza el contraste.
- **Sí: generador con variables CSS en lugar de 14 bundles.**
  - Cambiar el acento es un atributo: instantáneo y sin descarga.
  - Angular deja de compilar el SCSS de DevExtreme (unos 10 s por tema), así que el build y `ng serve` no crecen.
  - La PWA no precarga temas que nadie usa.
  - La verificación de 12 de 12 garantiza que el CSS con variables es idéntico al compilado.
- **No: 14 bundles compilados por Angular.** Sumaban unos 2 minutos a cada build y a cada `ng serve` (y el e2e levanta dos), y 14 archivos de unos 900 KB para la PWA.
- **No: `--dx-color-primary` en tiempo de ejecución.** El CSS de Fluent no la usa: compila los colores fijos.
- **Sí: versionar los CSS generados**, como el kit de marca de `npm run brand`. No hace falta un paso previo a `ng serve` ni al build, y `--verificar` detecta si quedaron viejos.
- **Sí: la marca no sigue al acento.** El logo, la pantalla de carga y el login son la identidad de CuentaClara. Además, `/auth/*` se ve antes de saber quién es el usuario.
- **Sí: el éxito de `cc-boton-estado` sigue esmeralda.** Es el color del éxito ("la cuenta que cierra", SPEC 07), no un acento.
- **Sí: la paleta de gráficos fija.** Cada procesadora tiene su color (SPEC 07). Si cambiara con el acento, el mismo dato se vería distinto según quién mira.
- **Sí: menú del toolbar con los 3 modos y el resto en Mi cuenta.** Lo eligió el usuario. El toolbar queda chico, y el acento y el contraste se eligen una vez.
- **Sí: radios nativos con estilo propio en "Apariencia".** Los widgets de DevExtreme pierden el `tabindex` al deshabilitarse (SPEC 11).
- **Sí: guardar al instante, sin botón ni aviso de éxito.** El cambio se ve en el momento. Solo se avisa si no llega a la cuenta.
- **No: registrar el cambio de apariencia en el registro de acciones.** Es una preferencia personal: llenaría el registro sin decir nada del cliente.
- **No: animar el cambio de tema.** Un cruce con View Transitions competiría con las del router y con el Morph. Queda fuera.
- **No: eventos de analítica.** No los pidió el usuario.

### Ajustes durante la implementación

Se aplicaron sin cambiar el alcance:

- **Selector de los acentos (T3):** los bloques son `html[data-zona="app"][data-acento="<id>"]`, no `html[data-acento]`. Así `/auth/*`, `#/cookies` y el cartel de cookies del login quedan en esmeralda aunque la caché tenga otro acento (A3), sin preguntar por la ruta.
- **Fuentes de íconos:** el CSS generado ya no está junto a las fuentes de DevExtreme. El generador reescribe `url("icons/dxiconsfluent.*")` hacia `devextreme/dist/css/icons` y falla ante cualquier otra URL relativa.
- **`--dx-color-primary` y `--dx-color-link`:** el módulo de colores de Fluent que usa `variables-mixin.scss` los volvía a escribir en esmeralda, después del CSS generado. Con violeta, la barra de la fila elegida y el anillo de foco seguían en esmeralda. Ahora apuntan a `--cc-acento`, que vale lo mismo que el CSS generado en cada acento y modo. El e2e con violeta lo vigila.
- **`--cc-esmeralda-texto`:** token nuevo para los colores con significado que usaban `--accent-color` (el chip de Admin, las acciones sobre clientes y el rol del menú de usuario), para que no sigan al acento (A3).
- **Rellenos por acento:** `$cc-acentos` suma `relleno-hover` y `relleno-activo` en claro (los pasos del relleno con texto blanco), y los tokens `--cc-acento-relleno-hover` y `--cc-acento-relleno-activo`.
- **Relleno del alto contraste oscuro:** `--cc-acento-relleno` tomaba el azul del claro, así que el avatar, las iniciales de la foto y la insignia de la campana salían azules (2,1:1 sobre el negro) en un tema de acento amarillo. Ahora es el amarillo fijo con texto negro (C1), con el token nuevo `--cc-acento-relleno-texto`.
- **Del "antes" de Impeccable:** el hover de los botones del toolbar en claro no se veía (`--cc-boton-hover` es el color del toolbar; S12-F6): en el toolbar usa el tinte de la campana abierta. La nota del perfil del Admin decía que esos datos los cambia un administrador (S12-F13): ahora dice que se cambian en Administración › Usuarios.
- **Pantalla de carga:** con la caché en alto contraste, el script inline también pide el `<link>` del bundle de alto contraste, para que la app no arranque con el bundle común y cambie después.
- **Borde vivo:** el respaldo `#059669` de `--cc-borde-vivo-1` en `_motion.scss` queda. El borde vivo es de la marca (A3) y solo lo lleva "Iniciar sesión".
- **Alto contraste en "Apariencia":** son radios nativos, como los del modo y el acento (decisión de los radios nativos). Con `dx-radio-group`, las flechas movían el foco y recién Espacio elegía.
- **Comentarios de `_palette.scss`:** solo `//` de una línea. Sass emite los `/* */` en el CSS, y cambiaban los temas generados.
- **`.stylelintignore`:** suma `theme/generado`. Son CSS generados, como `build`.
- **Pasada DESPUÉS de Impeccable (S12-D1 a D8):** la etiqueta flotante del campo enfocado, los enlaces de grilla y el "texto de acento" de DevExtreme pasan a `--accent-color` en claro (daban 3,68–3,77:1 con cian y esmeralda; venía de antes del spec). También:
  - `scroll-margin-top` en las tarjetas de Mi cuenta;
  - el marco de la grilla de alto contraste sobre el contenido;
  - con alto contraste, `--cc-esmeralda-texto` es el verde de éxito, y en oscuro el ámbar es naranja `#FB923C` (el amarillo es el acento);
  - foco de 3 px en tarjetas y celdas;
  - el lugar del punto de color reservado;
  - `CacheFront` revalida `theme-*-contrast.css`;
  - la bajada de Mi cuenta y el tooltip del botón "Apariencia".
- **`layout.spec.ts`:** el test "el sidebar es azul marino en los dos temas…" (hoy "el sidebar y el toolbar siguen el tema") abre dos pestañas en el mismo contexto. La primera migraba `app-theme` a `cc-apariencia`, y en la segunda ganaba la caché (P4). La siembra ahora borra `cc-apariencia` junto con `app-theme`, como un navegador de antes del spec. Las aserciones de color no cambiaron.
- **Sidebar que sigue el tema (pedido después de la prueba local):** el plan dejaba el sidebar siempre azul marino, con
  solo el indicador en el acento, y en claro o con otro acento la app se veía a medias. Ahora:
  - en oscuro es azul marino con la aurora del acento (con esmeralda, casi igual que antes);
  - en claro es blanco, con un velo del acento detrás del logo, el logo en `fondo-claro`, texto `#334155` / `#64748B`
    y el ítem activo en el acento con un 20 % de azul marino (4,5:1 o más sobre el indicador con los 6 acentos);
  - en alto contraste es plano: negro con amarillo en oscuro, y blanco con texto negro y azul en claro.

  Los colores son variables `--cc-sb-*` en `_navegacion.scss`. En claro no hay brillos detrás del texto, porque con
  ellos las secciones bajaban de 4,5:1. Se quitó `dx-swatch-additional` del sidebar: los temas generados no tienen
  reglas de swatch, así que no hacía nada. El tooltip del rail perdía contra la regla del tema (misma especificidad,
  carga después) y quedaba blanco: ahora es oscuro en los dos modos.

  En `layout.spec.ts` cambiaron dos aserciones: el sidebar en claro es blanco, y el foco del teclado en claro es el
  esmeralda de texto (`#047857`). `apariencia.spec.ts` suma "el sidebar sigue el modo" (claro y oscuro, con los 6
  acentos), y el test de alto contraste espera el sidebar blanco en claro.

### Verificación (2026-12-12)

- **Front:** `npx ng lint`, `npm run lint-css`, `tsc` e `npm run i18n:check` (623/623 en en y pt) pasan. `npm run temas -- --verificar` da "Temas al día", y con un id cambiado en `acentos.ts` falla.
- **Build de producción** (`SITE_URL`, 3 idiomas): sin avisos de budget, 86,8 s contra 104,3 s antes del spec (96,9 s con el sidebar que sigue el tema). `npm run e2e:pwa`: 12/12, también con la versión final.
- **e2e:** la primera corrida completa dio 329/330. La falla era la siembra de `layout.spec.ts` (ver "Ajustes"), que después pasó 46/46. Con la versión final (los arreglos de Impeccable y el sidebar que sigue el tema), `npm run e2e` dio 336/336, corrido en 4 tandas para no quedarse sin memoria. Un test de `botones-grillas.spec.ts` se repitió porque la PC se suspendió mientras corría.
- **API:** `dotnet test`, 739/739.
- **Impeccable (M2):** critique 36/40; audit de las 7 pantallas 18/20 (alto contraste claro), 18/20 (alto contraste oscuro) y 19/20 (violeta oscuro), sin P0 ni P1; `detect` 0. D1–D8 corregidos (ver `docs/impeccable/auditoria.md`).
- **Prueba real local (paso 14):** API + `ng serve` en https://localhost:4200 contra la base de desarrollo, con `qa.usuario` y `qa.admin`, automatizada con Playwright fuera del repo. Se recorrieron:
  - los 3 modos (con el sistema cambiando en vivo), el alto contraste y violeta;
  - la apariencia que llega desde la cuenta a un navegador sin caché;
  - el color azul del cliente de pruebas en `cliente-panel`, que el Admin toma al operar;
  - "El de tu empresa (Azul)" del usuario.

  Al terminar, la apariencia de los dos usuarios y el color del cliente volvieron a `NULL`, y se borró la acción `ClienteEditado` que generó la prueba.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Fluent genera reglas distintas según lo claro u oscuro del acento, y el CSS de los 6 acentos no tiene la misma estructura | La verificación de T1 falla sin escribir nada. En ese caso, ese modo vuelve a un bundle por acento, cargado con `inject: false`, y se registra en "Ajustes durante la implementación". |
| Quedan esmeraldas escritos a mano que no siguen al acento | El criterio con violeta, que busca los valores esmeralda, y el `audit` en violeta oscuro (M2). |
| Una actualización de DevExtreme deja viejos los CSS generados | `npm run temas -- --verificar`, documentado en `CLAUDE.md` y en D1 como paso obligatorio al actualizar DevExtreme. |
| `theme-light` crece con las variables y los bloques de acento, y pasa el budget | Criterio de budgets. Los bloques solo llevan los colores que cambian. |
| Al pasar al alto contraste se ve la página sin estilos | T5: el anterior se desactiva recién con el `load` del nuevo, y hay un criterio que lo verifica. |
| Los e2e existentes reciben un PUT sin mock o un aviso inesperado | `e2e/support.ts` mockea el PUT (paso 9). Los e2e que siembran `app-theme` siguen andando por la migración. |
| Un usuario elige oscuro sin conexión y el próximo `/me` lo pisa | `pendiente` con el `usuarioId` (P5, P6). |
| La migración `Apariencia` no se aplica en Azure y la API falla al leer `Users` | Publicar en Azure está fuera de este spec. `docs/despliegue/azure.md` ya tiene el paso de las migraciones, que hay que correr antes de publicar. |
| El selector `href` de los bundles confunde `theme-light` con `theme-light-contrast` | `AparienciaService` compara el nombre completo del bundle, no un prefijo. |

## Lo que **no** está en este spec

- Las vulnerabilidades de las dependencias.
- El color libre y la marca blanca completa (logo o nombre por cliente).
- Los colores de la marca, del login y de `#/cookies`.
- La paleta de gráficos y los colores con significado.
- La densidad, el tamaño de letra y la fuente.
- La animación al cambiar de tema.
- Un selector de tema en `/auth/*`, y el tema por horario o por idioma.
- La analítica de la apariencia.
- Las pantallas de la plantilla.
- Publicar en Azure.

Cada uno de esos puntos, si se hace, va en su propio spec.
