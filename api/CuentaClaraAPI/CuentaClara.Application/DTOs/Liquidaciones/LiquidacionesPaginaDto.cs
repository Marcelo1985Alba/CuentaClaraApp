namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Respuesta de GET /api/Liquidaciones (SPEC 07, B2): una página del historial y el total filtrado.</summary>
    public class LiquidacionesPaginaDto
    {
        /// <summary>User.IsInRole("Admin").</summary>
        public bool PuedeBorrar { get; init; }
        public IReadOnlyList<LiquidacionResumenDto> Items { get; init; } = [];
        public int Total { get; init; }
    }
}
