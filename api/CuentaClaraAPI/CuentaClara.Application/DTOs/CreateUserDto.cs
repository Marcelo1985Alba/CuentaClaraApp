namespace CuentaClara.Application.DTOs
{
    /// <summary>Alta de usuario por un administrador (POST /api/Users/register, SPEC 07, B6).</summary>
    public class CreateUserDto
    {
        public string UserName { get; set; } = null!;
        public string Email { get; set; } = null!;
        public string Password { get; set; } = null!;
        public string FirstName { get; set; } = null!;
        public string LastName { get; set; } = null!;

        /// <summary>Opcional: el panel lo deja vacío si no se completa (con string no nullable, MVC rechazaría "").</summary>
        public string? PhoneNumber { get; set; }

        /// <summary>Opcional.</summary>
        public string? ImageUrl { get; set; }

        /// <summary>Cliente del usuario (SPEC 09, A6): obligatorio sin el rol Admin y prohibido con Admin.</summary>
        public Guid? ClienteId { get; set; }

        /// <summary>Nombres de roles existentes. Un rol inexistente responde 400.</summary>
        public List<string> Roles { get; set; } = [];
    }
}
