using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Fila del historial de liquidaciones.</summary>
    public class LiquidacionResumenDto
    {
        public Guid Id { get; set; }
        public Procesadora Procesadora { get; set; }
        public string NumeroLiquidacion { get; set; } = null!;
        public DateOnly FechaLiquidacion { get; set; }
        public string? NumeroComercio { get; set; }
        public decimal ImporteBruto { get; set; }
        public decimal TotalDeducciones { get; set; }
        public decimal ImporteNeto { get; set; }
        public int SinClasificar { get; set; }
        public string SubidoPor { get; set; } = null!;

        /// <summary>Nombre del cliente dueño (SPEC 09, A3).</summary>
        public string? ClienteNombre { get; set; }

        /// <summary>Fecha de carga en UTC.</summary>
        public DateTime FechaCarga { get; set; }
    }
}
