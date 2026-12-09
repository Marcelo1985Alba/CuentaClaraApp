namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Respuesta de GET /api/PlanCuentas.</summary>
    public class PlanCuentasDto
    {
        /// <summary>User.IsInRole("Admin").</summary>
        public bool PuedeEditar { get; set; }
        public List<CuentaContableDto> Cuentas { get; set; } = new();
    }
}
