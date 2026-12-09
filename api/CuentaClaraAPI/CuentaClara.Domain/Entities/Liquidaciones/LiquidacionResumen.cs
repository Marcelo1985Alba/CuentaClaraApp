namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>
    /// Fila del historial de liquidaciones: la cabecera más los valores calculados sobre los conceptos,
    /// sin cargar los conceptos ni el archivo original.
    /// </summary>
    public class LiquidacionResumen
    {
        public Guid Id { get; set; }
        public Procesadora Procesadora { get; set; }
        public FormatoArchivo Formato { get; set; }
        public string NumeroLiquidacion { get; set; } = null!;
        public DateOnly FechaLiquidacion { get; set; }
        public string? NumeroComercio { get; set; }
        public decimal ImporteBruto { get; set; }
        public decimal ImporteNeto { get; set; }

        /// <summary>Suma de los importes de los conceptos que no son VentasBrutas.</summary>
        public decimal TotalDeducciones { get; set; }

        /// <summary>Cantidad de conceptos con categoría SinClasificar.</summary>
        public int SinClasificar { get; set; }

        public string SubidoPorNombre { get; set; } = null!;
        public DateTime FechaCargaUtc { get; set; }
    }
}
