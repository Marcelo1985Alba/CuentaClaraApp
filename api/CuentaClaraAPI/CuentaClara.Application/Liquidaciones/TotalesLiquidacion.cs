using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>
    /// Columnas guardadas de Liquidaciones (SPEC 07, B4). Es la única regla que las calcula: LiquidacionService
    /// la aplica al guardar y al recategorizar, y la migración TotalesLiquidacion hace lo mismo en SQL.
    /// </summary>
    public static class TotalesLiquidacion
    {
        /// <summary>Suma de los importes de los conceptos que no son VentasBrutas (las deducciones son negativas).</summary>
        public static decimal TotalDeducciones(IEnumerable<ConceptoLiquidacion> conceptos) =>
            conceptos.Where(c => c.Categoria != CategoriaConcepto.VentasBrutas).Sum(c => c.Importe);

        public static int SinClasificar(IEnumerable<ConceptoLiquidacion> conceptos) =>
            conceptos.Count(c => c.Categoria == CategoriaConcepto.SinClasificar);

        /// <summary>Recalcula TotalDeducciones y ConceptosSinClasificar a partir de liquidacion.Conceptos.</summary>
        public static void Recalcular(Liquidacion liquidacion)
        {
            liquidacion.TotalDeducciones = TotalDeducciones(liquidacion.Conceptos);
            liquidacion.ConceptosSinClasificar = SinClasificar(liquidacion.Conceptos);
        }
    }
}
