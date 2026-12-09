using System.Globalization;
using System.Text;
using UglyToad.PdfPig.Fonts;
using UglyToad.PdfPig.Fonts.AdobeFontMetrics;
using UglyToad.PdfPig.Fonts.Standard14Fonts;

namespace CuentaClara.Infrastructure.Liquidaciones
{
    /// <summary>
    /// PDF 1.4 de una página A4 con texto en Helvetica y Helvetica-Bold (fuentes Standard14, sin incrustar) codificado con
    /// /WinAnsiEncoding, como pide docs/liquidaciones/formatos.md (1.9).
    /// <para>
    /// No usa el PdfDocumentBuilder de PdfPig porque, en la versión 0.1.16, escribe las fuentes Standard14 con
    /// /StandardEncoding: rechaza "í", "ó", "°", "É" o "ü" y guarda "é" como "Ø". Los anchos de las letras salen de las
    /// métricas AFM que trae PdfPig.
    /// </para>
    /// </summary>
    public sealed class PdfTextoSimple
    {
        public const double AnchoPagina = 595;
        public const double AltoPagina = 842;

        private static readonly Encoding WinAnsi;
        private static readonly AdobeFontMetrics MetricasNormal = Standard14.GetAdobeFontMetrics(Standard14Font.Helvetica);
        private static readonly AdobeFontMetrics MetricasNegrita = Standard14.GetAdobeFontMetrics(Standard14Font.HelveticaBold);

        private readonly List<(bool Negrita, double Tamano, double X, double Y, string Texto)> _textos = new();

        static PdfTextoSimple()
        {
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
            WinAnsi = Encoding.GetEncoding(1252, EncoderFallback.ExceptionFallback, DecoderFallback.ExceptionFallback);
        }

        /// <summary>Agrega un texto con su línea base en (x, y). Lanza si tiene caracteres fuera de WinAnsiEncoding.</summary>
        public void Agregar(bool negrita, double tamano, double x, double y, string texto)
        {
            WinAnsi.GetBytes(texto); // valida que se pueda codificar
            _textos.Add((negrita, tamano, x, y, texto));
        }

        /// <summary>Ancho del texto en puntos, según las métricas AFM de la fuente.</summary>
        public static double Ancho(string texto, bool negrita, double tamano)
        {
            var metricas = negrita ? MetricasNegrita : MetricasNormal;
            var ancho = 0.0;
            foreach (var caracter in texto)
            {
                var nombre = GlyphList.AdobeGlyphList.UnicodeCodePointToName(caracter);
                if (nombre != null && metricas.CharacterMetrics.TryGetValue(nombre, out var metrica))
                    ancho += metrica.Width.X;
            }
            return ancho * tamano / 1000.0;
        }

        public byte[] Generar()
        {
            var contenido = new StringBuilder();
            foreach (var (negrita, tamano, x, y, texto) in _textos)
            {
                contenido.Append("BT /").Append(negrita ? "F2" : "F1").Append(' ').Append(Numero(tamano)).Append(" Tf ")
                    .Append("1 0 0 1 ").Append(Numero(x)).Append(' ').Append(Numero(y)).Append(" Tm (")
                    .Append(Escapar(texto)).Append(") Tj ET\n");
            }
            var bytesContenido = WinAnsi.GetBytes(contenido.ToString());

            using var salida = new MemoryStream();
            var desplazamientos = new List<long>();

            void Escribir(string texto) => salida.Write(WinAnsi.GetBytes(texto));

            void Objeto(string cuerpo)
            {
                desplazamientos.Add(salida.Position);
                Escribir($"{desplazamientos.Count} 0 obj\n{cuerpo}\nendobj\n");
            }

            Escribir("%PDF-1.4\n%âãÏÓ\n");
            Objeto("<< /Type /Catalog /Pages 2 0 R >>");
            Objeto("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
            Objeto($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {Numero(AnchoPagina)} {Numero(AltoPagina)}] " +
                   "/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>");
            Objeto("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
            Objeto("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

            desplazamientos.Add(salida.Position);
            Escribir($"{desplazamientos.Count} 0 obj\n<< /Length {bytesContenido.Length} >>\nstream\n");
            salida.Write(bytesContenido);
            Escribir("\nendstream\nendobj\n");

            var inicioXref = salida.Position;
            var xref = new StringBuilder();
            xref.Append("xref\n0 ").Append(desplazamientos.Count + 1).Append('\n');
            xref.Append("0000000000 65535 f\r\n");
            foreach (var desplazamiento in desplazamientos)
                xref.Append(desplazamiento.ToString("D10", CultureInfo.InvariantCulture)).Append(" 00000 n\r\n");
            xref.Append("trailer\n<< /Size ").Append(desplazamientos.Count + 1).Append(" /Root 1 0 R >>\n");
            xref.Append("startxref\n").Append(inicioXref.ToString(CultureInfo.InvariantCulture)).Append("\n%%EOF\n");
            Escribir(xref.ToString());

            return salida.ToArray();
        }

        private static string Numero(double valor) => valor.ToString("0.###", CultureInfo.InvariantCulture);

        /// <summary>Escapa los caracteres especiales de un string literal de PDF.</summary>
        private static string Escapar(string texto) =>
            texto.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)");
    }
}
