using CuentaClara.Domain.Entities.Registro;

namespace CuentaClara.Application.DTOs.Registro
{
    /// <summary>Fila de GET /api/Registro (SPEC 09, R2).</summary>
    public class RegistroAccionDto
    {
        public long Id { get; set; }
        public DateTime FechaUtc { get; set; }
        public string UsuarioNombre { get; set; } = null!;
        public bool PorAdmin { get; set; }
        public Guid? ClienteId { get; set; }
        public string? ClienteNombre { get; set; }
        public TipoAccion Accion { get; set; }
        public string? EntidadId { get; set; }
        public string Detalle { get; set; } = null!;
    }
}
