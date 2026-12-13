using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Apariencia;

namespace CuentaClara.Domain.Interfaces
{
    public interface IUserRepository
    {
        Task<ApplicationUser?> GetByIdAsync(string id);
        Task<ApplicationUser?> GetByEmailAsync(string email);
        Task<ApplicationUser?> GetByUsernameAsync(string username);

        /// <summary>
        /// Una página de usuarios filtrada, con sus roles, y el total de filas que cumplen el filtro (SPEC 07, B5).
        /// Los roles se traen en la misma consulta de la página, sin N+1.
        /// </summary>
        Task<(IReadOnlyList<ApplicationUser> Items, int Total)> ListarAsync(
            FiltroUsuarios filtro, CriterioPagina<CampoOrdenUsuarios> pagina);

        /// <summary>
        /// Crea el usuario con la contraseña y le asigna user.Roles (SPEC 07, B6). Si Identity rechaza algo
        /// devuelve sus errores y no deja el usuario a medias. Si sale bien, completa user.Id.
        /// </summary>
        Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> CreateAsync(ApplicationUser user, string password);

        /// <summary>
        /// Actualiza nombre, apellido, email, teléfono, imagen y cliente, y deja exactamente los roles de user.Roles.
        /// </summary>
        Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> UpdateAsync(ApplicationUser user);

        Task<bool> DeleteAsync(string id);
        Task<bool> CheckPasswordAsync(ApplicationUser user, string password);

        /// <summary>Cantidad de usuarios que tienen el rol (por nombre).</summary>
        Task<int> ContarEnRolAsync(string rol);

        /// <summary>Cambia la contraseña verificando la actual (SPEC 09, K1).</summary>
        Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> CambiarClaveAsync(string id, string claveActual, string claveNueva);

        /// <summary>Pone una contraseña nueva sin pedir la actual, con un token de restablecimiento (SPEC 09, K2).</summary>
        Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> RestablecerClaveAsync(string id, string claveNueva);

        /// <summary>Mi cuenta (SPEC 11, M3): cambia solo nombre, apellido, teléfono e imagen; no toca email, roles ni cliente.</summary>
        Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> ActualizarPerfilAsync(
            string id, string firstName, string lastName, string phoneNumber, string imageUrl);

        /// <summary>Apariencia de la cuenta (SPEC 12, E2): cambia solo las tres columnas de apariencia.</summary>
        Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> GuardarAparienciaAsync(
            string id, ModoApariencia modo, Acento? acento, bool? altoContraste);
    }
}
