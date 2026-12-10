namespace CuentaClara.Domain.Entities
{
    /// <summary>Filtros de la lista de usuarios (SPEC 07, B5).</summary>
    public sealed class FiltroUsuarios
    {
        /// <summary>Texto (con LIKE) en el nombre de usuario, el nombre, el apellido o el email. Null: sin búsqueda.</summary>
        public string? Busqueda { get; init; }

        /// <summary>Solo los usuarios que tienen este rol (por nombre). Null: sin filtro de rol.</summary>
        public string? Rol { get; init; }

        /// <summary>Solo los usuarios sin ningún rol. Excluye a Rol.</summary>
        public bool SinRol { get; init; }
    }
}
