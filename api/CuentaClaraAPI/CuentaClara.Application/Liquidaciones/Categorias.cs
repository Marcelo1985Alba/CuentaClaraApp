using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Nombre en español y tipo de cada categoría. Es el texto que usan el Excel y el seed del plan de cuentas.</summary>
    public static class Categorias
    {
        public sealed record InfoCategoria(CategoriaConcepto Categoria, string Nombre, TipoCategoria Tipo);

        /// <summary>Las 14 categorías, en el orden del enum (SinClasificar primero).</summary>
        public static IReadOnlyList<InfoCategoria> Todas { get; } = new List<InfoCategoria>
        {
            new(CategoriaConcepto.SinClasificar, "Sin clasificar", TipoCategoria.SinClasificar),
            new(CategoriaConcepto.VentasBrutas, "Ventas brutas", TipoCategoria.Venta),
            new(CategoriaConcepto.DevolucionesContracargos, "Devoluciones y contracargos", TipoCategoria.Ajuste),
            new(CategoriaConcepto.Arancel, "Arancel / comisión", TipoCategoria.Gasto),
            new(CategoriaConcepto.CostoFinanciero, "Costo financiero", TipoCategoria.Gasto),
            new(CategoriaConcepto.OtrosCargos, "Otros cargos", TipoCategoria.Gasto),
            new(CategoriaConcepto.IvaCreditoFiscal, "IVA crédito fiscal", TipoCategoria.Impuesto),
            new(CategoriaConcepto.PercepcionIva, "Percepción de IVA", TipoCategoria.Impuesto),
            new(CategoriaConcepto.RetencionIva, "Retención de IVA", TipoCategoria.Impuesto),
            new(CategoriaConcepto.RetencionGanancias, "Retención de Ganancias", TipoCategoria.Impuesto),
            new(CategoriaConcepto.RetencionIibb, "Retención de Ingresos Brutos", TipoCategoria.Impuesto),
            new(CategoriaConcepto.PercepcionIibb, "Percepción de Ingresos Brutos", TipoCategoria.Impuesto),
            new(CategoriaConcepto.ImpuestoDebitosCreditos, "Impuesto a los débitos y créditos", TipoCategoria.Impuesto),
            new(CategoriaConcepto.ImpuestoSellos, "Impuesto de sellos", TipoCategoria.Impuesto),
        };

        /// <summary>Las 13 categorías que tienen cuenta contable (todas salvo SinClasificar).</summary>
        public static IReadOnlyList<InfoCategoria> ConCuenta { get; } =
            Todas.Where(c => c.Categoria != CategoriaConcepto.SinClasificar).ToList();

        private static readonly Dictionary<CategoriaConcepto, InfoCategoria> PorCategoria =
            Todas.ToDictionary(c => c.Categoria);

        public static InfoCategoria Info(CategoriaConcepto categoria) =>
            PorCategoria.TryGetValue(categoria, out var info)
                ? info
                : throw new ArgumentOutOfRangeException(nameof(categoria), categoria, "Categoría desconocida");

        public static string Nombre(CategoriaConcepto categoria) => Info(categoria).Nombre;

        public static TipoCategoria Tipo(CategoriaConcepto categoria) => Info(categoria).Tipo;

        /// <summary>Nombre en español del tipo, para el Excel.</summary>
        public static string NombreTipo(TipoCategoria tipo) => tipo switch
        {
            TipoCategoria.SinClasificar => "Sin clasificar",
            TipoCategoria.Venta => "Venta",
            TipoCategoria.Ajuste => "Ajuste",
            TipoCategoria.Gasto => "Gasto",
            TipoCategoria.Impuesto => "Impuesto",
            _ => throw new ArgumentOutOfRangeException(nameof(tipo), tipo, "Tipo de categoría desconocido")
        };
    }
}
