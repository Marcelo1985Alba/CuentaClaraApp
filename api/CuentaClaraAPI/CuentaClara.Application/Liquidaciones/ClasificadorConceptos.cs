using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Clasifica los conceptos de una liquidación con las reglas de <see cref="ReglasClasificacion"/>.</summary>
    public static class ClasificadorConceptos
    {
        private static readonly Regex Espacios = new(@"\s+", RegexOptions.Compiled | RegexOptions.CultureInvariant);

        /// <summary>
        /// Normalización de docs/liquidaciones/formatos.md (1.2): º pasa a °, sin tildes ni diéresis (Ñ pasa a N),
        /// mayúsculas y espacios simples (espacio duro, tabuladores y saltos de línea incluidos), sin espacios en los extremos.
        /// No quita °, %, :, ., ,, /, -, _, ( ni ).
        /// </summary>
        public static string Normalizar(string? texto)
        {
            if (string.IsNullOrWhiteSpace(texto))
                return string.Empty;

            var descompuesto = texto.Replace('º', '°').Normalize(NormalizationForm.FormD);
            var sinMarcas = new StringBuilder(descompuesto.Length);
            foreach (var c in descompuesto)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                    sinMarcas.Append(c);
            }

            var mayusculas = sinMarcas.ToString().Normalize(NormalizationForm.FormC).ToUpperInvariant();
            return Espacios.Replace(mayusculas, " ").Trim();
        }

        /// <summary>Categoría del concepto según las reglas de la procesadora y las comunes. Sin coincidencia: SinClasificar.</summary>
        public static CategoriaConcepto Clasificar(Procesadora procesadora, string conceptoOriginal)
        {
            var texto = Normalizar(conceptoOriginal);
            if (texto.Length == 0)
                return CategoriaConcepto.SinClasificar;

            foreach (var regla in ReglasClasificacion.Para(procesadora))
            {
                if (regla.Coincide(texto))
                    return regla.Categoria;
            }

            return CategoriaConcepto.SinClasificar;
        }

        /// <summary>
        /// Categoría de un concepto leído: la sugerida por la columna de la planilla si la hay
        /// (y no es SinClasificar); si no, la de las reglas sobre el texto.
        /// </summary>
        public static CategoriaConcepto Clasificar(Procesadora procesadora, ConceptoLeido concepto)
        {
            if (concepto.CategoriaSugerida is { } sugerida && sugerida != CategoriaConcepto.SinClasificar)
                return sugerida;

            return Clasificar(procesadora, concepto.ConceptoOriginal);
        }
    }
}
