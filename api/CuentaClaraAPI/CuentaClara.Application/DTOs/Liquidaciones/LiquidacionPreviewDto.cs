using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Resultado de leer una liquidación, antes de guardarla.</summary>
    public class LiquidacionPreviewDto
    {
        public Procesadora Procesadora { get; set; }
        public FormatoArchivo Formato { get; set; }
        public string NumeroLiquidacion { get; set; } = null!;
        public DateOnly FechaLiquidacion { get; set; }
        public DateOnly? PeriodoDesde { get; set; }
        public DateOnly? PeriodoHasta { get; set; }
        public string? NumeroComercio { get; set; }
        public decimal ImporteBruto { get; set; }
        public decimal ImporteNeto { get; set; }

        /// <summary>Σ Importe de los conceptos.</summary>
        public decimal NetoCalculado { get; set; }

        /// <summary>ImporteNeto − NetoCalculado.</summary>
        public decimal Diferencia { get; set; }

        /// <summary>Σ Importe de los conceptos que no son VentasBrutas.</summary>
        public decimal TotalDeducciones { get; set; }

        public List<ConceptoDto> Conceptos { get; set; } = new();
    }
}
