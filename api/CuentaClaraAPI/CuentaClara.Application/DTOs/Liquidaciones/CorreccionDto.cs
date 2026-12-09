using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Categoría elegida por el usuario en la revisión para el concepto con ese Orden.</summary>
    public class CorreccionDto
    {
        public int Orden { get; set; }
        public CategoriaConcepto Categoria { get; set; }
    }
}
