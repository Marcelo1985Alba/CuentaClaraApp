using CuentaClara.Domain.Entities.Apariencia;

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

        /// <summary>Color del cliente (SPEC 12, E4 e I3). Null: sin color.</summary>
        public Acento? Acento { get; set; }
    }
}
