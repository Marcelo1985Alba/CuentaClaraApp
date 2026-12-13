using CuentaClara.Domain.Entities.Apariencia;

namespace CuentaClara.Domain.Entities.Clientes
{
    /// <summary>
    /// Empresa que usa CuentaClara (SPEC 09, A1). Sus usuarios comparten sus liquidaciones y su plan de cuentas;
    /// nadie de otro cliente los ve. Los administradores no pertenecen a ningún cliente.
    /// </summary>
    public class Cliente
    {
        public Guid Id { get; set; }

        /// <summary>Razón social: de 2 a 200 caracteres, única según la intercalación de la base.</summary>
        public string Nombre { get; set; } = null!;

        /// <summary>11 dígitos sin guiones, con el dígito verificador validado. Único si tiene valor.</summary>
        public string? Cuit { get; set; }

        public string? EmailContacto { get; set; }

        /// <summary>Notas internas: solo las ve el Admin.</summary>
        public string? Notas { get; set; }

        /// <summary>Con false sus usuarios no entran (A4). Los datos quedan.</summary>
        public bool Activo { get; set; } = true;

        public DateTime FechaAltaUtc { get; set; }
        public DateTime? FechaSuspensionUtc { get; set; }

        /// <summary>Color del cliente (SPEC 12, I3): el acento predeterminado de sus usuarios. Null: sin color.</summary>
        public Acento? Acento { get; set; }
    }
}
