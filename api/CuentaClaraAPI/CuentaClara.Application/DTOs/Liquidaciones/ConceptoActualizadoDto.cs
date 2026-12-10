namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>
    /// Respuesta de PUT /api/Liquidaciones/{id}/conceptos/{conceptoId}: el concepto recategorizado y las columnas
    /// guardadas de su liquidación ya recalculadas, en la misma respuesta (SPEC 07, B4).
    /// </summary>
    public class ConceptoActualizadoDto : ConceptoDto
    {
        /// <summary>Liquidacion.TotalDeducciones después del cambio.</summary>
        public decimal TotalDeducciones { get; set; }

        /// <summary>Liquidacion.ConceptosSinClasificar después del cambio (el mismo nombre que en LiquidacionResumenDto).</summary>
        public int SinClasificar { get; set; }
    }
}
