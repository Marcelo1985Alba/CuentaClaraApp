using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    public class ConceptoDto
    {
        /// <summary>Null en la vista previa (todavía no se guardó).</summary>
        public Guid? Id { get; set; }
        public int Orden { get; set; }
        public DateOnly? Fecha { get; set; }
        public string ConceptoOriginal { get; set; } = null!;
        public string? Referencia { get; set; }
        public decimal Importe { get; set; }
        public CategoriaConcepto Categoria { get; set; }
        public TipoCategoria Tipo { get; set; }
        public bool ClasificadoManual { get; set; }
        public string? CuentaCodigo { get; set; }
        public string? CuentaNombre { get; set; }
    }
}
