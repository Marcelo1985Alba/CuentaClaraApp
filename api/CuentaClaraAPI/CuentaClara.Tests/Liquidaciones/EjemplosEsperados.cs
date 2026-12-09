using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones.Lectores;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Cabeceras y conceptos esperados de los ejemplos de formatos.md (2.5, 3.5 y 4.5), y ayudas para los tests.</summary>
    public static class EjemplosEsperados
    {
        public sealed record Cabecera(
            string NumeroLiquidacion, DateOnly Fecha, DateOnly Desde, DateOnly Hasta, string Comercio, decimal Bruto, decimal Neto);

        public static readonly GeneradorEjemplos Generador = new();

        public static IEnumerable<object[]> ProcesadorasYFormatos() =>
            from p in Enum.GetValues<Procesadora>()
            from f in Enum.GetValues<FormatoArchivo>()
            select new object[] { p, f };

        public static IEnumerable<object[]> Procesadoras() =>
            Enum.GetValues<Procesadora>().Select(p => new object[] { p });

        public static Cabecera CabeceraDe(Procesadora procesadora) => procesadora switch
        {
            Procesadora.MercadoPago => new("20261130-00000000", new(2026, 11, 30), new(2026, 11, 2), new(2026, 11, 30), "00000000", 150000m, 137410m),
            Procesadora.Payway => new("4521007", new(2026, 12, 3), new(2026, 11, 24), new(2026, 11, 30), "00000000", 300000m, 271274m),
            Procesadora.Getnet => new("9100245", new(2026, 12, 7), new(2026, 12, 1), new(2026, 12, 4), "00000000", 150000m, 138105m),
            _ => throw new ArgumentOutOfRangeException(nameof(procesadora))
        };

        public static (CategoriaConcepto Categoria, decimal Importe)[] ConceptosDe(Procesadora procesadora) => procesadora switch
        {
            Procesadora.MercadoPago => new[]
            {
                (CategoriaConcepto.VentasBrutas, 100000m),
                (CategoriaConcepto.Arancel, -4000m),
                (CategoriaConcepto.IvaCreditoFiscal, -840m),
                (CategoriaConcepto.RetencionIibb, -1000m),
                (CategoriaConcepto.VentasBrutas, 50000m),
                (CategoriaConcepto.Arancel, -2000m),
                (CategoriaConcepto.IvaCreditoFiscal, -420m),
                (CategoriaConcepto.CostoFinanciero, -3000m),
                (CategoriaConcepto.PercepcionIva, -180m),
                (CategoriaConcepto.ImpuestoDebitosCreditos, -900m),
                (CategoriaConcepto.SinClasificar, -250m)
            },
            Procesadora.Payway => new[]
            {
                (CategoriaConcepto.VentasBrutas, 200000m),
                (CategoriaConcepto.VentasBrutas, 100000m),
                (CategoriaConcepto.DevolucionesContracargos, -5000m),
                (CategoriaConcepto.Arancel, -5400m),
                (CategoriaConcepto.IvaCreditoFiscal, -1134m),
                (CategoriaConcepto.CostoFinanciero, -8000m),
                (CategoriaConcepto.IvaCreditoFiscal, -840m),
                (CategoriaConcepto.PercepcionIva, -402m),
                (CategoriaConcepto.RetencionIibb, -6000m),
                (CategoriaConcepto.ImpuestoDebitosCreditos, -1800m),
                (CategoriaConcepto.SinClasificar, -150m)
            },
            Procesadora.Getnet => new[]
            {
                (CategoriaConcepto.VentasBrutas, 150000m),
                (CategoriaConcepto.Arancel, -3000m),
                (CategoriaConcepto.CostoFinanciero, -5000m),
                (CategoriaConcepto.IvaCreditoFiscal, -630m),
                (CategoriaConcepto.IvaCreditoFiscal, -525m),
                (CategoriaConcepto.RetencionIibb, -1500m),
                (CategoriaConcepto.PercepcionIva, -240m),
                (CategoriaConcepto.ImpuestoDebitosCreditos, -900m),
                (CategoriaConcepto.SinClasificar, -100m)
            },
            _ => throw new ArgumentOutOfRangeException(nameof(procesadora))
        };

        /// <summary>Los 6 lectores, como los registra Program.cs.</summary>
        public static IReadOnlyList<ILectorLiquidacion> Lectores() => new ILectorLiquidacion[]
        {
            new MercadoPagoPdfLector(), new MercadoPagoPlanillaLector(),
            new PaywayPdfLector(), new PaywayPlanillaLector(),
            new GetnetPdfLector(), new GetnetPlanillaLector()
        };

        public static ILectorLiquidacion Lector(Procesadora procesadora, FormatoArchivo formato) =>
            Lectores().Single(l => l.Procesadora == procesadora && l.Formatos.Contains(formato));

        public static byte[] Archivo(Procesadora procesadora, FormatoArchivo formato) =>
            Generador.Generar(procesadora, formato).Contenido;

        /// <summary>Lee el ejemplo generado con el lector que corresponde.</summary>
        public static LiquidacionLeida Leer(Procesadora procesadora, FormatoArchivo formato) =>
            Lector(procesadora, formato).Leer(Archivo(procesadora, formato), formato);

        /// <summary>Pares (categoría, importe) clasificados como lo hace el servicio.</summary>
        public static (CategoriaConcepto Categoria, decimal Importe)[] Clasificados(LiquidacionLeida leida) =>
            leida.Conceptos.Select(c => (ClasificadorConceptos.Clasificar(leida.Procesadora, c), c.Importe)).ToArray();
    }
}
