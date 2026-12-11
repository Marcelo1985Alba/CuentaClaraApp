namespace CuentaClara.Application.DTOs.Clientes
{
    /// <summary>Alta y edición de un cliente (SPEC 09, A5). El CUIT puede venir con guiones.</summary>
    public class GuardarClienteDto
    {
        public string? Nombre { get; set; }
        public string? Cuit { get; set; }
        public string? EmailContacto { get; set; }
        public string? Notas { get; set; }
    }
}
