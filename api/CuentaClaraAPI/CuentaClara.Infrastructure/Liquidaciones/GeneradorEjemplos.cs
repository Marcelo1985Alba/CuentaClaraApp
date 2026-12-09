using System.Globalization;
using System.Text;
using ClosedXML.Excel;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones
{
    /// <summary>
    /// Liquidaciones de ejemplo sintéticas (X4), con exactamente los textos, columnas e importes de
    /// docs/liquidaciones/formatos.md (2.5, 3.5 y 4.5). El PDF, el .xlsx y el .csv de una procesadora son la misma liquidación.
    /// </summary>
    public class GeneradorEjemplos : IGeneradorEjemplos
    {
        // ---------- Diseño del PDF (formatos.md 1.9) ----------
        private const double MargenIzquierdo = 50;
        private const double XConcepto = 120;
        private const double XFinImporte = 545;
        private const double YInicial = 792;
        private const double Interlineado = 14;
        private const double TamanoTitulo = 14;
        private const double TamanoTexto = 10;

        public ArchivoDescarga Generar(Procesadora procesadora, FormatoArchivo formato)
        {
            var ejemplo = Ejemplo(procesadora);
            var nombreBase = "Ejemplo_" + procesadora;

            return formato switch
            {
                FormatoArchivo.Pdf => new ArchivoDescarga(GenerarPdf(ejemplo), FormatosLiquidacion.ContentTypePdf, nombreBase + ".pdf"),
                FormatoArchivo.Xlsx => new ArchivoDescarga(GenerarXlsx(ejemplo), FormatosLiquidacion.ContentTypeXlsx, nombreBase + ".xlsx"),
                FormatoArchivo.Csv => new ArchivoDescarga(GenerarCsv(ejemplo), FormatosLiquidacion.ContentTypeCsv, nombreBase + ".csv"),
                _ => throw new ArgumentOutOfRangeException(nameof(formato), formato, "Formato de ejemplo no admitido.")
            };
        }

        // ---------- CSV ----------

        /// <summary>UTF-8 con BOM, líneas CRLF, separador de la procesadora (formatos.md 1.8).</summary>
        private static byte[] GenerarCsv(EjemploLiquidacion ejemplo)
        {
            var texto = string.Join("\r\n", ejemplo.FilasCsv) + "\r\n";
            return new UTF8Encoding(encoderShouldEmitUTF8Identifier: true).GetPreamble()
                .Concat(Encoding.UTF8.GetBytes(texto))
                .ToArray();
        }

        // ---------- XLSX ----------

        /// <summary>Hoja única con las mismas columnas y filas que el .csv, con los tipos de celda de cada formato.</summary>
        private static byte[] GenerarXlsx(EjemploLiquidacion ejemplo)
        {
            using var libro = new XLWorkbook();
            var hoja = libro.Worksheets.Add(ejemplo.NombreHoja);

            for (var f = 0; f < ejemplo.FilasCsv.Length; f++)
            {
                var valores = ejemplo.FilasCsv[f].Split(ejemplo.Separador);
                for (var c = 0; c < valores.Length; c++)
                {
                    var celda = hoja.Cell(f + 1, c + 1);
                    var valor = valores[c];
                    if (f == 0)
                    {
                        celda.Value = valor;
                        celda.Style.Font.Bold = true;
                        continue;
                    }

                    EscribirCelda(celda, valor, ejemplo.TiposColumna[c], ejemplo);
                }
            }

            hoja.Columns().AdjustToContents();

            using var stream = new MemoryStream();
            libro.SaveAs(stream);
            return stream.ToArray();
        }

        private static void EscribirCelda(IXLCell celda, string valor, TipoColumna tipo, EjemploLiquidacion ejemplo)
        {
            if (valor.Length == 0)
                return;

            switch (tipo)
            {
                case TipoColumna.Importe:
                    if (!ImporteParser.TryParse(valor, ejemplo.CulturaCsv, out var importe))
                        throw new InvalidOperationException($"Importe inválido en el ejemplo: {valor}");
                    celda.Value = importe;
                    celda.Style.NumberFormat.Format = ejemplo.FormatoImporteXlsx;
                    break;

                case TipoColumna.Fecha:
                    celda.Value = DateTime.ParseExact(valor, "dd/MM/yyyy", CultureInfo.InvariantCulture);
                    celda.Style.NumberFormat.Format = "dd/mm/yyyy";
                    break;

                case TipoColumna.Entero:
                    celda.Value = int.Parse(valor, CultureInfo.InvariantCulture);
                    break;

                default:
                    celda.Value = valor;
                    celda.Style.NumberFormat.Format = "@";
                    break;
            }
        }

        // ---------- PDF ----------

        /// <summary>
        /// A4, margen izquierdo 50, título en Helvetica-Bold 14 y el resto en Helvetica 10 con 14 pt entre líneas.
        /// En los conceptos: fecha en x = 50, concepto en x = 120 e importe alineado a la derecha hasta x = 545.
        /// </summary>
        private static byte[] GenerarPdf(EjemploLiquidacion ejemplo)
        {
            var pdf = new PdfTextoSimple();

            var y = YInicial;
            foreach (var linea in ejemplo.LineasPdf)
            {
                switch (linea.Tipo)
                {
                    case TipoLineaPdf.Titulo:
                        pdf.Agregar(negrita: true, TamanoTitulo, MargenIzquierdo, y, linea.Texto);
                        y -= Interlineado; // espacio extra debajo del título
                        break;

                    case TipoLineaPdf.Texto:
                        pdf.Agregar(negrita: false, TamanoTexto, MargenIzquierdo, y, linea.Texto);
                        break;

                    case TipoLineaPdf.Columnas:
                    case TipoLineaPdf.Concepto:
                        if (linea.Fecha != null)
                            pdf.Agregar(negrita: false, TamanoTexto, MargenIzquierdo, y, linea.Fecha);
                        var xConcepto = ejemplo.ConceptosConFecha ? XConcepto : MargenIzquierdo;
                        pdf.Agregar(negrita: false, TamanoTexto, xConcepto, y, linea.Texto);
                        if (linea.Importe != null)
                        {
                            var ancho = PdfTextoSimple.Ancho(linea.Importe, negrita: false, TamanoTexto);
                            pdf.Agregar(negrita: false, TamanoTexto, XFinImporte - ancho, y, linea.Importe);
                        }
                        break;
                }

                y -= Interlineado;
            }

            return pdf.Generar();
        }

        // ---------- Datos de los ejemplos ----------

        private static EjemploLiquidacion Ejemplo(Procesadora procesadora) => procesadora switch
        {
            Procesadora.MercadoPago => MercadoPago,
            Procesadora.Payway => Payway,
            Procesadora.Getnet => Getnet,
            _ => throw new ArgumentOutOfRangeException(nameof(procesadora), procesadora, "Procesadora no válida.")
        };

        /// <summary>formatos.md 2.5.</summary>
        private static readonly EjemploLiquidacion MercadoPago = new(
            NombreHoja: "Liquidaciones",
            Separador: ',',
            CulturaCsv: CulturaImporte.Punto,
            FormatoImporteXlsx: "0.00",
            ConceptosConFecha: true,
            TiposColumna: new[]
            {
                TipoColumna.Texto, TipoColumna.Texto, TipoColumna.Texto, TipoColumna.Texto, TipoColumna.Texto,
                TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe,
                TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Entero, TipoColumna.Texto,
                TipoColumna.Texto, TipoColumna.Texto
            },
            FilasCsv: new[]
            {
                "DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,MP_FEE_AMOUNT,FINANCING_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,TAXES_AMOUNT,COUPON_AMOUNT,INSTALLMENTS,PAYMENT_METHOD,TAX_DETAIL,STORE_ID",
                "2026-11-02T00:00:00.000-04:00,,,initial_available_balance,,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,",
                "2026-11-02T10:15:00.000-04:00,10000000001,venta-0001,release,payment,94160.00,0.00,100000.00,-4840.00,0.00,0.00,-1000.00,0.00,1,visa,cordoba,00000000",
                "2026-11-15T16:40:00.000-04:00,10000000002,venta-0002,release,payment,44580.00,0.00,50000.00,-2420.00,-3000.00,0.00,0.00,0.00,6,master,,00000000",
                "2026-11-30T09:00:00.000-04:00,10000000003,,release,tax_iva,0.00,180.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,00000000",
                "2026-11-30T09:00:00.000-04:00,10000000004,,release,tax_credit_debit,0.00,900.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,00000000",
                "2026-11-30T09:00:00.000-04:00,10000000005,,release,Concepto de ejemplo sin regla,0.00,250.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,00000000",
                "2026-11-30T23:59:59.000-04:00,,,total,,138740.00,1330.00,0.00,0.00,0.00,0.00,0.00,0.00,,,,"
            },
            LineasPdf: new[]
            {
                LineaPdf.Titulo("Mercado Pago - Reporte de liquidaciones"),
                LineaPdf.Simple("Titular: Comercio de ejemplo"),
                LineaPdf.Simple("Fecha de pago: 30/11/2026"),
                LineaPdf.Simple("N° de comercio: 00000000"),
                LineaPdf.Simple("Período: 02/11/2026 al 30/11/2026"),
                LineaPdf.Simple("Detalle de conceptos"),
                LineaPdf.Columnas("Fecha", "Concepto", "Importe"),
                LineaPdf.Concepto("02/11/2026", "Venta bruta", "100.000,00"),
                LineaPdf.Concepto("02/11/2026", "Comisión de Mercado Pago", "-4.000,00"),
                LineaPdf.Concepto("02/11/2026", "IVA 21% sobre comisión", "-840,00"),
                LineaPdf.Concepto("02/11/2026", "Retención IIBB cordoba", "-1.000,00"),
                LineaPdf.Concepto("15/11/2026", "Venta bruta", "50.000,00"),
                LineaPdf.Concepto("15/11/2026", "Comisión de Mercado Pago", "-2.000,00"),
                LineaPdf.Concepto("15/11/2026", "IVA 21% sobre comisión", "-420,00"),
                LineaPdf.Concepto("15/11/2026", "Costo de cuotas sin interés", "-3.000,00"),
                LineaPdf.Concepto("30/11/2026", "Percepción IVA Régimen General", "-180,00"),
                LineaPdf.Concepto("30/11/2026", "Impuesto sobre Créditos y Débitos", "-900,00"),
                LineaPdf.Concepto("30/11/2026", "Concepto de ejemplo sin regla", "-250,00"),
                LineaPdf.Simple("Total bruto: 150.000,00"),
                LineaPdf.Simple("Neto a cobrar: 137.410,00")
            });

        /// <summary>formatos.md 3.5.</summary>
        private static readonly EjemploLiquidacion Payway = new(
            NombreHoja: "Liquidación",
            Separador: ';',
            CulturaCsv: CulturaImporte.Argentina,
            FormatoImporteXlsx: "#,##0.00",
            ConceptosConFecha: true,
            TiposColumna: new[]
            {
                TipoColumna.Fecha, TipoColumna.Texto, TipoColumna.Texto, TipoColumna.Fecha, TipoColumna.Fecha,
                TipoColumna.Texto, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Fecha, TipoColumna.Texto,
                TipoColumna.Texto, TipoColumna.Importe
            },
            FilasCsv: new[]
            {
                "Fecha de pago;N° de liquidación;N° de establecimiento;Período desde;Período hasta;Marca;Total bruto;Neto a cobrar;Fecha de presentación;Cupón;Concepto;Importe",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;24/11/2026;000101;Ventas en 1 pago;200.000,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;27/11/2026;000102;Ventas en cuotas;100.000,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;28/11/2026;000087;Contracargo;-5.000,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Arancel;-5.400,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;IVA 21% sobre arancel;-1.134,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Costo financiero;-8.000,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;IVA 10,5% sobre costo financiero;-840,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Percepción IVA RG 2408;-402,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Retención IIBB SIRTAC;-6.000,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Impuesto Ley 25.413;-1.800,00",
                "03/12/2026;4521007;00000000;24/11/2026;30/11/2026;VISA;300.000,00;271.274,00;;;Concepto de ejemplo sin regla;-150,00"
            },
            LineasPdf: new[]
            {
                LineaPdf.Titulo("Payway - Liquidación de ventas"),
                LineaPdf.Simple("Titular: Comercio de ejemplo"),
                LineaPdf.Simple("N° de liquidación: 4521007"),
                LineaPdf.Simple("Fecha de pago: 03/12/2026"),
                LineaPdf.Simple("N° de establecimiento: 00000000"),
                LineaPdf.Simple("Marca: VISA"),
                LineaPdf.Simple("Período: 24/11/2026 al 30/11/2026"),
                LineaPdf.Simple("Detalle de conceptos"),
                LineaPdf.Columnas("Fecha", "Concepto", "Importe"),
                LineaPdf.Concepto("24/11/2026", "Ventas en 1 pago", "200.000,00"),
                LineaPdf.Concepto("27/11/2026", "Ventas en cuotas", "100.000,00"),
                LineaPdf.Concepto("28/11/2026", "Contracargo", "-5.000,00"),
                LineaPdf.Concepto(null, "Arancel", "-5.400,00"),
                LineaPdf.Concepto(null, "IVA 21% sobre arancel", "-1.134,00"),
                LineaPdf.Concepto(null, "Costo financiero", "-8.000,00"),
                LineaPdf.Concepto(null, "IVA 10,5% sobre costo financiero", "-840,00"),
                LineaPdf.Concepto(null, "Percepción IVA RG 2408", "-402,00"),
                LineaPdf.Concepto(null, "Retención IIBB SIRTAC", "-6.000,00"),
                LineaPdf.Concepto(null, "Impuesto Ley 25.413", "-1.800,00"),
                LineaPdf.Concepto(null, "Concepto de ejemplo sin regla", "-150,00"),
                LineaPdf.Simple("Total bruto: 300.000,00"),
                LineaPdf.Simple("Neto a cobrar: 271.274,00")
            });

        /// <summary>formatos.md 4.5.</summary>
        private static readonly EjemploLiquidacion Getnet = new(
            NombreHoja: "Resumen de liquidaciones",
            Separador: ';',
            CulturaCsv: CulturaImporte.Argentina,
            FormatoImporteXlsx: "#,##0.00",
            ConceptosConFecha: false,
            TiposColumna: new[]
            {
                TipoColumna.Fecha, TipoColumna.Texto, TipoColumna.Texto, TipoColumna.Fecha, TipoColumna.Fecha,
                TipoColumna.Texto, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe,
                TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe,
                TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Importe, TipoColumna.Texto,
                TipoColumna.Importe, TipoColumna.Importe
            },
            FilasCsv: new[]
            {
                "Fecha de pago;N° de liquidación;Establecimiento;Período desde;Período hasta;Estado;Total bruto;Contracargos y devoluciones;Arancel;CFT;Anticipación;Pago inmediato;IVA de arancel;IVA de CFT;IVA de anticipación;IVA de pago inmediato;IIBB;Percepción IVA;Impuesto Ley 25.413;Detalle otros conceptos;Importe otros conceptos;Total neto",
                "07/12/2026;9100245;00000000;01/12/2026;04/12/2026;Liquidado;150000,00;0,00;-3000,00;-5000,00;0,00;0,00;-630,00;-525,00;0,00;0,00;-1500,00;-240,00;-900,00;Concepto de ejemplo sin regla;-100,00;138105,00"
            },
            LineasPdf: new[]
            {
                LineaPdf.Titulo("Getnet - Resumen de liquidaciones"),
                LineaPdf.Simple("Titular: Comercio de ejemplo"),
                LineaPdf.Simple("N° de liquidación: 9100245"),
                LineaPdf.Simple("Fecha de pago: 07/12/2026"),
                LineaPdf.Simple("N° de establecimiento: 00000000"),
                LineaPdf.Simple("Período: 01/12/2026 al 04/12/2026"),
                LineaPdf.Simple("Estado: Liquidado"),
                LineaPdf.Simple("Detalle de conceptos"),
                LineaPdf.Columnas(null, "Concepto", "Importe"),
                LineaPdf.Concepto(null, "Ventas brutas", "150.000,00"),
                LineaPdf.Concepto(null, "Arancel", "-3.000,00"),
                LineaPdf.Concepto(null, "CFT (costo financiero total)", "-5.000,00"),
                LineaPdf.Concepto(null, "IVA de arancel", "-630,00"),
                LineaPdf.Concepto(null, "IVA de CFT", "-525,00"),
                LineaPdf.Concepto(null, "IIBB (Ingresos Brutos)", "-1.500,00"),
                LineaPdf.Concepto(null, "Percepción IVA", "-240,00"),
                LineaPdf.Concepto(null, "Impuesto Ley 25.413", "-900,00"),
                LineaPdf.Concepto(null, "Concepto de ejemplo sin regla", "-100,00"),
                LineaPdf.Simple("Total bruto: 150.000,00"),
                LineaPdf.Simple("Total neto: 138.105,00")
            });

        private enum TipoColumna
        {
            Texto,
            Importe,
            Fecha,
            Entero
        }

        private enum TipoLineaPdf
        {
            Titulo,
            Texto,
            Columnas,
            Concepto
        }

        private sealed record LineaPdf(TipoLineaPdf Tipo, string? Fecha, string Texto, string? Importe)
        {
            public static LineaPdf Titulo(string texto) => new(TipoLineaPdf.Titulo, null, texto, null);
            public static LineaPdf Simple(string texto) => new(TipoLineaPdf.Texto, null, texto, null);
            public static LineaPdf Columnas(string? fecha, string concepto, string importe) => new(TipoLineaPdf.Columnas, fecha, concepto, importe);
            public static LineaPdf Concepto(string? fecha, string concepto, string importe) => new(TipoLineaPdf.Concepto, fecha, concepto, importe);
        }

        private sealed record EjemploLiquidacion(
            string NombreHoja,
            char Separador,
            CulturaImporte CulturaCsv,
            string FormatoImporteXlsx,
            bool ConceptosConFecha,
            TipoColumna[] TiposColumna,
            string[] FilasCsv,
            LineaPdf[] LineasPdf);
    }
}
