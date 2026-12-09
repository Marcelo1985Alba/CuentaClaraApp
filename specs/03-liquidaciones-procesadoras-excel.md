# SPEC 03 — Liquidaciones de procesadoras de pago clasificadas y exportadas a Excel

> **Estado:** Implementado
> **Depende de:** SPEC 01, SPEC 02
> **Fecha:** 2026-12-08
> **Objetivo:** Importar liquidaciones de Mercado Pago, Payway y Getnet en PDF o en planilla (Excel/CSV) con un asistente nuevo, clasificar cada gasto e impuesto con su cuenta contable, guardarlas en un historial y exportarlas a Excel, y pulir la UI de toda la app con Impeccable.

## Por qué existe este spec

Las procesadoras de pago acreditan el **neto** de las ventas. La diferencia con lo vendido son aranceles, costos financieros, IVA, retenciones y percepciones. Hay que contabilizar cada uno por separado.

Hoy eso se hace a mano, leyendo cada liquidación en PDF o en planilla. Es la base de la conciliación bancaria que promete CuentaClara.

El pedido del usuario:
- leer las liquidaciones "en las dos formas": PDF y planilla;
- generar la plantilla de ambas;
- sacar un Excel con cada gasto e impuesto ya clasificado;
- usar efectos y animaciones modernas con Impeccable, que hoy no está instalado.

El equipo no tiene liquidaciones reales de ejemplo. Los lectores se basan en los formatos públicos de cada procesadora, y los supuestos quedan documentados (ver Riesgos).

Por decisión explícita del usuario todo va en un solo spec. La recomendación había sido dividirlo por procesadora.

## Alcance

**Incluido:**

Lectura
- **L1 — Procesadoras y formatos:** Mercado Pago, Payway y Getnet. Cada una en dos formas: PDF y planilla (`.xlsx` o `.csv` con las mismas columnas). Son 6 lectores.
  - La procesadora la elige el usuario.
  - El formato sale de la extensión del archivo.
  - Cualquier otra extensión (incluida `.xls`) responde 400 con la lista de formatos aceptados.
- **L2 — Formatos documentados:** `docs/liquidaciones/formatos.md` describe, por procesadora y formato:
  - la fuente pública (URL);
  - las columnas o líneas esperadas;
  - de dónde sale cada dato de la cabecera;
  - el mapeo de cada concepto a una categoría.

  Todo lo que no figure en una fuente pública se marca como **"Supuesto (sin muestra real)"**.
- **L3 — Validaciones de lectura** (400 con mensaje en español en `ApiResult`):
  - archivo de más de 10 MB;
  - PDF sin texto legible (escaneado);
  - archivo sin los encabezados o líneas esperados: "El archivo no parece una liquidación de <Procesadora>".

  Los importes se leen en formato argentino (`1.234,56`) o con punto decimal, según el formato documentado.
- **L4 — Control de cuadre:** la suma de los conceptos tiene que dar el neto informado por la procesadora (tolerancia 0,01). Si no da, se muestra un aviso en la revisión y en la hoja Resumen. **No bloquea** el guardado.

Clasificación
- **C1 — Categorías fijas**, cada una con un tipo: Venta, Ajuste, Gasto, Impuesto o Sin clasificar (tabla en el Modelo de datos).
- **C2 — Reglas en código** (`ReglasClasificacion`): reglas comunes más reglas por procesadora.
  - Se aplican sobre el texto normalizado del concepto: mayúsculas, sin tildes y con espacios simples.
  - Usan "contiene" o una expresión regular.
  - En las planillas, las columnas con significado fijo (por ejemplo, la de comisión) se mapean directo a su categoría.
- **C3 — Sin clasificar:** un concepto sin regla queda como `SinClasificar` y resaltado.
  - El usuario le asigna una categoría en la revisión o en el historial.
  - Queda marcado como `ClasificadoManual`.
  - El Excel se puede exportar igual.
- **C4 — Plan de cuentas:** cada categoría (salvo `SinClasificar`) tiene un código y un nombre de cuenta contable.
  - Solo el rol `Admin` los edita.
  - La migración los crea con el código vacío y el nombre de la categoría.

Historial
- **H1 — Guardado:** la liquidación se guarda al confirmar la revisión del asistente, no al leerla. Se guardan:
  - la cabecera y los conceptos;
  - el archivo original, en la BD, en una tabla aparte;
  - el hash SHA-256;
  - quién la subió y cuándo.
- **H2 — Duplicados:** si coincide el hash del archivo, o la procesadora más el número de liquidación, la API responde **409** con el id de la existente. Se controla al leer (paso 2) y otra vez al guardar.
- **H3 — Compartido:** todos los usuarios ven todas las liquidaciones, con la columna "Subido por".
- **H4 — Acciones:** desde el historial se puede:
  - ver el detalle;
  - cambiar la categoría de un concepto;
  - descargar el Excel y el archivo original;
  - borrar la liquidación (solo `Admin`).

Excel
- **X1 — Generación:** lo genera la API con ClosedXML a partir de los datos guardados, así que siempre refleja la última clasificación.
  - Va siempre en español, cualquiera sea el idioma de la UI.
  - Se llama `Liquidacion_<Procesadora>_<NumeroLiquidacion>.xlsx`. Los caracteres no válidos en un nombre de archivo se reemplazan por `-`.
- **X2 — Hoja "Movimientos":** un concepto por fila, con las columnas del Modelo de datos.
  - Encabezado azul marino (`#0F172A`) con texto blanco, fila congelada y autofiltro.
  - Importes con formato `#,##0.00;[Red]-#,##0.00`.
  - Las filas `SinClasificar`, con relleno ámbar (`#FEF3C7`).
- **X3 — Hoja "Resumen":**
  - bloque de cabecera de la liquidación;
  - tabla por categoría, con tipo, cuenta, cantidad y total;
  - subtotales de Gastos, Impuestos y Ajustes;
  - bloque de control: bruto informado, neto calculado, neto informado y diferencia. La diferencia va en rojo si no es 0.
- **X4 — Liquidaciones de ejemplo** (las "plantillas de ambas formas"): por procesadora, un PDF y una planilla `.xlsx` sintéticos.
  - Siguen el formato documentado en L2.
  - Llevan datos ficticios ("Comercio de ejemplo", sin CUIT ni CBU reales).
  - Los genera la API (`GeneradorEjemplos`).
  - Se descargan desde el paso 1 del asistente y son los fixtures de los tests.
  - El PDF y la planilla de una misma procesadora representan **la misma liquidación**: mismo número y mismos importes.
  - Cada ejemplo incluye al menos una línea de cada uno de estos conceptos: venta bruta, arancel, costo financiero, IVA, retención de IIBB, percepción de IVA e impuesto a los débitos y créditos.
  - Incluye además **un concepto sin regla** ("Concepto de ejemplo sin regla") para probar la corrección manual.

Pantallas
- **P1 — Menú:** nueva sección "Liquidaciones", primera del menú lateral, con "Importar", "Historial" y "Plan de cuentas".
- **P2 — Asistente** `#/liquidaciones/importar`, en 4 pasos, con un indicador de pasos propio (`WizardStepsComponent`; DevExtreme 24.2.5 no trae Stepper):
  1. **Procesadora:** tres tarjetas seleccionables. Cada una tiene los enlaces "Ejemplo PDF" y "Ejemplo Excel".
  2. **Archivo:** zona para arrastrar o elegir el archivo. `dx-file-uploader` solo elige el archivo (`.pdf,.xlsx,.csv`, máximo 10 MB); el envío lo hace el servicio con `HttpClient`, para que pase por el interceptor.
     - Mientras se lee, se muestra un estado de carga.
     - Un 400 muestra el mensaje de la API en el mismo paso.
     - Un 409 muestra un aviso con "Abrir liquidación existente", que lleva a `#/liquidaciones/historial?id=<id>`.
  3. **Revisión:**
     - cabecera con los totales y el control de cuadre;
     - grilla de conceptos con la categoría editable (lookup);
     - contador "N sin clasificar" y filtro "Solo sin clasificar";
     - botones "Volver" y "Confirmar y guardar".
  4. **Listo:** animación de éxito y los botones "Descargar Excel", "Ver en historial" e "Importar otra".

  No se puede pasar al paso 2 sin elegir una procesadora, ni al 3 sin una lectura exitosa. Salir del asistente antes de confirmar descarta la lectura: no se guardó nada.
- **P3 — Historial** `#/liquidaciones/historial`:
  - Grilla con fecha de liquidación, procesadora, número, comercio, bruto, deducciones, neto, sin clasificar, subido por y fecha de carga.
  - La fila abre un panel de detalle con Morph (patrón M4(d) del SPEC 02).
  - En el panel, la categoría de cada concepto se edita y se guarda al cambiarla.
  - El panel tiene los botones "Descargar Excel", "Descargar original" y "Borrar". "Borrar" pide confirmación y solo aparece si la API informa `puedeBorrar`.
  - `?id=<id>` abre directamente ese detalle.
- **P4 — Plan de cuentas** `#/liquidaciones/plan-cuentas`: grilla con categoría, tipo, código y nombre de cuenta.
  - Se edita en la celda solo si la API informa `puedeEditar`.
  - Para el resto de los usuarios es de solo lectura.
- **P5 — Idiomas:**
  - Todo texto de UI nuevo se marca y se traduce a `en` y `pt`.
  - Los nombres de categoría se traducen en el front a partir del código.
  - Quedan en español los mensajes de la API, el Excel y el texto original de los conceptos.

Impeccable y movimiento
- **I1 — Instalación** de Impeccable a nivel proyecto, en `.claude/` y versionada, con la licencia verificada antes de versionarla.
- **I2 — Contexto de diseño** para Impeccable:
  - paleta (`_palette.scss`), fuentes (`--font-display` y `--font-sans`) y tokens de movimiento (`_motion.scss`);
  - tono de producto contable;
  - respeto de `prefers-reduced-motion`;
  - la regla de estilos globales por el budget de 10 kB por componente.
- **I3 — Pantallas nuevas** diseñadas y animadas con Impeccable (sus comandos de critique, animate, polish y delight, según la versión instalada). Animaciones mínimas obligatorias:
  - **A1:** transición entre pasos (fundido más desplazamiento).
  - **A2:** tarjetas de procesadora con elevación al pasar el mouse y selección con resorte.
  - **A3:** zona de arrastre con estado "arrastrando" animado en esmeralda.
  - **A4:** estado de lectura con skeleton de la grilla de revisión.
  - **A5:** totales del paso 3 con conteo animado.
  - **A6:** una fila sin clasificar pasa de ámbar a neutra con transición al clasificarse.
  - **A7:** check de éxito trazado (SVG) con resorte en el paso 4.
  - **A8:** stagger (`listStagger` o `.cc-stagger`) en las tarjetas del paso 1 y en los bloques de totales.

  Todas usan `var(--ease-...)` y `var(--dur-...)`, y con reduced motion no se animan.
- **I4 — Auditoría de toda la app:** el audit de Impeccable se pasa por las 18 rutas existentes, `#/cookies` y las 3 nuevas, en tema claro y oscuro. Cada hallazgo se registra en `docs/impeccable/auditoria.md` y se corrige con polish **solo en estilo y movimiento**. Los hallazgos que piden cambiar la estructura se descartan con motivo.

Calidad y documentación
- **Q1 — Tests de backend:** proyecto xUnit nuevo `CuentaClara.Tests`, agregado a `CuentaClaraAPI.sln`. Prueba los 6 lectores, el clasificador, el exportador, el generador de ejemplos y los duplicados del servicio.
- **Q2 — e2e:** `e2e/liquidaciones.spec.ts` con la API mockeada, como los del SPEC 02.
- **Q3 — Documentación:**
  - `README.md` y `README.en.md`: sección Liquidaciones y captura `docs/images/liquidaciones.png`;
  - `CLAUDE.md`: módulo, tests e Impeccable.

**Fuera de alcance (para specs futuros):**

- Ajustar los lectores con liquidaciones reales: se hace cuando el equipo aporte muestras anonimizadas.
- Otras procesadoras (Fiserv, Naranja X, MODO, Ualá Bis, Cabal, etc.).
- Detección automática de la procesadora.
- OCR de PDF escaneados y el formato `.xls`.
- Reglas de clasificación editables por el usuario y clasificación con IA.
- Cuentas por jurisdicción de IIBB (todas las retenciones y percepciones de IIBB van a una sola cuenta por categoría).
- Hoja de asiento contable (Debe/Haber) y Excel en inglés o portugués.
- Conciliar las liquidaciones con los extractos bancarios.
- Descarga automática desde las APIs de las procesadoras.
- Eventos de analítica (GA4) del módulo.
- Multiempresa: todas las liquidaciones son de una sola empresa.
- Agregar roles al `UserDto` del login y un guard por roles en Angular.
- Reorganizar layouts o componentes de las rutas existentes durante el pase de Impeccable.

## Modelo de datos

Dominio (`CuentaClara.Domain/Entities/Liquidaciones/`), POCO sin atributos de EF:

```csharp
public enum Procesadora { MercadoPago = 1, Payway = 2, Getnet = 3 }
public enum FormatoArchivo { Pdf = 1, Xlsx = 2, Csv = 3 }
public enum TipoCategoria { SinClasificar = 0, Venta = 1, Ajuste = 2, Gasto = 3, Impuesto = 4 }

public class Liquidacion {
    public Guid Id { get; set; }
    public Procesadora Procesadora { get; set; }
    public FormatoArchivo Formato { get; set; }
    public string NumeroLiquidacion { get; set; } = null!;   // si el formato no trae uno: "<fecha>-<comercio>" (ver formatos.md)
    public DateOnly FechaLiquidacion { get; set; }
    public DateOnly? PeriodoDesde { get; set; }
    public DateOnly? PeriodoHasta { get; set; }
    public string? NumeroComercio { get; set; }
    public decimal ImporteBruto { get; set; }                // informado; si falta, suma de VentasBrutas
    public decimal ImporteNeto { get; set; }                 // informado por la procesadora
    public string NombreArchivo { get; set; } = null!;
    public string HashSha256 { get; set; } = null!;          // hex en minúsculas
    public string? SubidoPorUserId { get; set; }             // FK Users, ON DELETE SET NULL
    public string SubidoPorNombre { get; set; } = null!;     // "Nombre Apellido" al momento de subir
    public DateTime FechaCargaUtc { get; set; }
    public List<ConceptoLiquidacion> Conceptos { get; set; } = new();
    public LiquidacionArchivo? Archivo { get; set; }
}

public class ConceptoLiquidacion {
    public Guid Id { get; set; }
    public Guid LiquidacionId { get; set; }
    public int Orden { get; set; }                           // posición en el documento, desde 1
    public DateOnly? Fecha { get; set; }
    public string ConceptoOriginal { get; set; } = null!;
    public string? Referencia { get; set; }                  // n.º de operación o cupón, si existe
    public decimal Importe { get; set; }                     // + ingreso, − deducción
    public CategoriaConcepto Categoria { get; set; }
    public bool ClasificadoManual { get; set; }
}

public class LiquidacionArchivo {                            // 1:1, tabla aparte para no cargar el blob en listas
    public Guid LiquidacionId { get; set; }
    public byte[] Contenido { get; set; } = null!;
    public string ContentType { get; set; } = null!;
}

public class CuentaContable {
    public CategoriaConcepto Categoria { get; set; }         // PK
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = null!;
}
```

Categorías (`CategoriaConcepto`). El nombre en español es el que usan el Excel y la UI en `es`:

| Código | Nombre | Tipo |
| --- | --- | --- |
| `SinClasificar` (0) | Sin clasificar | SinClasificar |
| `VentasBrutas` | Ventas brutas | Venta |
| `DevolucionesContracargos` | Devoluciones y contracargos | Ajuste |
| `Arancel` | Arancel / comisión | Gasto |
| `CostoFinanciero` | Costo financiero | Gasto |
| `OtrosCargos` | Otros cargos | Gasto |
| `IvaCreditoFiscal` | IVA crédito fiscal | Impuesto |
| `PercepcionIva` | Percepción de IVA | Impuesto |
| `RetencionIva` | Retención de IVA | Impuesto |
| `RetencionGanancias` | Retención de Ganancias | Impuesto |
| `RetencionIibb` | Retención de Ingresos Brutos | Impuesto |
| `PercepcionIibb` | Percepción de Ingresos Brutos | Impuesto |
| `ImpuestoDebitosCreditos` | Impuesto a los débitos y créditos | Impuesto |
| `ImpuestoSellos` | Impuesto de sellos | Impuesto |

Valores derivados (no se guardan):
- `NetoCalculado` = Σ `Importe` de los conceptos.
- `Diferencia` = `ImporteNeto` − `NetoCalculado`.
- `TotalDeducciones` = Σ `Importe` de los conceptos que no son `VentasBrutas`.

Tablas (migración `AgregarLiquidaciones`, configuradas con Fluent API en `ApplicationDbContext`):
- `Liquidaciones`:
  - índice único en `HashSha256`;
  - índice único en (`Procesadora`, `NumeroLiquidacion`);
  - FK `SubidoPorUserId` → `Users` con `SetNull`.
- `LiquidacionConceptos`: FK con `Cascade`.
- `LiquidacionArchivos`: PK y FK `LiquidacionId` con `Cascade`; `Contenido` es `varbinary(max)`.
- `CuentasContables`: PK `Categoria`, más un seed de 13 filas (todas las categorías salvo `SinClasificar`) con `Codigo = ""` y `Nombre` = nombre de la categoría.

Convenciones:
- Los enums se guardan como `string` en la BD (`HasConversion<string>()`) y viajan como `string` en el JSON (`JsonStringEnumConverter` en `AddControllers`).
- Los importes son `decimal(18,2)`.

API (todo con `[Authorize]`; las respuestas JSON usan `ApiResult`):

| Método | Ruta | Rol | Respuesta |
| --- | --- | --- | --- |
| `POST` | `/api/Liquidaciones/leer` | sesión | Multipart `archivo` + `procesadora` → 200 `LiquidacionPreviewDto`, 400 o 409 `{ liquidacionId }`. No guarda nada. |
| `POST` | `/api/Liquidaciones` | sesión | Multipart `archivo` + `procesadora` + `correcciones` (JSON `[{ "orden": 3, "categoria": "Arancel" }]`) → 200 `{ id }`, 400 o 409. Vuelve a leer, aplica las correcciones y guarda. |
| `GET` | `/api/Liquidaciones` | sesión | `{ puedeBorrar, items: LiquidacionResumenDto[] }` |
| `GET` | `/api/Liquidaciones/{id}` | sesión | `LiquidacionDto` o 404 |
| `PUT` | `/api/Liquidaciones/{id}/conceptos/{conceptoId}` | sesión | Body `{ categoria }` → `ConceptoDto` (`clasificadoManual: true`) |
| `DELETE` | `/api/Liquidaciones/{id}` | `Admin` | `ApiResult`. Borra conceptos y archivo. |
| `GET` | `/api/Liquidaciones/{id}/excel` | sesión | Archivo `.xlsx` |
| `GET` | `/api/Liquidaciones/{id}/original` | sesión | Archivo original con su `ContentType` |
| `GET` | `/api/Liquidaciones/ejemplos/{procesadora}/{formato}` | sesión | `formato`: `pdf` \| `xlsx` → archivo de ejemplo |
| `GET` | `/api/PlanCuentas` | sesión | `{ puedeEditar, cuentas: CuentaContableDto[] }` |
| `PUT` | `/api/PlanCuentas/{categoria}` | `Admin` | Body `{ codigo, nombre }` → `CuentaContableDto` |

`puedeBorrar` y `puedeEditar` valen `User.IsInRole("Admin")`. El 409 usa el helper nuevo `this.ConflictResult(data, mensaje)` de `ControllerBaseExtensions`. El controlador valida el tamaño de 10 MB y responde 400; el límite del request queda en 12 MB (`[RequestSizeLimit]`) para que esa validación llegue a ejecutarse.

Front (`src/app/core/liquidaciones/liquidaciones.models.ts`):

```ts
export type Procesadora = 'MercadoPago' | 'Payway' | 'Getnet';
export type FormatoArchivo = 'Pdf' | 'Xlsx' | 'Csv';
export type TipoCategoria = 'SinClasificar' | 'Venta' | 'Ajuste' | 'Gasto' | 'Impuesto';
export type CategoriaConcepto = 'SinClasificar' | 'VentasBrutas' | /* … las 14 de la tabla */ 'ImpuestoSellos';

export interface ConceptoDto {
  id: string | null;            // null en la vista previa
  orden: number;
  fecha: string | null;         // ISO yyyy-MM-dd
  conceptoOriginal: string;
  referencia: string | null;
  importe: number;
  categoria: CategoriaConcepto;
  tipo: TipoCategoria;
  clasificadoManual: boolean;
  cuentaCodigo: string | null;
  cuentaNombre: string | null;
}

export interface LiquidacionPreviewDto {
  procesadora: Procesadora; formato: FormatoArchivo;
  numeroLiquidacion: string; fechaLiquidacion: string;
  periodoDesde: string | null; periodoHasta: string | null; numeroComercio: string | null;
  importeBruto: number; importeNeto: number;
  netoCalculado: number; diferencia: number; totalDeducciones: number;
  conceptos: ConceptoDto[];
}

export interface LiquidacionDto extends LiquidacionPreviewDto {
  id: string; nombreArchivo: string; subidoPor: string; fechaCarga: string;
}

export interface LiquidacionResumenDto {
  id: string; procesadora: Procesadora; numeroLiquidacion: string; fechaLiquidacion: string;
  numeroComercio: string | null; importeBruto: number; totalDeducciones: number; importeNeto: number;
  sinClasificar: number; subidoPor: string; fechaCarga: string;
}
```

Excel:

| Hoja | Contenido |
| --- | --- |
| `Movimientos` | Columnas en este orden: Fecha, Procesadora, N.º de liquidación, N.º de comercio, Referencia, Concepto original, Tipo, Categoría, Código de cuenta, Cuenta, Importe, Clasificación (`Automática` / `Manual`). |
| `Resumen` | 1) Cabecera: procesadora, número, fecha, período, comercio, archivo, subido por y fecha de carga. 2) Tabla Tipo, Categoría, Código de cuenta, Cuenta, Cantidad y Total, con subtotales de Gastos, Impuestos y Ajustes. 3) Control: Importe bruto informado, Neto calculado, Neto informado y Diferencia. |

Archivos nuevos del backend (`api/CuentaClaraAPI/`):
- Domain:
  - `Entities/Liquidaciones/*.cs` (entidades y enums);
  - `Interfaces/ILiquidacionRepository.cs` e `Interfaces/ICuentaContableRepository.cs`.
- Application:
  - `Interfaces/ILiquidacionService.cs`, `IPlanCuentasService.cs`, `ILectorLiquidacion.cs`, `IExportadorLiquidacionExcel.cs` e `IGeneradorEjemplos.cs`;
  - `Liquidaciones/ClasificadorConceptos.cs`, `ReglasClasificacion.cs`, `Categorias.cs` (nombre y tipo por categoría) y `LiquidacionLeida.cs`;
  - `Services/LiquidacionService.cs` y `Services/PlanCuentasService.cs`;
  - `DTOs/Liquidaciones/*.cs`.
- Infrastructure:
  - `Liquidaciones/Lectores/{MercadoPago,Payway,Getnet}{Pdf,Planilla}Lector.cs`;
  - los helpers `PdfLineas.cs` (agrupa palabras por coordenada Y), `Planilla.cs` (`.xlsx` y `.csv` → filas) e `ImporteParser.cs`;
  - `Liquidaciones/ExportadorLiquidacionExcel.cs` y `Liquidaciones/GeneradorEjemplos.cs`;
  - `Repositories/LiquidacionRepository.cs` y `Repositories/CuentaContableRepository.cs`;
  - la migración `AgregarLiquidaciones`.
- API: `Controllers/LiquidacionesController.cs` y `Controllers/PlanCuentasController.cs`.
- Tests: `CuentaClara.Tests/` (xUnit), con referencias a Application e Infrastructure.

Archivos nuevos del front (`packages/angular/src/app/`):
- `core/liquidaciones/liquidaciones.models.ts`, `liquidaciones.service.ts` y `categorias.ts` (etiquetas `$localize` y tipo por categoría).
- `components/utils/wizard-steps/` (`WizardStepsComponent`).
- `pages/liquidaciones-importar/`, `pages/liquidaciones-historial/` y `pages/plan-cuentas/` (con su `plan-cuentas.service.ts` local).
- `theme/styles/_liquidaciones.scss`, con los estilos y keyframes de las pantallas nuevas (globales por el budget).

Todos siguen el patrón del repo: el NgModule va en el mismo `.ts` y se reexporta como el resto.

Dependencias nuevas:
- NuGet en Infrastructure: `UglyToad.PdfPig` (leer y generar PDF), `ClosedXML` (`.xlsx`) y `CsvHelper` (`.csv`).
- NuGet en Tests: `xunit`, `xunit.runner.visualstudio`, `Microsoft.NET.Test.Sdk` y `Microsoft.EntityFrameworkCore.InMemory`.
- npm: ninguna. Se usan `devextreme-angular` y `file-saver-es`, que ya están.
- Herramienta: Impeccable en `.claude/`.

Otros documentos nuevos: `docs/liquidaciones/formatos.md`, `docs/impeccable/auditoria.md` y `docs/images/liquidaciones.png`.

## Plan de implementación

**A. Herramientas y formatos**

1. **Instalar Impeccable (I1, I2):**
   - Leer la licencia del repositorio oficial (`github.com/pbakaus/impeccable`). Si exige una licencia paga para uso comercial, detenerse y consultar al usuario.
   - Instalar a nivel proyecto con el instalador oficial (`npx impeccable install`, eligiendo Claude Code y alcance de proyecto). Si no está disponible, usar `npx skills add https://github.com/pbakaus/impeccable -a claude-code`.
   - Confirmar que `.gitignore` no ignora `.claude/skills/` y que `.claude/settings.local.json` no se versiona.
   - Configurar el contexto de diseño del proyecto (I2) si la versión lo pide.
   - Crear `docs/impeccable/auditoria.md` con la versión instalada, la licencia y la lista de comandos disponibles.
2. **Formatos públicos (L2):**
   - Investigar el formato de liquidación en PDF y en planilla de las tres procesadoras.
   - Escribir `docs/liquidaciones/formatos.md`: fuentes, columnas o líneas, cabecera, mapeo a categorías y supuestos marcados.

**B. Backend**

3. **Dominio y BD:**
   - Crear las entidades, los enums, las interfaces de repositorio, la configuración en `ApplicationDbContext`, los repositorios y la migración `AgregarLiquidaciones` con el seed de `CuentasContables`.
   - Ejecutar `dotnet ef database update`.
   - La API compila y arranca igual que antes.
4. **Proyecto de tests y clasificador (C1, C2, C3, Q1):**
   - Crear `CuentaClara.Tests` y agregarlo a la solución.
   - Implementar `Categorias`, `ReglasClasificacion` y `ClasificadorConceptos`.
   - Agregar tests de normalización, de reglas comunes y por procesadora, y del caso sin regla → `SinClasificar`.
5. **Generador de ejemplos (X4):**
   - Implementar `GeneradorEjemplos`: PDF con el `PdfDocumentBuilder` de PdfPig y `.xlsx` con ClosedXML. Para los tests también genera `.csv`.
   - Agregar tests: los 6 archivos se abren y los totales de cada ejemplo cuadran.
6. **Lectores de planilla (L1, L3):**
   - Implementar `Planilla`, `ImporteParser` y los 3 lectores de planilla.
   - Agregar tests con los ejemplos `.xlsx` y `.csv`, con importes argentinos y con punto, y con el archivo de otra procesadora → error.
7. **Lectores PDF (L1, L3):**
   - Implementar `PdfLineas` y los 3 lectores PDF.
   - Agregar tests con los ejemplos PDF, con un PDF sin texto → error y con la equivalencia PDF ↔ planilla de cada procesadora.
8. **Exportador Excel (X1–X3):**
   - Implementar `ExportadorLiquidacionExcel`.
   - Agregar tests que abren el `.xlsx` con ClosedXML y verifican hojas, encabezados, filas, relleno ámbar, subtotales y diferencia.
9. **Servicios y controladores (L4, H1–H4, C4):**
   - Crear `LiquidacionService` (lectura, cuadre, duplicados, guardado con correcciones, recategorización y borrado) y `PlanCuentasService`.
   - Crear los dos controladores, el helper `ConflictResult` y `JsonStringEnumConverter`.
   - Registrar todo con `AddScoped` en `Program.cs`, conservando su codificación Windows-1252 con CRLF.
   - Agregar tests de duplicados con EF InMemory.
   - Prueba manual en Swagger: leer, guardar, 409, Excel, original, plan de cuentas, y 403 sin `Admin`.

**C. Frontend**

10. **Base:**
    - Crear `core/liquidaciones` (modelos, servicio y etiquetas de categorías).
    - Agregar las 3 rutas con `AuthGuardService`, la sección "Liquidaciones" del menú y las 3 páginas con un esqueleto mínimo y sus textos marcados para traducir.
11. **Asistente, pasos 1 y 2 (P2):** crear `WizardStepsComponent`, las tarjetas de procesadora, los enlaces de ejemplo, la zona de arrastre, la lectura y el manejo de 400 y 409.
12. **Asistente, pasos 3 y 4 (P2, L4, C3):**
    - grilla de revisión con lookup de categoría;
    - contador y filtro de "sin clasificar";
    - control de cuadre;
    - "Confirmar y guardar" con `correcciones`;
    - paso final con la descarga del Excel (`file-saver-es`).
13. **Historial (P3, H3, H4):** grilla, panel de detalle con `MorphService`, recategorización inmediata, descargas, "Borrar" según `puedeBorrar` y apertura por `?id=`.
14. **Plan de cuentas (P4):** grilla editable en la celda según `puedeEditar`, que guarda con `PUT`.
15. **Traducciones (P5):** `npm run extract-i18n`, claves nuevas en `messages.en.json` y `messages.pt.json`, y `npm run i18n:check`.

**D. Impeccable**

16. **Pantallas nuevas (I3):** pasar los comandos de critique, animate, polish y delight de Impeccable por el asistente, el historial y el plan de cuentas.
    - Implementar A1–A8 con los tokens de `_motion.scss`, en `_liquidaciones.scss`.
    - Agregar las reglas de `prefers-reduced-motion`. El conteo muestra el valor final sin animar.
17. **Auditoría de toda la app (I4):**
    - Pasar el audit por las 18 rutas, `#/cookies` y las 3 nuevas, en ambos temas.
    - Registrar cada hallazgo en `docs/impeccable/auditoria.md` (ruta, hallazgo, severidad y estado).
    - Aplicar polish solo en estilo y movimiento: en las rutas existentes solo cambian `.scss` y atributos `class` o `aria-*`.
    - Marcar como "Descartado" los hallazgos estructurales, con su motivo.

**E. Tests y documentación**

18. **e2e (Q2):** crear `e2e/liquidaciones.spec.ts`, con la API mockeada con `page.route`, para los criterios del bloque "Pantallas".
19. **Documentación (Q3):**
    - `README.md` y `README.en.md`:
      - sección Liquidaciones, con procesadoras, formatos, enlace a `formatos.md` y cómo correr `dotnet test`;
      - captura `docs/images/liquidaciones.png` del paso 3 del asistente.
    - `CLAUDE.md`:
      - el módulo y sus capas;
      - que ahora hay proyecto de tests;
      - Impeccable y `docs/impeccable/`.

## Criterios de aceptación

Herramientas
- [ ] Impeccable está instalado en `.claude/` y versionado. `docs/impeccable/auditoria.md` registra la versión, la licencia verificada y los comandos disponibles.
- [ ] `git ls-files .claude` no incluye `settings.local.json`.
- [ ] `docs/liquidaciones/formatos.md` cubre las 3 procesadoras × 2 formatos. Cada sección tiene al menos una fuente o la marca "Supuesto (sin muestra real)".

Backend
- [ ] `dotnet build CuentaClaraAPI.sln` compila sin errores.
- [ ] `dotnet test CuentaClaraAPI.sln` pasa completo.
- [ ] Después de `dotnet ef database update` existen las tablas `Liquidaciones`, `LiquidacionConceptos`, `LiquidacionArchivos` y `CuentasContables`, y `CuentasContables` tiene 13 filas.
- [ ] Los 6 ejemplos de `GET /api/Liquidaciones/ejemplos/{procesadora}/{pdf|xlsx}`, enviados a `POST /api/Liquidaciones/leer` con su procesadora, responden 200 con `diferencia` 0, exactamente un concepto `SinClasificar` y todos los demás con categoría.
- [ ] (xUnit) Para cada procesadora, el PDF, el `.xlsx` y el `.csv` del ejemplo producen la misma cabecera y los mismos pares (categoría, importe).
- [ ] Un `.xls` o un `.docx` responde 400 con un mensaje que lista `.pdf`, `.xlsx` y `.csv`. Un archivo de más de 10 MB responde 400.
- [ ] Un PDF que solo contiene una imagen responde 400 con un mensaje que menciona "texto legible".
- [ ] El ejemplo de Getnet enviado como Mercado Pago responde 400 con "no parece una liquidación de Mercado Pago".
- [ ] Después de guardar el ejemplo PDF de Payway:
  - leer el ejemplo `.xlsx` de Payway responde 409 con `data.liquidacionId` igual al id guardado;
  - leer de nuevo el mismo PDF también responde 409.
- [ ] `GET /api/Liquidaciones/{id}/original` devuelve un archivo con el mismo SHA-256 que el subido.
- [ ] Importar no escribe ningún archivo en `wwwroot/`.
- [ ] Con un usuario sin `Admin`:
  - `DELETE /api/Liquidaciones/{id}` y `PUT /api/PlanCuentas/{categoria}` responden 403;
  - `puedeBorrar` y `puedeEditar` valen `false`.
- [ ] Con `Admin`:
  - ambos indicadores valen `true`;
  - el `DELETE` responde 200 y no quedan filas con ese `LiquidacionId` en `LiquidacionConceptos` ni en `LiquidacionArchivos`.

Excel
- [ ] El Excel descargado tiene las hojas `Movimientos` y `Resumen`, en ese orden.
- [ ] `Movimientos` tiene los encabezados exactos del Modelo de datos y una fila por concepto. La fila `SinClasificar` tiene relleno `#FEF3C7`.
- [ ] El código y el nombre de cuenta de cada fila coinciden con el plan de cuentas al momento de la descarga.
- [ ] `Resumen` tiene los subtotales de Gastos, Impuestos y Ajustes, y su Diferencia es 0 en los ejemplos.
- [ ] Después de recategorizar un concepto en el historial, el Excel descargado de nuevo muestra la nueva categoría y "Manual" en Clasificación.
- [ ] El archivo se llama `Liquidacion_<Procesadora>_<NumeroLiquidacion>.xlsx` y sale en español aunque se descargue desde `/en/` o `/pt/`.

Pantallas
- [ ] `SITE_URL=http://localhost:8080 npm run build` termina sin errores, incluidos los de budget.
- [ ] `npx tsc --noEmit -p tsconfig.app.json` termina sin errores, y `npm run lint-angular` no reporta más errores que `main` antes del cambio.
- [ ] El menú lateral muestra primero la sección "Liquidaciones", con "Importar", "Historial" y "Plan de cuentas".
- [ ] Las 3 rutas nuevas cargan sin errores de consola en los 3 idiomas y en ambos temas.
- [ ] En el asistente, "Siguiente" está deshabilitado en el paso 1 sin procesadora y en el paso 2 sin una lectura exitosa.
- [ ] Flujo con la API real:
  1. Elegir Mercado Pago, descargar el "Ejemplo PDF" y subirlo.
  2. El paso 3 muestra "1 sin clasificar".
  3. Asignarle una categoría: el contador pasa a 0.
  4. "Confirmar y guardar" lleva al paso 4.
  5. "Descargar Excel" baja un `.xlsx` válido.
  6. El historial muestra la liquidación con "Subido por" igual al nombre del usuario.
- [ ] En el historial:
  - la fila abre el panel de detalle con `document.startViewTransition` (en Chromium);
  - una recategorización persiste al recargar;
  - `#/liquidaciones/historial?id=<id>` abre ese detalle.
- [ ] "Borrar" (historial) y la edición del plan de cuentas solo aparecen con `puedeBorrar` o `puedeEditar` en `true`. Un cambio de cuenta hecho por `Admin` persiste al recargar.
- [ ] `npm run i18n:check` no reporta claves faltantes ni sobrantes.
- [ ] En `/en/` y `/pt/`, las 3 pantallas nuevas no muestran etiquetas de UI en español. Quedan exentos los mensajes de la API y el texto original de los conceptos.
- [ ] `npm run e2e` pasa completo. `e2e/liquidaciones.spec.ts` cubre:
  - el flujo feliz con corrección manual (el body de `POST /api/Liquidaciones` incluye la corrección);
  - el 400 en el paso 2;
  - el 409 con "Abrir liquidación existente";
  - `puedeBorrar: false`;
  - `puedeEditar: false`;
  - los enlaces de ejemplo.

Impeccable y movimiento
- [ ] `docs/impeccable/auditoria.md` lista los hallazgos de las 18 rutas, `#/cookies` y las 3 nuevas, y cada uno tiene el estado "Corregido" o "Descartado" con su motivo.
- [ ] En las rutas existentes, el diff del pase de Impeccable solo toca `.scss` y atributos `class` o `aria-*` de los `.html`.
- [ ] `git diff main -- '*.scss' | grep -E '^\+.*(transition|animation)\s*:' | grep -v 'var(--ease-'` no devuelve líneas.
- [ ] En Chromium existen las animaciones A1–A8, y cada una usa una curva de `--ease-*`.
- [ ] Con `page.emulateMedia({ reducedMotion: 'reduce' })`:
  - el cambio de paso, el check de éxito y el stagger tienen duración 0;
  - el conteo muestra el valor final de inmediato.

Documentación
- [ ] `README.md` y `README.en.md` tienen la sección Liquidaciones, con procesadoras, formatos, el enlace a `formatos.md`, `dotnet test` y la captura `docs/images/liquidaciones.png`, que existe.
- [ ] `CLAUDE.md` documenta el módulo de liquidaciones, el proyecto `CuentaClara.Tests` e Impeccable, y ya no dice "No hay proyecto de tests".

## Decisiones

- **Sí:** un solo spec. Lo decidió el usuario.
- **No:** dividirlo por procesadora (SPEC 03 Mercado Pago y SPEC 04 Payway y Getnet), que era la recomendación.
- **Sí:** "las dos formas" son la entrada en PDF y en planilla (`.xlsx`/`.csv`) para cada procesadora. Lo eligió el usuario.
- **No:** interpretarlas como salidas separadas de gastos e impuestos, detalle y asiento, o reglas más IA.
- **Sí:** Mercado Pago, Payway y Getnet.
- **No:** Fiserv en esta versión.
- **Sí:** lectores basados en formatos públicos, con los supuestos documentados en `formatos.md`. El equipo no tiene muestras reales.
- **No:** esperar muestras, ni una plantilla de carga manual como entrada.
- **Sí:** las "plantillas" son liquidaciones de ejemplo sintéticas que genera la API, y sirven a la vez de descarga y de fixture. El PDF y la planilla de una procesadora son la misma liquidación, lo que prueba la equivalencia entre formatos y el duplicado entre formatos.
- **No:** archivos de ejemplo estáticos versionados, que se desincronizarían del generador.
- **Sí:** procesamiento en la API .NET, con historial en SQL Server.
- **No:** procesar sin guardar, ni procesar en el navegador.
- **Sí:** `leer` no guarda nada, y al confirmar el front reenvía el archivo con las correcciones.
- **No:** guardar borradores al leer, ni retener la lectura en memoria del servidor entre requests.
- **Sí:** el archivo original se guarda en la BD, en la tabla `LiquidacionArchivos`, aparte para no cargar el blob en las listas. Lo eligió el usuario.
- **No:** descartar el original (era la recomendación, por ser un dato financiero sensible), ni guardarlo en una carpeta en disco.
- **Sí:** categorías fijas y cuenta contable editable por `Admin`. El seed deja el código vacío para no inventar el plan de cuentas de la empresa.
- **No:** reglas editables por el usuario.
- **Sí:** reglas en código sobre texto normalizado.
- **No:** clasificación con IA.
- **Sí:** los conceptos sin regla van a `SinClasificar` con corrección manual, y el Excel se exporta igual.
- **No:** bloquear la exportación.
- **Sí:** el control de cuadre avisa pero no bloquea, porque una diferencia puede venir de un concepto que el lector no reconoce y el contador tiene que poder verlo en el Excel.
- **Sí:** un duplicado (por hash, o por procesadora y número) responde 409 y se controla al leer y al guardar.
- **No:** permitirlo marcado, ni reemplazar la liquidación anterior.
- **Sí:** historial compartido con "Subido por". El nombre se guarda en el momento de subir, y la FK pasa a `SetNull` si se borra el usuario.
- **No:** historial por usuario.
- **Sí:** cualquier usuario con sesión usa el asistente y el historial. `Admin` edita el plan de cuentas y borra.
- **Sí:** la API informa `puedeBorrar` y `puedeEditar` con `User.IsInRole("Admin")`.
- **No:** agregar los roles al `UserDto` del login ni un guard por roles. Tocaría la autenticación del SPEC 01 y queda para otro spec.
- **Sí:** Excel generado en la API con ClosedXML, con las hojas Movimientos y Resumen, siempre en español.
- **No:** hoja de asiento, Excel en el idioma de la UI, ni generarlo en el front con `exceljs`.
- **Sí:** PdfPig para leer y generar PDF, ClosedXML para `.xlsx` y CsvHelper para `.csv`. Las tres tienen licencias permisivas.
- **No:** iText (AGPL), QuestPDF ni EPPlus (licencias comerciales según facturación o uso).
- **Sí:** el lector PDF arma las líneas agrupando las palabras por coordenada Y. Es más robusto que el orden crudo del texto.
- **Sí:** las interfaces de lector, exportador y generador van en Application, y sus implementaciones con librerías en Infrastructure, como `JwtGenerator`. El clasificador es lógica pura y va en Application.
- **Sí:** las entidades nuevas de Domain se mapean directo con Fluent API.
- **No:** modelos espejo en Infrastructure, que solo hacen falta para Identity.
- **Sí:** enums como `string` en la BD y en el JSON, para que sean legibles en SQL y en el front.
- **Sí:** asistente en 4 pasos con un indicador propio. Lo eligió el usuario.
- **No:** 3 páginas sueltas (recomendado), pestañas ni `dx-stepper` (no existe en DevExtreme 24.2.5).
- **Sí:** la procesadora la elige el usuario y el formato sale de la extensión.
- **No:** detección automática, que es frágil sin muestras reales.
- **Sí:** límite de 10 MB y solo `.pdf`, `.xlsx` y `.csv`.
- **No:** `.xls` (ClosedXML no lo lee) ni OCR.
- **Sí:** Impeccable a nivel proyecto y versionado, para que lo tenga todo el equipo. La auditoría cubre toda la app, a pedido del usuario.
- **No:** instalarlo a nivel usuario.
- **Sí:** en las rutas existentes, Impeccable solo cambia estilo y movimiento, como el D3 del SPEC 02.
- **No:** reorganizar layouts, aunque Impeccable lo sugiera.
- **Sí:** tests xUnit y e2e.
- **No:** agregar eventos de GA4 para el módulo en este spec.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Sin muestras reales, los lectores fallan con liquidaciones reales, sobre todo los PDF de Payway y Getnet, cuyo diseño no es público | Supuestos marcados en `formatos.md`, un lector aislado por procesadora y formato, y error 400 claro. Ajustarlos con muestras anonimizadas es el primer spec siguiente. |
| Las procesadoras cambian el diseño de sus PDF o las columnas de sus reportes | Cada lector valida los encabezados esperados y falla con "no parece una liquidación de…" en lugar de clasificar mal. |
| Los PDF sintéticos de PdfPig son más simples que los reales | El lector agrupa por coordenada Y, y los tests prueban la equivalencia PDF ↔ planilla. El riesgo de fondo queda reconocido en la primera fila. |
| La licencia de Impeccable exige un pago para uso comercial (lo menciona un sitio agregador, sin confirmar) | Paso 1: leer la licencia oficial antes de instalar. Si es paga, detenerse y consultar. |
| Los comandos de Impeccable cambian entre versiones | El spec pide categorías de comandos (audit, critique, animate, polish, delight), y `auditoria.md` registra la versión usada. |
| La auditoría de toda la app agranda mucho el diff | Solo estilo y movimiento; los hallazgos estructurales se descartan con motivo. Es el bloque D, separado del resto. |
| Guardar el archivo original hace crecer la BD y conserva datos sensibles (CUIT, CBU) | Límite de 10 MB, tabla aparte que no se carga en las listas, borrado en cascada, descarga solo con sesión y nada en `wwwroot/`. |
| Importes con separadores distintos según el formato | Un `ImporteParser` con la cultura de cada formato, documentada en `formatos.md`, y tests con ambos casos. |
| El budget de 10 kB por componente se rompe con las animaciones | Estilos y keyframes en `theme/styles/_liquidaciones.scss` (global), como en el SPEC 02. |
| El spec es muy grande (19 pasos en 5 bloques) | Cada paso deja la app funcionando. Se puede cortar al final de cualquier bloque (A–E). |
| `dotnet build` modifica los `obj/` versionados de Infrastructure | No incluirlos en el stage. |
| `Program.cs` está en Windows-1252 | Editarlo conservando la codificación y el CRLF (CLAUDE.md). |

## Lo que **no** está en este spec

- Ajustar los lectores con liquidaciones reales.
- Otras procesadoras y la detección automática.
- OCR y el formato `.xls`.
- Reglas editables, clasificación con IA y cuentas por jurisdicción de IIBB.
- Hoja de asiento y Excel en otros idiomas.
- Conciliación con extractos bancarios y descarga automática desde las procesadoras.
- Eventos de analítica del módulo.
- Multiempresa.
- Roles en el `UserDto` del login y guard por roles en Angular.
- Reorganizar layouts de las rutas existentes.

Cada uno de esos puntos, si se hace, va en su propio spec.
