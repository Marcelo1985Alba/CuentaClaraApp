namespace CuentaClara.Application.DTOs
{
    /// <summary>
    /// Body de PUT /api/Users/me (SPEC 11, M3): lo que el usuario edita de su cuenta, con las mismas reglas que esos
    /// campos en UpdateUserDto (nombre y apellido obligatorios; teléfono e imagen opcionales). Usuario, email, roles y
    /// cliente no están: los cambia solo el Admin, así que si vienen en el body se ignoran.
    /// </summary>
    public class ActualizarPerfilDto
    {
        public string FirstName { get; set; } = null!;
        public string LastName { get; set; } = null!;
        public string? PhoneNumber { get; set; }
        public string? ImageUrl { get; set; }
    }
}
