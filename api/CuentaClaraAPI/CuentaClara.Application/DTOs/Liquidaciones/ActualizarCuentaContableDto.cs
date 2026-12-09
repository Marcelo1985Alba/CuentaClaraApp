namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Body de PUT /api/PlanCuentas/{categoria}.</summary>
    public class ActualizarCuentaContableDto
    {
        public string? Codigo { get; set; }
        public string? Nombre { get; set; }
    }
}
