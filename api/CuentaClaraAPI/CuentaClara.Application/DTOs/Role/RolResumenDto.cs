namespace CuentaClara.Application.DTOs.Role
{
    /// <summary>Respuesta de GET /api/Roles (SPEC 07, B8): un rol con su cantidad de usuarios y hasta 5 de ellos.</summary>
    public class RolResumenDto
    {
        public string Id { get; init; } = null!;
        public string Name { get; init; } = null!;
        public string Description { get; init; } = null!;
        public int CantidadUsuarios { get; init; }

        /// <summary>Hasta 5, por nombre y apellido.</summary>
        public List<UsuarioMiniaturaDto> Usuarios { get; init; } = [];

        /// <summary>Admin o Cliente: no se pueden borrar ni renombrar.</summary>
        public bool DelSistema { get; init; }
    }

    /// <param name="Nombre">"Nombre Apellido".</param>
    public record UsuarioMiniaturaDto(string Id, string Nombre, string? ImageUrl);
}
