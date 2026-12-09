namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>
    /// Categorías fijas de los conceptos de una liquidación. El nombre en español y el tipo
    /// de cada una están en CuentaClara.Application.Liquidaciones.Categorias.
    /// </summary>
    public enum CategoriaConcepto
    {
        SinClasificar = 0,
        VentasBrutas = 1,
        DevolucionesContracargos = 2,
        Arancel = 3,
        CostoFinanciero = 4,
        OtrosCargos = 5,
        IvaCreditoFiscal = 6,
        PercepcionIva = 7,
        RetencionIva = 8,
        RetencionGanancias = 9,
        RetencionIibb = 10,
        PercepcionIibb = 11,
        ImpuestoDebitosCreditos = 12,
        ImpuestoSellos = 13
    }
}
