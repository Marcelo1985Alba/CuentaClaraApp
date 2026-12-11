

using Microsoft.AspNetCore.Identity;

namespace CuentaClara.Infrastructure.Models
{
    public class AppUser : IdentityUser
    {
        public string FirstName { get; set; } = null!;
        public string LastName { get; set; } = null!;
        public string ImageUrl { get; set; } = null!;

        /// <summary>Cliente del usuario (SPEC 09, A1): FK a Clientes. Null en los administradores.</summary>
        public Guid? ClienteId { get; set; }
    }
}
