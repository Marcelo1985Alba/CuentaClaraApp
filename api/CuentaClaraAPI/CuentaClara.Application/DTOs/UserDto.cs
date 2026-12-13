using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using CuentaClara.Domain.Entities.Apariencia;

namespace CuentaClara.Application.DTOs
{
    /// <summary>
    /// Usuario que devuelven el login, /me, el listado y el detalle (SPEC 06: UserDtoDetails
    /// desapareció y sus campos ImageUrl y Roles subieron acá).
    /// </summary>
    public class UserDto
    {
        public string Id { get; set; } = null!;
        public string UserName { get; set; } = null!;
        public string Email { get; set; } = null!;
        public string FirstName { get; set; } = null!;
        public string LastName { get; set; } = null!;
        public string PhoneNumber { get; set; } = null!;
        public string? ImageUrl { get; set; }

        /// <summary>Cliente del usuario (SPEC 09, A6). Null en los administradores.</summary>
        public Guid? ClienteId { get; set; }

        public string? ClienteNombre { get; set; }

        /// <summary>Color del cliente (SPEC 12, E3): el acento predeterminado del usuario. Null sin color o sin cliente.</summary>
        public Acento? ClienteAcento { get; set; }

        /// <summary>Apariencia guardada en la cuenta (SPEC 12, E3). Null si la cuenta nunca guardó una.</summary>
        public AparienciaDto? Apariencia { get; set; }

        /// <summary>Nombres de los roles. En /me salen de los claims del token, no de la base.</summary>
        public ICollection<string> Roles { get; set; } = new List<string>();
    }
}
