using System.Text.RegularExpressions;
using UglyToad.PdfPig;
using UglyToad.PdfPig.Content;

namespace CuentaClara.Infrastructure.Liquidaciones
{
    /// <summary>
    /// Arma las líneas de texto de un PDF (formatos.md 1.9): agrupa las palabras de cada página por la coordenada Y
    /// de su línea base (tolerancia ±2 pt), las ordena por X y las une con un espacio. Las páginas van en orden.
    /// </summary>
    public static class PdfLineas
    {
        private const double ToleranciaY = 2.0;

        private static readonly Regex Espacios = new(@"\s+", RegexOptions.Compiled | RegexOptions.CultureInvariant);

        /// <summary>Resultado de la extracción: las líneas y si el documento tiene alguna letra extraíble.</summary>
        public sealed record Resultado(IReadOnlyList<string> Lineas, bool TieneTexto);

        /// <summary>Lanza la excepción de PdfPig si los bytes no son un PDF válido.</summary>
        public static Resultado Extraer(byte[] contenido)
        {
            using var documento = PdfDocument.Open(contenido);

            var lineas = new List<string>();
            var tieneTexto = false;
            foreach (var pagina in documento.GetPages())
            {
                var palabras = pagina.GetWords()
                    .Where(p => !string.IsNullOrWhiteSpace(p.Text))
                    .Select(p => (Palabra: p, Y: LineaBase(p)))
                    .OrderByDescending(p => p.Y)
                    .ToList();

                if (palabras.Any(p => p.Palabra.Text.Any(char.IsLetter)))
                    tieneTexto = true;

                // Las palabras van de arriba hacia abajo; una palabra sigue en la línea si su Y está a ±2 pt
                // de la palabra anterior (así un leve desnivel entre columnas no parte la línea).
                var grupo = new List<Word>();
                double? yAnterior = null;
                foreach (var (palabra, y) in palabras)
                {
                    if (yAnterior != null && Math.Abs(y - yAnterior.Value) > ToleranciaY)
                    {
                        lineas.Add(Unir(grupo));
                        grupo.Clear();
                    }

                    yAnterior = y;
                    grupo.Add(palabra);
                }

                if (grupo.Count > 0)
                    lineas.Add(Unir(grupo));
            }

            return new Resultado(lineas, tieneTexto);
        }

        /// <summary>Y de la línea base de la palabra (no depende de los descendentes de letras como "g" o "p").</summary>
        private static double LineaBase(Word palabra) =>
            palabra.Letters.Count > 0 ? palabra.Letters[0].StartBaseLine.Y : palabra.BoundingBox.Bottom;

        private static string Unir(IEnumerable<Word> palabras) =>
            Espacios.Replace(string.Join(" ", palabras.OrderBy(p => p.BoundingBox.Left).Select(p => p.Text)), " ").Trim();
    }
}
