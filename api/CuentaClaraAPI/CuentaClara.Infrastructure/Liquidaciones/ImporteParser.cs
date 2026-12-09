using System.Globalization;
using System.Text.RegularExpressions;

namespace CuentaClara.Infrastructure.Liquidaciones
{
    /// <summary>Cultura de los importes de un formato (docs/liquidaciones/formatos.md 1.4).</summary>
    public enum CulturaImporte
    {
        /// <summary>Argentina: <c>-1.234,56</c>, <c>1234,56</c>, <c>$ 1.234,56</c>, <c>1.234</c>.</summary>
        Argentina,

        /// <summary>Punto decimal sin separador de miles: <c>-43.04</c>, <c>225.96</c>, <c>1000</c>.</summary>
        Punto
    }

    /// <summary>Lee importes con signo "-" adelante. Más de 2 decimales se redondean con AwayFromZero.</summary>
    public static class ImporteParser
    {
        private static readonly Regex FormatoArgentino =
            new(@"^-?(\$\s*)?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$", RegexOptions.Compiled | RegexOptions.CultureInvariant);

        private static readonly Regex FormatoPunto =
            new(@"^-?\d+(\.\d+)?$", RegexOptions.Compiled | RegexOptions.CultureInvariant);

        public static bool TryParse(string? texto, CulturaImporte cultura, out decimal importe)
        {
            importe = 0m;
            if (string.IsNullOrWhiteSpace(texto))
                return false;

            var limpio = texto.Trim();
            string invariante;
            if (cultura == CulturaImporte.Argentina)
            {
                if (!FormatoArgentino.IsMatch(limpio))
                    return false;

                var negativo = limpio.StartsWith('-');
                var sinSigno = limpio.TrimStart('-').Replace("$", "").Trim();
                invariante = (negativo ? "-" : "") + sinSigno.Replace(".", "").Replace(',', '.');
            }
            else
            {
                if (!FormatoPunto.IsMatch(limpio))
                    return false;
                invariante = limpio;
            }

            if (!decimal.TryParse(invariante, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint,
                    CultureInfo.InvariantCulture, out var valor))
                return false;

            importe = Redondear(valor);
            return true;
        }

        /// <summary>Redondeo a 2 decimales con MidpointRounding.AwayFromZero.</summary>
        public static decimal Redondear(decimal valor) => Math.Round(valor, 2, MidpointRounding.AwayFromZero);

        /// <summary>Importe en formato argentino con miles, por ejemplo -1.234,56 (para el PDF de los ejemplos).</summary>
        public static string FormatearArgentino(decimal importe) =>
            importe.ToString("#,##0.00", ArgentinaFormato);

        private static readonly NumberFormatInfo ArgentinaFormato = new()
        {
            NumberDecimalSeparator = ",",
            NumberGroupSeparator = ".",
            NegativeSign = "-"
        };
    }
}
