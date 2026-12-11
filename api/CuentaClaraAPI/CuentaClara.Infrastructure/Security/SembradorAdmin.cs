using CuentaClara.Domain.Entities;
using CuentaClara.Infrastructure.Models;
using Microsoft.AspNetCore.Identity;

namespace CuentaClara.Infrastructure.Security
{
    /// <summary>Qué hizo <see cref="SembradorAdmin.SembrarAsync"/>.</summary>
    public enum EstadoSembradoAdmin
    {
        /// <summary>Falta AdminInicial:Usuario, :Email o :Clave. No se hizo nada.</summary>
        SinConfiguracion,
        /// <summary>Algún usuario ya tiene el rol Admin. No se hizo nada.</summary>
        YaHayAdmin,
        /// <summary>Ya existe un usuario con ese nombre o ese email. No se lo tocó.</summary>
        UsuarioExistente,
        /// <summary>Se creó el usuario con el rol Admin.</summary>
        Creado,
        /// <summary>Identity rechazó el usuario o la clave (ver Errores).</summary>
        Rechazado,
    }

    public sealed record ResultadoSembradoAdmin(EstadoSembradoAdmin Estado, IReadOnlyList<string> Errores)
    {
        public static ResultadoSembradoAdmin De(EstadoSembradoAdmin estado) => new(estado, Array.Empty<string>());
    }

    /// <summary>
    /// Crea el primer administrador desde la configuración AdminInicial:* (SPEC 08, D4).
    /// En una base nueva es la única forma de entrar: POST /api/Users/register exige Admin (SPEC 06).
    /// Corre al arrancar la API, después de <see cref="SembradorRoles"/>. Nunca toca un usuario existente
    /// (así la configuración no puede subirle el rol a nadie) y nunca registra la clave.
    /// </summary>
    public static class SembradorAdmin
    {
        /// <summary>Sección de configuración: AdminInicial:Usuario, AdminInicial:Email y AdminInicial:Clave.</summary>
        public const string Seccion = "AdminInicial";

        public static async Task<ResultadoSembradoAdmin> SembrarAsync(
            UserManager<AppUser> userManager, string? usuario, string? email, string? clave)
        {
            ArgumentNullException.ThrowIfNull(userManager);

            if (string.IsNullOrWhiteSpace(usuario) || string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(clave))
                return ResultadoSembradoAdmin.De(EstadoSembradoAdmin.SinConfiguracion);

            usuario = usuario.Trim();
            email = email.Trim();

            var administradores = await userManager.GetUsersInRoleAsync(NombresRoles.Admin);
            if (administradores.Count > 0)
                return ResultadoSembradoAdmin.De(EstadoSembradoAdmin.YaHayAdmin);

            if (await userManager.FindByNameAsync(usuario) is not null || await userManager.FindByEmailAsync(email) is not null)
                return ResultadoSembradoAdmin.De(EstadoSembradoAdmin.UsuarioExistente);

            var nuevo = new AppUser
            {
                UserName = usuario,
                Email = email,
                FirstName = "Administrador",
                LastName = "CuentaClara",
                ImageUrl = string.Empty,
            };

            var creado = await userManager.CreateAsync(nuevo, clave);
            if (!creado.Succeeded)
                return new ResultadoSembradoAdmin(EstadoSembradoAdmin.Rechazado, creado.Errors.Select(e => e.Description).ToList());

            var conRol = await userManager.AddToRoleAsync(nuevo, NombresRoles.Admin);
            if (!conRol.Succeeded)
            {
                // Sin el rol, el usuario no sirve: se borra para que el próximo arranque lo vuelva a intentar.
                await userManager.DeleteAsync(nuevo);
                return new ResultadoSembradoAdmin(EstadoSembradoAdmin.Rechazado, conRol.Errors.Select(e => e.Description).ToList());
            }

            return ResultadoSembradoAdmin.De(EstadoSembradoAdmin.Creado);
        }
    }
}
