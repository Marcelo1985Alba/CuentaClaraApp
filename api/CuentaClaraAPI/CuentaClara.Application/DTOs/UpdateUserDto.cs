namespace CuentaClara.Application.DTOs
{
    /// <summary>Edición de un usuario (PUT /api/Users/{id}). El nombre de usuario no se cambia.</summary>
    public class UpdateUserDto
    {
        /// <summary>Null: no cambia.</summary>
        public string? Email { get; set; }
        public string FirstName { get; set; } = null!;
        public string LastName { get; set; } = null!;
        public string? PhoneNumber { get; set; }
        public string? ImageUrl { get; set; }

        /// <summary>
        /// Los roles que tiene que quedar teniendo el usuario (SPEC 07): una lista vacía le quita todos.
        /// Null (sin "roles" en el body): los roles no cambian.
        /// </summary>
        public string[]? Roles { get; set; }
    }
}
