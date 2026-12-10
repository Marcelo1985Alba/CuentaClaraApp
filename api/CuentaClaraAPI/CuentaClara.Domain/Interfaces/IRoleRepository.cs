using CuentaClara.Domain.Entities;

namespace CuentaClara.Domain.Interfaces
{
    public interface IRoleRepository
    {
        Task<ApplicationRole?> GetByIdAsync(string id);
        Task<ApplicationRole?> GetByRoleAsync(string role);
        Task<IEnumerable<ApplicationRole>> GetAllAsync();

        /// <summary>
        /// Los roles por nombre, cada uno con su cantidad de usuarios y los primeros maxUsuarios usuarios
        /// (por nombre y apellido), en una sola consulta SQL sin importar la cantidad de usuarios (SPEC 07, B8).
        /// </summary>
        Task<IReadOnlyList<RolResumen>> ListarResumenAsync(int maxUsuarios);

        /// <summary>Cantidad de usuarios que tienen el rol (por id).</summary>
        Task<int> ContarUsuariosAsync(string id);

        Task<(bool Succeeded, ApplicationRole? applicationRole)> CreateAsync(ApplicationRole user);
        Task<bool> UpdateAsync(ApplicationRole user);
        Task<bool> DeleteAsync(string id);
    }
}
