# Medición de volumen (SPEC 07 y SPEC 09)

Objetivo del SPEC 07: con **50.000 liquidaciones y 10.000 usuarios**, las consultas paginadas de la API responden con un **p95 de 300 ms o menos**, medido con la API y SQL Server locales.

## Cuándo y dónde

- **Fecha:** 2026-12-10.
- **Máquina:** notebook con Intel Core i7-9750H (6 núcleos / 12 hilos, 2,6 GHz) y 16 GB de RAM, Windows 11 Pro 10.0.26300.
- **Base:** SQL Server 2017 Standard (14.0.1000, RTM) local, nivel de compatibilidad 140, intercalación `Modern_Spanish_CI_AS`. Los archivos de datos están en un **HDD** (`D:`).
- **API:** `CuentaClara.API` compilada en Debug (net9.0, SDK 10.0.401), entorno `Development` en `https://localhost:7062`, con el log de EF en `Information` (escribe cada comando SQL, como en desarrollo). `ConnectionStrings__DefaultConnection` apunta a `CuentaClara_Volumen`.
- **Cliente:** `CuentaClara.Volumen medir` en la misma máquina, con llamadas secuenciales.

## Datos sembrados

`CuentaClara.Volumen sembrar` sobre `CuentaClara_Volumen`:

- **50.000 liquidaciones:**
  - Mercado Pago, Payway y Getnet en partes iguales, y PDF, `.xlsx` y `.csv` también en partes iguales;
  - números `MP-1`, `PW-2`, `GN-3`, `MP-4`... sin ceros a la izquierda: así `busqueda=MP-1` encuentra 3.707 liquidaciones;
  - fechas repartidas en los últimos 24 meses;
  - 8 conceptos cada una (400.000 conceptos): ventas, arancel, IVA, costo financiero, percepción, retención, impuesto a los débitos y créditos y un cargo;
  - el 5 % (2.500) tiene un concepto sin clasificar;
  - cada una tiene un archivo original de 17 bytes;
  - las columnas guardadas (`TotalDeducciones` y `ConceptosSinClasificar`) se calculan con `TotalesLiquidacion.Recalcular`, la misma regla que usa `LiquidacionService`.
- **10.000 usuarios:**
  - 10 `Admin` (incluye `volumen.admin`), 6.000 `Cliente` y 3.990 sin rol;
  - nombres y apellidos de una lista de 30 × 30, con y sin tilde ("Perez" / "Pérez");
  - uno de cada 10 tiene foto;
  - se insertan directamente, con un mismo hash precalculado. Solo `volumen.admin` se crea con `UserManager`, y su contraseña aleatoria se imprime al final de la siembra (no se guarda en el repo).

**Cómo se carga:**
- `sembrar` borra la base `*_Volumen` y la vuelve a crear con las migraciones.
- Las liquidaciones van en lotes de 1.000, con un `SaveChanges` por lote.
- Durante la carga se desactivan los índices no clusterizados de `Liquidaciones`, `LiquidacionConceptos` y `LiquidacionArchivos`, y al final se reconstruyen con `ALTER INDEX ALL ... REBUILD`, que además valida los índices únicos.
- Las claves de liquidaciones y conceptos son GUID secuenciales (`SequentialGuidValueGenerator`, el de EF Core); la app usa `Guid.NewGuid()`.

En esta máquina la siembra tardó **6 min 12 s**: 19 s de usuarios, 315 s de liquidaciones y 27 s de índices.

Una primera versión insertaba con GUID aleatorios y todos los índices activos, y quedó trabada a las 40.000 liquidaciones después de una hora. La causa:
- el buffer pool de SQL Server tenía unos 160 MB y más de la mitad paginada;
- cada fila leía páginas al azar del HDD (esperas `PAGEIOLATCH_EX` de unos 30 ms);
- el que más leía era `IX_Liquidaciones_HashSha256`, seguido por los de `FechaCargaUtc` y `FechaLiquidacion`.

Al terminar la carga, los índices quedan reconstruidos y compactos, como después de un mantenimiento de índices. Una base que creció con GUID aleatorios estaría más fragmentada.

## Resultado

`CuentaClara.Volumen medir`: por cada consulta hace 2 llamadas de calentamiento, que no cuentan, y después 20 llamadas. Los percentiles se calculan por rango más cercano sobre esas 20. Cada llamada exige un 200 con `success`.

Medición del 2026-12-10, 10:25:

| Consulta | p50 (ms) | p95 (ms) | Resultado |
| --- | ---: | ---: | --- |
| `GET /api/Liquidaciones` (primera página por defecto, `-fechaCarga`) | 8,0 | 10,8 | total 50.000, 50 ítems |
| `GET /api/Liquidaciones?orden=-sinClasificar` | 7,8 | 11,6 | total 50.000, 50 ítems |
| `GET /api/Liquidaciones?busqueda=MP-1` | 122,8 | 183,2 | total 3.707, 50 ítems |
| `GET /api/Liquidaciones?conPendientes=true` | 9,7 | 16,7 | total 2.500, 50 ítems |
| `GET /api/Liquidaciones?skip=49900` | 93,0 | 152,5 | total 50.000, 50 ítems |
| `GET /api/Liquidaciones?desde=2026-10-01&hasta=2026-12-10` (últimos 3 meses) | 3,6 | 11,8 | total 4.918, 50 ítems |
| `GET /api/Liquidaciones/resumen?desde=2026-10-01&hasta=2026-12-10` (`ultimos-3-meses`) | 16,3 | 23,1 | 4.918 liquidaciones, 3 meses |
| `GET /api/Liquidaciones/resumen` (`todo`) | 50,9 | 62,7 | 50.000 liquidaciones, 12 meses |
| `GET /api/Users` (primera página, orden por nombre) | 64,4 | 106,0 | total 10.000, 50 ítems |
| `GET /api/Users?busqueda=perez` | 96,7 | 157,4 | total 350, 50 ítems |
| `GET /api/Users?rol=Admin` | 18,0 | 29,7 | total 10, 10 ítems |
| `GET /api/Users?rol=sin-rol` | 36,5 | 42,0 | total 3.990, 50 ítems |
| `GET /api/Users?skip=9900` | 59,0 | 70,2 | total 10.000, 50 ítems |
| `GET /api/Roles` | 66,4 | 84,5 | 2 roles |

**Todas las consultas tienen un p95 de 300 ms o menos.** La más lenta es la búsqueda `MP-1` (183 ms): `LIKE '%texto%'` en 3 columnas recorre la tabla entera, como se previó en los riesgos del spec, y entra en el presupuesto sin pasar a una búsqueda por prefijo.

Una corrida anterior, con los números con ceros a la izquierda (`MP-000001`), dio valores parecidos (p95 máximo de 197 ms). Ahí `busqueda=MP-1` no encontraba nada y solo medía el `COUNT`.

La búsqueda de usuarios usa la intercalación de la base (`Modern_Spanish_CI_AS`): no distingue mayúsculas, pero sí tildes. Por eso "perez" encuentra "Perez" y no "Pérez".

Las 12 primeras filas son las consultas del criterio de aceptación de volumen del SPEC 07. "Liquidaciones: últimos 3 meses" (lo que pide Historial al abrirse) y "Users: rol=sin-rol" son agregados de esta medición.

## Índices

- **De la migración `TotalesLiquidacion` (B4, ya previstos en el spec):** `IX_Liquidaciones_FechaLiquidacion`, `IX_Liquidaciones_FechaCargaUtc` y `IX_Liquidaciones_ConceptosSinClasificar`.
- **Agregados por esta medición:** ninguno. Todas las consultas entraron en el presupuesto con los índices de la migración. Eso incluye `skip=49900`, que usa `IX_Liquidaciones_FechaCargaUtc` y el desempate por `Id`, sin un índice compuesto.

## Consultas SQL por request

Contadas en el log de EF (`Microsoft.EntityFrameworkCore.Database.Command`) de la API durante la medición:

| Request | Consultas | Cuáles |
| --- | ---: | --- |
| `GET /api/Roles` | 1 | los roles con su cantidad de usuarios y los primeros 5 por nombre, en una sola consulta |
| `GET /api/Users` (cualquier filtro) | 2 | `COUNT` y la página con los roles de cada usuario (sin N+1) |
| `GET /api/Liquidaciones` | 2 | `COUNT` y la página. Lee las columnas guardadas, sin cargar los conceptos. Si la página queda fuera de rango o no hay resultados, solo el `COUNT` |
| `GET /api/Liquidaciones/resumen` | 3 | totales por procesadora, último mes con datos (solo sin `hasta`) y neto por mes |

En la misma corrida se comprobó contra SQL Server:
- la búsqueda con `[`, `%` y `_` se trata como texto literal (`LIKE ... ESCAPE N'\'`) y responde 200;
- `orden=foo`, `take=201` y `desde` posterior a `hasta` responden 400 con el mensaje en español.

## Clientes (SPEC 09)

Medición del 2026-12-11, 11:37, con la misma máquina, la misma API (Debug, `Development`, log de EF en `Information`) y la base sembrada por la versión del SPEC 09:

- **100 clientes:** `Volumen Grande` con 20.000 liquidaciones y las otras 30.000 repartidas entre los 99 restantes; 4 suspendidos. Cada uno con su plan de cuentas (1.300 filas).
- **Usuarios:** los mismos 10.000; los 10 `Admin` sin cliente y el resto repartidos entre los clientes.
- **Registro de acciones:** 20.000 filas en los últimos 24 meses, un tercio de `Volumen Grande`.
- La siembra tardó **6 min 55 s** (17 s de usuarios, 368 s de liquidaciones, 4 s de índices y 11 s de registro).

`medir` suma a las 14 consultas anteriores 6 de `Volumen Grande` (con `X-Cliente-Id`, como el selector), 3 de Clientes y 4 de Registro. Todas pasan por `ContextoClienteMiddleware`, que hace una consulta más por pedido.

| Consulta | p50 (ms) | p95 (ms) | Resultado |
| --- | ---: | ---: | --- |
| Liquidaciones: primera página por defecto | 9,4 | 16,7 | total 50.000, 50 ítems |
| Liquidaciones: orden=-sinClasificar | 9,5 | 12,3 | total 50.000, 50 ítems |
| Liquidaciones: busqueda=MP-1 | 127,7 | 184,9 | total 3.707, 50 ítems |
| Liquidaciones: conPendientes=true | 20,8 | 30,4 | total 2.500, 50 ítems |
| Liquidaciones: skip=49900 | 158,7 | 237,8 | total 50.000, 50 ítems |
| Liquidaciones: últimos 3 meses (Historial al abrir) | 6,9 | 11,9 | total 4.978, 50 ítems |
| Resumen: últimos 3 meses | 16,2 | 21,2 | 4.978 liquidaciones, 3 meses |
| Resumen: todo | 52,1 | 59,5 | 50.000 liquidaciones, 12 meses |
| Users: primera página | 60,4 | 79,3 | total 10.000, 50 ítems |
| Users: busqueda=perez | 90,5 | 113,2 | total 350, 50 ítems |
| Users: rol=Admin | 15,6 | 17,0 | total 10, 10 ítems |
| Users: rol=sin-rol | 41,9 | 54,5 | total 3.990, 50 ítems |
| Users: skip=9900 | 73,7 | 99,9 | total 10.000, 50 ítems |
| Roles | 65,8 | 71,8 | 2 roles |
| Volumen Grande: primera página | 120,1 | 138,6 | total 20.000, 50 ítems |
| Volumen Grande: busqueda=MP-1 | 47,5 | 61,1 | total 3.707, 50 ítems |
| Volumen Grande: conPendientes=true | 13,7 | 21,4 | total 1.000, 50 ítems |
| Volumen Grande: skip=19900 | 143,0 | 154,1 | total 20.000, 50 ítems |
| Volumen Grande: resumen últimos 3 meses | 14,1 | 18,4 | 1.981 liquidaciones, 3 meses |
| Volumen Grande: plan de cuentas | 2,1 | 2,5 | 13 cuentas |
| Clientes: primera página | 5,1 | 5,9 | total 100, 50 ítems |
| Clientes: busqueda=grande | 4,7 | 5,3 | total 1, 1 ítems |
| Clientes: estado=suspendido | 2,3 | 2,9 | total 4, 4 ítems |
| Registro: primera página | 4,7 | 6,4 | total 20.000, 50 ítems |
| Registro: busqueda=perez | 190,1 | 200,3 | total 550, 50 ítems |
| Registro: de Volumen Grande | 2,7 | 3,0 | total 6.657, 50 ítems |
| Registro: skip=19900 | 29,7 | 32,2 | total 20.000, 50 ítems |

**Todas las consultas tienen un p95 de 300 ms o menos.** La más lenta es la búsqueda en el registro (`LIKE '%perez%'` sobre usuario y detalle, sin índice que sirva), con 200 ms; si el registro crece mucho, es la primera candidata a un índice de texto o a un período obligatorio.

## Cómo repetir la medición

Desde `api/CuentaClaraAPI`, con la API vieja detenida. Para evitar que Windows PowerShell 5.1 se coma el `--` de `dotnet run`, conviene correr el `.exe` compilado:

```powershell
dotnet build CuentaClaraAPI.sln

# 1. Cadena de la base de volumen: la de desarrollo (user-secrets) con la base cambiada a CuentaClara_Volumen.
#    Queda solo en la variable de la sesión.
$linea = dotnet user-secrets list --project CuentaClaraAPI | Where-Object { $_.StartsWith('ConnectionStrings:DefaultConnection = ') }
$b = New-Object System.Data.Common.DbConnectionStringBuilder
$b.set_ConnectionString($linea.Substring('ConnectionStrings:DefaultConnection = '.Length))
$b['Database'] = 'CuentaClara_Volumen'      # o 'Initial Catalog', según la cadena
$cs = $b.get_ConnectionString()

# 2. Sembrar (se niega si la base no termina en _Volumen; borra los datos que haya). Imprime la contraseña de volumen.admin.
.\CuentaClara.Volumen\bin\Debug\net9.0\CuentaClara.Volumen.exe sembrar --conexion $cs

# 3. Levantar la API apuntando a esa base (en otra consola, con $cs calculada de nuevo).
$env:ConnectionStrings__DefaultConnection = $cs
dotnet run --project CuentaClaraAPI --launch-profile https

# 4. Medir (en otra consola). Sale con código 0 si todas las consultas tienen un p95 de 300 ms o menos.
.\CuentaClara.Volumen\bin\Debug\net9.0\CuentaClara.Volumen.exe medir --api https://localhost:7062 --usuario volumen.admin --clave "<contraseña impresa por sembrar>"
```

`medir` acepta `--repeticiones <n>` (20 por defecto). Solo acepta el certificado de desarrollo sin validarlo cuando la URL es `localhost`.
