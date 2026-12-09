using CuentaClara.Domain.Entities;
using CuentaClara.Infrastructure.Models;
using Microsoft.AspNetCore.Identity;

namespace CuentaClara.Infrastructure.Security
{
    /// <summary>
    /// Crea los roles de la app (Admin y Cliente) si todavía no existen (SPEC 06, B4).
    /// Corre al arrancar la API. Es idempotente: busca cada rol por nombre y, si ya está
    /// (por ejemplo Admin creado a mano con otro Id u otra Description), no lo toca.
    /// No asigna roles a ningún usuario.
    /// </summary>
    public static class SembradorRoles
    {
        /// <summary>Los roles sembrados, con su Description.</summary>
        public static readonly IReadOnlyList<(string Nombre, string Descripcion)> Roles = new[]
        {
            (NombresRoles.Admin, "Administra usuarios, roles y el plan de cuentas, y borra liquidaciones."),
            (NombresRoles.Cliente, "Importa, revisa y descarga liquidaciones."),
        };

        /// <summary>Crea Admin y Cliente si faltan. Si Identity rechaza la creación, lanza InvalidOperationException.</summary>
        public static async Task SembrarAsync(RoleManager<AppUserRole> roleManager)
        {
            ArgumentNullException.ThrowIfNull(roleManager);

            foreach (var (nombre, descripcion) in Roles)
            {
                if (await roleManager.RoleExistsAsync(nombre))
                    continue;

                var resultado = await roleManager.CreateAsync(new AppUserRole
                {
                    Name = nombre,
                    Description = descripcion,
                });

                if (!resultado.Succeeded)
                {
                    var errores = string.Join(", ", resultado.Errors.Select(e => e.Description));
                    throw new InvalidOperationException($"No se pudo crear el rol '{nombre}': {errores}");
                }
            }
        }
    }
}
