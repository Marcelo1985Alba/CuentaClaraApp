
namespace CuentaClara.Domain.Entities
{
    public class ApplicationUser
    {
        public string Id { get; set; } = null!;
        public string UserName { get; set; } = null!;
        public string Email { get; set; } = null!;
        public string PhoneNumber { get; set; } = null!;
        public bool EmailConfirmed { get; set; }
        public bool PhoneNumberConfirmed { get; set; }
        public bool TwoFactorEnabled { get; set; }
        public bool LockoutEnabled { get; set; }
        public int AccessFailedCount { get; set; }
        // Propiedades adicionales personalizadas
        public string FirstName { get; set; } = null!;
        public string LastName { get; set; } = null!;

        public string ImageUrl { get; set; } = null!;

        /// <summary>Cliente del usuario (SPEC 09, A1). Null en los administradores.</summary>
        public Guid? ClienteId { get; set; }

        /// <summary>Nombre del cliente (solo lectura: lo completa el repositorio).</summary>
        public string? ClienteNombre { get; set; }

        /// <summary>Si el cliente está activo (solo lectura: lo completa el repositorio). False sin cliente.</summary>
        public bool ClienteActivo { get; set; }

        // Relación con roles
        public virtual ICollection<string> Roles { get; set; } = new HashSet<string>();
    }
}
