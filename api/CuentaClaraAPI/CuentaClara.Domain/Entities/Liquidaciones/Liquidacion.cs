namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Liquidación de una procesadora de pagos, guardada al confirmar la revisión del asistente.</summary>
    public class Liquidacion
    {
        public Guid Id { get; set; }

        /// <summary>Cliente dueño de la liquidación (SPEC 09, A1). FK a Clientes (ON DELETE NO ACTION).</summary>
        public Guid ClienteId { get; set; }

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

        /// <summary>
        /// Suma de los importes de los conceptos con Categoria != VentasBrutas (SPEC 07, B4). Columna guardada:
        /// la mantiene LiquidacionService al guardar y al recategorizar, en la misma transacción que los conceptos.
        /// </summary>
        public decimal TotalDeducciones { get; set; }

        /// <summary>Cantidad de conceptos con Categoria == SinClasificar (SPEC 07, B4). Columna guardada, como TotalDeducciones.</summary>
        public int ConceptosSinClasificar { get; set; }

        public List<ConceptoLiquidacion> Conceptos { get; set; } = new();

        public LiquidacionArchivo? Archivo { get; set; }
    }
}
