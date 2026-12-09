using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones.Lectores;
using UglyToad.PdfPig.Content;
using UglyToad.PdfPig.Core;
using UglyToad.PdfPig.Writer;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Paso 7: PdfLineas, lectores PDF y equivalencia PDF ↔ .xlsx ↔ .csv (formatos.md 1.9, 2.3, 3.3 y 4.3).</summary>
    public class LectoresPdfTests
    {
        /// <summary>PNG de 1 × 1 píxel.</summary>
        private static readonly byte[] Png = Convert.FromBase64String(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==");

        public static IEnumerable<object[]> Procesadoras() => EjemplosEsperados.Procesadoras();

        /// <summary>PDF con una línea de texto por elemento, en x = 50 y cada 14 pt.</summary>
        private static byte[] Pdf(params string[] lineas)
        {
            var pdf = new PdfTextoSimple();
            var y = 792.0;
            foreach (var linea in lineas)
            {
                pdf.Agregar(false, 10, 50, y, linea);
                y -= 14;
            }
            return pdf.Generar();
        }

        private static LecturaLiquidacionException LeerConError(ILectorLiquidacion lector, byte[] contenido) =>
            Assert.Throws<LecturaLiquidacionException>(() => lector.Leer(contenido, FormatoArchivo.Pdf));

        private static readonly ILectorLiquidacion Payway = new PaywayPdfLector();

        // ---------- Ejemplos ----------

        [Theory]
        [MemberData(nameof(Procesadoras))]
        public void Ejemplo_ProduceLaCabeceraYLosConceptosEsperados(Procesadora procesadora)
        {
            var leida = EjemplosEsperados.Leer(procesadora, FormatoArchivo.Pdf);
            var esperada = EjemplosEsperados.CabeceraDe(procesadora);

            Assert.Equal(procesadora, leida.Procesadora);
            Assert.Equal(FormatoArchivo.Pdf, leida.Formato);
            Assert.Equal(esperada.NumeroLiquidacion, leida.NumeroLiquidacion);
            Assert.Equal(esperada.Fecha, leida.FechaLiquidacion);
            Assert.Equal(esperada.Desde, leida.PeriodoDesde);
            Assert.Equal(esperada.Hasta, leida.PeriodoHasta);
            Assert.Equal(esperada.Comercio, leida.NumeroComercio);
            Assert.Equal(esperada.Bruto, leida.ImporteBruto);
            Assert.Equal(esperada.Neto, leida.ImporteNeto);
            Assert.Equal(EjemplosEsperados.ConceptosDe(procesadora), EjemplosEsperados.Clasificados(leida));
            Assert.All(leida.Conceptos, c => Assert.Null(c.Referencia));
        }

        [Fact]
        public void Payway_ConceptosConYSinFechaConservanElTextoOriginal()
        {
            var leida = EjemplosEsperados.Leer(Procesadora.Payway, FormatoArchivo.Pdf);

            Assert.Equal("Ventas en 1 pago", leida.Conceptos[0].ConceptoOriginal);
            Assert.Equal(new DateOnly(2026, 11, 24), leida.Conceptos[0].Fecha);
            Assert.Equal("IVA 10,5% sobre costo financiero", leida.Conceptos[6].ConceptoOriginal);
            Assert.Null(leida.Conceptos[6].Fecha);
            Assert.Equal("Percepción IVA RG 2408", leida.Conceptos[7].ConceptoOriginal);
        }

        // ---------- Equivalencia entre formatos (criterio de aceptación) ----------

        [Theory]
        [MemberData(nameof(Procesadoras))]
        public void Equivalencia_PdfXlsxYCsvDanLaMismaCabeceraYLosMismosPares(Procesadora procesadora)
        {
            var lecturas = new[] { FormatoArchivo.Pdf, FormatoArchivo.Xlsx, FormatoArchivo.Csv }
                .Select(f => EjemplosEsperados.Leer(procesadora, f))
                .ToList();

            static object Cabecera(LiquidacionLeida l) => (
                l.NumeroLiquidacion, l.FechaLiquidacion, l.PeriodoDesde, l.PeriodoHasta, l.NumeroComercio,
                // ImporteBruto como lo guarda el servicio: informado o Σ VentasBrutas.
                l.ImporteBruto ?? EjemplosEsperados.Clasificados(l).Where(c => c.Categoria == CategoriaConcepto.VentasBrutas).Sum(c => c.Importe),
                l.ImporteNeto);

            var pdf = lecturas[0];
            foreach (var otra in lecturas.Skip(1))
            {
                Assert.Equal(Cabecera(pdf), Cabecera(otra));
                // Mismos pares (categoría, importe) en el mismo Orden.
                Assert.Equal(EjemplosEsperados.Clasificados(pdf), EjemplosEsperados.Clasificados(otra));
            }
        }

        // ---------- PdfLineas ----------

        [Fact]
        public void PdfLineas_AgrupaPorYConToleranciaYOrdenaPorX()
        {
            var pdf = new PdfTextoSimple();
            pdf.Agregar(false, 10, 300, 700, "derecha");
            pdf.Agregar(false, 10, 50, 701.5, "izquierda");   // misma línea (±2 pt)
            pdf.Agregar(false, 10, 120, 699, "centro");
            pdf.Agregar(false, 10, 50, 680, "otra   línea");

            var resultado = PdfLineas.Extraer(pdf.Generar());

            Assert.True(resultado.TieneTexto);
            Assert.Equal(new[] { "izquierda centro derecha", "otra línea" }, resultado.Lineas);
        }

        // ---------- PDF sin texto ----------

        [Fact]
        public void PdfSoloConImagen_NoTieneTextoLegible()
        {
            var builder = new PdfDocumentBuilder();
            var pagina = builder.AddPage(PageSize.A4);
            pagina.AddPng(Png, new PdfRectangle(50, 50, 545, 792));
            var bytes = builder.Build();

            var error = LeerConError(Payway, bytes);

            Assert.Equal(MensajesLiquidacion.PdfSinTexto, error.Message);
            Assert.Contains("texto legible", error.Message);
        }

        [Fact]
        public void PdfConPaginaVacia_NoTieneTextoLegible()
        {
            var builder = new PdfDocumentBuilder();
            builder.AddPage(PageSize.A4);

            var error = LeerConError(new GetnetPdfLector(), builder.Build());

            Assert.Equal(MensajesLiquidacion.PdfSinTexto, error.Message);
        }

        [Fact]
        public void BytesQueNoSonPdf_NoPareceLiquidacion()
        {
            var error = LeerConError(Payway, new byte[] { 1, 2, 3, 4, 5 });

            Assert.Equal("El archivo no parece una liquidación de Payway.", error.Message);
        }

        // ---------- Reconocimiento (L3) ----------

        [Theory]
        [InlineData(Procesadora.MercadoPago, Procesadora.Getnet, "Mercado Pago")]
        [InlineData(Procesadora.MercadoPago, Procesadora.Payway, "Mercado Pago")]
        [InlineData(Procesadora.Payway, Procesadora.MercadoPago, "Payway")]
        [InlineData(Procesadora.Payway, Procesadora.Getnet, "Payway")]
        [InlineData(Procesadora.Getnet, Procesadora.MercadoPago, "Getnet")]
        [InlineData(Procesadora.Getnet, Procesadora.Payway, "Getnet")]
        public void PdfDeOtraProcesadora_NoPareceLiquidacion(Procesadora lectora, Procesadora delArchivo, string nombre)
        {
            var lector = EjemplosEsperados.Lector(lectora, FormatoArchivo.Pdf);

            var error = Assert.Throws<LecturaLiquidacionException>(
                () => lector.Leer(EjemplosEsperados.Archivo(delArchivo, FormatoArchivo.Pdf), FormatoArchivo.Pdf));

            Assert.Equal($"El archivo no parece una liquidación de {nombre}.", error.Message);
        }

        [Fact]
        public void Payway_AceptaVariantesNroYNumeroEnLaCabecera()
        {
            var bytes = Pdf(
                "PAYWAY",
                "Nro. de liquidación: abc-1",
                "Fecha de pago: 03/12/2026",
                "Numero de establecimiento: 77",
                "Detalle de conceptos",
                "Ventas en 1 pago 1.000,00",
                "Página 1 de 2",
                "Arancel -10,00",
                "Neto a cobrar: 990,00",
                "Arancel -999,00");

            var leida = Payway.Leer(bytes, FormatoArchivo.Pdf);

            Assert.Equal("ABC-1", leida.NumeroLiquidacion);
            Assert.Equal("77", leida.NumeroComercio);
            Assert.Null(leida.ImporteBruto);
            Assert.Null(leida.PeriodoDesde);
            Assert.Equal(new[] { 1000m, -10m }, leida.Conceptos.Select(c => c.Importe));
            Assert.Equal(990m, leida.ImporteNeto);
        }

        [Fact]
        public void MercadoPago_IgnoraUnaLineaDeNumeroDeLiquidacionYUsaElNumeroPorFecha()
        {
            var bytes = Pdf(
                "Mercado Pago - Reporte de liquidaciones",
                "N° de liquidación: 123",
                "Fecha de pago: 30/11/2026",
                "Detalle de conceptos",
                "30/11/2026 Venta bruta 100,00",
                "Neto a cobrar: 100,00");

            var leida = new MercadoPagoPdfLector().Leer(bytes, FormatoArchivo.Pdf);

            Assert.Equal("20261130", leida.NumeroLiquidacion);
            Assert.Null(leida.NumeroComercio);
        }

        [Theory]
        [InlineData("Fecha de pago: 03/12/2026")]   // sin N° de liquidación
        [InlineData("N° de liquidación: 1")]        // sin fecha de pago
        public void Payway_SinUnaLineaObligatoriaDeCabecera_NoPareceLiquidacion(string unicaCabecera)
        {
            var bytes = Pdf("Payway", unicaCabecera, "Detalle de conceptos", "Arancel -10,00", "Neto a cobrar: -10,00");

            var error = LeerConError(Payway, bytes);

            Assert.StartsWith("El archivo no parece una liquidación de Payway.", error.Message);
        }

        [Fact]
        public void Payway_SinMarcadorDeConceptos_NoPareceLiquidacion()
        {
            var bytes = Pdf("Payway", "N° de liquidación: 1", "Fecha de pago: 03/12/2026", "Arancel -10,00", "Neto a cobrar: -10,00");

            Assert.StartsWith("El archivo no parece una liquidación de Payway.", LeerConError(Payway, bytes).Message);
        }

        [Fact]
        public void Payway_SinLineaDeNeto_NoPareceLiquidacion()
        {
            var bytes = Pdf("Payway", "N° de liquidación: 1", "Fecha de pago: 03/12/2026", "Detalle de conceptos", "Arancel -10,00");

            Assert.StartsWith("El archivo no parece una liquidación de Payway.", LeerConError(Payway, bytes).Message);
        }

        [Fact]
        public void Payway_SinConceptos_NoPareceLiquidacion()
        {
            var bytes = Pdf("Payway", "N° de liquidación: 1", "Fecha de pago: 03/12/2026", "Detalle de conceptos",
                "Fecha Concepto Importe", "Neto a cobrar: 0,00");

            Assert.StartsWith("El archivo no parece una liquidación de Payway.", LeerConError(Payway, bytes).Message);
        }

        [Fact]
        public void Payway_FechaDePagoInexistente_NoPareceLiquidacion()
        {
            var bytes = Pdf("Payway", "N° de liquidación: 1", "Fecha de pago: 31/02/2026", "Detalle de conceptos",
                "Arancel -10,00", "Neto a cobrar: -10,00");

            Assert.StartsWith("El archivo no parece una liquidación de Payway.", LeerConError(Payway, bytes).Message);
        }

        [Fact]
        public void Getnet_LaSeccionTerminaEnTotalNeto()
        {
            var bytes = Pdf("Getnet", "N° de liquidación: 9", "Fecha de pago: 07/12/2026", "Detalle de conceptos",
                "Concepto Importe", "Arancel -1.000,00", "Total neto: -1.000,00", "Arancel -5,00");

            var leida = new GetnetPdfLector().Leer(bytes, FormatoArchivo.Pdf);

            Assert.Equal(new[] { -1000m }, leida.Conceptos.Select(c => c.Importe));
            Assert.Equal(-1000m, leida.ImporteNeto);
        }
    }
}
