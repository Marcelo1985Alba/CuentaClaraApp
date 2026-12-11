namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>
    /// Fila del historial de liquidaciones: la cabecera con sus columnas guardadas (TotalDeducciones y
    /// ConceptosSinClasificar, SPEC 07), sin cargar los conceptos ni el archivo original.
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

        /// <summary>Liquidacion.TotalDeducciones: suma de los importes de los conceptos que no son VentasBrutas.</summary>
        public decimal TotalDeducciones { get; set; }

        /// <summary>Liquidacion.ConceptosSinClasificar: cantidad de conceptos con categoría SinClasificar.</summary>
        public int SinClasificar { get; set; }

        public string SubidoPorNombre { get; set; } = null!;

        /// <summary>Nombre del cliente dueño (SPEC 09, A3): el historial lo muestra con "Todos los clientes".</summary>
        public string? ClienteNombre { get; set; }

        public DateTime FechaCargaUtc { get; set; }
    }
}
