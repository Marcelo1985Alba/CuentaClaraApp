using System.Globalization;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>
    /// "Reporte de Liquidaciones" de Mercado Pago en .xlsx o .csv (formatos.md 2.2): encabezados en inglés,
    /// importes con punto decimal y una fila por movimiento.
    /// </summary>
    public class MercadoPagoPlanillaLector : LectorPlanillaBase
    {
        private const string Date = "DATE";
        private const string SourceId = "SOURCE_ID";
        private const string RecordType = "RECORD_TYPE";
        private const string Description = "DESCRIPTION";
        private const string NetCreditAmount = "NET_CREDIT_AMOUNT";
        private const string NetDebitAmount = "NET_DEBIT_AMOUNT";
        private const string GrossAmount = "GROSS_AMOUNT";
        private const string MpFeeAmount = "MP_FEE_AMOUNT";
        private const string FinancingFeeAmount = "FINANCING_FEE_AMOUNT";
        private const string ShippingFeeAmount = "SHIPPING_FEE_AMOUNT";
        private const string TaxesAmount = "TAXES_AMOUNT";
        private const string CouponAmount = "COUPON_AMOUNT";
        private const string TaxDetail = "TAX_DETAIL";
        private const string StoreId = "STORE_ID";

        /// <summary>La comisión de Mercado Pago incluye IVA: se abre en neto + IVA 21 % (Supuesto, formatos.md 2.2).</summary>
        private const decimal DivisorIva = 1.21m;

        public override Procesadora Procesadora => Procesadora.MercadoPago;

        protected override CulturaImporte Cultura => CulturaImporte.Punto;

        protected override LiquidacionLeida LeerPlanilla(Planilla planilla)
        {
            RequerirColumnas(planilla, Date, SourceId, RecordType, Description, NetCreditAmount, NetDebitAmount, GrossAmount, MpFeeAmount);

            var conceptos = new List<ConceptoLeido>();
            var fechas = new List<DateOnly>();
            string? comercio = null;
            var neto = 0m;

            foreach (var fila in planilla.Filas)
            {
                // Solo las filas "release"; las de saldo inicial, total, bloqueos, etc. se ignoran.
                if (!string.Equals(Texto(planilla, fila, RecordType), "release", StringComparison.OrdinalIgnoreCase))
                    continue;

                var descripcion = Texto(planilla, fila, Description) ?? "";
                if (descripcion.Equals("payout", StringComparison.OrdinalIgnoreCase)
                    || descripcion.StartsWith("reserve_for_", StringComparison.OrdinalIgnoreCase))
                    continue;

                var fecha = FechaMercadoPago(planilla, fila);
                fechas.Add(fecha);
                comercio ??= Texto(planilla, fila, StoreId);

                var netoFila = (Importe(planilla, fila, NetCreditAmount) ?? 0m) - (Importe(planilla, fila, NetDebitAmount) ?? 0m);
                neto += netoFila;
                var referencia = Texto(planilla, fila, SourceId);

                void Agregar(string texto, decimal importe, CategoriaConcepto? categoria)
                {
                    if (importe == 0m)
                        return;
                    conceptos.Add(new ConceptoLeido
                    {
                        Fecha = fecha,
                        ConceptoOriginal = texto,
                        Referencia = referencia,
                        Importe = importe,
                        CategoriaSugerida = categoria
                    });
                }

                if (descripcion.Equals("payment", StringComparison.OrdinalIgnoreCase))
                {
                    // Un pago se abre por columnas, en este orden y con textos fijos (columnas con significado fijo).
                    Agregar("Venta bruta", Importe(planilla, fila, GrossAmount) ?? 0m, CategoriaConcepto.VentasBrutas);

                    var comision = Importe(planilla, fila, MpFeeAmount) ?? 0m;
                    var comisionNeta = Math.Round(comision / DivisorIva, 2, MidpointRounding.AwayFromZero);
                    Agregar("Comisión de Mercado Pago", comisionNeta, CategoriaConcepto.Arancel);
                    Agregar("IVA 21% sobre comisión", comision - comisionNeta, CategoriaConcepto.IvaCreditoFiscal);

                    Agregar("Costo de cuotas sin interés", ImporteOCero(planilla, fila, FinancingFeeAmount), CategoriaConcepto.CostoFinanciero);
                    Agregar("Costo de envío", ImporteOCero(planilla, fila, ShippingFeeAmount), CategoriaConcepto.OtrosCargos);

                    var jurisdiccion = Texto(planilla, fila, TaxDetail);
                    Agregar(string.IsNullOrEmpty(jurisdiccion) ? "Retención IIBB" : "Retención IIBB " + jurisdiccion,
                        ImporteOCero(planilla, fila, TaxesAmount), CategoriaConcepto.RetencionIibb);

                    Agregar("Cupón de descuento", ImporteOCero(planilla, fila, CouponAmount), CategoriaConcepto.OtrosCargos);
                }
                else
                {
                    // Cualquier otro movimiento es un solo concepto: el código de DESCRIPTION, clasificado por reglas.
                    Agregar(descripcion.Length > 0 ? descripcion : "Movimiento sin descripción", netoFila, null);
                }
            }

            if (fechas.Count == 0)
                throw NoParece("No tiene movimientos de tipo release.");

            var fechaLiquidacion = fechas.Max();
            return new LiquidacionLeida
            {
                NumeroLiquidacion = NumeroPorFecha(fechaLiquidacion, comercio),
                FechaLiquidacion = fechaLiquidacion,
                PeriodoDesde = fechas.Min(),
                PeriodoHasta = fechaLiquidacion,
                NumeroComercio = comercio?.ToUpperInvariant(),
                ImporteBruto = null, // el reporte no lo informa: es la suma de VentasBrutas
                ImporteNeto = neto,
                Conceptos = conceptos
            };
        }

        /// <summary>DATE en ISO 8601 con hora y zona: se toman los primeros 10 caracteres, sin convertir la zona.</summary>
        private DateOnly FechaMercadoPago(Planilla planilla, FilaPlanilla fila)
        {
            var celda = fila[planilla.Columna(Date)];
            if (celda.Fecha is { } fecha)
                return DateOnly.FromDateTime(fecha);

            var texto = celda.Texto?.Trim();
            if (texto is { Length: >= 10 }
                && DateOnly.TryParseExact(texto[..10], "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var valor))
                return valor;

            throw NoParece($"Fecha inválida en la fila {fila.Numero}, columna \"{Date}\".");
        }
    }
}
