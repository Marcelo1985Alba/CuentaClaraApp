namespace CuentaClara.Domain.Entities
{
    /// <summary>Rol con la cantidad de usuarios y los primeros de ellos, para las tarjetas de Roles (SPEC 07, B8).</summary>
    public sealed class RolResumen
    {
        public string Id { get; init; } = null!;
        public string Name { get; init; } = null!;
        public string Description { get; init; } = null!;
        public int CantidadUsuarios { get; init; }

        /// <summary>Los primeros usuarios del rol, por nombre y apellido.</summary>
        public IReadOnlyList<UsuarioMiniatura> Usuarios { get; init; } = [];
    }

    /// <summary>Lo justo de un usuario para su avatar.</summary>
    public sealed record UsuarioMiniatura(string Id, string FirstName, string LastName, string? ImageUrl);
}
