namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Respuesta de GET /api/Liquidaciones.</summary>
    public class LiquidacionesListadoDto
    {
        /// <summary>User.IsInRole("Admin").</summary>
        public bool PuedeBorrar { get; set; }
        public List<LiquidacionResumenDto> Items { get; set; } = new();
    }
}
