namespace CuentaClara.Application.DTOs
{
    /// <summary>POST /api/Users/me/clave (SPEC 09, K1).</summary>
    public class CambiarClaveDto
    {
        public string? ClaveActual { get; set; }
        public string? ClaveNueva { get; set; }
    }
}
