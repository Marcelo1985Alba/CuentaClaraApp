using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    public class CuentaContableDto
    {
        public CategoriaConcepto Categoria { get; set; }
        public TipoCategoria Tipo { get; set; }
        public string Codigo { get; set; } = "";
        public string Nombre { get; set; } = null!;
    }
}
