using System.Text;
using ClosedXML.Excel;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones.Lectores;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Paso 6: Planilla, lectores de planilla .xlsx / .csv y sus errores (formatos.md 1.8, 2.2, 3.2, 4.2 y 1.11).</summary>
    public class LectoresPlanillaTests
    {
        private const string EncabezadoPayway =
            "Fecha de pago;N° de liquidación;N° de establecimiento;Período desde;Período hasta;Marca;Total bruto;Neto a cobrar;Fecha de presentación;Cupón;Concepto;Importe";

        private const string EncabezadoGetnet =
            "Fecha de pago;N° de liquidación;Establecimiento;Período desde;Período hasta;Estado;Total bruto;Contracargos y devoluciones;Arancel;CFT;Anticipación;Pago inmediato;IVA de arancel;IVA de CFT;IVA de anticipación;IVA de pago inmediato;IIBB;Percepción IVA;Impuesto Ley 25.413;Detalle otros conceptos;Importe otros conceptos;Total neto";

        private const string EncabezadoMercadoPago =
            "DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,MP_FEE_AMOUNT,FINANCING_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,TAXES_AMOUNT,COUPON_AMOUNT,INSTALLMENTS,PAYMENT_METHOD,TAX_DETAIL,STORE_ID";

        public static IEnumerable<object[]> Planillas() =>
            from p in Enum.GetValues<Procesadora>()
            from f in new[] { FormatoArchivo.Xlsx, FormatoArchivo.Csv }
            select new object[] { p, f };

        private static byte[] Csv(string texto, bool bom = true, Encoding? codificacion = null)
        {
            var bytes = (codificacion ?? new UTF8Encoding(false)).GetBytes(texto.Replace("\n", "\r\n"));
            return bom ? new byte[] { 0xEF, 0xBB, 0xBF }.Concat(bytes).ToArray() : bytes;
        }

        private static Encoding Windows1252()
        {
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
            return Encoding.GetEncoding(1252);
        }

        private static string FilaPayway(string concepto, string importe, string numero = "4521007", string neto = "271.274,00") =>
            $"03/12/2026;{numero};00000000;24/11/2026;30/11/2026;VISA;300.000,00;{neto};;;{concepto};{importe}";

        private static string FilaGetnet(string numero = "9100245", string bruto = "150000,00", string arancel = "-3000,00", string neto = "147000,00") =>
            $"07/12/2026;{numero};00000000;01/12/2026;04/12/2026;Liquidado;{bruto};0,00;{arancel};0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;;0,00;{neto}";

        private static LecturaLiquidacionException LeerConError(LectorPlanillaBase lector, byte[] contenido, FormatoArchivo formato = FormatoArchivo.Csv) =>
            Assert.Throws<LecturaLiquidacionException>(() => lector.Leer(contenido, formato));

        // ---------- Ejemplos ----------

        [Theory]
        [MemberData(nameof(Planillas))]
        public void Ejemplo_ProduceLaCabeceraYLosConceptosEsperados(Procesadora procesadora, FormatoArchivo formato)
        {
            var leida = EjemplosEsperados.Leer(procesadora, formato);
            var esperada = EjemplosEsperados.CabeceraDe(procesadora);

            Assert.Equal(procesadora, leida.Procesadora);
            Assert.Equal(formato, leida.Formato);
            Assert.Equal(esperada.NumeroLiquidacion, leida.NumeroLiquidacion);
            Assert.Equal(esperada.Fecha, leida.FechaLiquidacion);
            Assert.Equal(esperada.Desde, leida.PeriodoDesde);
            Assert.Equal(esperada.Hasta, leida.PeriodoHasta);
            Assert.Equal(esperada.Comercio, leida.NumeroComercio);
            Assert.Equal(esperada.Neto, leida.ImporteNeto);
            Assert.Equal(EjemplosEsperados.ConceptosDe(procesadora), EjemplosEsperados.Clasificados(leida));
        }

        [Fact]
        public void MercadoPago_PlanillaNoInformaBrutoYAbreLosPagosPorColumnas()
        {
            var leida = EjemplosEsperados.Leer(Procesadora.MercadoPago, FormatoArchivo.Csv);

            Assert.Null(leida.ImporteBruto);
            Assert.Equal(
                new[]
                {
                    "Venta bruta", "Comisión de Mercado Pago", "IVA 21% sobre comisión", "Retención IIBB cordoba",
                    "Venta bruta", "Comisión de Mercado Pago", "IVA 21% sobre comisión", "Costo de cuotas sin interés",
                    "tax_iva", "tax_credit_debit", "Concepto de ejemplo sin regla"
                },
                leida.Conceptos.Select(c => c.ConceptoOriginal));
            Assert.Equal("10000000001", leida.Conceptos[0].Referencia);
            Assert.Equal(new DateOnly(2026, 11, 2), leida.Conceptos[0].Fecha);
            Assert.Equal(new DateOnly(2026, 11, 30), leida.Conceptos[^1].Fecha);
        }

        [Fact]
        public void Payway_TomaFechaDePresentacionYCuponComoReferencia()
        {
            var leida = EjemplosEsperados.Leer(Procesadora.Payway, FormatoArchivo.Xlsx);

            Assert.Equal(300000m, leida.ImporteBruto);
            Assert.Equal(new DateOnly(2026, 11, 24), leida.Conceptos[0].Fecha);
            Assert.Equal("000101", leida.Conceptos[0].Referencia);
            Assert.Null(leida.Conceptos[3].Fecha);
            Assert.Null(leida.Conceptos[3].Referencia);
        }

        [Fact]
        public void Getnet_UsaLosNombresDeColumnaComoConceptoYElDetalleParaOtros()
        {
            var leida = EjemplosEsperados.Leer(Procesadora.Getnet, FormatoArchivo.Csv);

            Assert.Equal(150000m, leida.ImporteBruto);
            Assert.Equal(
                new[]
                {
                    "Total bruto", "Arancel", "CFT", "IVA de arancel", "IVA de CFT", "IIBB", "Percepción IVA",
                    "Impuesto Ley 25.413", "Concepto de ejemplo sin regla"
                },
                leida.Conceptos.Select(c => c.ConceptoOriginal));
            Assert.All(leida.Conceptos, c => Assert.Null(c.Fecha));
            Assert.All(leida.Conceptos, c => Assert.Null(c.Referencia));
        }

        // ---------- Importes argentinos y con punto ----------

        [Fact]
        public void Payway_CsvAceptaImportesArgentinosConYSinMiles()
        {
            var csv = Csv(string.Join("\n", EncabezadoPayway,
                FilaPayway("Ventas en 1 pago", "300000,00", neto: "290.000"),
                FilaPayway("Arancel", "-10.000,00", neto: "290.000")));

            var leida = new PaywayPlanillaLector().Leer(csv, FormatoArchivo.Csv);

            Assert.Equal(new[] { 300000m, -10000m }, leida.Conceptos.Select(c => c.Importe));
            Assert.Equal(290000m, leida.ImporteNeto);
        }

        [Fact]
        public void Getnet_CsvAceptaImportesArgentinosSinMiles()
        {
            var leida = new GetnetPlanillaLector().Leer(Csv(EncabezadoGetnet + "\n" + FilaGetnet()), FormatoArchivo.Csv);

            Assert.Equal(new[] { 150000m, -3000m }, leida.Conceptos.Select(c => c.Importe));
            Assert.Equal(147000m, leida.ImporteNeto);
        }

        [Fact]
        public void MercadoPago_CsvConImportesArgentinosEsImporteInvalido()
        {
            var csv = Csv(EncabezadoMercadoPago + "\n" +
                          "2026-11-02T10:15:00.000-04:00,1,,release,payment,\"94160,00\",0.00,100000.00,-4840.00,0.00,0.00,0.00,0.00,1,visa,,00000000");

            var error = LeerConError(new MercadoPagoPlanillaLector(), csv);

            Assert.Equal("El archivo no parece una liquidación de Mercado Pago. Importe inválido en la fila 2, columna \"NET_CREDIT_AMOUNT\".", error.Message);
        }

        [Fact]
        public void Payway_ImporteInvalidoIndicaFilaYColumna()
        {
            var csv = Csv(string.Join("\n", EncabezadoPayway,
                FilaPayway("Ventas en 1 pago", "300.000,00"),
                FilaPayway("Arancel", "diez mil")));

            var error = LeerConError(new PaywayPlanillaLector(), csv);

            Assert.Equal("El archivo no parece una liquidación de Payway. Importe inválido en la fila 3, columna \"Importe\".", error.Message);
        }

        [Fact]
        public void Payway_XlsxConImportesYNumerosComoTexto()
        {
            using var libro = new XLWorkbook();
            var hoja = libro.AddWorksheet("Liquidación");
            var encabezados = EncabezadoPayway.Split(';');
            for (var c = 0; c < encabezados.Length; c++)
                hoja.Cell(1, c + 1).Value = encabezados[c];
            var valores = FilaPayway("Ventas en 1 pago", "1.500,50", neto: "1.500,50").Split(';');
            for (var c = 0; c < valores.Length; c++)
                hoja.Cell(2, c + 1).Value = valores[c]; // todo como texto
            hoja.Cell(2, 3).Value = 123; // N° de establecimiento numérico → texto sin decimales
            using var stream = new MemoryStream();
            libro.SaveAs(stream);

            var leida = new PaywayPlanillaLector().Leer(stream.ToArray(), FormatoArchivo.Xlsx);

            Assert.Equal(1500.50m, leida.Conceptos.Single().Importe);
            Assert.Equal("123", leida.NumeroComercio);
            Assert.Equal(new DateOnly(2026, 12, 3), leida.FechaLiquidacion);
        }

        [Fact]
        public void MercadoPago_XlsxConFechaNativaYSourceIdNumerico()
        {
            using var libro = new XLWorkbook();
            var hoja = libro.AddWorksheet("Hoja1");
            var encabezados = EncabezadoMercadoPago.Split(',');
            for (var c = 0; c < encabezados.Length; c++)
                hoja.Cell(1, c + 1).Value = encabezados[c];
            hoja.Cell(2, 1).Value = new DateTime(2026, 11, 2, 10, 15, 0);
            hoja.Cell(2, 2).Value = 10000000001d;
            hoja.Cell(2, 4).Value = "release";
            hoja.Cell(2, 5).Value = "payment";
            hoja.Cell(2, 6).Value = 94160;
            hoja.Cell(2, 7).Value = 0;
            hoja.Cell(2, 8).Value = 100000;
            hoja.Cell(2, 9).Value = -4840;
            hoja.Cell(2, 12).Value = -1000;
            using var stream = new MemoryStream();
            libro.SaveAs(stream);

            var leida = new MercadoPagoPlanillaLector().Leer(stream.ToArray(), FormatoArchivo.Xlsx);

            Assert.Equal(new DateOnly(2026, 11, 2), leida.FechaLiquidacion);
            Assert.Equal("10000000001", leida.Conceptos[0].Referencia);
            Assert.Equal("20261102", leida.NumeroLiquidacion); // sin STORE_ID
            Assert.Equal(new[] { 100000m, -4000m, -840m, -1000m }, leida.Conceptos.Select(c => c.Importe));
            Assert.Equal("Retención IIBB", leida.Conceptos[3].ConceptoOriginal);
        }

        // ---------- Reglas de Mercado Pago ----------

        [Fact]
        public void MercadoPago_IgnoraFilasQueNoSonReleaseYPayoutYReservas()
        {
            var csv = Csv(string.Join("\n", EncabezadoMercadoPago,
                "2026-11-01T00:00:00.000-04:00,,,initial_available_balance,,10.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,",
                "2026-11-03T00:00:00.000-04:00,7,,release,payout,0.00,500.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,S1",
                "2026-11-03T00:00:00.000-04:00,8,,release,reserve_for_dispute,0.00,50.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,S1",
                "2026-11-04T00:00:00.000-04:00,9,,release,shipping,0.00,300.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,s1",
                "2026-11-05T00:00:00.000-04:00,10,,RELEASE,payment,880.00,0.00,1000.00,0.00,0.00,-100.00,0.00,-20.00,,,,s1",
                "2026-11-30T00:00:00.000-04:00,,,total,,1000.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,"));

            var leida = new MercadoPagoPlanillaLector().Leer(csv, FormatoArchivo.Csv);

            Assert.Equal(new[] { "shipping", "Venta bruta", "Costo de envío", "Cupón de descuento" },
                leida.Conceptos.Select(c => c.ConceptoOriginal));
            Assert.Equal(new[] { -300m, 1000m, -100m, -20m }, leida.Conceptos.Select(c => c.Importe));
            Assert.Equal(580m, leida.ImporteNeto);
            Assert.Equal(new DateOnly(2026, 11, 4), leida.PeriodoDesde);
            Assert.Equal(new DateOnly(2026, 11, 5), leida.FechaLiquidacion);
            Assert.Equal("S1", leida.NumeroComercio);
            Assert.Equal("20261105-S1", leida.NumeroLiquidacion);
        }

        [Fact]
        public void MercadoPago_SinFilasReleaseNoPareceLiquidacion()
        {
            var csv = Csv(EncabezadoMercadoPago + "\n" +
                          "2026-11-01T00:00:00.000-04:00,,,initial_available_balance,,10.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,");

            var error = LeerConError(new MercadoPagoPlanillaLector(), csv);

            Assert.StartsWith("El archivo no parece una liquidación de Mercado Pago.", error.Message);
        }

        // ---------- Encabezados (1.8) ----------

        [Fact]
        public void Encabezados_SeComparanNormalizadosEnCualquierOrdenConColumnasDeMas()
        {
            var csv = Csv(string.Join("\n",
                "IMPORTE;concepto;Columna extra;NETO A COBRAR;Nro. de establecimiento;Numero de liquidacion;fecha de pago",
                "-100,00;Arancel;x;900,00;00000000;4521007;03/12/2026",
                "1.000,00;Ventas en 1 pago;y;900,00;00000000;4521007;03/12/2026"));

            var leida = new PaywayPlanillaLector().Leer(csv, FormatoArchivo.Csv);

            Assert.Equal("4521007", leida.NumeroLiquidacion);
            Assert.Equal("00000000", leida.NumeroComercio);
            Assert.Null(leida.ImporteBruto);
            Assert.Null(leida.PeriodoDesde);
            Assert.Equal(new[] { -100m, 1000m }, leida.Conceptos.Select(c => c.Importe));
        }

        [Fact]
        public void Csv_EnWindows1252SinBomSeLee()
        {
            var csv = Csv(EncabezadoPayway + "\n" + FilaPayway("Retención IIBB SIRTAC", "-6.000,00", neto: "-6.000,00"),
                bom: false, codificacion: Windows1252());

            var leida = new PaywayPlanillaLector().Leer(csv, FormatoArchivo.Csv);

            Assert.Equal("Retención IIBB SIRTAC", leida.Conceptos.Single().ConceptoOriginal);
        }

        [Fact]
        public void Csv_Utf8SinBomYSeparadorComaSeLee()
        {
            var csv = Csv(EncabezadoPayway.Replace(';', ',') + "\n" +
                          "03/12/2026,4521007,00000000,,,VISA,,\"1.000,00\",,,\"Ventas, en 1 pago\",\"1.000,00\"",
                bom: false);

            var leida = new PaywayPlanillaLector().Leer(csv, FormatoArchivo.Csv);

            Assert.Equal("Ventas, en 1 pago", leida.Conceptos.Single().ConceptoOriginal);
            Assert.Equal(1000m, leida.ImporteNeto);
        }

        [Fact]
        public void Planilla_IgnoraFilasVaciasYConceptosEnCero()
        {
            var csv = Csv(string.Join("\n", EncabezadoPayway,
                FilaPayway("Ventas en 1 pago", "1.000,00"),
                ";;;;;;;;;;;",
                "",
                FilaPayway("Bonificación", "0,00")));

            var leida = new PaywayPlanillaLector().Leer(csv, FormatoArchivo.Csv);

            Assert.Single(leida.Conceptos);
        }

        [Fact]
        public void Planilla_NormalizarEncabezado()
        {
            Assert.Equal("N° DE LIQUIDACION", Planilla.NormalizarEncabezado("Nro. de liquidación"));
            Assert.Equal("N° DE LIQUIDACION", Planilla.NormalizarEncabezado("Nro de liquidación"));
            Assert.Equal("N° DE LIQUIDACION", Planilla.NormalizarEncabezado("Número de liquidación"));
            Assert.Equal("N° DE LIQUIDACION", Planilla.NormalizarEncabezado("Nº de liquidación"));
            Assert.Equal("NETO A COBRAR", Planilla.NormalizarEncabezado(" neto  a cobrar "));
        }

        // ---------- Errores ----------

        [Fact]
        public void FaltaUnaColumnaObligatoria_DiceCual()
        {
            var csv = Csv(EncabezadoPayway.Replace(";Neto a cobrar", ";Otra cosa") + "\n" + FilaPayway("Arancel", "-1,00"));

            var error = LeerConError(new PaywayPlanillaLector(), csv);

            Assert.Equal("El archivo no parece una liquidación de Payway. Falta la columna \"Neto a cobrar\".", error.Message);
        }

        [Fact]
        public void Payway_ConDosNumerosDeLiquidacionEsVariasLiquidaciones()
        {
            var csv = Csv(string.Join("\n", EncabezadoPayway,
                FilaPayway("Ventas en 1 pago", "1.000,00"),
                FilaPayway("Arancel", "-10,00", numero: "4521008")));

            var error = LeerConError(new PaywayPlanillaLector(), csv);

            Assert.Equal("El archivo contiene más de una liquidación de Payway. Subí una liquidación por archivo.", error.Message);
        }

        [Fact]
        public void Payway_ConCabeceraDistintaNoPareceLiquidacion()
        {
            var csv = Csv(string.Join("\n", EncabezadoPayway,
                FilaPayway("Ventas en 1 pago", "1.000,00"),
                FilaPayway("Arancel", "-10,00", neto: "1,00")));

            var error = LeerConError(new PaywayPlanillaLector(), csv);

            Assert.StartsWith("El archivo no parece una liquidación de Payway.", error.Message);
        }

        [Fact]
        public void Getnet_ConDosNumerosDeLiquidacionEsVariasLiquidaciones()
        {
            var csv = Csv(string.Join("\n", EncabezadoGetnet, FilaGetnet(), FilaGetnet(numero: "9100246")));

            var error = LeerConError(new GetnetPlanillaLector(), csv);

            Assert.Equal("El archivo contiene más de una liquidación de Getnet. Subí una liquidación por archivo.", error.Message);
        }

        [Fact]
        public void Getnet_VariasFilasDeLaMismaLiquidacionSeSuman()
        {
            var csv = Csv(string.Join("\n", EncabezadoGetnet,
                FilaGetnet(),
                FilaGetnet(bruto: "50000,00", arancel: "-1000,00", neto: "49000,00")));

            var leida = new GetnetPlanillaLector().Leer(csv, FormatoArchivo.Csv);

            Assert.Equal(200000m, leida.ImporteBruto);
            Assert.Equal(196000m, leida.ImporteNeto);
            Assert.Equal(new[] { 150000m, -3000m, 50000m, -1000m }, leida.Conceptos.Select(c => c.Importe));
        }

        [Theory]
        [InlineData(Procesadora.MercadoPago, Procesadora.Getnet, "Mercado Pago")]
        [InlineData(Procesadora.MercadoPago, Procesadora.Payway, "Mercado Pago")]
        [InlineData(Procesadora.Payway, Procesadora.MercadoPago, "Payway")]
        [InlineData(Procesadora.Payway, Procesadora.Getnet, "Payway")]
        [InlineData(Procesadora.Getnet, Procesadora.Payway, "Getnet")]
        [InlineData(Procesadora.Getnet, Procesadora.MercadoPago, "Getnet")]
        public void PlanillaDeOtraProcesadora_NoPareceLiquidacion(Procesadora lectora, Procesadora delArchivo, string nombre)
        {
            foreach (var formato in new[] { FormatoArchivo.Xlsx, FormatoArchivo.Csv })
            {
                var lector = EjemplosEsperados.Lector(lectora, formato);
                var error = Assert.Throws<LecturaLiquidacionException>(
                    () => lector.Leer(EjemplosEsperados.Archivo(delArchivo, formato), formato));

                Assert.StartsWith($"El archivo no parece una liquidación de {nombre}.", error.Message);
            }
        }

        [Theory]
        [InlineData(FormatoArchivo.Xlsx)]
        [InlineData(FormatoArchivo.Csv)]
        public void ArchivoQueNoEsPlanilla_NoPareceLiquidacion(FormatoArchivo formato)
        {
            var error = Assert.Throws<LecturaLiquidacionException>(
                () => new GetnetPlanillaLector().Leer(EjemplosEsperados.Archivo(Procesadora.Getnet, FormatoArchivo.Pdf), formato));

            Assert.StartsWith("El archivo no parece una liquidación de Getnet.", error.Message);
        }
    }
}
