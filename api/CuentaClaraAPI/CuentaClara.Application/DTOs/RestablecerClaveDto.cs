namespace CuentaClara.Application.DTOs
{
    /// <summary>POST /api/Users/{id}/clave, solo Admin (SPEC 09, K2).</summary>
    public class RestablecerClaveDto
    {
        public string? ClaveNueva { get; set; }
    }
}
