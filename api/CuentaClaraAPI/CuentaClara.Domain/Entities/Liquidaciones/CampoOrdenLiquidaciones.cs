namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Campos por los que se puede ordenar el historial (lista blanca de ConsultaLiquidaciones, SPEC 07, B2).</summary>
    public enum CampoOrdenLiquidaciones
    {
        FechaLiquidacion,
        FechaCarga,
        Procesadora,
        NumeroLiquidacion,
        ImporteBruto,
        TotalDeducciones,
        ImporteNeto,
        SinClasificar,

        /// <summary>Nombre del cliente (SPEC 09, A3).</summary>
        Cliente
    }
}
