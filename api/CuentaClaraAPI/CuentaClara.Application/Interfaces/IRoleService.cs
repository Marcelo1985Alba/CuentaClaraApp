using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Role;

namespace CuentaClara.Application.Interfaces
{
    public interface IRoleService
    {
        Task<(bool Success, RoleDto? Role, string? ErrorMessage)> GetByIdAsync(string id);
        Task<(bool Success, RoleDto? Role, string? ErrorMessage)> GetByNameAsync(string name);

        /// <summary>Los roles con su cantidad de usuarios, hasta 5 de ellos y delSistema (SPEC 07, B8).</summary>
        Task<(bool Success, List<RolResumenDto> Roles, string? ErrorMessage)> ListarResumenAsync();

        /// <summary>Validacion (400): sin nombre. Conflicto (409): "Ya existe un rol con ese nombre.".</summary>
        Task<(bool Success, RoleDto? Role, TipoError Error, string? ErrorMessage)> CreateAsync(RoleDto roleDto);

        /// <summary>
        /// NoEncontrado (404). Conflicto (409): renombrar Admin o Cliente, o un nombre repetido. Description null: no cambia.
        /// </summary>
        Task<(bool Success, RoleDto? Role, TipoError Error, string? ErrorMessage)> UpdateAsync(string id, RoleDto roleDto);

        /// <summary>NoEncontrado (404). Conflicto (409): Admin, Cliente o un rol con usuarios (SPEC 07, B9).</summary>
        Task<(bool Success, TipoError Error, string? ErrorMessage)> DeleteAsync(string id);
    }
}
