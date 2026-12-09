using System.Text;
using ClosedXML.Excel;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones;
using UglyToad.PdfPig;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Paso 5 (X4): los ejemplos se abren, se leen y cuadran.</summary>
    public class GeneradorEjemplosTests
    {
        public static IEnumerable<object[]> ProcesadorasYFormatos() => EjemplosEsperados.ProcesadorasYFormatos();

        public static IEnumerable<object[]> Procesadoras() => EjemplosEsperados.Procesadoras();

        [Theory]
        [MemberData(nameof(ProcesadorasYFormatos))]
        public void Generar_DevuelveArchivoConNombreYContentType(Procesadora procesadora, FormatoArchivo formato)
        {
            var archivo = EjemplosEsperados.Generador.Generar(procesadora, formato);

            Assert.NotEmpty(archivo.Contenido);
            Assert.Equal(FormatosLiquidacion.ContentType(formato), archivo.ContentType);
            Assert.Equal($"Ejemplo_{procesadora}{FormatosLiquidacion.Extension(formato)}", archivo.NombreArchivo);
        }

        [Theory]
        [MemberData(nameof(Procesadoras))]
        public void Pdf_SeAbreConPdfPigEnUnaPaginaA4ConTexto(Procesadora procesadora)
        {
            using var documento = PdfDocument.Open(EjemplosEsperados.Archivo(procesadora, FormatoArchivo.Pdf));

            Assert.Equal(1, documento.NumberOfPages);
            var pagina = documento.GetPage(1);
            Assert.Equal(595, pagina.Width, 0);
            Assert.Equal(842, pagina.Height, 0);
            Assert.Contains("Comercio de ejemplo", string.Join(" ", pagina.GetWords().Select(w => w.Text)));
        }

        [Theory]
        [MemberData(nameof(Procesadoras))]
        public void Pdf_ArmaLasLineasDeFormatos(Procesadora procesadora)
        {
            var lineas = PdfLineas.Extraer(EjemplosEsperados.Archivo(procesadora, FormatoArchivo.Pdf)).Lineas;

            var titulo = procesadora switch
            {
                Procesadora.MercadoPago => "Mercado Pago - Reporte de liquidaciones",
                Procesadora.Payway => "Payway - Liquidación de ventas",
                _ => "Getnet - Resumen de liquidaciones"
            };
            Assert.Equal(titulo, lineas[0]);
            Assert.Contains("Titular: Comercio de ejemplo", lineas);
            Assert.Contains("Detalle de conceptos", lineas);
            Assert.Contains(lineas, l => l.EndsWith("Concepto de ejemplo sin regla " + Importe(procesadora), StringComparison.Ordinal));
        }

        [Fact]
        public void Pdf_DeMercadoPagoTieneExactamenteLasLineasDeFormatos()
        {
            var esperadas = new[]
            {
                "Mercado Pago - Reporte de liquidaciones",
                "Titular: Comercio de ejemplo",
                "Fecha de pago: 30/11/2026",
                "N° de comercio: 00000000",
                "Período: 02/11/2026 al 30/11/2026",
                "Detalle de conceptos",
                "Fecha Concepto Importe",
                "02/11/2026 Venta bruta 100.000,00",
                "02/11/2026 Comisión de Mercado Pago -4.000,00",
                "02/11/2026 IVA 21% sobre comisión -840,00",
                "02/11/2026 Retención IIBB cordoba -1.000,00",
                "15/11/2026 Venta bruta 50.000,00",
                "15/11/2026 Comisión de Mercado Pago -2.000,00",
                "15/11/2026 IVA 21% sobre comisión -420,00",
                "15/11/2026 Costo de cuotas sin interés -3.000,00",
                "30/11/2026 Percepción IVA Régimen General -180,00",
                "30/11/2026 Impuesto sobre Créditos y Débitos -900,00",
                "30/11/2026 Concepto de ejemplo sin regla -250,00",
                "Total bruto: 150.000,00",
                "Neto a cobrar: 137.410,00"
            };

            Assert.Equal(esperadas, PdfLineas.Extraer(EjemplosEsperados.Archivo(Procesadora.MercadoPago, FormatoArchivo.Pdf)).Lineas);
        }

        [Theory]
        [InlineData(Procesadora.MercadoPago, "Liquidaciones")]
        [InlineData(Procesadora.Payway, "Liquidación")]
        [InlineData(Procesadora.Getnet, "Resumen de liquidaciones")]
        public void Xlsx_TieneUnaSolaHojaConElNombreDeFormatos(Procesadora procesadora, string hoja)
        {
            using var libro = new XLWorkbook(new MemoryStream(EjemplosEsperados.Archivo(procesadora, FormatoArchivo.Xlsx)));

            Assert.Single(libro.Worksheets);
            Assert.Equal(hoja, libro.Worksheet(1).Name);
        }

        [Fact]
        public void Xlsx_DeMercadoPagoTieneImportesNumericosYTextosComoTexto()
        {
            using var libro = new XLWorkbook(new MemoryStream(EjemplosEsperados.Archivo(Procesadora.MercadoPago, FormatoArchivo.Xlsx)));
            var hoja = libro.Worksheet(1);

            Assert.Equal("DATE", hoja.Cell(1, 1).GetText());
            Assert.Equal("STORE_ID", hoja.Cell(1, 17).GetText());
            Assert.Equal(8, hoja.LastRowUsed()!.RowNumber());
            Assert.Equal("2026-11-02T10:15:00.000-04:00", hoja.Cell(3, 1).GetText());
            Assert.Equal("10000000001", hoja.Cell(3, 2).GetText());
            Assert.Equal(100000d, hoja.Cell(3, 8).GetDouble());
            Assert.Equal(-4840d, hoja.Cell(3, 9).GetDouble());
            Assert.Equal("0.00", hoja.Cell(3, 9).Style.NumberFormat.Format);
            Assert.Equal(1d, hoja.Cell(3, 14).GetDouble());
            Assert.Equal("00000000", hoja.Cell(3, 17).GetText());
            Assert.True(hoja.Cell(2, 17).Value.IsBlank);
        }

        [Fact]
        public void Xlsx_DePaywayTieneFechasNativasYTextosConCeros()
        {
            using var libro = new XLWorkbook(new MemoryStream(EjemplosEsperados.Archivo(Procesadora.Payway, FormatoArchivo.Xlsx)));
            var hoja = libro.Worksheet(1);

            Assert.Equal(new DateTime(2026, 12, 3), hoja.Cell(2, 1).GetDateTime());
            Assert.Equal("dd/mm/yyyy", hoja.Cell(2, 1).Style.NumberFormat.Format);
            Assert.Equal("4521007", hoja.Cell(2, 2).GetText());
            Assert.Equal("00000000", hoja.Cell(2, 3).GetText());
            Assert.Equal("000101", hoja.Cell(2, 10).GetText());
            Assert.Equal(300000d, hoja.Cell(2, 7).GetDouble());
            Assert.Equal("#,##0.00", hoja.Cell(2, 7).Style.NumberFormat.Format);
            Assert.Equal(12, hoja.LastRowUsed()!.RowNumber());
        }

        [Theory]
        [MemberData(nameof(Procesadoras))]
        public void Csv_EsUtf8ConBomYSeparadorDeLaProcesadora(Procesadora procesadora)
        {
            var bytes = EjemplosEsperados.Archivo(procesadora, FormatoArchivo.Csv);

            Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }, bytes.Take(3));
            var texto = Encoding.UTF8.GetString(bytes, 3, bytes.Length - 3);
            var encabezado = texto.Split("\r\n")[0];
            if (procesadora == Procesadora.MercadoPago)
                Assert.StartsWith("DATE,SOURCE_ID,", encabezado);
            else
                Assert.StartsWith("Fecha de pago;N° de liquidación;", encabezado);
        }

        [Theory]
        [MemberData(nameof(ProcesadorasYFormatos))]
        public void CadaEjemplo_SeLeeYCuadra(Procesadora procesadora, FormatoArchivo formato)
        {
            var leida = EjemplosEsperados.Leer(procesadora, formato);
            var esperada = EjemplosEsperados.CabeceraDe(procesadora);

            var netoCalculado = leida.Conceptos.Sum(c => c.Importe);
            Assert.Equal(0m, leida.ImporteNeto - netoCalculado);
            Assert.Equal(esperada.Neto, leida.ImporteNeto);
        }

        [Theory]
        [MemberData(nameof(ProcesadorasYFormatos))]
        public void CadaEjemplo_TieneUnSoloConceptoSinClasificarYLasCategoriasPedidas(Procesadora procesadora, FormatoArchivo formato)
        {
            var categorias = EjemplosEsperados.Clasificados(EjemplosEsperados.Leer(procesadora, formato)).Select(c => c.Categoria).ToList();

            Assert.Single(categorias, CategoriaConcepto.SinClasificar);
            // X4: venta bruta, arancel, costo financiero, IVA, retención de IIBB, percepción de IVA y débitos y créditos.
            foreach (var requerida in new[]
                     {
                         CategoriaConcepto.VentasBrutas, CategoriaConcepto.Arancel, CategoriaConcepto.CostoFinanciero,
                         CategoriaConcepto.IvaCreditoFiscal, CategoriaConcepto.RetencionIibb, CategoriaConcepto.PercepcionIva,
                         CategoriaConcepto.ImpuestoDebitosCreditos
                     })
                Assert.Contains(requerida, categorias);
        }

        [Fact]
        public void Generar_ConProcesadoraInvalidaLanza()
        {
            Assert.Throws<ArgumentOutOfRangeException>(() => EjemplosEsperados.Generador.Generar((Procesadora)99, FormatoArchivo.Pdf));
        }

        private static string Importe(Procesadora procesadora) => procesadora switch
        {
            Procesadora.MercadoPago => "-250,00",
            Procesadora.Payway => "-150,00",
            _ => "-100,00"
        };
    }
}
