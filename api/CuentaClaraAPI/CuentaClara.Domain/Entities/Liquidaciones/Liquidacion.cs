namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Liquidación de una procesadora de pagos, guardada al confirmar la revisión del asistente.</summary>
    public class Liquidacion
    {
        public Guid Id { get; set; }
        public Procesadora Procesadora { get; set; }
        public FormatoArchivo Formato { get; set; }

        /// <summary>Si el formato no trae uno: "&lt;fecha&gt;-&lt;comercio&gt;" (ver docs/liquidaciones/formatos.md).</summary>
        public string NumeroLiquidacion { get; set; } = null!;

        public DateOnly FechaLiquidacion { get; set; }
        public DateOnly? PeriodoDesde { get; set; }
        public DateOnly? PeriodoHasta { get; set; }
        public string? NumeroComercio { get; set; }

        /// <summary>Informado por la procesadora; si falta, suma de los conceptos VentasBrutas.</summary>
        public decimal ImporteBruto { get; set; }

        /// <summary>Informado por la procesadora.</summary>
        public decimal ImporteNeto { get; set; }

        public string NombreArchivo { get; set; } = null!;

        /// <summary>SHA-256 del archivo original, en hexadecimal y minúsculas.</summary>
        public string HashSha256 { get; set; } = null!;

        /// <summary>FK a Users (ON DELETE SET NULL).</summary>
        public string? SubidoPorUserId { get; set; }

        /// <summary>"Nombre Apellido" del usuario al momento de subir la liquidación.</summary>
        public string SubidoPorNombre { get; set; } = null!;

        public DateTime FechaCargaUtc { get; set; }

        public List<ConceptoLiquidacion> Conceptos { get; set; } = new();

        public LiquidacionArchivo? Archivo { get; set; }
    }
}
