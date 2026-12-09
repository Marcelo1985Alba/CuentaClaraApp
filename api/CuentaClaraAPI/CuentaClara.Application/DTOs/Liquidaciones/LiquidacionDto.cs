namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Liquidación guardada, con su detalle.</summary>
    public class LiquidacionDto : LiquidacionPreviewDto
    {
        public Guid Id { get; set; }
        public string NombreArchivo { get; set; } = null!;
        public string SubidoPor { get; set; } = null!;

        /// <summary>Fecha de carga en UTC.</summary>
        public DateTime FechaCarga { get; set; }
    }
}
