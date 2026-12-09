using ClosedXML.Excel;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Paso 8 (X1–X3): el .xlsx exportado se abre con ClosedXML y tiene hojas, encabezados, filas, formato y totales.</summary>
    public class ExportadorLiquidacionExcelTests
    {
        private static readonly ExportadorLiquidacionExcel Exportador = new();

        private static List<CuentaContable> Cuentas() =>
            Categorias.ConCuenta
                .Select((c, i) => new CuentaContable { Categoria = c.Categoria, Codigo = $"5.{i + 1:00}", Nombre = c.Nombre })
                .ToList();

        /// <summary>Liquidación guardada a partir del ejemplo de la procesadora, como la arma el servicio.</summary>
        private static Liquidacion Guardada(Procesadora procesadora, decimal ajusteNeto = 0m)
        {
            var leida = EjemplosEsperados.Leer(procesadora, FormatoArchivo.Pdf);
            var id = Guid.NewGuid();
            return new Liquidacion
            {
                Id = id,
                Procesadora = procesadora,
                Formato = FormatoArchivo.Pdf,
                NumeroLiquidacion = leida.NumeroLiquidacion,
                FechaLiquidacion = leida.FechaLiquidacion,
                PeriodoDesde = leida.PeriodoDesde,
                PeriodoHasta = leida.PeriodoHasta,
                NumeroComercio = leida.NumeroComercio,
                ImporteBruto = leida.ImporteBruto ?? 0m,
                ImporteNeto = leida.ImporteNeto + ajusteNeto,
                NombreArchivo = "Ejemplo.pdf",
                HashSha256 = "hash",
                SubidoPorNombre = "Usuaria Prueba",
                FechaCargaUtc = new DateTime(2026, 12, 8, 15, 30, 0, DateTimeKind.Utc),
                Conceptos = leida.Conceptos.Select((c, i) => new ConceptoLiquidacion
                {
                    Id = Guid.NewGuid(),
                    LiquidacionId = id,
                    Orden = i + 1,
                    Fecha = c.Fecha,
                    ConceptoOriginal = c.ConceptoOriginal,
                    Referencia = c.Referencia,
                    Importe = c.Importe,
                    Categoria = ClasificadorConceptos.Clasificar(procesadora, c)
                }).ToList()
            };
        }

        private static XLWorkbook Abrir(byte[] contenido) => new(new MemoryStream(contenido));

        /// <summary>Busca en la columna A la fila con esa etiqueta y devuelve la celda de la columna indicada.</summary>
        private static IXLCell Celda(IXLWorksheet hoja, string etiqueta, int columna) =>
            hoja.Column(1).CellsUsed().Single(c => c.GetString() == etiqueta).WorksheetRow().Cell(columna);

        [Theory]
        [InlineData(Procesadora.MercadoPago, "Liquidacion_MercadoPago_20261130-00000000.xlsx")]
        [InlineData(Procesadora.Payway, "Liquidacion_Payway_4521007.xlsx")]
        [InlineData(Procesadora.Getnet, "Liquidacion_Getnet_9100245.xlsx")]
        public void NombreYContentType(Procesadora procesadora, string nombre)
        {
            var archivo = Exportador.Exportar(Guardada(procesadora), Cuentas());

            Assert.Equal(nombre, archivo.NombreArchivo);
            Assert.Equal(FormatosLiquidacion.ContentTypeXlsx, archivo.ContentType);
        }

        [Fact]
        public void Nombre_ReemplazaCaracteresInvalidosPorGuion()
        {
            var liquidacion = Guardada(Procesadora.Payway);
            liquidacion.NumeroLiquidacion = "A/B\\C:D*E?F\"G<H>I|J";

            Assert.Equal("Liquidacion_Payway_A-B-C-D-E-F-G-H-I-J.xlsx", ExportadorLiquidacionExcel.NombreArchivo(liquidacion));
        }

        [Fact]
        public void Hojas_MovimientosYResumenEnEseOrden()
        {
            using var libro = Abrir(Exportador.Exportar(Guardada(Procesadora.Payway), Cuentas()).Contenido);

            Assert.Equal(new[] { "Movimientos", "Resumen" }, libro.Worksheets.Select(h => h.Name));
        }

        [Fact]
        public void Movimientos_EncabezadosExactosYUnaFilaPorConcepto()
        {
            var liquidacion = Guardada(Procesadora.Payway);
            var cuentas = Cuentas();
            using var libro = Abrir(Exportador.Exportar(liquidacion, cuentas).Contenido);
            var hoja = libro.Worksheet("Movimientos");

            Assert.Equal(
                new[]
                {
                    "Fecha", "Procesadora", "N.º de liquidación", "N.º de comercio", "Referencia", "Concepto original",
                    "Tipo", "Categoría", "Código de cuenta", "Cuenta", "Importe", "Clasificación"
                },
                Enumerable.Range(1, 12).Select(c => hoja.Cell(1, c).GetString()));
            Assert.Equal(liquidacion.Conceptos.Count + 1, hoja.LastRowUsed()!.RowNumber());

            // Primera fila: venta con fecha.
            Assert.Equal(new DateTime(2026, 11, 24), hoja.Cell(2, 1).GetDateTime());
            Assert.Equal("Payway", hoja.Cell(2, 2).GetString());
            Assert.Equal("4521007", hoja.Cell(2, 3).GetString());
            Assert.Equal("00000000", hoja.Cell(2, 4).GetString());
            Assert.Equal("Ventas en 1 pago", hoja.Cell(2, 6).GetString());
            Assert.Equal("Venta", hoja.Cell(2, 7).GetString());
            Assert.Equal("Ventas brutas", hoja.Cell(2, 8).GetString());
            var cuentaVentas = cuentas.Single(c => c.Categoria == CategoriaConcepto.VentasBrutas);
            Assert.Equal(cuentaVentas.Codigo, hoja.Cell(2, 9).GetString());
            Assert.Equal(cuentaVentas.Nombre, hoja.Cell(2, 10).GetString());
            Assert.Equal(200000d, hoja.Cell(2, 11).GetDouble());
            Assert.Equal("Automática", hoja.Cell(2, 12).GetString());
        }

        [Fact]
        public void Movimientos_FormatoDeImporteEncabezadoFilaCongeladaYAutofiltro()
        {
            using var libro = Abrir(Exportador.Exportar(Guardada(Procesadora.Getnet), Cuentas()).Contenido);
            var hoja = libro.Worksheet("Movimientos");

            Assert.Equal("#,##0.00;[Red]-#,##0.00", hoja.Cell(2, 11).Style.NumberFormat.Format);
            Assert.Equal("FF0F172A", hoja.Cell(1, 1).Style.Fill.BackgroundColor.Color.ToArgb().ToString("X8"));
            Assert.Equal("FFFFFFFF", hoja.Cell(1, 1).Style.Font.FontColor.Color.ToArgb().ToString("X8"));
            Assert.Equal(1, hoja.SheetView.SplitRow);
            Assert.True(hoja.AutoFilter.IsEnabled);
            Assert.Equal("A1:L10", hoja.AutoFilter.Range.RangeAddress.ToString());
        }

        [Fact]
        public void Movimientos_FilaSinClasificarConRellenoAmbar()
        {
            var liquidacion = Guardada(Procesadora.MercadoPago);
            using var libro = Abrir(Exportador.Exportar(liquidacion, Cuentas()).Contenido);
            var hoja = libro.Worksheet("Movimientos");

            var filaSinClasificar = liquidacion.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar).Orden + 1;
            Assert.Equal("Sin clasificar", hoja.Cell(filaSinClasificar, 8).GetString());
            Assert.Equal("", hoja.Cell(filaSinClasificar, 9).GetString());
            for (var c = 1; c <= 12; c++)
                Assert.Equal("FFFEF3C7", hoja.Cell(filaSinClasificar, c).Style.Fill.BackgroundColor.Color.ToArgb().ToString("X8"));

            Assert.NotEqual("FFFEF3C7", hoja.Cell(2, 1).Style.Fill.BackgroundColor.Color.ToArgb().ToString("X8"));
        }

        [Fact]
        public void Movimientos_ConceptoRecategorizadoDiceManual()
        {
            var liquidacion = Guardada(Procesadora.Getnet);
            var concepto = liquidacion.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);
            concepto.Categoria = CategoriaConcepto.OtrosCargos;
            concepto.ClasificadoManual = true;

            using var libro = Abrir(Exportador.Exportar(liquidacion, Cuentas()).Contenido);
            var hoja = libro.Worksheet("Movimientos");

            Assert.Equal("Otros cargos", hoja.Cell(concepto.Orden + 1, 8).GetString());
            Assert.Equal("Manual", hoja.Cell(concepto.Orden + 1, 12).GetString());
        }

        [Theory]
        [InlineData(Procesadora.MercadoPago)]
        [InlineData(Procesadora.Payway)]
        [InlineData(Procesadora.Getnet)]
        public void Resumen_SubtotalesYDiferenciaCeroEnLosEjemplos(Procesadora procesadora)
        {
            var liquidacion = Guardada(procesadora);
            using var libro = Abrir(Exportador.Exportar(liquidacion, Cuentas()).Contenido);
            var hoja = libro.Worksheet("Resumen");

            decimal Total(TipoCategoria tipo) =>
                liquidacion.Conceptos.Where(c => Categorias.Tipo(c.Categoria) == tipo).Sum(c => c.Importe);

            Assert.Equal((double)Total(TipoCategoria.Gasto), Celda(hoja, "Subtotal Gastos", 6).GetDouble());
            Assert.Equal((double)Total(TipoCategoria.Impuesto), Celda(hoja, "Subtotal Impuestos", 6).GetDouble());
            Assert.Equal((double)Total(TipoCategoria.Ajuste), Celda(hoja, "Subtotal Ajustes", 6).GetDouble());

            var esperada = EjemplosEsperados.CabeceraDe(procesadora);
            Assert.Equal((double)esperada.Neto, Celda(hoja, "Neto calculado", 2).GetDouble());
            Assert.Equal((double)esperada.Neto, Celda(hoja, "Neto informado", 2).GetDouble());
            var diferencia = Celda(hoja, "Diferencia", 2);
            Assert.Equal(0d, diferencia.GetDouble());
            Assert.NotEqual(XLColor.Red, diferencia.Style.Font.FontColor);
        }

        [Fact]
        public void Resumen_CabeceraYTablaPorCategoria()
        {
            using var libro = Abrir(Exportador.Exportar(Guardada(Procesadora.Payway), Cuentas()).Contenido);
            var hoja = libro.Worksheet("Resumen");

            Assert.Equal("Payway", Celda(hoja, "Procesadora", 2).GetString());
            Assert.Equal("4521007", Celda(hoja, "N.º de liquidación", 2).GetString());
            Assert.Equal(new DateTime(2026, 12, 3), Celda(hoja, "Fecha de liquidación", 2).GetDateTime());
            Assert.Equal("24/11/2026 al 30/11/2026", Celda(hoja, "Período", 2).GetString());
            Assert.Equal("00000000", Celda(hoja, "N.º de comercio", 2).GetString());
            Assert.Equal("Ejemplo.pdf", Celda(hoja, "Archivo", 2).GetString());
            Assert.Equal("Usuaria Prueba", Celda(hoja, "Subido por", 2).GetString());
            Assert.Equal(300000d, Celda(hoja, "Importe bruto informado", 2).GetDouble());

            // Encabezado de la tabla y una fila por categoría con conceptos.
            var encabezado = hoja.Column(1).CellsUsed().Single(c => c.GetString() == "Tipo").WorksheetRow();
            Assert.Equal(new[] { "Tipo", "Categoría", "Código de cuenta", "Cuenta", "Cantidad", "Total" },
                Enumerable.Range(1, 6).Select(c => encabezado.Cell(c).GetString()));
            var ventas = hoja.Column(2).CellsUsed().Single(c => c.GetString() == "Ventas brutas").WorksheetRow();
            Assert.Equal("Venta", ventas.Cell(1).GetString());
            Assert.Equal(2d, ventas.Cell(5).GetDouble());
            Assert.Equal(300000d, ventas.Cell(6).GetDouble());
            var iva = hoja.Column(2).CellsUsed().Single(c => c.GetString() == "IVA crédito fiscal").WorksheetRow();
            Assert.Equal(2d, iva.Cell(5).GetDouble());
            Assert.Equal(-1974d, iva.Cell(6).GetDouble());
        }

        [Fact]
        public void Resumen_DiferenciaEnRojoSiNoCuadra()
        {
            using var libro = Abrir(Exportador.Exportar(Guardada(Procesadora.Getnet, ajusteNeto: 10m), Cuentas()).Contenido);
            var hoja = libro.Worksheet("Resumen");

            var diferencia = Celda(hoja, "Diferencia", 2);
            Assert.Equal(10d, diferencia.GetDouble());
            Assert.Equal(XLColor.Red, diferencia.Style.Font.FontColor);
            Assert.Contains(hoja.Column(1).CellsUsed(), c => c.GetString().StartsWith("La liquidación no cuadra"));
        }
    }
}
