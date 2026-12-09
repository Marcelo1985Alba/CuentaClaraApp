using CuentaClara.Infrastructure.Liquidaciones;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Importes de docs/liquidaciones/formatos.md (1.4).</summary>
    public class ImporteParserTests
    {
        [Theory]
        [InlineData("-1.234,56", -1234.56)]
        [InlineData("1234,56", 1234.56)]
        [InlineData("$ 1.234,56", 1234.56)]
        [InlineData("$1.234,56", 1234.56)]
        [InlineData("-$ 1.234,56", -1234.56)]
        [InlineData("1.234", 1234)]
        [InlineData("150000,00", 150000)]
        [InlineData("300.000,00", 300000)]
        [InlineData("-5.400,00", -5400)]
        [InlineData("0,00", 0)]
        [InlineData("  271.274,00 ", 271274)]
        [InlineData("1,005", 1.01)]   // más de 2 decimales: AwayFromZero
        [InlineData("-1,005", -1.01)]
        public void Argentina_Validos(string texto, double esperado)
        {
            Assert.True(ImporteParser.TryParse(texto, CulturaImporte.Argentina, out var importe));
            Assert.Equal((decimal)esperado, importe);
        }

        [Theory]
        [InlineData("-43.04", -43.04)]
        [InlineData("225.96", 225.96)]
        [InlineData("1000", 1000)]
        [InlineData("-4840.00", -4840)]
        [InlineData("0.125", 0.13)]
        public void Punto_Validos(string texto, double esperado)
        {
            Assert.True(ImporteParser.TryParse(texto, CulturaImporte.Punto, out var importe));
            Assert.Equal((decimal)esperado, importe);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("abc")]
        [InlineData("(1.234,56)")]   // sin paréntesis
        [InlineData("1,234.56")]     // formato inglés
        [InlineData("12.34,5")]      // miles mal agrupados
        [InlineData("1.234,56-")]
        public void Argentina_Invalidos(string? texto)
        {
            Assert.False(ImporteParser.TryParse(texto, CulturaImporte.Argentina, out _));
        }

        [Theory]
        [InlineData("1,234.56")]
        [InlineData("1.234,56")]
        [InlineData("43,04")]
        [InlineData("$ 10.00")]
        [InlineData("(10.00)")]
        public void Punto_Invalidos(string texto)
        {
            Assert.False(ImporteParser.TryParse(texto, CulturaImporte.Punto, out _));
        }

        [Theory]
        [InlineData(100000, "100.000,00")]
        [InlineData(-4000, "-4.000,00")]
        [InlineData(-840, "-840,00")]
        [InlineData(1234.5, "1.234,50")]
        public void FormatearArgentino(double importe, string esperado)
        {
            Assert.Equal(esperado, ImporteParser.FormatearArgentino((decimal)importe));
        }
    }
}
