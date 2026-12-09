using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using CsvHelper;
using CsvHelper.Configuration;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones
{
    /// <summary>
    /// Una planilla .xlsx (primera hoja) o .csv convertida en filas (formatos.md 1.8). La fila 1 tiene los encabezados,
    /// que se buscan normalizados; las filas vacías se ignoran.
    /// </summary>
    public sealed class Planilla
    {
        private static readonly Regex PrefijoNumero =
            new(@"^(NRO\. |NRO |NUMERO )", RegexOptions.Compiled | RegexOptions.CultureInvariant);

        private readonly Dictionary<string, int> _columnas;

        static Planilla()
        {
            // Windows-1252 para los .csv que no son UTF-8.
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        }

        private Planilla(Dictionary<string, int> columnas, List<FilaPlanilla> filas)
        {
            _columnas = columnas;
            Filas = filas;
        }

        /// <summary>Filas de datos (sin el encabezado ni las filas vacías), en el orden del archivo.</summary>
        public IReadOnlyList<FilaPlanilla> Filas { get; }

        /// <summary>Normalización de encabezados: la de 1.2 más "NRO. ", "NRO " o "NUMERO " al principio → "N° ".</summary>
        public static string NormalizarEncabezado(string? texto) =>
            PrefijoNumero.Replace(ClasificadorConceptos.Normalizar(texto), "N° ");

        /// <summary>True si la planilla tiene la columna (el encabezado se compara normalizado).</summary>
        public bool TieneColumna(string encabezado) => _columnas.ContainsKey(NormalizarEncabezado(encabezado));

        /// <summary>Índice de la columna, o null si no está.</summary>
        public int? Columna(string encabezado) =>
            _columnas.TryGetValue(NormalizarEncabezado(encabezado), out var indice) ? indice : null;

        public static Planilla Leer(byte[] contenido, FormatoArchivo formato) => formato switch
        {
            FormatoArchivo.Xlsx => LeerXlsx(contenido),
            FormatoArchivo.Csv => LeerCsv(contenido),
            _ => throw new ArgumentOutOfRangeException(nameof(formato), formato, "La planilla tiene que ser .xlsx o .csv.")
        };

        private static Planilla LeerXlsx(byte[] contenido)
        {
            using var stream = new MemoryStream(contenido);
            using var libro = new XLWorkbook(stream);
            var hoja = libro.Worksheets.First();

            var ultimaFila = hoja.LastRowUsed()?.RowNumber() ?? 0;
            var ultimaColumna = hoja.LastColumnUsed()?.ColumnNumber() ?? 0;

            var encabezados = new List<string>();
            for (var c = 1; c <= ultimaColumna; c++)
                encabezados.Add(hoja.Cell(1, c).GetFormattedString());

            var filas = new List<FilaPlanilla>();
            for (var f = 2; f <= ultimaFila; f++)
            {
                var celdas = new List<CeldaPlanilla>(ultimaColumna);
                for (var c = 1; c <= ultimaColumna; c++)
                    celdas.Add(CeldaXlsx(hoja.Cell(f, c)));

                if (celdas.All(celda => celda.Vacia))
                    continue;
                filas.Add(new FilaPlanilla(f, celdas));
            }

            return new Planilla(IndiceDeColumnas(encabezados), filas);
        }

        private static CeldaPlanilla CeldaXlsx(IXLCell celda)
        {
            var valor = celda.Value;
            if (valor.IsBlank)
                return CeldaPlanilla.SinValor;
            if (valor.IsNumber)
                return new CeldaPlanilla(null, valor.GetNumber(), null);
            if (valor.IsDateTime)
                return new CeldaPlanilla(null, null, valor.GetDateTime());
            if (valor.IsText)
                return new CeldaPlanilla(valor.GetText(), null, null);

            return new CeldaPlanilla(celda.GetFormattedString(), null, null);
        }

        private static Planilla LeerCsv(byte[] contenido)
        {
            var texto = DecodificarCsv(contenido);
            var primeraLinea = texto.Split('\n', 2)[0];
            var separador = primeraLinea.Contains(';') ? ";" : ",";

            var configuracion = new CsvConfiguration(CultureInfo.InvariantCulture)
            {
                Delimiter = separador,
                HasHeaderRecord = false,
                BadDataFound = null,
                MissingFieldFound = null,
                DetectColumnCountChanges = false
            };

            using var lector = new StringReader(texto);
            using var parser = new CsvParser(lector, configuracion);

            List<string>? encabezados = null;
            var filas = new List<FilaPlanilla>();
            var numeroRegistro = 0;
            while (parser.Read())
            {
                numeroRegistro++;
                var registro = parser.Record ?? Array.Empty<string>();
                if (encabezados == null)
                {
                    encabezados = registro.ToList();
                    continue;
                }

                var celdas = registro
                    .Select(valor => string.IsNullOrWhiteSpace(valor) ? CeldaPlanilla.SinValor : new CeldaPlanilla(valor, null, null))
                    .ToList();
                if (celdas.All(celda => celda.Vacia))
                    continue;
                filas.Add(new FilaPlanilla(numeroRegistro, celdas));
            }

            return new Planilla(IndiceDeColumnas(encabezados ?? new List<string>()), filas);
        }

        /// <summary>UTF-8 (con o sin BOM); si los bytes no son UTF-8 válido, Windows-1252.</summary>
        private static string DecodificarCsv(byte[] contenido)
        {
            var inicio = contenido.Length >= 3 && contenido[0] == 0xEF && contenido[1] == 0xBB && contenido[2] == 0xBF ? 3 : 0;
            try
            {
                return new UTF8Encoding(false, throwOnInvalidBytes: true).GetString(contenido, inicio, contenido.Length - inicio);
            }
            catch (DecoderFallbackException)
            {
                return Encoding.GetEncoding(1252).GetString(contenido, inicio, contenido.Length - inicio);
            }
        }

        private static Dictionary<string, int> IndiceDeColumnas(List<string> encabezados)
        {
            var columnas = new Dictionary<string, int>(StringComparer.Ordinal);
            for (var i = 0; i < encabezados.Count; i++)
            {
                var normalizado = NormalizarEncabezado(encabezados[i]);
                if (normalizado.Length > 0)
                    columnas.TryAdd(normalizado, i);
            }
            return columnas;
        }
    }

    /// <summary>Una fila de datos de la planilla.</summary>
    public sealed class FilaPlanilla
    {
        private readonly IReadOnlyList<CeldaPlanilla> _celdas;

        public FilaPlanilla(int numero, IReadOnlyList<CeldaPlanilla> celdas)
        {
            Numero = numero;
            _celdas = celdas;
        }

        /// <summary>Número de fila en el archivo (el encabezado es la fila 1).</summary>
        public int Numero { get; }

        /// <summary>La celda de esa columna, o una vacía si la fila es más corta.</summary>
        public CeldaPlanilla this[int? columna] =>
            columna is { } c && c >= 0 && c < _celdas.Count ? _celdas[c] : CeldaPlanilla.SinValor;
    }

    /// <summary>Una celda: texto (CSV o celda de texto), número o fecha nativa (.xlsx).</summary>
    public readonly record struct CeldaPlanilla(string? Texto, double? Numero, DateTime? Fecha)
    {
        public static readonly CeldaPlanilla SinValor = new(null, null, null);

        public bool Vacia => string.IsNullOrWhiteSpace(Texto) && Numero == null && Fecha == null;

        /// <summary>
        /// Valor como texto con Trim(). Un número se convierte sin decimales (para números de liquidación, comercio o cupón)
        /// y una fecha como dd/MM/yyyy. Null si la celda está vacía.
        /// </summary>
        public string? ComoTexto()
        {
            if (Numero is { } numero)
                return ((decimal)numero).ToString("0", CultureInfo.InvariantCulture);
            if (Fecha is { } fecha)
                return fecha.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
            return string.IsNullOrWhiteSpace(Texto) ? null : Texto.Trim();
        }
    }
}
