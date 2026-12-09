# Formatos de liquidaciones de procesadoras de pago

> **Spec:** SPEC 03, puntos L1–L4, C1–C2 y X4.
> **Fecha de la investigación:** 2026-12-08.
> **Estado:** el equipo no tiene liquidaciones reales. Lo verificado sale de las fuentes públicas citadas. Todo lo demás está marcado **"Supuesto (sin muestra real)"**.

Este documento es la **fuente de verdad** de dos piezas del backend:

1. Los 6 lectores (`{MercadoPago,Payway,Getnet}{Pdf,Planilla}Lector`).
2. El generador de ejemplos sintéticos (`GeneradorEjemplos`), que tiene que producir archivos **con exactamente** el formato adoptado acá.

Cada procesadora tiene una sección con cinco partes: fuentes, formato adoptado de la planilla, formato adoptado del PDF, conceptos y mapeo, y ejemplo sintético. Cuando una muestra real contradiga lo que dice este documento, se corrige primero el documento y después el lector y el generador.

---

## 1. Convenciones comunes

### 1.1 Formatos aceptados

- Extensiones: `.pdf`, `.xlsx` y `.csv`. La comparación no distingue mayúsculas de minúsculas.
  - `.pdf` → `FormatoArchivo.Pdf`
  - `.xlsx` → `FormatoArchivo.Xlsx`
  - `.csv` → `FormatoArchivo.Csv`
- Cualquier otra extensión (incluida `.xls`) responde 400 y el mensaje lista `.pdf`, `.xlsx` y `.csv`.
- El tamaño máximo es 10 MB.
- `.xlsx` y `.csv` de una misma procesadora tienen **las mismas columnas** y se leen con el mismo lector de planilla.

### 1.2 Normalización de texto

`Normalizar(texto)` se usa para las reglas de clasificación, para reconocer encabezados de planilla y para las líneas de cabecera de los PDF. Aplica estos pasos, en este orden:

1. Reemplazar `º` (U+00BA) por `°` (U+00B0), y el espacio duro (U+00A0) y los tabuladores por un espacio.
2. Descomponer en NFD y quitar las marcas diacríticas (`NonSpacingMark`). Así `á` → `a`, `ñ` → `n` y `ü` → `u`.
3. Pasar a mayúsculas con `ToUpperInvariant()`.
4. Colapsar los espacios consecutivos en uno solo y aplicar `Trim()`.

Ejemplo: `"  Percepción  IVA   RG 2408 "` → `"PERCEPCION IVA RG 2408"`.

La normalización **no** quita `°`, `%`, `:`, `.`, `,`, `/`, `-`, `_`, `(` ni `)`.

Para los encabezados de columna de las planillas, además, un prefijo `NRO. `, `NRO ` o `NUMERO ` al principio del texto normalizado se reemplaza por `N° `. Así `Nro. de liquidación` se reconoce como `N° DE LIQUIDACION`.

### 1.3 Signo de los importes

- `ConceptoLiquidacion.Importe` va con **`+` si es ingreso** (ventas, reintegros, devoluciones de impuestos) y con **`-` si es deducción** (aranceles, costos, impuestos, contracargos).
- Todos los formatos adoptados escriben los importes **ya con signo**. Los lectores nunca invierten signos: toman el valor tal como viene.
- Un importe `0` (o una celda vacía en una columna de importe) **no genera concepto**.

### 1.4 Lectura de importes (`ImporteParser`)

Cada formato usa una sola "cultura" de importes, fija y documentada en su sección. En las planillas `.xlsx`, si la celda es numérica se toma su valor sin parsear. Si la celda es texto, se parsea con la cultura del formato.

| Cultura | Dónde se usa | Formato aceptado (después de `Trim()`) | Ejemplos válidos |
| --- | --- | --- | --- |
| **AR** | PDF de las 3 procesadoras, planillas de Payway y Getnet | `-` opcional, después `$` opcional con espacios opcionales, miles con `.` (opcional) y decimales con `,` | `-1.234,56`, `1234,56`, `$ 1.234,56`, `1.234` (= 1234) |
| **Punto** | Planilla de Mercado Pago | `-` opcional, sin separador de miles y decimales con `.` | `-43.04`, `225.96`, `1000` |

Expresiones regulares (.NET, sobre el texto con `Trim()`):

```text
AR:     ^-?(\$\s*)?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$
Punto:  ^-?\d+(\.\d+)?$
```

- No se aceptan paréntesis como signo negativo. La convención fijada es el **signo `-` adelante, pegado al número**.
- Si hay más de 2 decimales, se redondea a 2 con `MidpointRounding.AwayFromZero`.
- En un PDF, una línea cuyo importe no cumple el formato no es línea de concepto: se ignora, y la diferencia aparece en el control de cuadre.
- En una planilla, una celda de importe no vacía que no se puede leer responde 400: `El archivo no parece una liquidación de <Procesadora>. Importe inválido en la fila <n>, columna "<columna>".`

### 1.5 Fechas

| Formato | Patrón | Notas |
| --- | --- | --- |
| PDF (las 3) | `dd/MM/yyyy` | Siempre con dos dígitos para el día y el mes. |
| Planilla de Payway y Getnet | `dd/MM/yyyy` | En `.xlsx`, la celda puede ser fecha nativa o texto con ese patrón. |
| Planilla de Mercado Pago | ISO 8601 con hora y zona, por ejemplo `2026-11-02T10:15:00.000-04:00` | Se toman los **primeros 10 caracteres** (`yyyy-MM-dd`) sin convertir la zona horaria. En `.xlsx`, una celda de fecha nativa también se acepta. |

### 1.6 Control de cuadre (L4)

- `NetoCalculado = Σ Importe` de todos los conceptos.
- `Diferencia = ImporteNeto - NetoCalculado`.
- **Cuadra** si `|Diferencia| <= 0,01`. Si no cuadra, se avisa en la revisión y en la hoja Resumen, pero **no se bloquea** el guardado.

### 1.7 Cabecera: reglas generales

- **`NumeroLiquidacion`:** si el formato no trae número, se arma como `"<FechaLiquidacion en yyyyMMdd>-<NumeroComercio>"`, por ejemplo `20261130-00000000`. Si además falta `NumeroComercio`, queda solo `"<yyyyMMdd>"`.
- `NumeroLiquidacion` y `NumeroComercio` se guardan con `Trim()` y `ToUpperInvariant()` en **todos** los formatos. Así coinciden entre el PDF y la planilla, y la detección de duplicados (H2) funciona entre formatos.
- **`ImporteBruto`:** se usa el valor informado. Si el formato no lo informa, es `Σ Importe` de los conceptos `VentasBrutas`.
- **`ImporteNeto`:** es siempre el valor informado por la procesadora, o el que se deriva de columnas de neto (ver Mercado Pago).
- **`Orden`:** empieza en 1 y sigue el orden del documento (ver cada formato). El generador escribe los conceptos del PDF **en el mismo orden** que los de la planilla.

### 1.8 Planillas: reglas de lectura comunes

- **`.xlsx`:** se lee la **primera hoja**. La fila 1 tiene los encabezados y los datos empiezan en la fila 2. Las filas completamente vacías se ignoran.
- **`.csv`:**
  - Codificación UTF-8, con o sin BOM. Si los bytes no son UTF-8 válido, se decodifica como Windows-1252.
  - El generador escribe UTF-8 **con BOM**.
  - Separador: si la primera línea contiene `;`, el separador es `;`; si no, es `,`.
  - Se aceptan campos entre comillas dobles (RFC 4180, como hace CsvHelper).
- **Encabezados:**
  - Se comparan normalizados (1.2), así que no importan las mayúsculas ni las tildes.
  - El **orden de las columnas no importa** y las columnas que no figuran en este documento se ignoran.
  - Si falta una columna **obligatoria**, se responde 400 con `El archivo no parece una liquidación de <Procesadora>.`
- **Celdas de texto** (números de liquidación, comercio, cupón o referencia): se leen como texto, conservando los ceros a la izquierda. En `.xlsx`, una celda numérica en estas columnas se convierte a texto sin decimales.
- **Una liquidación por archivo:** en Payway y Getnet, si las filas tienen distintos `N° de liquidación`, se responde 400 con `El archivo contiene más de una liquidación de <Procesadora>. Subí una liquidación por archivo.` Es una decisión de este documento, porque el modelo tiene una liquidación por archivo.

### 1.9 PDF: reglas de lectura comunes

- **Líneas:** `PdfLineas` agrupa las palabras de cada página por coordenada Y (tolerancia sugerida: ±2 pt), las ordena por X y las une con **un espacio**. Las páginas se procesan en orden.
- **Texto legible:** si el documento no tiene ninguna letra extraíble, se responde 400 con un mensaje que menciona "texto legible" (por ejemplo, un PDF escaneado).
- **Identificación:** alguna línea normalizada tiene que **contener** el nombre de la procesadora: `MERCADO PAGO`, `PAYWAY` o `GETNET`.
- **Cabecera:** cada patrón de cabecera se busca en **todas** las líneas normalizadas, y se usa la primera coincidencia.
- **Sección de conceptos:**
  - Empieza en la línea siguiente a la que, normalizada, es exactamente `DETALLE DE CONCEPTOS`.
  - Termina en la primera línea que, normalizada, empieza con `TOTAL BRUTO:` o con la etiqueta de neto de la procesadora (`NETO A COBRAR:` o `TOTAL NETO:`).
  - Dentro de la sección, cada línea se evalúa con esta expresión sobre el **texto original** (sin normalizar, con los espacios ya colapsados):

    ```text
    ^(?:(?<fecha>\d{2}/\d{2}/\d{4}) )?(?<concepto>.*\S) (?<importe>-?\d{1,3}(?:\.\d{3})*,\d{2})$
    ```

    - `concepto` → `ConceptoOriginal`, tal como aparece, con tildes y mayúsculas originales.
    - `fecha` → `ConceptoLiquidacion.Fecha`, o `null` si no viene.
    - `importe` → `Importe`, con la cultura AR.
    - `Referencia` queda en `null` en los PDF.
  - Las líneas de la sección que no cumplen la expresión se ignoran. Por ejemplo, el título de columnas `Fecha Concepto Importe`, un "Página 1 de 2" o el título repetido en otra página.
- **Reconocimiento (L3):** hacen falta la identificación, todas las líneas de cabecera obligatorias de la procesadora, el marcador `DETALLE DE CONCEPTOS`, la línea de neto y **al menos una** línea de concepto. Si falta algo, se responde 400 con `El archivo no parece una liquidación de <Procesadora>.`
- **Generación (para `GeneradorEjemplos`):**
  - Se usan solo las fuentes Standard14 de PdfPig (`Helvetica` y `Helvetica-Bold`), con **solo caracteres de WinAnsiEncoding**:
    - guion ASCII `-` y nunca `−` (U+2212) ni `–`;
    - `N°` con el signo de grado U+00B0;
    - comillas rectas y sin emojis.
  - Diseño sugerido:
    - página A4 (595 × 842 pt) y margen izquierdo de 50 pt;
    - título en Helvetica-Bold de 14 pt y el resto en Helvetica de 10 pt, con 14 pt entre líneas;
    - cada línea de cabecera y de totales es **un único texto** `Etiqueta: valor` en x = 50;
    - en las líneas de concepto, la fecha va en x = 50, el concepto en x = 120 y el importe alineado a la derecha, terminando en x = 545.

### 1.10 Reglas de clasificación (C2)

- Se evalúan sobre `Normalizar(ConceptoOriginal)`.
- Primero van las **reglas de la procesadora** y después las **reglas comunes**, cada grupo en el orden listado. **Gana la primera que coincide.**
- Todas son expresiones regulares .NET con `RegexOptions.CultureInvariant`.
- Los conceptos que salen de una **columna con significado fijo** de una planilla no pasan por las reglas: van directo a la categoría indicada en la sección de la procesadora.
- Si ninguna regla coincide, el concepto queda como `SinClasificar`.

**Reglas comunes**, en orden:

```text
C1  ImpuestoDebitosCreditos   \b25\.?413\b|CREDITOS Y DEBITOS|DEBITOS Y CREDITOS
C2  PercepcionIva             \bPERC(EPCION)?\b\.?.*\bIVA\b|\bR\.?G\.? ?2408\b
C3  RetencionIva              \bRET(ENCION)?\b\.?.*\bIVA\b|\bR\.?G\.? ?140\b
C4  RetencionGanancias        \bGANANCIAS\b|\bR\.?G\.? ?4622\b
C5  PercepcionIibb            \bPERC(EPCION)?\b\.?.*\b(IIBB|INGRESOS BRUTOS|ISIB)\b
C6  RetencionIibb             \bRET(ENCION)?\b\.?.*\b(IIBB|INGRESOS BRUTOS|ISIB)\b|\bSIRTAC\b
C7  ImpuestoSellos            \bSELLOS\b
C8  IvaCreditoFiscal          \bIVA\b
C9  DevolucionesContracargos  CONTRACARGO|DEVOLUCION|ANULACION|ANULAD|RECHAZ|DESCONOCIMIENTO
C10 VentasBrutas              ^VENTAS?\b
C11 CostoFinanciero           COSTO FINANCIERO|\bCFT\b|\bCUOTAS?\b|FINANCIACION|FINANCIAMIENTO|ANTICIPO|ANTICIPACION|ANTICIPAD[OA]|ADELANTO|PAGO INMEDIATO|CARGO FINANCIERO|\bINTERES(ES)?\b
C12 Arancel                   ARANCEL|COMISION
C13 OtrosCargos               ENVIO|\bCARGOS?\b|CUPON|MANTENIMIENTO|ALQUILER|ABONO
```

Por qué este orden:

- Las percepciones y retenciones de IVA (C2 y C3) van antes que el IVA genérico (C8).
- El IVA genérico (C8) va antes que el costo financiero y el arancel. Así `IVA 10,5% sobre costo financiero` es `IvaCreditoFiscal` y no `CostoFinanciero`.
- Las devoluciones (C9) van antes que las ventas, para que `Ventas anuladas` sea un ajuste.
- `^VENTAS?\b` (C10) está anclada al principio y va antes que C11, para que `Ventas en cuotas` sea venta y no costo financiero.
- C11 va antes que C12 y C13, para que `Comisión por adelanto` y `Cargo por anticipo` sean costo financiero.

Control obligatorio: el texto `Concepto de ejemplo sin regla` (normalizado `CONCEPTO DE EJEMPLO SIN REGLA`) **no coincide con ninguna regla**, ni común ni de procesadora. Hay que cubrirlo con un test.

Las retenciones de IVA y de Ganancias sobre cobros con tarjeta fueron derogadas para los pagos desde el 1/9/2024 (ver la sección 5). Sus reglas (C3 y C4) se mantienen para leer liquidaciones anteriores y para algún caso residual. Los ejemplos no las usan.

### 1.11 Mensajes de error de lectura (400, en `ApiResult`)

| Caso | Mensaje |
| --- | --- |
| Extensión no aceptada | `Formato no admitido. Los formatos aceptados son .pdf, .xlsx y .csv.` |
| Más de 10 MB | `El archivo supera el máximo de 10 MB.` |
| PDF sin texto | `El PDF no tiene texto legible (puede ser un escaneo). Descargá la liquidación en PDF original o en planilla.` |
| No se reconoce el formato | `El archivo no parece una liquidación de <Procesadora>.` (con detalle opcional, por ejemplo `Falta la columna "Neto a cobrar".`) |
| Varias liquidaciones en un archivo | `El archivo contiene más de una liquidación de <Procesadora>. Subí una liquidación por archivo.` |

`<Procesadora>` se escribe `Mercado Pago`, `Payway` o `Getnet`.

---

## 2. Mercado Pago

### 2.1 Fuentes

Documentación para desarrolladores de Mercado Pago Argentina sobre el **"Reporte de Liquidaciones"** (en inglés, *released money*):

- Introducción: <https://www.mercadopago.com.ar/developers/es/docs/reports/released-money/introduction>
- Generar el reporte: <https://www.mercadopago.com.ar/developers/es/docs/reports/released-money/generate>
- Usos del reporte: <https://www.mercadopago.com.ar/developers/es/docs/reports/released-money/how-to-use>
- Campos del reporte (glosario): <https://www.mercadopago.com.ar/developers/es/docs/reports/released-money/report-fields>
- API del reporte (configuración y ejemplo de CSV): <https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/reports/released-money/api>

**Verificado:**

- **Nombre y ubicación:** el reporte se llama "Reporte de Liquidaciones". Se genera desde *Informes y facturación > Reportes de ventas y extractos de cuenta > Liquidaciones > Crear reporte*, o por API. Cubre hasta 60 días.
- **Formatos de descarga:** `.csv` y `.xlsx`. El nombre del archivo es `prefijo-configurable-fecha-de-creación.csv` (ejemplo oficial: `mitienda-28-05-2024.csv`).
- **CSV:** el separador base es la coma (`,`). La API permite otro separador con `separator` (ejemplo oficial: `";"`). El orden de las columnas es fijo, pero las columnas incluidas se configuran con `columns`.
- **Idioma de los encabezados:** `report_translation` cambia el idioma de los encabezados (`en`, `es`, `pt`). La documentación solo muestra los encabezados en inglés (códigos en mayúsculas).
- **Ejemplo oficial de CSV:**

  ```text
  DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,MP_FEE_AMOUNT,FINANCING_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,TAXES_AMOUNT,COUPON_AMOUNT,INSTALLMENTS,PAYMENT_METHOD
  2018-04-17T15:11:12.000-04:00,,,release,payment,225.96,0.00,269.00,-43.04,0.00,0.00,0.00,0.00,1,account_money
  ```

  Del ejemplo sale que los importes usan **punto decimal y no tienen separador de miles**, y que la comisión viene **negativa** (`-43.04`): `269.00 - 43.04 = 225.96`.
- **Fechas:** `DATE` es DateTime (`yyyy-MM-dd'T'HH:mm:ssZ`). La zona horaria predeterminada es GMT-04 (`display_timezone`).
- **Columnas (66 en total) con su descripción.** Las que usa este documento:

  | Columna | Descripción oficial |
  | --- | --- |
  | `DATE` | Fecha de liberación, cuando la transacción afecta el saldo disponible |
  | `SOURCE_ID` | ID de la transacción en Mercado Pago |
  | `EXTERNAL_REFERENCE` | Código de la operación según su origen; puede estar vacío |
  | `RECORD_TYPE` | Tipo de registro: `initial_available_balance`, `release`, `total` o `available_balance` |
  | `DESCRIPTION` | Concepto del movimiento (ver la tabla de 2.4) |
  | `NET_CREDIT_AMOUNT` | "Acreditado al monto disponible" |
  | `NET_DEBIT_AMOUNT` | "Debitado al monto disponible" |
  | `GROSS_AMOUNT` | Valor bruto antes de deducciones |
  | `MP_FEE_AMOUNT` | "Comisión de Mercado Pago y/o Mercado Libre. **Incluye IVA.**" |
  | `FINANCING_FEE_AMOUNT` | "Costo por ofrecer cuotas sin interés." |
  | `SHIPPING_FEE_AMOUNT` | Costo de envío |
  | `TAXES_AMOUNT` | "Impuestos cobrados por retenciones de Ingresos Brutos, IVA, Ganancias; e impuestos sobre los Créditos y Débitos, entre otros." |
  | `COUPON_AMOUNT` | Valor total del cupón de descuento |
  | `INSTALLMENTS` | Cantidad de cuotas |
  | `PAYMENT_METHOD` | Medio de pago |
  | `TAX_DETAIL` | Jurisdicción del impuesto retenido en `TAXES_AMOUNT` (por ejemplo `cordoba`, `mendoza`, `santa_fe`, `tucuman`) o `devolución_percepción_gral` |
  | `STORE_ID` | ID de sucursal en comercio físico |

- **Secciones del reporte:** el reporte se organiza en *Initial Available Balance*, *Release*, *Block*, *Unblock*, *Subtotal* y *Total*. "Total" es la diferencia entre lo acreditado y lo debitado.
- **Códigos de `DESCRIPTION` en Argentina:** los de la tabla de 2.4, con sus nombres oficiales en español. La documentación aclara que **`tax_withholding` en Argentina son solo retenciones de Ingresos Brutos**, y que las percepciones se debitan como otra operación.
- **Sin número de liquidación ni número de comercio:** ninguna de las 66 columnas documentadas es un número de liquidación ni de comercio.

**No verificado:**

- No hay una **liquidación en PDF** de Mercado Pago documentada públicamente. El formato PDF de 2.3 es íntegramente un **Supuesto (sin muestra real)**.
- Tampoco están documentados los encabezados en español (con `report_translation = es`), el formato de los `.xlsx` descargados desde el panel (tipos de celda) ni la estructura JSON de `TAXES_DISAGGREGATED`.

### 2.2 Planilla (`.xlsx` / `.csv`): formato adoptado

Es un **subconjunto del reporte oficial**, con los encabezados en inglés tal como aparecen en el ejemplo oficial. Cultura de importes: **Punto**.

**Columnas que escribe el generador, en este orden:**

```text
DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,MP_FEE_AMOUNT,FINANCING_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,TAXES_AMOUNT,COUPON_AMOUNT,INSTALLMENTS,PAYMENT_METHOD,TAX_DETAIL,STORE_ID
```

Las primeras 15 son las del ejemplo oficial, en su orden. `TAX_DETAIL` y `STORE_ID` son columnas documentadas que se agregan al final.

| Columna | ¿Obligatoria para reconocer el archivo? | Uso |
| --- | --- | --- |
| `DATE` | Sí | Fecha del concepto y período |
| `SOURCE_ID` | Sí | `Referencia` |
| `RECORD_TYPE` | Sí | Filtro de filas |
| `DESCRIPTION` | Sí | Tipo de fila y texto del concepto |
| `NET_CREDIT_AMOUNT` | Sí | Neto |
| `NET_DEBIT_AMOUNT` | Sí | Neto |
| `GROSS_AMOUNT` | Sí | Concepto de venta |
| `MP_FEE_AMOUNT` | Sí | Conceptos de comisión e IVA |
| `FINANCING_FEE_AMOUNT` | No (si falta, vale 0) | Concepto de costo financiero |
| `SHIPPING_FEE_AMOUNT` | No (si falta, vale 0) | Concepto de envío |
| `TAXES_AMOUNT` | No (si falta, vale 0) | Concepto de retención de IIBB |
| `COUPON_AMOUNT` | No (si falta, vale 0) | Concepto de cupón |
| `TAX_DETAIL` | No | Texto de la retención |
| `STORE_ID` | No | `NumeroComercio` |
| `EXTERNAL_REFERENCE`, `INSTALLMENTS`, `PAYMENT_METHOD` y cualquier otra | No | Se ignoran |

- **CSV:** separador `,` (también se acepta `;`, por la opción oficial `separator`), punto decimal y sin separador de miles.
- **`.xlsx`:**
  - el generador escribe los importes como celdas numéricas;
  - `DATE`, `SOURCE_ID` y `STORE_ID` van como texto;
  - el lector acepta celdas de importe numéricas o texto con cultura Punto.

**Filas que se procesan:**

1. Solo las filas con `RECORD_TYPE` igual a `release`, sin distinguir mayúsculas. Las demás se ignoran por completo: `initial_available_balance`, `total`, `available_balance`, `block`, `unblock`, `subtotal`, etc.
2. Dentro de esas, también se ignoran las de `DESCRIPTION` igual a `payout` (retiro a cuenta bancaria) y las que empiezan con `reserve_for_` (reservas). No son conceptos de la liquidación.
3. Si no queda ninguna fila procesada, el archivo "no parece una liquidación de Mercado Pago".

**Conceptos.** Las filas se recorren en orden y los conceptos se numeran en ese orden:

- **Filas con `DESCRIPTION` = `payment`.** Cada columna de importe distinta de 0 genera un concepto, en este orden y con estos textos fijos (columnas con significado fijo, sin pasar por las reglas):

  | Columna | `ConceptoOriginal` | Categoría | Importe |
  | --- | --- | --- | --- |
  | `GROSS_AMOUNT` | `Venta bruta` | `VentasBrutas` | el valor |
  | `MP_FEE_AMOUNT` (parte neta) | `Comisión de Mercado Pago` | `Arancel` | `Round(MP_FEE_AMOUNT / 1,21; 2; AwayFromZero)` |
  | `MP_FEE_AMOUNT` (parte de IVA) | `IVA 21% sobre comisión` | `IvaCreditoFiscal` | `MP_FEE_AMOUNT - parte neta` |
  | `FINANCING_FEE_AMOUNT` | `Costo de cuotas sin interés` | `CostoFinanciero` | el valor |
  | `SHIPPING_FEE_AMOUNT` | `Costo de envío` | `OtrosCargos` | el valor |
  | `TAXES_AMOUNT` | `Retención IIBB` + (` ` + `TAX_DETAIL` si no está vacío) | `RetencionIibb` | el valor |
  | `COUPON_AMOUNT` | `Cupón de descuento` | `OtrosCargos` | el valor |

  - Cada concepto lleva `Fecha` = fecha de `DATE` y `Referencia` = `SOURCE_ID`.
  - El IVA se separa de la comisión porque la documentación dice "Incluye IVA". La alícuota del 21 % y que el comercio sea responsable inscripto son un **Supuesto (sin muestra real)**.
  - Que `TAXES_AMOUNT` sea retención de IIBB sale de la aclaración oficial ("en Argentina son únicamente retenciones de Ingresos Brutos"). Igual es un **Supuesto (sin muestra real)** para el caso de que la columna mezcle otros impuestos.
  - Que `COUPON_AMOUNT` vaya a `OtrosCargos` también es un **Supuesto (sin muestra real)**.
- **Cualquier otra fila procesada** (`refund`, `chargeback`, `tax_iva`, `tax_credit_debit`, `tax_withholding`, etc.) genera **un solo concepto**:
  - `ConceptoOriginal` = valor de `DESCRIPTION`, tal como viene (el código);
  - `Importe` = `NET_CREDIT_AMOUNT - NET_DEBIT_AMOUNT`;
  - `Fecha` = fecha de `DATE` y `Referencia` = `SOURCE_ID` (o `null` si está vacío);
  - la categoría sale de las **reglas** (2.4 y 1.10);
  - las demás columnas de importe de esa fila se ignoran.

**Cabecera:**

| Campo | De dónde sale |
| --- | --- |
| `FechaLiquidacion` | Mayor fecha (`DATE`) entre las filas procesadas |
| `PeriodoDesde` / `PeriodoHasta` | Menor y mayor fecha (`DATE`) entre las filas procesadas |
| `NumeroComercio` | Primer `STORE_ID` no vacío entre las filas procesadas; `null` si no hay. **Supuesto (sin muestra real):** Mercado Pago no informa un número de comercio, y el ID de sucursal es lo más parecido al número de establecimiento de las tarjetas. |
| `NumeroLiquidacion` | El reporte no lo trae: `"<FechaLiquidacion yyyyMMdd>-<NumeroComercio>"` (1.7) |
| `ImporteBruto` | No lo informa: `Σ` de los conceptos `VentasBrutas` |
| `ImporteNeto` | `Σ (NET_CREDIT_AMOUNT - NET_DEBIT_AMOUNT)` de las filas procesadas. Los netos por fila los informa Mercado Pago, así que el cuadre detecta si la apertura por columnas no reproduce el neto de alguna fila. |

Limitaciones conocidas, todas **Supuesto (sin muestra real)**:

- Un reporte generado con encabezados en español o portugués (`report_translation`) no se reconoce.
- Dos reportes que terminan el mismo día dan el mismo `NumeroLiquidacion`, y el segundo responde 409. La recomendación es generar reportes por períodos que no se superpongan.

### 2.3 PDF: formato adoptado (**Supuesto (sin muestra real)**)

No hay una liquidación PDF pública de Mercado Pago. El formato es propio y refleja el mismo contenido que la planilla. Cultura de importes: **AR**.

Líneas, en este orden:

```text
Mercado Pago - Reporte de liquidaciones                     <- identificación (contiene "MERCADO PAGO")
Titular: Comercio de ejemplo                                <- informativa, se ignora
Fecha de pago: dd/mm/aaaa                                   <- obligatoria
N° de comercio: <n>                                         <- opcional
Período: dd/mm/aaaa al dd/mm/aaaa                           <- opcional
Detalle de conceptos                                        <- marcador obligatorio
Fecha Concepto Importe                                      <- títulos de columna, se ignora
dd/mm/aaaa <concepto> <importe>                             <- una línea por concepto
Total bruto: <importe>                                      <- opcional; fin de la sección
Neto a cobrar: <importe>                                    <- obligatoria
```

Patrones de cabecera, sobre la línea normalizada:

```text
Fecha de pago   ^FECHA DE PAGO: (?<v>\d{2}/\d{2}/\d{4})$
Comercio        ^(?:N°|NRO\.?|NUMERO) DE COMERCIO: (?<v>\S+)$
Período         ^PERIODO: (?<desde>\d{2}/\d{2}/\d{4}) AL (?<hasta>\d{2}/\d{2}/\d{4})$
Total bruto     ^TOTAL BRUTO: (?<v>-?\d{1,3}(?:\.\d{3})*,\d{2})$
Neto            ^NETO A COBRAR: (?<v>-?\d{1,3}(?:\.\d{3})*,\d{2})$
```

| Campo | De dónde sale |
| --- | --- |
| `FechaLiquidacion` | `Fecha de pago:`. Para Mercado Pago es el último día liberado, igual que en la planilla. |
| `PeriodoDesde` / `PeriodoHasta` | `Período:`, o `null` si falta |
| `NumeroComercio` | `N° de comercio:`, o `null` si falta |
| `NumeroLiquidacion` | El PDF **no** trae número. Se arma igual que en la planilla: `"<yyyyMMdd>-<NumeroComercio>"`. Si el PDF tuviera una línea `N° de liquidación:`, se ignora para no romper la equivalencia con la planilla. |
| `ImporteBruto` | `Total bruto:`, o `Σ VentasBrutas` si falta |
| `ImporteNeto` | `Neto a cobrar:` |

Textos de las líneas de concepto:

- Los conceptos que en la planilla salen de columnas se escriben con **el mismo texto** que genera el lector de planilla: `Venta bruta`, `Comisión de Mercado Pago`, `IVA 21% sobre comisión`, `Costo de cuotas sin interés`, `Costo de envío`, `Retención IIBB <TAX_DETAIL>` y `Cupón de descuento`.
- Los que en la planilla son códigos de `DESCRIPTION` se escriben con el **nombre oficial en español** de la tabla de 2.4. Por ejemplo, `tax_iva` → `Percepción IVA Régimen General`.

### 2.4 Conceptos y mapeo a categoría

**Reglas propias de Mercado Pago.** Se evalúan antes que las comunes, en este orden y sobre el texto normalizado:

```text
M1  ImpuestoDebitosCreditos   TAX_CREDIT_DEBIT|TAX_WITHHOLDING_(PAYER|COLLECTOR|PAYOUT|SHIPPING)
M2  PercepcionIva             TAX_IVA
M3  PercepcionIibb            TAX_PAYMENT_(IBCF|IIBB|IBEX)|TAX_IIBB
M4  RetencionIibb             TAX_WITHHOLDING|TAX_WITHDHOLDING|^RETENCION DE IMPUESTO\b
M5  OtrosCargos               ^SHIPPING
M6  DevolucionesContracargos  ^(REFUND|CHARGEBACK|DISPUTE)
M7  CostoFinanciero           ^FEE.RELEASE_IN_ADVANCE
```

- M1 va antes que M4 porque `TAX_WITHHOLDING_COLLECTOR` contiene `TAX_WITHHOLDING`.
- `TAX_WITHDHOLDING` cubre la grafía con la que la documentación escribe `tax_withdholding_cancel`.

| Texto tal como aparece (planilla → PDF) | Fuente | Categoría | Regla |
| --- | --- | --- | --- |
| columna `GROSS_AMOUNT` → `Venta bruta` | Verificado (columna); texto: Supuesto | `VentasBrutas` | columna / C10 |
| columna `MP_FEE_AMOUNT` → `Comisión de Mercado Pago` | Verificado ("Incluye IVA"); apertura: Supuesto | `Arancel` | columna / C12 |
| columna `MP_FEE_AMOUNT` → `IVA 21% sobre comisión` | Supuesto (sin muestra real) | `IvaCreditoFiscal` | columna / C8 |
| columna `FINANCING_FEE_AMOUNT` → `Costo de cuotas sin interés` | Verificado | `CostoFinanciero` | columna / C11 |
| columna `SHIPPING_FEE_AMOUNT` → `Costo de envío` | Verificado | `OtrosCargos` | columna / C13 |
| columna `TAXES_AMOUNT` → `Retención IIBB <jurisdicción>` | Verificado (nota de Argentina) | `RetencionIibb` | columna / C6 |
| columna `COUPON_AMOUNT` → `Cupón de descuento` | Supuesto (sin muestra real) | `OtrosCargos` | columna / C13 |
| `payment` (Pago) | Verificado | se abre por columnas | — |
| `refund` → `Devolución de dinero` | Verificado | `DevolucionesContracargos` | M6 / C9 |
| `chargeback` → `Contracargo` | Verificado | `DevolucionesContracargos` | M6 / C9 |
| `dispute` → `Reclamo` | Verificado | `DevolucionesContracargos` | M6 / Sin regla común (ver nota) |
| `shipping`, `shipping_cancel`, `shipping_refund`, `shipping_return` → `Tarifa de envío` | Verificado | `OtrosCargos` | M5 / C13 |
| `fee-release_in_advance` → `Comisión por adelanto` | Verificado | `CostoFinanciero` | M7 / C11 |
| `tax_withholding` → `Retención de impuesto` | Verificado (solo IIBB en Argentina) | `RetencionIibb` | M4 |
| `tax_withholding_cancel` → `Retención de impuesto cancelada` | Verificado | `RetencionIibb` (importe +) | M4 |
| `tax_payment_ibcf` → `Percepción General IIBB CABA` | Verificado | `PercepcionIibb` | M3 / C5 |
| `tax_payment_ibcf_cancel` → `Anulación Percepción IIBB CABA` | Verificado | `PercepcionIibb` (importe +) | M3 / C5 |
| `tax_payment_iibb` → `Percepción IIBB Buenos Aires` | Verificado | `PercepcionIibb` | M3 / C5 |
| `tax_payment_ibex` → `Percepción sujeto excedido Régimen Simplificado 2%` | Verificado | `PercepcionIibb` | M3 / Sin regla común (ver nota) |
| `tax_iibb_<jurisdicción>` → `Percepción IIBB <jurisdicción>` | Verificado | `PercepcionIibb` | M3 / C5 |
| `tax_iva` → `Percepción IVA Régimen General` | Verificado | `PercepcionIva` | M2 / C2 |
| `tax_iva_cre` → `Percepción IVA Régimen General - Cuotas sin Tarjeta` | Verificado | `PercepcionIva` | M2 / C2 |
| `tax_credit_debit` → `Impuesto sobre Créditos y Débitos` | Verificado | `ImpuestoDebitosCreditos` | M1 / C1 |
| `tax_withholding_collector` → `Créditos y Débitos en cobros` (también `_payer`, `_payout`, `_shipping`) | Verificado | `ImpuestoDebitosCreditos` | M1 / C1 |
| `Concepto de ejemplo sin regla` | Ejemplo sintético | `SinClasificar` | ninguna |

Nota sobre los nombres en español:

- Los nombres oficiales `Reclamo` y `Percepción sujeto excedido Régimen Simplificado 2%` **no** coinciden con ninguna regla común. En la planilla sí se clasifican, porque ahí se lee el código y lo toma la regla de Mercado Pago (M6 y M3).
- En un PDF quedarían `SinClasificar`. Es aceptable porque el formato PDF es supuesto y no se usan en los ejemplos.
- Si se quiere cubrirlos, se agregan `RECLAMO` a M6 y `SUJETO EXCEDIDO` a M3.

Otros códigos documentados quedan `SinClasificar` hasta que se decida su categoría: `asset_management_gain`, `asset_management_loss`, `credit_payment`, `tip`, `digitalchange_transaction` y `restriction`.

### 2.5 Ejemplo sintético: Mercado Pago

Datos ficticios: "Comercio de ejemplo", `STORE_ID` = `00000000`, noviembre de 2026.

**Cabecera esperada (igual en PDF, `.xlsx` y `.csv`):**

| Campo | Valor |
| --- | --- |
| `NumeroLiquidacion` | `20261130-00000000` |
| `FechaLiquidacion` | 2026-11-30 |
| `PeriodoDesde` / `PeriodoHasta` | 2026-11-02 / 2026-11-30 |
| `NumeroComercio` | `00000000` |
| `ImporteBruto` | 150.000,00 |
| `ImporteNeto` | 137.410,00 |

**`.csv`** (UTF-8 con BOM, separador `,`):

```text
DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,MP_FEE_AMOUNT,FINANCING_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,TAXES_AMOUNT,COUPON_AMOUNT,INSTALLMENTS,PAYMENT_METHOD,TAX_DETAIL,STORE_ID
2026-11-02T00:00:00.000-04:00,,,initial_available_balance,,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,
2026-11-02T10:15:00.000-04:00,10000000001,venta-0001,release,payment,94160.00,0.00,100000.00,-4840.00,0.00,0.00,-1000.00,0.00,1,visa,cordoba,00000000
2026-11-15T16:40:00.000-04:00,10000000002,venta-0002,release,payment,44580.00,0.00,50000.00,-2420.00,-3000.00,0.00,0.00,0.00,6,master,,00000000
2026-11-30T09:00:00.000-04:00,10000000003,,release,tax_iva,0.00,180.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,00000000
2026-11-30T09:00:00.000-04:00,10000000004,,release,tax_credit_debit,0.00,900.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,00000000
2026-11-30T09:00:00.000-04:00,10000000005,,release,Concepto de ejemplo sin regla,0.00,250.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,00000000
2026-11-30T23:59:59.000-04:00,,,total,,138740.00,1330.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,
```

- Las filas `initial_available_balance` y `total` están para probar que se ignoran.
- En un reporte real, `DESCRIPTION` es un código. `Concepto de ejemplo sin regla` solo existe para probar la corrección manual (C3).

**`.xlsx`:**

- Hoja única `Liquidaciones`, con las mismas columnas y filas que el `.csv`.
- Los importes son celdas numéricas con formato `0.00`.
- `DATE`, `SOURCE_ID`, `EXTERNAL_REFERENCE`, `RECORD_TYPE`, `DESCRIPTION`, `PAYMENT_METHOD`, `TAX_DETAIL` y `STORE_ID` van como texto.
- `INSTALLMENTS` va como número, o vacío.

**PDF** (texto de las líneas, en orden):

```text
Mercado Pago - Reporte de liquidaciones
Titular: Comercio de ejemplo
Fecha de pago: 30/11/2026
N° de comercio: 00000000
Período: 02/11/2026 al 30/11/2026
Detalle de conceptos
Fecha Concepto Importe
02/11/2026 Venta bruta 100.000,00
02/11/2026 Comisión de Mercado Pago -4.000,00
02/11/2026 IVA 21% sobre comisión -840,00
02/11/2026 Retención IIBB cordoba -1.000,00
15/11/2026 Venta bruta 50.000,00
15/11/2026 Comisión de Mercado Pago -2.000,00
15/11/2026 IVA 21% sobre comisión -420,00
15/11/2026 Costo de cuotas sin interés -3.000,00
30/11/2026 Percepción IVA Régimen General -180,00
30/11/2026 Impuesto sobre Créditos y Débitos -900,00
30/11/2026 Concepto de ejemplo sin regla -250,00
Total bruto: 150.000,00
Neto a cobrar: 137.410,00
```

**Conceptos esperados y cuenta:**

| Orden | Concepto (planilla) | Concepto (PDF) | Categoría | Importe |
| --- | --- | --- | --- | --- |
| 1 | Venta bruta | Venta bruta | `VentasBrutas` | 100.000,00 |
| 2 | Comisión de Mercado Pago | Comisión de Mercado Pago | `Arancel` | -4.000,00 |
| 3 | IVA 21% sobre comisión | IVA 21% sobre comisión | `IvaCreditoFiscal` | -840,00 |
| 4 | Retención IIBB cordoba | Retención IIBB cordoba | `RetencionIibb` | -1.000,00 |
| 5 | Venta bruta | Venta bruta | `VentasBrutas` | 50.000,00 |
| 6 | Comisión de Mercado Pago | Comisión de Mercado Pago | `Arancel` | -2.000,00 |
| 7 | IVA 21% sobre comisión | IVA 21% sobre comisión | `IvaCreditoFiscal` | -420,00 |
| 8 | Costo de cuotas sin interés | Costo de cuotas sin interés | `CostoFinanciero` | -3.000,00 |
| 9 | tax_iva | Percepción IVA Régimen General | `PercepcionIva` | -180,00 |
| 10 | tax_credit_debit | Impuesto sobre Créditos y Débitos | `ImpuestoDebitosCreditos` | -900,00 |
| 11 | Concepto de ejemplo sin regla | Concepto de ejemplo sin regla | `SinClasificar` | -250,00 |

Cómo se construyen los importes:

- Comisiones del 4 % más IVA 21 %:
  - fila 1: `-4.840,00 / 1,21 = -4.000,00`, con IVA `-840,00`;
  - fila 2: `-2.420,00 / 1,21 = -2.000,00`, con IVA `-420,00`.
- Percepción de IVA: 3 % de las comisiones netas, `0,03 × 6.000 = 180`.
- Impuesto sobre los créditos y débitos: 0,6 % de las ventas, `0,006 × 150.000 = 900`.

La cuenta:

```text
Ventas                       100.000,00 + 50.000,00                       = 150.000,00
Deducciones   4.000 + 840 + 1.000 + 2.000 + 420 + 3.000 + 180 + 900 + 250 =  12.590,00
Neto calculado               150.000,00 - 12.590,00                       = 137.410,00
Neto informado (planilla)    94.160 + 44.580 - 180 - 900 - 250            = 137.410,00
Diferencia                                                                =       0,00
```

Control por fila:

- Fila 1: `100.000 - 4.840 - 1.000 = 94.160` = `NET_CREDIT_AMOUNT`.
- Fila 2: `50.000 - 2.420 - 3.000 = 44.580` = `NET_CREDIT_AMOUNT`.

Nombre del Excel exportado: `Liquidacion_MercadoPago_20261130-00000000.xlsx`.

---

## 3. Payway (ex Prisma Medios de Pago)

### 3.1 Fuentes

- Centro de ayuda: <https://ayuda.payway.com.ar/>
- Conciliaciones (Mi Payway): <https://ayuda.payway.com.ar/cuentapayway/conciliaciones>
- Informe de ventas y liquidaciones: <https://ayuda.payway.com.ar/cobros/informe-de-ventas>
- Plazos de acreditación y comisiones: <https://ayuda.payway.com.ar/cobros/plazos-acreditacion-y-comisiones>
- Contracargos: <https://ayuda.payway.com.ar/cobros/contracargos>
- Cuotas: <https://ayuda.payway.com.ar/cobros/cuotas>
- Planes y precios: <https://www.payway.com.ar/planes-precios>
- Cobro anticipado: <https://www.payway.com.ar/anticipacion-pagos>
- Banco Provincia, adhesión de comercios (fuente de terceros): <https://www.bancoprovincia.com.ar/web/adhesion_comercios>
- iKiwi, "Cuánto cuesta cobrar con tarjeta" (fuente de terceros, sobre Prisma): <https://ikiwi.net.ar/tarjetas/credito/cuanto-cuesta-cobrar/>

**Verificado:**

- En Mi Payway, el menú "Liquidaciones" muestra "tus liquidaciones diarias y mensuales **por marca de tarjeta**".
- La herramienta de conciliación permite:
  - "Descargar **en PDF** la liquidación de cada tarjeta";
  - "Exportar toda la información digitalizada y lista para su procesamiento contable";
  - "Conocer por cada marca: promociones, impuestos, tasas y retenciones".
- Los contracargos están en *Operar / Liquidaciones*, pestaña "contracargos, devoluciones y rechazos". Esa pestaña muestra "fecha de pago, establecimiento, monto, marca de tarjeta y cuotas". Payway usa los términos **"fecha de pago"** y **"establecimiento"**.
- Las comisiones se publican como porcentaje "+ IVA". Por ejemplo, crédito a 8 días hábiles "hasta 2.0% + IVA". "Puede variar el arancel facturado en función de la condición fiscal del comercio."
- Según Banco Provincia (terceros), en las ventas con tarjeta de crédito en cuotas "se descontará de tu liquidación de pago el arancel acordado con las marcas, las retenciones e impuestos y el Costo Financiero Total (CFT)". También habla del "cargo financiero que se te deduce de la liquidación de pago" que cobran Payway y Fiserv.
- Según iKiwi (terceros), en Prisma la ruta es *Liquidaciones > Liquidaciones Diarias*, que muestra los últimos 60 días.

**No verificado:**

- No hay documentación pública de las columnas de la exportación, del diseño del PDF, de los nombres exactos de los conceptos ni del formato del número de liquidación.
- Todo el formato adoptado de 3.2 y 3.3 es **Supuesto (sin muestra real)**. Solo usa la terminología verificada: fecha de pago, establecimiento, marca, contracargo, arancel + IVA y costo financiero.

### 3.2 Planilla (`.xlsx` / `.csv`): formato adoptado (**Supuesto (sin muestra real)**)

**Una fila por concepto.** Los datos de cabecera se repiten en cada fila, como una exportación "plana". Cultura de importes: **AR**.

Columnas que escribe el generador, en este orden:

| # | Columna | ¿Obligatoria? | Tipo y formato | Uso |
| --- | --- | --- | --- | --- |
| 1 | `Fecha de pago` | Sí | `dd/mm/aaaa` | `FechaLiquidacion` |
| 2 | `N° de liquidación` | Sí | texto | `NumeroLiquidacion` |
| 3 | `N° de establecimiento` | Sí | texto | `NumeroComercio` |
| 4 | `Período desde` | No | `dd/mm/aaaa` | `PeriodoDesde` |
| 5 | `Período hasta` | No | `dd/mm/aaaa` | `PeriodoHasta` |
| 6 | `Marca` | No | texto | Se ignora (informativa) |
| 7 | `Total bruto` | No | importe | `ImporteBruto`; si falta, `Σ VentasBrutas` |
| 8 | `Neto a cobrar` | Sí | importe | `ImporteNeto` |
| 9 | `Fecha de presentación` | No | `dd/mm/aaaa` | `Fecha` del concepto |
| 10 | `Cupón` | No | texto | `Referencia` |
| 11 | `Concepto` | Sí | texto | `ConceptoOriginal` |
| 12 | `Importe` | Sí | importe con signo | `Importe` |

- **CSV:**
  - separador `;`;
  - importes en formato argentino **con separador de miles** (`200.000,00`, `-5.400,00`);
  - fechas `dd/mm/aaaa`.
- **`.xlsx`:**
  - importes como celdas numéricas con formato `#,##0.00`;
  - fechas como celdas de fecha con formato `dd/mm/yyyy`;
  - columnas 2, 3 y 10 como texto.
- **Cabecera:** se toma de la **primera fila de datos**. Las columnas 1 a 5, 7 y 8 tienen que ser iguales en todas las filas.
  - Si cambia `N° de liquidación`, se responde 400 por varias liquidaciones (1.8).
  - Si difiere cualquier otra de esas columnas, se responde `no parece una liquidación de Payway`.
- **Conceptos:** cada fila con `Importe` distinto de 0 es un concepto, en el orden de las filas. La categoría sale de las **reglas** (comunes, porque Payway no tiene reglas propias).
- **Reconocimiento:** están las 6 columnas obligatorias y hay al menos un concepto.

### 3.3 PDF: formato adoptado (**Supuesto (sin muestra real)**)

Payway ofrece el PDF "de la liquidación de cada tarjeta" (verificado), pero su diseño no es público. Cultura de importes: **AR**.

```text
Payway - Liquidación de ventas                              <- identificación (contiene "PAYWAY")
Titular: Comercio de ejemplo                                <- informativa, se ignora
N° de liquidación: <número>                                 <- obligatoria
Fecha de pago: dd/mm/aaaa                                   <- obligatoria
N° de establecimiento: <n>                                  <- opcional
Marca: <marca>                                              <- informativa, se ignora
Período: dd/mm/aaaa al dd/mm/aaaa                           <- opcional
Detalle de conceptos                                        <- marcador obligatorio
Fecha Concepto Importe                                      <- títulos de columna, se ignora
[dd/mm/aaaa ]<concepto> <importe>                           <- la fecha es opcional en cada línea
Total bruto: <importe>                                      <- opcional; fin de la sección
Neto a cobrar: <importe>                                    <- obligatoria
```

Patrones de cabecera, sobre la línea normalizada:

```text
Liquidación       ^(?:N°|NRO\.?|NUMERO) DE LIQUIDACION: (?<v>\S+)$
Fecha de pago     ^FECHA DE PAGO: (?<v>\d{2}/\d{2}/\d{4})$
Establecimiento   ^(?:N°|NRO\.?|NUMERO) DE ESTABLECIMIENTO: (?<v>\S+)$
Período           ^PERIODO: (?<desde>\d{2}/\d{2}/\d{4}) AL (?<hasta>\d{2}/\d{2}/\d{4})$
Total bruto       ^TOTAL BRUTO: (?<v>-?\d{1,3}(?:\.\d{3})*,\d{2})$
Neto              ^NETO A COBRAR: (?<v>-?\d{1,3}(?:\.\d{3})*,\d{2})$
```

| Campo | De dónde sale |
| --- | --- |
| `NumeroLiquidacion` | `N° de liquidación:` |
| `FechaLiquidacion` | `Fecha de pago:` |
| `PeriodoDesde` / `PeriodoHasta` | `Período:`, o `null` si falta |
| `NumeroComercio` | `N° de establecimiento:`, o `null` si falta |
| `ImporteBruto` | `Total bruto:`, o `Σ VentasBrutas` si falta |
| `ImporteNeto` | `Neto a cobrar:` |

En el PDF, las líneas de concepto usan **el mismo texto** que la columna `Concepto` de la planilla.

### 3.4 Conceptos y mapeo a categoría

Payway no tiene reglas propias: se aplican las comunes (1.10). Los textos son **Supuesto (sin muestra real)**, salvo que se indique otra cosa. La lista incluye las variantes habituales en liquidaciones de tarjetas argentinas.

| Texto del concepto | Categoría | Regla | Nota |
| --- | --- | --- | --- |
| `Ventas en 1 pago` | `VentasBrutas` | C10 | |
| `Ventas en cuotas` | `VentasBrutas` | C10 | C10 va antes que C11 |
| `Ventas con tarjeta de débito` | `VentasBrutas` | C10 | |
| `Contracargo` | `DevolucionesContracargos` | C9 | término verificado |
| `Devolución` / `Anulación` / `Rechazo` | `DevolucionesContracargos` | C9 | términos verificados (pestaña "contracargos, devoluciones y rechazos") |
| `Arancel` | `Arancel` | C12 | "arancel + IVA" verificado |
| `IVA 21% sobre arancel` | `IvaCreditoFiscal` | C8 | 21 % sobre el arancel: Supuesto |
| `Costo financiero` / `Costo financiero cuotas` / `Cargo financiero` | `CostoFinanciero` | C11 | concepto verificado (Banco Provincia); texto supuesto |
| `IVA 10,5% sobre costo financiero` | `IvaCreditoFiscal` | C8 | alícuota 10,5 %: Supuesto |
| `Cargo por anticipo` / `Adelanto de liquidación` / `Cobro anticipado` | `CostoFinanciero` | C11 | el servicio "Cobro Anticipado" está verificado |
| `Percepción IVA RG 2408` | `PercepcionIva` | C2 | régimen verificado (sección 5); que Payway lo aplique es Supuesto |
| `Retención IIBB SIRTAC` | `RetencionIibb` | C6 | régimen verificado (sección 5) |
| `Retención IIBB <provincia>` / `Ret. IIBB` | `RetencionIibb` | C6 | |
| `Percepción IIBB <provincia>` | `PercepcionIibb` | C5 | |
| `Impuesto Ley 25.413` | `ImpuestoDebitosCreditos` | C1 | ley verificada; que figure en la liquidación es Supuesto |
| `Impuesto de sellos` | `ImpuestoSellos` | C7 | |
| `Retención IVA RG 140` | `RetencionIva` | C3 | régimen derogado para pagos desde el 1/9/2024 |
| `Retención Ganancias RG 4622` | `RetencionGanancias` | C4 | régimen derogado para pagos desde el 1/9/2024 |
| `Concepto de ejemplo sin regla` | `SinClasificar` | ninguna | |

### 3.5 Ejemplo sintético: Payway

Datos ficticios: "Comercio de ejemplo", establecimiento `00000000` y marca VISA.

**Cabecera esperada (igual en PDF, `.xlsx` y `.csv`):**

| Campo | Valor |
| --- | --- |
| `NumeroLiquidacion` | `4521007` |
| `FechaLiquidacion` | 2026-12-03 |
| `PeriodoDesde` / `PeriodoHasta` | 2026-11-24 / 2026-11-30 |
| `NumeroComercio` | `00000000` |
| `ImporteBruto` | 300.000,00 |
| `ImporteNeto` | 271.274,00 |

**`.csv`** (UTF-8 con BOM, separador `;`):

```text
Fecha de pago;N° de liquidación;N° de establecimiento;Período desde;Período hasta;Marca;Total bruto;Neto a cobrar;Fecha de presentación;Cupón;Concepto;Importe
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;24/11/2026;000101;Ventas en 1 pago;200.000,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;27/11/2026;000102;Ventas en cuotas;100.000,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;28/11/2026;000087;Contracargo;-5.000,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Arancel;-5.400,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;IVA 21% sobre arancel;-1.134,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Costo financiero;-8.000,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;IVA 10,5% sobre costo financiero;-840,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Percepción IVA RG 2408;-402,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Retención IIBB SIRTAC;-6.000,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Impuesto Ley 25.413;-1.800,00
03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Concepto de ejemplo sin regla;-150,00
```

**`.xlsx`:** hoja única `Liquidación`, con las mismas columnas y filas que el `.csv`, y los tipos de 3.2.

**PDF** (texto de las líneas, en orden):

```text
Payway - Liquidación de ventas
Titular: Comercio de ejemplo
N° de liquidación: 4521007
Fecha de pago: 03/12/2026
N° de establecimiento: 00000000
Marca: VISA
Período: 24/11/2026 al 30/11/2026
Detalle de conceptos
Fecha Concepto Importe
24/11/2026 Ventas en 1 pago 200.000,00
27/11/2026 Ventas en cuotas 100.000,00
28/11/2026 Contracargo -5.000,00
Arancel -5.400,00
IVA 21% sobre arancel -1.134,00
Costo financiero -8.000,00
IVA 10,5% sobre costo financiero -840,00
Percepción IVA RG 2408 -402,00
Retención IIBB SIRTAC -6.000,00
Impuesto Ley 25.413 -1.800,00
Concepto de ejemplo sin regla -150,00
Total bruto: 300.000,00
Neto a cobrar: 271.274,00
```

**Conceptos esperados y cuenta:**

| Orden | Concepto | Categoría | Importe | Cálculo |
| --- | --- | --- | --- | --- |
| 1 | Ventas en 1 pago | `VentasBrutas` | 200.000,00 | |
| 2 | Ventas en cuotas | `VentasBrutas` | 100.000,00 | |
| 3 | Contracargo | `DevolucionesContracargos` | -5.000,00 | |
| 4 | Arancel | `Arancel` | -5.400,00 | 1,8 % × 300.000 |
| 5 | IVA 21% sobre arancel | `IvaCreditoFiscal` | -1.134,00 | 21 % × 5.400 |
| 6 | Costo financiero | `CostoFinanciero` | -8.000,00 | |
| 7 | IVA 10,5% sobre costo financiero | `IvaCreditoFiscal` | -840,00 | 10,5 % × 8.000 |
| 8 | Percepción IVA RG 2408 | `PercepcionIva` | -402,00 | 3 % × (5.400 + 8.000) |
| 9 | Retención IIBB SIRTAC | `RetencionIibb` | -6.000,00 | 2 % × 300.000 |
| 10 | Impuesto Ley 25.413 | `ImpuestoDebitosCreditos` | -1.800,00 | 0,6 % × 300.000 |
| 11 | Concepto de ejemplo sin regla | `SinClasificar` | -150,00 | |

```text
Ventas                       200.000,00 + 100.000,00                             = 300.000,00
Contracargo                                                                      =  -5.000,00
Deducciones   5.400 + 1.134 + 8.000 + 840 + 402 + 6.000 + 1.800 + 150            =  23.726,00
Neto calculado               300.000,00 - 5.000,00 - 23.726,00                   = 271.274,00
Neto informado (Neto a cobrar)                                                   = 271.274,00
Diferencia                                                                       =       0,00
```

Nombre del Excel exportado: `Liquidacion_Payway_4521007.xlsx`.

---

## 4. Getnet (Santander)

### 4.1 Fuentes

- Sitio de Getnet Argentina: <https://www.getnet.net/ar> (`www.getnet.com.ar` redirige a `www.getnet.net/ar`)
- Centro de ayuda: <https://www.getnet.net/ar/ayuda>
- Ayuda de Getnet Portal: <https://www.getnet.net/ar/ayuda/getnet-portal>
- Resumen de liquidaciones: <https://www.getnet.net/ar/ayuda/getnet-portal/resumen-de-liquidaciones>
- Conciliaciones de ventas: <https://www.getnet.net/ar/ayuda/getnet-portal/conciliaciones-de-ventas>
- Reporte mensual: <https://www.getnet.net/ar/ayuda/getnet-portal/reporte-mensual>
- Calendario de pagos: <https://www.getnet.net/ar/ayuda/getnet-portal/calendario-de-pagos>
- Anticipar el cobro de las ventas: <https://www.getnet.net/ar/ayuda/terminales-getpos/anticipar-el-cobro-de-las-ventas>
- Aranceles: <https://www.getnet.net/ar/aranceles>

**Verificado:**

- **Ubicación:** Getnet Portal, *Reportes > Resumen de liquidaciones*.
- **Filtros:** período, "Establecimiento" ("Todos los establecimientos" o uno en particular) y estado ("Liquidado" o "Pendiente").
- **Campos del resumen:**
  - "**Total bruto**";
  - "**Costos**", con el detalle "arancel", "CFT (costo financiero total)", "anticipación" y "pago inmediato";
  - "**Impuestos**", con el detalle "IVA de arancel", "IVA de CFT", "IVA de anticipación", "IVA de pago inmediato" e "IIBB (Ingresos Brutos)";
  - "**Total neto**".
- Con todos los establecimientos, aparece **una línea por liquidación**, y la flecha de cada línea abre el detalle de cada venta.
- **Descarga:** en **PDF (.pdf)** o **Excel (.xlsx)**. Los reportes programados se pueden pedir en **Excel (.xlsx) o CSV**.
- **Reporte mensual:** es un PDF con "los montos brutos, costos, impuestos y montos netos acreditados", e incluye un "Certificado de retención".
- **"Mis transacciones":** columnas "Fecha de operación", "Establecimiento o sucursal", "Tarjeta", "Tipo de operación", "Código de autorización", "Estado de la operación" y "Monto total bruto".
- **Calendario de pagos:** usa "monto bruto", "descuentos" y "monto neto estimado", e incluye "Devoluciones, reintegros y ajustes que impacten en el monto a acreditar".
- **Aranceles:** porcentajes "+ IVA" por medio de pago y plazo, y "Tasas por financiamiento" para las cuotas. "Pago inmediato" y "Anticipación 24 horas" son servicios con costo.

**No verificado:**

- No están documentados los nombres exactos de las columnas del `.xlsx` y del `.csv`, el separador y la cultura numérica del CSV, ni el diseño del PDF.
- Tampoco está documentado el formato del número de liquidación ni si "IIBB" es retención o percepción.
- No se encontraron la percepción de IVA ni el impuesto de la Ley 25.413 en las fuentes de Getnet.

### 4.2 Planilla (`.xlsx` / `.csv`): formato adoptado (**Supuesto (sin muestra real)**)

**Una fila por liquidación, con columnas de importe que se convierten en conceptos.** Los nombres de las columnas de importe son los campos verificados del "Resumen de liquidaciones", más tres columnas supuestas. Cultura de importes: **AR**.

Columnas que escribe el generador, en este orden:

| # | Columna | ¿Obligatoria? | Tipo | Uso / concepto | Categoría fija |
| --- | --- | --- | --- | --- | --- |
| 1 | `Fecha de pago` | Sí | `dd/mm/aaaa` | `FechaLiquidacion` | — |
| 2 | `N° de liquidación` | Sí | texto | `NumeroLiquidacion` | — |
| 3 | `Establecimiento` | Sí | texto | `NumeroComercio` | — |
| 4 | `Período desde` | No | `dd/mm/aaaa` | `PeriodoDesde` | — |
| 5 | `Período hasta` | No | `dd/mm/aaaa` | `PeriodoHasta` | — |
| 6 | `Estado` | No | texto | Se ignora ("Liquidado" o "Pendiente") | — |
| 7 | `Total bruto` | Sí | importe | Concepto `Total bruto` y `ImporteBruto` | `VentasBrutas` |
| 8 | `Contracargos y devoluciones` | No | importe | Concepto `Contracargos y devoluciones` | `DevolucionesContracargos` |
| 9 | `Arancel` | Sí | importe | Concepto `Arancel` | `Arancel` |
| 10 | `CFT` | No | importe | Concepto `CFT` | `CostoFinanciero` |
| 11 | `Anticipación` | No | importe | Concepto `Anticipación` | `CostoFinanciero` |
| 12 | `Pago inmediato` | No | importe | Concepto `Pago inmediato` | `CostoFinanciero` |
| 13 | `IVA de arancel` | No | importe | Concepto `IVA de arancel` | `IvaCreditoFiscal` |
| 14 | `IVA de CFT` | No | importe | Concepto `IVA de CFT` | `IvaCreditoFiscal` |
| 15 | `IVA de anticipación` | No | importe | Concepto `IVA de anticipación` | `IvaCreditoFiscal` |
| 16 | `IVA de pago inmediato` | No | importe | Concepto `IVA de pago inmediato` | `IvaCreditoFiscal` |
| 17 | `IIBB` | No | importe | Concepto `IIBB` | `RetencionIibb` |
| 18 | `Percepción IVA` | No | importe | Concepto `Percepción IVA` | `PercepcionIva` |
| 19 | `Impuesto Ley 25.413` | No | importe | Concepto `Impuesto Ley 25.413` | `ImpuestoDebitosCreditos` |
| 20 | `Detalle otros conceptos` | No | texto | Texto del concepto "otros" | — |
| 21 | `Importe otros conceptos` | No | importe | Concepto con texto = columna 20 (o `Otros conceptos` si está vacía) | **por reglas** |
| 22 | `Total neto` | Sí | importe | `ImporteNeto` | — |

- Columnas 7, 9, 10 a 16 y 22: nombres verificados en el "Resumen de liquidaciones".
- Columna 17: el campo "IIBB (Ingresos Brutos)" está verificado. Que sea **retención** es un **Supuesto (sin muestra real)**, basado en que el reporte mensual trae un "Certificado de retención".
- Columnas 8, 18, 19, 20 y 21: **Supuesto (sin muestra real)**.
- **Importes con signo:** deducciones negativas e ingresos positivos (1.3). El generador nunca escribe costos en positivo.
- **CSV:**
  - separador `;`;
  - importes en formato argentino **sin separador de miles** (`150000,00`, `-3000,00`), que es una variante que también acepta la cultura AR;
  - fechas `dd/mm/aaaa`.
- **`.xlsx`:**
  - importes como celdas numéricas con formato `#,##0.00`;
  - fechas como celdas de fecha `dd/mm/yyyy`;
  - columnas 2, 3 y 20 como texto.
- **Conceptos:**
  - Por cada fila y en el orden de las columnas 7 a 21, cada importe distinto de 0 genera un concepto.
  - `ConceptoOriginal` es el nombre de la columna tal como figura en esta tabla, salvo la columna 21, que usa el texto de la columna 20.
  - `Fecha` y `Referencia` quedan en `null`.
- **Varias filas:**
  - todas tienen que tener el mismo `N° de liquidación` (si no, se responde 400 por varias liquidaciones), y también las mismas columnas 1, 3, 4 y 5;
  - los conceptos de todas las filas se concatenan en orden;
  - `ImporteBruto` = `Σ Total bruto` y `ImporteNeto` = `Σ Total neto`.
- **Reconocimiento:** están las 6 columnas obligatorias y hay al menos una fila de datos.

### 4.3 PDF: formato adoptado (**Supuesto (sin muestra real)**)

Getnet ofrece el resumen de liquidaciones en PDF (verificado), pero su diseño no es público. Las etiquetas usan los términos verificados: "Resumen de liquidaciones", "Total bruto", "Total neto", "Establecimiento", "Liquidado". Cultura de importes: **AR**.

```text
Getnet - Resumen de liquidaciones                           <- identificación (contiene "GETNET")
Titular: Comercio de ejemplo                                <- informativa, se ignora
N° de liquidación: <número>                                 <- obligatoria
Fecha de pago: dd/mm/aaaa                                   <- obligatoria
N° de establecimiento: <n>                                  <- opcional
Período: dd/mm/aaaa al dd/mm/aaaa                           <- opcional
Estado: Liquidado                                           <- informativa, se ignora
Detalle de conceptos                                        <- marcador obligatorio
Concepto Importe                                            <- títulos de columna, se ignora
<concepto> <importe>                                        <- sin fecha
Total bruto: <importe>                                      <- opcional; fin de la sección
Total neto: <importe>                                       <- obligatoria (etiqueta de neto de Getnet)
```

Patrones de cabecera, sobre la línea normalizada:

```text
Liquidación       ^(?:N°|NRO\.?|NUMERO) DE LIQUIDACION: (?<v>\S+)$
Fecha de pago     ^FECHA DE PAGO: (?<v>\d{2}/\d{2}/\d{4})$
Establecimiento   ^(?:N°|NRO\.?|NUMERO) DE ESTABLECIMIENTO: (?<v>\S+)$
Período           ^PERIODO: (?<desde>\d{2}/\d{2}/\d{4}) AL (?<hasta>\d{2}/\d{2}/\d{4})$
Total bruto       ^TOTAL BRUTO: (?<v>-?\d{1,3}(?:\.\d{3})*,\d{2})$
Neto              ^TOTAL NETO: (?<v>-?\d{1,3}(?:\.\d{3})*,\d{2})$
```

| Campo | De dónde sale |
| --- | --- |
| `NumeroLiquidacion` | `N° de liquidación:` |
| `FechaLiquidacion` | `Fecha de pago:` |
| `PeriodoDesde` / `PeriodoHasta` | `Período:`, o `null` si falta |
| `NumeroComercio` | `N° de establecimiento:`, o `null` si falta |
| `ImporteBruto` | `Total bruto:`, o `Σ VentasBrutas` si falta |
| `ImporteNeto` | `Total neto:` |

En el PDF las líneas de concepto se clasifican **por reglas**, así que sus textos no son los nombres de columna sino los de la tabla de 4.4. Por ejemplo, `Ventas brutas` en lugar de `Total bruto`, porque la línea `Total bruto:` es la de cabecera.

### 4.4 Conceptos y mapeo a categoría

**Regla propia de Getnet.** Se evalúa antes que las comunes:

```text
G1  RetencionIibb             ^IIBB\b
```

G1 hace falta porque el texto verificado `IIBB (Ingresos Brutos)` no dice "retención" ni "percepción", así que no coincide con C5 ni con C6.

| Texto (planilla: columna → PDF: línea) | Fuente | Categoría | Regla en PDF |
| --- | --- | --- | --- |
| `Total bruto` → `Ventas brutas` | Verificado ("Total bruto") | `VentasBrutas` | C10 |
| `Contracargos y devoluciones` → `Contracargos y devoluciones` | Supuesto (sin muestra real) | `DevolucionesContracargos` | C9 |
| `Arancel` → `Arancel` | Verificado ("arancel") | `Arancel` | C12 |
| `CFT` → `CFT (costo financiero total)` | Verificado | `CostoFinanciero` | C11 |
| `Anticipación` → `Anticipación` | Verificado | `CostoFinanciero` | C11 |
| `Pago inmediato` → `Pago inmediato` | Verificado | `CostoFinanciero` | C11 |
| `IVA de arancel` → `IVA de arancel` | Verificado | `IvaCreditoFiscal` | C8 |
| `IVA de CFT` → `IVA de CFT` | Verificado; alícuota (10,5 %): Supuesto | `IvaCreditoFiscal` | C8 |
| `IVA de anticipación` → `IVA de anticipación` | Verificado | `IvaCreditoFiscal` | C8 |
| `IVA de pago inmediato` → `IVA de pago inmediato` | Verificado | `IvaCreditoFiscal` | C8 |
| `IIBB` → `IIBB (Ingresos Brutos)` | Verificado; que sea retención: Supuesto | `RetencionIibb` | G1 |
| `Percepción IVA` → `Percepción IVA` | Supuesto (sin muestra real) | `PercepcionIva` | C2 |
| `Impuesto Ley 25.413` → `Impuesto Ley 25.413` | Supuesto (sin muestra real) | `ImpuestoDebitosCreditos` | C1 |
| `Retención IIBB SIRTAC` (como "otros conceptos") | Supuesto (sin muestra real) | `RetencionIibb` | C6 |
| `Concepto de ejemplo sin regla` (como "otros conceptos") | Ejemplo sintético | `SinClasificar` | ninguna |

### 4.5 Ejemplo sintético: Getnet

Datos ficticios: "Comercio de ejemplo" y establecimiento `00000000`.

**Cabecera esperada (igual en PDF, `.xlsx` y `.csv`):**

| Campo | Valor |
| --- | --- |
| `NumeroLiquidacion` | `9100245` |
| `FechaLiquidacion` | 2026-12-07 |
| `PeriodoDesde` / `PeriodoHasta` | 2026-12-01 / 2026-12-04 |
| `NumeroComercio` | `00000000` |
| `ImporteBruto` | 150.000,00 |
| `ImporteNeto` | 138.105,00 |

**`.csv`** (UTF-8 con BOM, separador `;`):

```text
Fecha de pago;N° de liquidación;Establecimiento;Período desde;Período hasta;Estado;Total bruto;Contracargos y devoluciones;Arancel;CFT;Anticipación;Pago inmediato;IVA de arancel;IVA de CFT;IVA de anticipación;IVA de pago inmediato;IIBB;Percepción IVA;Impuesto Ley 25.413;Detalle otros conceptos;Importe otros conceptos;Total neto
07/12/2026;9100245;00000000;01/12/2026;04/12/2026;Liquidado;150000,00;0,00;-3000,00;-5000,00;0,00;0,00;-630,00;-525,00;0,00;0,00;-1500,00;-240,00;-900,00;Concepto de ejemplo sin regla;-100,00;138105,00
```

**`.xlsx`:** hoja única `Resumen de liquidaciones`, con las mismas columnas y la misma fila que el `.csv`, y los tipos de 4.2.

**PDF** (texto de las líneas, en orden):

```text
Getnet - Resumen de liquidaciones
Titular: Comercio de ejemplo
N° de liquidación: 9100245
Fecha de pago: 07/12/2026
N° de establecimiento: 00000000
Período: 01/12/2026 al 04/12/2026
Estado: Liquidado
Detalle de conceptos
Concepto Importe
Ventas brutas 150.000,00
Arancel -3.000,00
CFT (costo financiero total) -5.000,00
IVA de arancel -630,00
IVA de CFT -525,00
IIBB (Ingresos Brutos) -1.500,00
Percepción IVA -240,00
Impuesto Ley 25.413 -900,00
Concepto de ejemplo sin regla -100,00
Total bruto: 150.000,00
Total neto: 138.105,00
```

Las líneas del PDF siguen el orden de las columnas de la planilla (7 a 21), así el `Orden` de cada concepto coincide entre formatos.

**Conceptos esperados y cuenta:**

| Orden | Concepto (planilla) | Concepto (PDF) | Categoría | Importe | Cálculo |
| --- | --- | --- | --- | --- | --- |
| 1 | Total bruto | Ventas brutas | `VentasBrutas` | 150.000,00 | |
| 2 | Arancel | Arancel | `Arancel` | -3.000,00 | 2 % × 150.000 |
| 3 | CFT | CFT (costo financiero total) | `CostoFinanciero` | -5.000,00 | |
| 4 | IVA de arancel | IVA de arancel | `IvaCreditoFiscal` | -630,00 | 21 % × 3.000 |
| 5 | IVA de CFT | IVA de CFT | `IvaCreditoFiscal` | -525,00 | 10,5 % × 5.000 |
| 6 | IIBB | IIBB (Ingresos Brutos) | `RetencionIibb` | -1.500,00 | 1 % × 150.000 |
| 7 | Percepción IVA | Percepción IVA | `PercepcionIva` | -240,00 | 3 % × (3.000 + 5.000) |
| 8 | Impuesto Ley 25.413 | Impuesto Ley 25.413 | `ImpuestoDebitosCreditos` | -900,00 | 0,6 % × 150.000 |
| 9 | Concepto de ejemplo sin regla | Concepto de ejemplo sin regla | `SinClasificar` | -100,00 | |

```text
Ventas                                                            = 150.000,00
Deducciones   3.000 + 5.000 + 630 + 525 + 1.500 + 240 + 900 + 100 =  11.895,00
Neto calculado               150.000,00 - 11.895,00               = 138.105,00
Neto informado (Total neto)                                       = 138.105,00
Diferencia                                                        =       0,00
```

Nombre del Excel exportado: `Liquidacion_Getnet_9100245.xlsx`.

---

## 5. Normativa impositiva consultada

| Concepto | Fuente | Qué quedó verificado |
| --- | --- | --- |
| Percepción de IVA, RG (AFIP) 2408/2008 | <https://www.argentina.gob.ar/normativa/nacional/norma-137452/texto> | Es el régimen general de percepción del IVA sobre ventas, locaciones y prestaciones a responsables inscriptos. La alícuota general es del 3 % sobre el precio neto y del 1,5 % en operaciones con la mitad de la alícuota. **No** menciona específicamente a las tarjetas. Que las procesadoras la apliquen sobre sus aranceles es un **Supuesto (sin muestra real)**; Mercado Pago sí documenta una "Percepción IVA Régimen General" (`tax_iva`). |
| Retenciones de IVA y Ganancias sobre cobros electrónicos | <https://www.argentina.gob.ar/node/436994> | La RG (AFIP) 5554/2024, por instrucción de la Res. 780/2024 del Ministerio de Economía, derogó los regímenes de las RG 140/1998, 4011/2017 y 4622/2019. Desde los pagos del **1/9/2024**, las procesadoras no retienen IVA ni Ganancias a quienes cobran con tarjeta de crédito, compra, pago o débito. |
| SIRTAC | <https://www.argentina.gob.ar/node/201085> | "Sistema de Recaudación sobre Tarjetas de Crédito y Compra (SIRTAC)", administrado por la Comisión Arbitral. Unifica las retenciones de Ingresos Brutos sobre operaciones pagadas con medios de pago digitales. |
| Impuesto sobre los créditos y débitos, Ley 25.413 | <https://www.argentina.gob.ar/normativa/nacional/norma-66533/texto> | Crea el impuesto "sobre los créditos y débitos en cuenta corriente bancaria", con una alícuota máxima del 6 ‰, que perciben los bancos. Que figure como línea de una liquidación de Payway o Getnet es un **Supuesto (sin muestra real)**. Mercado Pago sí lo documenta (`tax_credit_debit`, "desde el 1 de agosto de 2021 para personas jurídicas"). |

Las alícuotas de los ejemplos (arancel 1,8 % a 4 %, IVA 21 % y 10,5 %, percepción 3 %, IIBB 1 % a 2 % y Ley 25.413 0,6 %) son **ilustrativas** y solo sirven para que las cuentas sean verosímiles. Los lectores **no recalculan** alícuotas, salvo la apertura del IVA de la comisión de Mercado Pago (2.2).

---

## 6. Resumen: verificado y supuesto

| Procesadora | Formato | Aspecto | Estado |
| --- | --- | --- | --- |
| Mercado Pago | Planilla | Nombre del reporte, formatos `.csv` / `.xlsx`, separador `,` (y `;` opcional) | Verificado |
| Mercado Pago | Planilla | Nombres, tipos y descripción de las columnas; ejemplo de CSV con punto decimal y comisión negativa | Verificado |
| Mercado Pago | Planilla | `RECORD_TYPE`, códigos `DESCRIPTION` y códigos impositivos de Argentina con sus nombres | Verificado |
| Mercado Pago | Planilla | `MP_FEE_AMOUNT` incluye IVA | Verificado |
| Mercado Pago | Planilla | Apertura de la comisión en neto + IVA 21 % | Supuesto (sin muestra real) |
| Mercado Pago | Planilla | `TAXES_AMOUNT` como retención de IIBB | Verificado (nota oficial); casos mixtos: Supuesto |
| Mercado Pago | Planilla | `COUPON_AMOUNT` → `OtrosCargos`; `STORE_ID` → `NumeroComercio`; filas ignoradas (`payout`, `reserve_for_*`) | Supuesto (sin muestra real) |
| Mercado Pago | Planilla | Encabezados en español o portugués y tipos de celda del `.xlsx` del panel | Sin datos (no se soportan) |
| Mercado Pago | PDF | Existencia y diseño de una liquidación en PDF | Supuesto (sin muestra real) |
| Mercado Pago | PDF | Nombres en español de los conceptos impositivos usados en las líneas | Verificado (glosario oficial) |
| Payway | Planilla | Que exista una exportación "para procesamiento contable" | Verificado |
| Payway | Planilla | Columnas, separador, cultura numérica y una fila por concepto | Supuesto (sin muestra real) |
| Payway | PDF | Que exista el PDF de la liquidación por marca de tarjeta | Verificado |
| Payway | PDF | Diseño, etiquetas de cabecera y textos de los conceptos | Supuesto (sin muestra real) |
| Payway | Ambos | Términos "fecha de pago", "establecimiento", "marca", "contracargo", "arancel + IVA", "costo financiero" y "cobro anticipado" | Verificado |
| Getnet | Planilla | Descarga en `.xlsx` (y CSV en los reportes programados) | Verificado |
| Getnet | Planilla | Campos Total bruto, arancel, CFT, anticipación, pago inmediato, IVA de cada uno, IIBB y Total neto | Verificado |
| Getnet | Planilla | Nombres exactos de las columnas, separador, cultura numérica, signo y columnas extra (contracargos, percepción IVA, Ley 25.413, otros conceptos) | Supuesto (sin muestra real) |
| Getnet | Planilla | "IIBB" como retención | Supuesto (sin muestra real) |
| Getnet | PDF | Que exista la descarga en PDF del resumen de liquidaciones | Verificado |
| Getnet | PDF | Diseño, etiquetas de cabecera y textos de los conceptos | Supuesto (sin muestra real) |
| Las 3 | Ambos | Número de liquidación (formato) y fallback `<yyyyMMdd>-<comercio>` | Supuesto (sin muestra real) |
| Las 3 | Ambos | Regímenes RG 2408, SIRTAC y Ley 25.413; derogación de las retenciones de IVA y Ganancias desde el 1/9/2024 | Verificado (normativa) |
| Las 3 | Ambos | Que la percepción de IVA y la Ley 25.413 figuren en las liquidaciones de Payway y Getnet; alícuotas de los ejemplos | Supuesto (sin muestra real) |

**Cuando lleguen muestras reales anonimizadas** (primer spec siguiente):

1. Comparar la muestra con la sección de su procesadora y formato.
2. Corregir este documento: columnas, etiquetas, cultura, signo y textos de los conceptos.
3. Ajustar el lector, las reglas y el generador.
4. Agregar la muestra como fixture adicional.
