using System.Text.RegularExpressions;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>
    /// Una regla de clasificación: si el texto normalizado del concepto coincide, el concepto va a <see cref="Categoria"/>.
    /// Se crea con <see cref="Patron"/> (expresión regular) o con <see cref="Contiene"/> (alguno de los textos).
    /// </summary>
    public sealed class ReglaClasificacion
    {
        private static readonly TimeSpan TiempoMaximo = TimeSpan.FromMilliseconds(250);

        private readonly string[]? _textos;
        private readonly Regex? _regex;

        private ReglaClasificacion(string codigo, CategoriaConcepto categoria, string descripcion, string[]? textos, Regex? regex)
        {
            Codigo = codigo;
            Categoria = categoria;
            Descripcion = descripcion;
            _textos = textos;
            _regex = regex;
        }

        /// <summary>Identificador de la regla en docs/liquidaciones/formatos.md (C1, M2, G1...).</summary>
        public string Codigo { get; }

        public CategoriaConcepto Categoria { get; }

        /// <summary>Los textos o el patrón de la regla, para diagnóstico.</summary>
        public string Descripcion { get; }

        /// <summary>Coincide si el texto contiene alguno de los textos. Los textos se normalizan igual que el concepto.</summary>
        public static ReglaClasificacion Contiene(string codigo, CategoriaConcepto categoria, params string[] textos)
        {
            if (textos.Length == 0)
                throw new ArgumentException("La regla necesita al menos un texto.", nameof(textos));

            var normalizados = textos.Select(ClasificadorConceptos.Normalizar).ToArray();
            return new ReglaClasificacion(codigo, categoria, "contiene: " + string.Join(" | ", normalizados), normalizados, null);
        }

        /// <summary>Coincide si la expresión regular (.NET, CultureInvariant) encuentra el patrón en el texto normalizado.</summary>
        public static ReglaClasificacion Patron(string codigo, CategoriaConcepto categoria, string patron)
        {
            var regex = new Regex(patron, RegexOptions.Compiled | RegexOptions.CultureInvariant, TiempoMaximo);
            return new ReglaClasificacion(codigo, categoria, "regex: " + patron, null, regex);
        }

        /// <summary>Evalúa la regla sobre un texto ya normalizado con <see cref="ClasificadorConceptos.Normalizar"/>.</summary>
        public bool Coincide(string textoNormalizado)
        {
            if (string.IsNullOrEmpty(textoNormalizado))
                return false;

            if (_textos != null)
                return _textos.Any(t => textoNormalizado.Contains(t, StringComparison.Ordinal));

            return _regex!.IsMatch(textoNormalizado);
        }

        public override string ToString() => $"{Codigo} {Categoria} <- {Descripcion}";
    }

    /// <summary>
    /// Reglas de clasificación de docs/liquidaciones/formatos.md (1.10, 2.4 y 4.4). Se evalúan en orden y gana la
    /// primera que coincide: primero las de la procesadora y después las comunes.
    /// </summary>
    public static class ReglasClasificacion
    {
        /// <summary>Reglas comunes C1 a C13, en el orden de formatos.md 1.10.</summary>
        public static IReadOnlyList<ReglaClasificacion> Comunes { get; } = new List<ReglaClasificacion>
        {
            ReglaClasificacion.Patron("C1", CategoriaConcepto.ImpuestoDebitosCreditos,
                @"\b25\.?413\b|CREDITOS Y DEBITOS|DEBITOS Y CREDITOS"),
            ReglaClasificacion.Patron("C2", CategoriaConcepto.PercepcionIva,
                @"\bPERC(EPCION)?\b\.?.*\bIVA\b|\bR\.?G\.? ?2408\b"),
            ReglaClasificacion.Patron("C3", CategoriaConcepto.RetencionIva,
                @"\bRET(ENCION)?\b\.?.*\bIVA\b|\bR\.?G\.? ?140\b"),
            ReglaClasificacion.Patron("C4", CategoriaConcepto.RetencionGanancias,
                @"\bGANANCIAS\b|\bR\.?G\.? ?4622\b"),
            ReglaClasificacion.Patron("C5", CategoriaConcepto.PercepcionIibb,
                @"\bPERC(EPCION)?\b\.?.*\b(IIBB|INGRESOS BRUTOS|ISIB)\b"),
            ReglaClasificacion.Patron("C6", CategoriaConcepto.RetencionIibb,
                @"\bRET(ENCION)?\b\.?.*\b(IIBB|INGRESOS BRUTOS|ISIB)\b|\bSIRTAC\b"),
            ReglaClasificacion.Patron("C7", CategoriaConcepto.ImpuestoSellos,
                @"\bSELLOS\b"),
            ReglaClasificacion.Patron("C8", CategoriaConcepto.IvaCreditoFiscal,
                @"\bIVA\b"),
            ReglaClasificacion.Patron("C9", CategoriaConcepto.DevolucionesContracargos,
                @"CONTRACARGO|DEVOLUCION|ANULACION|ANULAD|RECHAZ|DESCONOCIMIENTO"),
            ReglaClasificacion.Patron("C10", CategoriaConcepto.VentasBrutas,
                @"^VENTAS?\b"),
            ReglaClasificacion.Patron("C11", CategoriaConcepto.CostoFinanciero,
                @"COSTO FINANCIERO|\bCFT\b|\bCUOTAS?\b|FINANCIACION|FINANCIAMIENTO|ANTICIPO|ANTICIPACION|ANTICIPAD[OA]|ADELANTO|PAGO INMEDIATO|CARGO FINANCIERO|\bINTERES(ES)?\b"),
            ReglaClasificacion.Patron("C12", CategoriaConcepto.Arancel,
                @"ARANCEL|COMISION"),
            ReglaClasificacion.Patron("C13", CategoriaConcepto.OtrosCargos,
                @"ENVIO|\bCARGOS?\b|CUPON|MANTENIMIENTO|ALQUILER|ABONO"),
        };

        /// <summary>Reglas propias de cada procesadora (formatos.md 2.4 y 4.4). Payway no tiene reglas propias.</summary>
        private static readonly IReadOnlyDictionary<Procesadora, IReadOnlyList<ReglaClasificacion>> PorProcesadora =
            new Dictionary<Procesadora, IReadOnlyList<ReglaClasificacion>>
            {
                [Procesadora.MercadoPago] = new List<ReglaClasificacion>
                {
                    // M1 va antes que M4 porque TAX_WITHHOLDING_COLLECTOR contiene TAX_WITHHOLDING.
                    ReglaClasificacion.Patron("M1", CategoriaConcepto.ImpuestoDebitosCreditos,
                        @"TAX_CREDIT_DEBIT|TAX_WITHHOLDING_(PAYER|COLLECTOR|PAYOUT|SHIPPING)"),
                    ReglaClasificacion.Patron("M2", CategoriaConcepto.PercepcionIva,
                        @"TAX_IVA"),
                    ReglaClasificacion.Patron("M3", CategoriaConcepto.PercepcionIibb,
                        @"TAX_PAYMENT_(IBCF|IIBB|IBEX)|TAX_IIBB"),
                    // TAX_WITHDHOLDING cubre la grafía de la documentación oficial (tax_withdholding_cancel).
                    ReglaClasificacion.Patron("M4", CategoriaConcepto.RetencionIibb,
                        @"TAX_WITHHOLDING|TAX_WITHDHOLDING|^RETENCION DE IMPUESTO\b"),
                    ReglaClasificacion.Patron("M5", CategoriaConcepto.OtrosCargos,
                        @"^SHIPPING"),
                    ReglaClasificacion.Patron("M6", CategoriaConcepto.DevolucionesContracargos,
                        @"^(REFUND|CHARGEBACK|DISPUTE)"),
                    ReglaClasificacion.Patron("M7", CategoriaConcepto.CostoFinanciero,
                        @"^FEE.RELEASE_IN_ADVANCE"),
                },
                [Procesadora.Payway] = new List<ReglaClasificacion>(),
                [Procesadora.Getnet] = new List<ReglaClasificacion>
                {
                    // "IIBB (Ingresos Brutos)" no dice retención ni percepción, así que no coincide con C5 ni con C6.
                    ReglaClasificacion.Patron("G1", CategoriaConcepto.RetencionIibb, @"^IIBB\b"),
                },
            };

        /// <summary>Reglas propias de la procesadora (sin las comunes).</summary>
        public static IReadOnlyList<ReglaClasificacion> DeProcesadora(Procesadora procesadora) =>
            PorProcesadora.TryGetValue(procesadora, out var reglas) ? reglas : Array.Empty<ReglaClasificacion>();

        /// <summary>Todas las reglas que se aplican a la procesadora, en orden de evaluación.</summary>
        public static IEnumerable<ReglaClasificacion> Para(Procesadora procesadora) =>
            DeProcesadora(procesadora).Concat(Comunes);
    }
}
