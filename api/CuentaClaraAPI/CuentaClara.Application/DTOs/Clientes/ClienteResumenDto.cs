namespace CuentaClara.Application.DTOs.Clientes
{
    /// <summary>Fila de GET /api/Clientes (SPEC 09, A5).</summary>
    public class ClienteResumenDto
    {
        public Guid Id { get; set; }
        public string Nombre { get; set; } = null!;

        /// <summary>11 dígitos sin guiones.</summary>
        public string? Cuit { get; set; }

        public string? EmailContacto { get; set; }
        public bool Activo { get; set; }
        public DateTime FechaAltaUtc { get; set; }
        public int CantidadUsuarios { get; set; }
        public int CantidadLiquidaciones { get; set; }
        public DateTime? UltimaCargaUtc { get; set; }
    }
}
