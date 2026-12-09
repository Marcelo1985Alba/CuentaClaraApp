using System.Globalization;
using ClosedXML.Excel;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones
{
    /// <summary>
    /// Excel de una liquidación guardada (X1–X3), siempre en español: hoja "Movimientos" (un concepto por fila)
    /// y hoja "Resumen" (cabecera, totales por categoría con subtotales y control de cuadre).
    /// </summary>
    public class ExportadorLiquidacionExcel : IExportadorLiquidacionExcel
    {
        public const string HojaMovimientos = "Movimientos";
        public const string HojaResumen = "Resumen";
        public const string FormatoImporte = "#,##0.00;[Red]-#,##0.00";
        private const string FormatoFecha = "dd/mm/yyyy";
        private const string FormatoFechaHora = "dd/mm/yyyy hh:mm";

        public static readonly string[] EncabezadosMovimientos =
        {
            "Fecha", "Procesadora", "N.º de liquidación", "N.º de comercio", "Referencia", "Concepto original",
            "Tipo", "Categoría", "Código de cuenta", "Cuenta", "Importe", "Clasificación"
        };

        public static readonly string[] EncabezadosCategorias =
        {
            "Tipo", "Categoría", "Código de cuenta", "Cuenta", "Cantidad", "Total"
        };

        /// <summary>Azul marino de la marca para los encabezados.</summary>
        public static readonly XLColor ColorEncabezado = XLColor.FromHtml("#0F172A");

        /// <summary>Relleno ámbar de las filas sin clasificar.</summary>
        public static readonly XLColor ColorSinClasificar = XLColor.FromHtml("#FEF3C7");

        private static readonly char[] CaracteresInvalidos =
            { '\\', '/', ':', '*', '?', '"', '<', '>', '|' };

        public ArchivoDescarga Exportar(Liquidacion liquidacion, IReadOnlyList<CuentaContable> cuentas)
        {
            var cuentasPorCategoria = cuentas.ToDictionary(c => c.Categoria);
            var conceptos = liquidacion.Conceptos.OrderBy(c => c.Orden).ToList();

            using var libro = new XLWorkbook();
            EscribirMovimientos(libro.Worksheets.Add(HojaMovimientos), liquidacion, conceptos, cuentasPorCategoria);
            EscribirResumen(libro.Worksheets.Add(HojaResumen), liquidacion, conceptos, cuentasPorCategoria);

            using var stream = new MemoryStream();
            libro.SaveAs(stream);
            return new ArchivoDescarga(stream.ToArray(), FormatosLiquidacion.ContentTypeXlsx, NombreArchivo(liquidacion));
        }

        /// <summary>Liquidacion_&lt;Procesadora&gt;_&lt;NumeroLiquidacion&gt;.xlsx, con los caracteres no válidos reemplazados por "-".</summary>
        public static string NombreArchivo(Liquidacion liquidacion)
        {
            var nombre = $"Liquidacion_{liquidacion.Procesadora}_{liquidacion.NumeroLiquidacion}";
            var limpio = new string(nombre.Select(c => char.IsControl(c) || CaracteresInvalidos.Contains(c) ? '-' : c).ToArray());
            return limpio + ".xlsx";
        }

        // ---------- Movimientos (X2) ----------

        private static void EscribirMovimientos(
            IXLWorksheet hoja, Liquidacion liquidacion, List<ConceptoLiquidacion> conceptos,
            Dictionary<CategoriaConcepto, CuentaContable> cuentas)
        {
            for (var c = 0; c < EncabezadosMovimientos.Length; c++)
                hoja.Cell(1, c + 1).Value = EncabezadosMovimientos[c];
            EstiloEncabezado(hoja.Range(1, 1, 1, EncabezadosMovimientos.Length));

            var procesadora = Procesadoras.Nombre(liquidacion.Procesadora);
            var fila = 2;
            foreach (var concepto in conceptos)
            {
                cuentas.TryGetValue(concepto.Categoria, out var cuenta);

                if (concepto.Fecha is { } fecha)
                {
                    hoja.Cell(fila, 1).Value = fecha.ToDateTime(TimeOnly.MinValue);
                    hoja.Cell(fila, 1).Style.NumberFormat.Format = FormatoFecha;
                }
                hoja.Cell(fila, 2).Value = procesadora;
                Texto(hoja.Cell(fila, 3), liquidacion.NumeroLiquidacion);
                Texto(hoja.Cell(fila, 4), liquidacion.NumeroComercio);
                Texto(hoja.Cell(fila, 5), concepto.Referencia);
                Texto(hoja.Cell(fila, 6), concepto.ConceptoOriginal);
                hoja.Cell(fila, 7).Value = Categorias.NombreTipo(Categorias.Tipo(concepto.Categoria));
                hoja.Cell(fila, 8).Value = Categorias.Nombre(concepto.Categoria);
                Texto(hoja.Cell(fila, 9), cuenta?.Codigo);
                Texto(hoja.Cell(fila, 10), cuenta?.Nombre);
                hoja.Cell(fila, 11).Value = concepto.Importe;
                hoja.Cell(fila, 11).Style.NumberFormat.Format = FormatoImporte;
                hoja.Cell(fila, 12).Value = concepto.ClasificadoManual ? "Manual" : "Automática";

                if (concepto.Categoria == CategoriaConcepto.SinClasificar)
                    hoja.Range(fila, 1, fila, EncabezadosMovimientos.Length).Style.Fill.BackgroundColor = ColorSinClasificar;

                fila++;
            }

            hoja.SheetView.FreezeRows(1);
            hoja.Range(1, 1, Math.Max(fila - 1, 1), EncabezadosMovimientos.Length).SetAutoFilter();
            hoja.Columns().AdjustToContents();
        }

        // ---------- Resumen (X3) ----------

        private static void EscribirResumen(
            IXLWorksheet hoja, Liquidacion liquidacion, List<ConceptoLiquidacion> conceptos,
            Dictionary<CategoriaConcepto, CuentaContable> cuentas)
        {
            // 1) Cabecera de la liquidación.
            var fila = 1;
            hoja.Cell(fila, 1).Value = "Liquidación";
            hoja.Cell(fila, 1).Style.Font.Bold = true;
            hoja.Cell(fila, 1).Style.Font.FontSize = 14;
            fila += 2;

            var periodo = liquidacion.PeriodoDesde != null || liquidacion.PeriodoHasta != null
                ? $"{liquidacion.PeriodoDesde?.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture)} al {liquidacion.PeriodoHasta?.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture)}".Trim()
                : null;

            Dato(hoja, ref fila, "Procesadora", Procesadoras.Nombre(liquidacion.Procesadora));
            Dato(hoja, ref fila, "N.º de liquidación", liquidacion.NumeroLiquidacion);
            DatoFecha(hoja, ref fila, "Fecha de liquidación", liquidacion.FechaLiquidacion.ToDateTime(TimeOnly.MinValue), FormatoFecha);
            Dato(hoja, ref fila, "Período", periodo);
            Dato(hoja, ref fila, "N.º de comercio", liquidacion.NumeroComercio);
            Dato(hoja, ref fila, "Archivo", liquidacion.NombreArchivo);
            Dato(hoja, ref fila, "Subido por", liquidacion.SubidoPorNombre);
            DatoFecha(hoja, ref fila, "Fecha de carga (UTC)", liquidacion.FechaCargaUtc, FormatoFechaHora);
            fila++;

            // 2) Tabla por categoría, en el orden de las categorías, solo con las que tienen conceptos.
            for (var c = 0; c < EncabezadosCategorias.Length; c++)
                hoja.Cell(fila, c + 1).Value = EncabezadosCategorias[c];
            EstiloEncabezado(hoja.Range(fila, 1, fila, EncabezadosCategorias.Length));
            fila++;

            foreach (var info in Categorias.Todas)
            {
                var deLaCategoria = conceptos.Where(c => c.Categoria == info.Categoria).ToList();
                if (deLaCategoria.Count == 0)
                    continue;

                cuentas.TryGetValue(info.Categoria, out var cuenta);
                hoja.Cell(fila, 1).Value = Categorias.NombreTipo(info.Tipo);
                hoja.Cell(fila, 2).Value = info.Nombre;
                Texto(hoja.Cell(fila, 3), cuenta?.Codigo);
                Texto(hoja.Cell(fila, 4), cuenta?.Nombre);
                hoja.Cell(fila, 5).Value = deLaCategoria.Count;
                Importe(hoja.Cell(fila, 6), deLaCategoria.Sum(c => c.Importe));

                if (info.Categoria == CategoriaConcepto.SinClasificar)
                    hoja.Range(fila, 1, fila, EncabezadosCategorias.Length).Style.Fill.BackgroundColor = ColorSinClasificar;
                fila++;
            }

            // Subtotales de Gastos, Impuestos y Ajustes.
            foreach (var (tipo, etiqueta) in new[]
                     {
                         (TipoCategoria.Gasto, "Subtotal Gastos"),
                         (TipoCategoria.Impuesto, "Subtotal Impuestos"),
                         (TipoCategoria.Ajuste, "Subtotal Ajustes")
                     })
            {
                var delTipo = conceptos.Where(c => Categorias.Tipo(c.Categoria) == tipo).ToList();
                hoja.Cell(fila, 1).Value = etiqueta;
                hoja.Cell(fila, 5).Value = delTipo.Count;
                Importe(hoja.Cell(fila, 6), delTipo.Sum(c => c.Importe));
                hoja.Range(fila, 1, fila, EncabezadosCategorias.Length).Style.Font.Bold = true;
                hoja.Range(fila, 1, fila, EncabezadosCategorias.Length).Style.Border.TopBorder = XLBorderStyleValues.Thin;
                fila++;
            }
            fila++;

            // 3) Control de cuadre (formatos.md 1.6).
            var netoCalculado = conceptos.Sum(c => c.Importe);
            var diferencia = liquidacion.ImporteNeto - netoCalculado;

            hoja.Cell(fila, 1).Value = "Control";
            hoja.Cell(fila, 1).Style.Font.Bold = true;
            fila++;
            DatoImporte(hoja, ref fila, "Importe bruto informado", liquidacion.ImporteBruto);
            DatoImporte(hoja, ref fila, "Neto calculado", netoCalculado);
            DatoImporte(hoja, ref fila, "Neto informado", liquidacion.ImporteNeto);
            var filaDiferencia = fila;
            DatoImporte(hoja, ref fila, "Diferencia", diferencia);
            hoja.Cell(filaDiferencia, 1).Style.Font.Bold = true;
            if (diferencia != 0m)
            {
                hoja.Range(filaDiferencia, 1, filaDiferencia, 2).Style.Font.FontColor = XLColor.Red;
                if (Math.Abs(diferencia) > 0.01m)
                {
                    hoja.Cell(fila, 1).Value =
                        "La liquidación no cuadra: el neto informado no coincide con la suma de los conceptos.";
                    hoja.Cell(fila, 1).Style.Font.FontColor = XLColor.Red;
                }
            }

            hoja.Columns().AdjustToContents();
            hoja.Column(1).Width = Math.Max(hoja.Column(1).Width, 26);
        }

        // ---------- Ayudas de formato ----------

        private static void EstiloEncabezado(IXLRange rango)
        {
            rango.Style.Fill.BackgroundColor = ColorEncabezado;
            rango.Style.Font.FontColor = XLColor.White;
            rango.Style.Font.Bold = true;
        }

        /// <summary>Texto que no se convierte a número (conserva los ceros a la izquierda).</summary>
        private static void Texto(IXLCell celda, string? valor)
        {
            if (string.IsNullOrEmpty(valor))
                return;
            celda.Value = valor;
            celda.Style.NumberFormat.Format = "@";
        }

        private static void Importe(IXLCell celda, decimal valor)
        {
            celda.Value = valor;
            celda.Style.NumberFormat.Format = FormatoImporte;
        }

        private static void Dato(IXLWorksheet hoja, ref int fila, string etiqueta, string? valor)
        {
            hoja.Cell(fila, 1).Value = etiqueta;
            hoja.Cell(fila, 1).Style.Font.Bold = true;
            Texto(hoja.Cell(fila, 2), valor);
            fila++;
        }

        private static void DatoFecha(IXLWorksheet hoja, ref int fila, string etiqueta, DateTime valor, string formato)
        {
            hoja.Cell(fila, 1).Value = etiqueta;
            hoja.Cell(fila, 1).Style.Font.Bold = true;
            hoja.Cell(fila, 2).Value = valor;
            hoja.Cell(fila, 2).Style.NumberFormat.Format = formato;
            hoja.Cell(fila, 2).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Left;
            fila++;
        }

        private static void DatoImporte(IXLWorksheet hoja, ref int fila, string etiqueta, decimal valor)
        {
            hoja.Cell(fila, 1).Value = etiqueta;
            Importe(hoja.Cell(fila, 2), valor);
            fila++;
        }
    }
}
