namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Una línea (concepto) de la liquidación, con su categoría.</summary>
    public class ConceptoLiquidacion
    {
        public Guid Id { get; set; }
        public Guid LiquidacionId { get; set; }

        /// <summary>Posición en el documento, desde 1.</summary>
        public int Orden { get; set; }

        public DateOnly? Fecha { get; set; }
        public string ConceptoOriginal { get; set; } = null!;

        /// <summary>Número de operación o cupón, si existe.</summary>
        public string? Referencia { get; set; }

        /// <summary>Positivo para ingresos y negativo para deducciones.</summary>
        public decimal Importe { get; set; }

        public CategoriaConcepto Categoria { get; set; }
        public bool ClasificadoManual { get; set; }
    }
}
