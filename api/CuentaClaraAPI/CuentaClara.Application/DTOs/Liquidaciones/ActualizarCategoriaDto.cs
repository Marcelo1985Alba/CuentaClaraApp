using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Body de PUT /api/Liquidaciones/{id}/conceptos/{conceptoId}.</summary>
    public class ActualizarCategoriaDto
    {
        public CategoriaConcepto Categoria { get; set; }
    }
}
