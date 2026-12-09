using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Normalización y reglas de clasificación de docs/liquidaciones/formatos.md (1.2 y 1.10, 2.4, 3.4, 4.4).</summary>
    public class ClasificadorConceptosTests
    {
        public static IEnumerable<object[]> Procesadoras() =>
            Enum.GetValues<Procesadora>().Select(p => new object[] { p });

        // ---------- Normalización (1.2) ----------

        [Theory]
        [InlineData("Comisión", "COMISION")]
        [InlineData("  Percepción   IVA\tRG 2408 ", "PERCEPCION IVA RG 2408")]
        [InlineData("Impuesto a los débitos y créditos", "IMPUESTO A LOS DEBITOS Y CREDITOS")]
        [InlineData("Retención IIBB\r\nCórdoba", "RETENCION IIBB CORDOBA")]
        [InlineData("Compañía pingüino", "COMPANIA PINGUINO")]
        [InlineData("IVA S/ARANCEL 21%", "IVA S/ARANCEL 21%")]
        [InlineData("Nº de liquidación", "N° DE LIQUIDACION")]
        [InlineData("tax_credit_debit", "TAX_CREDIT_DEBIT")]
        public void Normalizar_PasaAMayusculasSinTildesYConEspaciosSimples(string texto, string esperado)
        {
            Assert.Equal(esperado, ClasificadorConceptos.Normalizar(texto));
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   \t ")]
        public void Normalizar_TextoVacioDevuelveCadenaVacia(string? texto)
        {
            Assert.Equal(string.Empty, ClasificadorConceptos.Normalizar(texto));
        }

        // ---------- Reglas comunes (C1–C13) con textos de las tablas de formatos.md ----------

        [Theory]
        // C1
        [InlineData("Impuesto Ley 25.413", CategoriaConcepto.ImpuestoDebitosCreditos)]
        [InlineData("Ley 25413", CategoriaConcepto.ImpuestoDebitosCreditos)]
        [InlineData("Impuesto sobre Créditos y Débitos", CategoriaConcepto.ImpuestoDebitosCreditos)]
        [InlineData("Impuesto a los débitos y créditos", CategoriaConcepto.ImpuestoDebitosCreditos)]
        [InlineData("Créditos y Débitos en cobros", CategoriaConcepto.ImpuestoDebitosCreditos)]
        // C2
        [InlineData("Percepción IVA RG 2408", CategoriaConcepto.PercepcionIva)]
        [InlineData("Percepción IVA Régimen General", CategoriaConcepto.PercepcionIva)]
        [InlineData("Perc. IVA", CategoriaConcepto.PercepcionIva)]
        [InlineData("RG 2408", CategoriaConcepto.PercepcionIva)]
        // C3
        [InlineData("Retención IVA RG 140", CategoriaConcepto.RetencionIva)]
        [InlineData("Ret. IVA", CategoriaConcepto.RetencionIva)]
        // C4
        [InlineData("Retención Ganancias RG 4622", CategoriaConcepto.RetencionGanancias)]
        // C5
        [InlineData("Percepción IIBB Buenos Aires", CategoriaConcepto.PercepcionIibb)]
        [InlineData("Percepción Ingresos Brutos", CategoriaConcepto.PercepcionIibb)]
        [InlineData("Anulación Percepción IIBB CABA", CategoriaConcepto.PercepcionIibb)]
        // C6
        [InlineData("Retención IIBB SIRTAC", CategoriaConcepto.RetencionIibb)]
        [InlineData("Retención IIBB cordoba", CategoriaConcepto.RetencionIibb)]
        [InlineData("Ret. IIBB", CategoriaConcepto.RetencionIibb)]
        [InlineData("SIRTAC", CategoriaConcepto.RetencionIibb)]
        // C7
        [InlineData("Impuesto de sellos", CategoriaConcepto.ImpuestoSellos)]
        // C8
        [InlineData("IVA 21% sobre arancel", CategoriaConcepto.IvaCreditoFiscal)]
        [InlineData("IVA 10,5% sobre costo financiero", CategoriaConcepto.IvaCreditoFiscal)]
        [InlineData("IVA de CFT", CategoriaConcepto.IvaCreditoFiscal)]
        [InlineData("IVA 21% sobre comisión", CategoriaConcepto.IvaCreditoFiscal)]
        // C9
        [InlineData("Contracargo", CategoriaConcepto.DevolucionesContracargos)]
        [InlineData("Devolución de dinero", CategoriaConcepto.DevolucionesContracargos)]
        [InlineData("Anulación", CategoriaConcepto.DevolucionesContracargos)]
        [InlineData("Rechazo", CategoriaConcepto.DevolucionesContracargos)]
        [InlineData("Ventas anuladas", CategoriaConcepto.DevolucionesContracargos)]
        [InlineData("Contracargos y devoluciones", CategoriaConcepto.DevolucionesContracargos)]
        // C10
        [InlineData("Ventas en 1 pago", CategoriaConcepto.VentasBrutas)]
        [InlineData("Ventas en cuotas", CategoriaConcepto.VentasBrutas)]
        [InlineData("Ventas con tarjeta de débito", CategoriaConcepto.VentasBrutas)]
        [InlineData("Venta bruta", CategoriaConcepto.VentasBrutas)]
        [InlineData("Ventas brutas", CategoriaConcepto.VentasBrutas)]
        // C11
        [InlineData("Costo financiero", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Cargo financiero", CategoriaConcepto.CostoFinanciero)]
        [InlineData("CFT (costo financiero total)", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Costo de cuotas sin interés", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Cargo por anticipo", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Adelanto de liquidación", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Comisión por adelanto", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Anticipación", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Cobro anticipado", CategoriaConcepto.CostoFinanciero)]
        [InlineData("Pago inmediato", CategoriaConcepto.CostoFinanciero)]
        // C12
        [InlineData("Arancel", CategoriaConcepto.Arancel)]
        [InlineData("Comisión de Mercado Pago", CategoriaConcepto.Arancel)]
        // C13
        [InlineData("Costo de envío", CategoriaConcepto.OtrosCargos)]
        [InlineData("Tarifa de envío", CategoriaConcepto.OtrosCargos)]
        [InlineData("Cupón de descuento", CategoriaConcepto.OtrosCargos)]
        [InlineData("Mantenimiento de cuenta", CategoriaConcepto.OtrosCargos)]
        [InlineData("Alquiler de terminal", CategoriaConcepto.OtrosCargos)]
        [InlineData("Cargo por servicio", CategoriaConcepto.OtrosCargos)]
        public void Clasificar_ReglasComunes(string texto, CategoriaConcepto esperada)
        {
            // Payway no tiene reglas propias: solo aplica las comunes.
            Assert.Equal(esperada, ClasificadorConceptos.Clasificar(Procesadora.Payway, texto));
        }

        [Theory]
        [InlineData("tax_credit_debit", CategoriaConcepto.ImpuestoDebitosCreditos)]           // M1
        [InlineData("tax_withholding_collector", CategoriaConcepto.ImpuestoDebitosCreditos)]  // M1 antes que M4
        [InlineData("tax_withholding_payer", CategoriaConcepto.ImpuestoDebitosCreditos)]
        [InlineData("tax_withholding_payout", CategoriaConcepto.ImpuestoDebitosCreditos)]
        [InlineData("tax_withholding_shipping", CategoriaConcepto.ImpuestoDebitosCreditos)]
        [InlineData("tax_iva", CategoriaConcepto.PercepcionIva)]                              // M2
        [InlineData("tax_iva_cre", CategoriaConcepto.PercepcionIva)]
        [InlineData("tax_payment_ibcf", CategoriaConcepto.PercepcionIibb)]                    // M3
        [InlineData("tax_payment_ibcf_cancel", CategoriaConcepto.PercepcionIibb)]
        [InlineData("tax_payment_iibb", CategoriaConcepto.PercepcionIibb)]
        [InlineData("tax_payment_ibex", CategoriaConcepto.PercepcionIibb)]
        [InlineData("tax_iibb_cordoba", CategoriaConcepto.PercepcionIibb)]
        [InlineData("tax_withholding", CategoriaConcepto.RetencionIibb)]                      // M4
        [InlineData("tax_withdholding_cancel", CategoriaConcepto.RetencionIibb)]
        [InlineData("Retención de impuesto cancelada", CategoriaConcepto.RetencionIibb)]
        [InlineData("shipping", CategoriaConcepto.OtrosCargos)]                               // M5
        [InlineData("shipping_refund", CategoriaConcepto.OtrosCargos)]
        [InlineData("refund", CategoriaConcepto.DevolucionesContracargos)]                    // M6
        [InlineData("chargeback", CategoriaConcepto.DevolucionesContracargos)]
        [InlineData("dispute", CategoriaConcepto.DevolucionesContracargos)]
        [InlineData("fee-release_in_advance", CategoriaConcepto.CostoFinanciero)]             // M7
        public void Clasificar_ReglasDeMercadoPago(string texto, CategoriaConcepto esperada)
        {
            Assert.Equal(esperada, ClasificadorConceptos.Clasificar(Procesadora.MercadoPago, texto));
        }

        [Theory]
        [InlineData("IIBB (Ingresos Brutos)", CategoriaConcepto.RetencionIibb)]   // G1
        [InlineData("IIBB", CategoriaConcepto.RetencionIibb)]
        [InlineData("Percepción IVA", CategoriaConcepto.PercepcionIva)]
        public void Clasificar_ReglasDeGetnet(string texto, CategoriaConcepto esperada)
        {
            Assert.Equal(esperada, ClasificadorConceptos.Clasificar(Procesadora.Getnet, texto));
        }

        [Fact]
        public void Clasificar_LasReglasDeUnaProcesadoraNoSeAplicanALasOtras()
        {
            // G1 es solo de Getnet; M2 es solo de Mercado Pago.
            Assert.Equal(CategoriaConcepto.SinClasificar, ClasificadorConceptos.Clasificar(Procesadora.Payway, "IIBB (Ingresos Brutos)"));
            Assert.Equal(CategoriaConcepto.SinClasificar, ClasificadorConceptos.Clasificar(Procesadora.Getnet, "tax_iva"));
        }

        /// <summary>Control obligatorio de formatos.md 1.10.</summary>
        [Theory]
        [MemberData(nameof(Procesadoras))]
        public void ConceptoDeEjemploSinRegla_NoCoincideConNingunaRegla(Procesadora procesadora)
        {
            var normalizado = ClasificadorConceptos.Normalizar("Concepto de ejemplo sin regla");

            Assert.Equal("CONCEPTO DE EJEMPLO SIN REGLA", normalizado);
            Assert.DoesNotContain(ReglasClasificacion.Para(procesadora), r => r.Coincide(normalizado));
            Assert.Equal(CategoriaConcepto.SinClasificar, ClasificadorConceptos.Clasificar(procesadora, "Concepto de ejemplo sin regla"));
        }

        [Theory]
        [InlineData("")]
        [InlineData("Reclamo")]
        [InlineData("asset_management_gain")]
        [InlineData("tip")]
        public void Clasificar_SinReglaQuedaSinClasificar(string texto)
        {
            Assert.Equal(CategoriaConcepto.SinClasificar, ClasificadorConceptos.Clasificar(Procesadora.MercadoPago, texto));
        }

        [Fact]
        public void Clasificar_LaCategoriaSugeridaPorUnaColumnaFijaGanaALasReglas()
        {
            var concepto = new ConceptoLeido
            {
                ConceptoOriginal = "Total bruto",
                Importe = 100m,
                CategoriaSugerida = CategoriaConcepto.VentasBrutas
            };

            Assert.Equal(CategoriaConcepto.VentasBrutas, ClasificadorConceptos.Clasificar(Procesadora.Getnet, concepto));
        }

        [Fact]
        public void Clasificar_SinCategoriaSugeridaUsaLasReglas()
        {
            var concepto = new ConceptoLeido { ConceptoOriginal = "Arancel", Importe = -1m };

            Assert.Equal(CategoriaConcepto.Arancel, ClasificadorConceptos.Clasificar(Procesadora.Payway, concepto));
        }

        // ---------- Estructura de las reglas ----------

        [Fact]
        public void ReglasComunes_SonC1aC13EnOrden()
        {
            Assert.Equal(
                Enumerable.Range(1, 13).Select(i => "C" + i),
                ReglasClasificacion.Comunes.Select(r => r.Codigo));
        }

        [Fact]
        public void ReglasDeProcesadora_SonLasDeFormatos()
        {
            Assert.Equal(new[] { "M1", "M2", "M3", "M4", "M5", "M6", "M7" },
                ReglasClasificacion.DeProcesadora(Procesadora.MercadoPago).Select(r => r.Codigo));
            Assert.Empty(ReglasClasificacion.DeProcesadora(Procesadora.Payway));
            Assert.Equal(new[] { "G1" }, ReglasClasificacion.DeProcesadora(Procesadora.Getnet).Select(r => r.Codigo));
        }

        [Fact]
        public void ReglasComunes_CubrenTodasLasCategoriasConCuenta()
        {
            var cubiertas = ReglasClasificacion.Comunes.Select(r => r.Categoria).ToHashSet();

            Assert.DoesNotContain(CategoriaConcepto.SinClasificar, cubiertas);
            foreach (var info in Categorias.ConCuenta)
                Assert.Contains(info.Categoria, cubiertas);
        }

        [Theory]
        [MemberData(nameof(Procesadoras))]
        public void ReglasPara_EvaluaPrimeroLasDeLaProcesadoraYDespuesLasComunes(Procesadora procesadora)
        {
            var esperadas = ReglasClasificacion.DeProcesadora(procesadora).Concat(ReglasClasificacion.Comunes).ToList();

            Assert.Equal(esperadas, ReglasClasificacion.Para(procesadora).ToList());
        }

        [Fact]
        public void ReglaContiene_NormalizaLosTextosDeLaRegla()
        {
            var regla = ReglaClasificacion.Contiene("T1", CategoriaConcepto.OtrosCargos, "cargo por envío");

            Assert.True(regla.Coincide(ClasificadorConceptos.Normalizar("Cargo por envío a domicilio")));
            Assert.False(regla.Coincide(ClasificadorConceptos.Normalizar("Cargo por venta")));
        }

        [Fact]
        public void ReglaPatron_UsaExpresionRegularSobreElTextoNormalizado()
        {
            var regla = ReglaClasificacion.Patron("T2", CategoriaConcepto.Arancel, @"^ARANCEL \d+%$");

            Assert.True(regla.Coincide(ClasificadorConceptos.Normalizar("arancel  3%")));
            Assert.False(regla.Coincide(ClasificadorConceptos.Normalizar("IVA s/ arancel 3%")));
        }
    }
}
