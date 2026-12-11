namespace CuentaClara.Application.DTOs.Clientes
{
    /// <summary>Detalle de un cliente (GET, POST y PUT de /api/Clientes, SPEC 09, A5).</summary>
    public class ClienteDto : ClienteResumenDto
    {
        public string? Notas { get; set; }
        public DateTime? FechaSuspensionUtc { get; set; }
    }
}
