using System.Globalization;
using System.Text.RegularExpressions;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>
    /// Base de los lectores PDF (formatos.md 1.9): líneas armadas con <see cref="PdfLineas"/>, cabecera por patrones sobre
    /// las líneas normalizadas y conceptos entre "Detalle de conceptos" y la línea de total bruto o de neto.
    /// </summary>
    public abstract class LectorPdfBase : ILectorLiquidacion
    {
        private static readonly FormatoArchivo[] FormatosPdf = { FormatoArchivo.Pdf };

        protected const string PatronImporte = @"-?\d{1,3}(?:\.\d{3})*,\d{2}";
        protected const string PatronFecha = @"\d{2}/\d{2}/\d{4}";
        private const string MarcadorConceptos = "DETALLE DE CONCEPTOS";
        private const string EtiquetaTotalBruto = "TOTAL BRUTO:";

        /// <summary>Línea de concepto, sobre el texto original con los espacios colapsados.</summary>
        private static readonly Regex LineaConcepto = Crear(
            $@"^(?:(?<fecha>{PatronFecha}) )?(?<concepto>.*\S) (?<importe>{PatronImporte})$");

        protected static readonly Regex FechaDePago = Crear($@"^FECHA DE PAGO: (?<v>{PatronFecha})$");
        protected static readonly Regex Periodo = Crear($@"^PERIODO: (?<desde>{PatronFecha}) AL (?<hasta>{PatronFecha})$");
        protected static readonly Regex TotalBruto = Crear($@"^TOTAL BRUTO: (?<v>{PatronImporte})$");
        protected static readonly Regex NumeroDeLiquidacion = Crear(@"^(?:N°|NRO\.?|NUMERO) DE LIQUIDACION: (?<v>\S+)$");
        protected static readonly Regex NumeroDeEstablecimiento = Crear(@"^(?:N°|NRO\.?|NUMERO) DE ESTABLECIMIENTO: (?<v>\S+)$");
        protected static readonly Regex NumeroDeComercio = Crear(@"^(?:N°|NRO\.?|NUMERO) DE COMERCIO: (?<v>\S+)$");

        public abstract Procesadora Procesadora { get; }

        public IReadOnlyCollection<FormatoArchivo> Formatos => FormatosPdf;

        /// <summary>Texto normalizado que identifica a la procesadora: "MERCADO PAGO", "PAYWAY" o "GETNET".</summary>
        protected abstract string Identificacion { get; }

        /// <summary>Etiqueta normalizada de la línea de neto: "NETO A COBRAR:" o "TOTAL NETO:".</summary>
        protected abstract string EtiquetaNeto { get; }

        /// <summary>Patrón de la línea de neto, por ejemplo ^NETO A COBRAR: (?&lt;v&gt;importe)$.</summary>
        protected abstract Regex PatronNeto { get; }

        public LiquidacionLeida Leer(byte[] contenido, FormatoArchivo formato)
        {
            if (formato != FormatoArchivo.Pdf)
                throw NoParece();

            PdfLineas.Resultado resultado;
            try
            {
                resultado = PdfLineas.Extraer(contenido);
            }
            catch (Exception ex)
            {
                // Bytes que no son un PDF válido.
                throw new LecturaLiquidacionException(MensajesLiquidacion.NoPareceLiquidacion(Procesadora), ex);
            }

            if (!resultado.TieneTexto)
                throw new LecturaLiquidacionException(MensajesLiquidacion.PdfSinTexto);

            var originales = resultado.Lineas;
            var normalizadas = originales.Select(ClasificadorConceptos.Normalizar).ToList();

            if (!normalizadas.Any(l => l.Contains(Identificacion, StringComparison.Ordinal)))
                throw NoParece();

            var leida = new LiquidacionLeida
            {
                Procesadora = Procesadora,
                Formato = FormatoArchivo.Pdf
            };
            CompletarCabecera(leida, normalizadas);

            var periodo = Buscar(normalizadas, Periodo);
            if (periodo != null)
            {
                leida.PeriodoDesde = FechaDeCabecera(periodo.Groups["desde"].Value, "Período");
                leida.PeriodoHasta = FechaDeCabecera(periodo.Groups["hasta"].Value, "Período");
            }

            var bruto = Buscar(normalizadas, TotalBruto);
            leida.ImporteBruto = bruto != null ? ParsearImporte(bruto.Groups["v"].Value) : null;

            leida.Conceptos = LeerConceptos(originales, normalizadas);

            var neto = Buscar(normalizadas, PatronNeto)
                ?? throw NoParece($"Falta la línea \"{EtiquetaNetoVisible}\".");
            leida.ImporteNeto = ParsearImporte(neto.Groups["v"].Value);

            if (leida.Conceptos.Count == 0)
                throw NoParece("No tiene líneas de conceptos.");

            return leida;
        }

        /// <summary>Completa número, fecha y comercio. Lanza "no parece..." si falta una línea obligatoria.</summary>
        protected abstract void CompletarCabecera(LiquidacionLeida leida, IReadOnlyList<string> lineasNormalizadas);

        /// <summary>Etiqueta de neto como aparece en el documento, para el detalle del error.</summary>
        protected abstract string EtiquetaNetoVisible { get; }

        protected LecturaLiquidacionException NoParece(string? detalle = null) =>
            new(MensajesLiquidacion.NoPareceLiquidacion(Procesadora, detalle));

        /// <summary>Primera línea normalizada que coincide con el patrón, o null.</summary>
        protected static Match? Buscar(IEnumerable<string> lineasNormalizadas, Regex patron) =>
            lineasNormalizadas.Select(l => patron.Match(l)).FirstOrDefault(m => m.Success);

        protected static decimal ParsearImporte(string texto) =>
            ImporteParser.TryParse(texto, CulturaImporte.Argentina, out var importe)
                ? importe
                : throw new FormatException($"Importe inválido: {texto}");

        /// <summary>Fecha dd/MM/yyyy de una línea de cabecera; lanza "no parece..." si la fecha no existe (31/02).</summary>
        protected DateOnly FechaDeCabecera(string texto, string etiqueta) =>
            DateOnly.TryParseExact(texto, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var fecha)
                ? fecha
                : throw NoParece($"Fecha inválida en la línea \"{etiqueta}\".");

        private List<ConceptoLeido> LeerConceptos(IReadOnlyList<string> originales, IReadOnlyList<string> normalizadas)
        {
            var inicio = -1;
            for (var i = 0; i < normalizadas.Count; i++)
            {
                if (normalizadas[i] == MarcadorConceptos)
                {
                    inicio = i + 1;
                    break;
                }
            }
            if (inicio < 0)
                throw NoParece("Falta la línea \"Detalle de conceptos\".");

            var conceptos = new List<ConceptoLeido>();
            for (var i = inicio; i < originales.Count; i++)
            {
                if (normalizadas[i].StartsWith(EtiquetaTotalBruto, StringComparison.Ordinal)
                    || normalizadas[i].StartsWith(EtiquetaNeto, StringComparison.Ordinal))
                    break;

                var coincidencia = LineaConcepto.Match(originales[i]);
                if (!coincidencia.Success)
                    continue; // títulos de columna, "Página 1 de 2", etc.

                if (!ImporteParser.TryParse(coincidencia.Groups["importe"].Value, CulturaImporte.Argentina, out var importe)
                    || importe == 0m)
                    continue;

                DateOnly? fecha = null;
                if (coincidencia.Groups["fecha"].Success)
                {
                    if (!DateOnly.TryParseExact(coincidencia.Groups["fecha"].Value, "dd/MM/yyyy",
                            CultureInfo.InvariantCulture, DateTimeStyles.None, out var valor))
                        continue;
                    fecha = valor;
                }

                conceptos.Add(new ConceptoLeido
                {
                    Fecha = fecha,
                    ConceptoOriginal = coincidencia.Groups["concepto"].Value,
                    Referencia = null,
                    Importe = importe
                });
            }

            return conceptos;
        }

        protected static Regex Crear(string patron) =>
            new(patron, RegexOptions.Compiled | RegexOptions.CultureInvariant);
    }
}
