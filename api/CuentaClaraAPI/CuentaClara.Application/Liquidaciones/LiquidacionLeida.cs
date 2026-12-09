using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>
    /// Resultado de un lector de liquidaciones (PDF o planilla): la cabecera y los conceptos tal como
    /// vienen en el archivo, todavía sin clasificar ni guardar.
    /// </summary>
    public class LiquidacionLeida
    {
        public Procesadora Procesadora { get; set; }
        public FormatoArchivo Formato { get; set; }

        /// <summary>Si el formato no trae uno: "&lt;fecha&gt;-&lt;comercio&gt;" (ver docs/liquidaciones/formatos.md).</summary>
        public string NumeroLiquidacion { get; set; } = null!;

        public DateOnly FechaLiquidacion { get; set; }
        public DateOnly? PeriodoDesde { get; set; }
        public DateOnly? PeriodoHasta { get; set; }
        public string? NumeroComercio { get; set; }

        /// <summary>Bruto informado por la procesadora; null si el formato no lo trae (se usa la suma de VentasBrutas).</summary>
        public decimal? ImporteBruto { get; set; }

        /// <summary>Neto informado por la procesadora, para el control de cuadre.</summary>
        public decimal ImporteNeto { get; set; }

        /// <summary>Conceptos en el orden del documento (Orden = posición en la lista + 1).</summary>
        public List<ConceptoLeido> Conceptos { get; set; } = new();
    }

    /// <summary>Una línea leída del archivo.</summary>
    public class ConceptoLeido
    {
        public DateOnly? Fecha { get; set; }
        public string ConceptoOriginal { get; set; } = null!;

        /// <summary>Número de operación o cupón, si existe.</summary>
        public string? Referencia { get; set; }

        /// <summary>Positivo para ingresos y negativo para deducciones.</summary>
        public decimal Importe { get; set; }

        /// <summary>
        /// Categoría fija de la columna de la planilla de la que salió el importe (por ejemplo, la columna de comisión).
        /// Si no es null, tiene prioridad sobre las reglas de texto.
        /// </summary>
        public CategoriaConcepto? CategoriaSugerida { get; set; }
    }
}
