namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Agregado por procesadora del resumen de liquidaciones (SPEC 07, B3), calculado en SQL.</summary>
    /// <param name="ConPendientes">Liquidaciones con ConceptosSinClasificar &gt; 0.</param>
    public sealed record TotalesProcesadora(Procesadora Procesadora, int Cantidad, decimal ImporteNeto, int ConPendientes);

    /// <summary>Neto de un mes (por FechaLiquidacion) del resumen de liquidaciones (SPEC 07, B3).</summary>
    public sealed record NetoMensual(int Anio, int Mes, decimal ImporteNeto);
}
