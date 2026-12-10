using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Role;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>
    /// Roles (SPEC 07, B8 y B9). Admin y Cliente son roles del sistema: NombresRoles, [Authorize(Roles = ...)] y
    /// SembradorRoles dependen de sus nombres, así que no se borran ni se renombran.
    /// </summary>
    public class RoleService : IRoleService
    {
        /// <summary>Usuarios por rol en el resumen, para los avatares apilados.</summary>
        public const int MaxUsuariosPorRol = 5;

        private readonly IRoleRepository _roleRepository;

        public RoleService(IRoleRepository roleRepository)
        {
            _roleRepository = roleRepository;
        }

        /// <summary>Admin o Cliente, sin distinguir mayúsculas.</summary>
        public static bool EsDelSistema(string? nombre) =>
            string.Equals(nombre, NombresRoles.Admin, StringComparison.OrdinalIgnoreCase)
            || string.Equals(nombre, NombresRoles.Cliente, StringComparison.OrdinalIgnoreCase);

        public async Task<(bool Success, List<RolResumenDto> Roles, string? ErrorMessage)> ListarResumenAsync()
        {
            var roles = await _roleRepository.ListarResumenAsync(MaxUsuariosPorRol);
            var dtos = roles.Select(r => new RolResumenDto
            {
                Id = r.Id,
                Name = r.Name,
                Description = r.Description,
                CantidadUsuarios = r.CantidadUsuarios,
                Usuarios = r.Usuarios
                    .Select(u => new UsuarioMiniaturaDto(
                        u.Id,
                        $"{u.FirstName} {u.LastName}".Trim(),
                        string.IsNullOrWhiteSpace(u.ImageUrl) ? null : u.ImageUrl))
                    .ToList(),
                DelSistema = EsDelSistema(r.Name)
            }).ToList();

            return (true, dtos, null);
        }

        public async Task<(bool Success, RoleDto? Role, string? ErrorMessage)> GetByNameAsync(string name)
        {
            if (string.IsNullOrEmpty(name))
                return (false, null, "El rol de usuario es requerido");

            var role = await _roleRepository.GetByRoleAsync(name);

            if (role == null)
                return (false, null, "Rol no encontrado");

            return (true, MapToDto(role), null);
        }

        public async Task<(bool Success, RoleDto? Role, string? ErrorMessage)> GetByIdAsync(string id)
        {
            if (string.IsNullOrEmpty(id))
                return (false, null, "El id de rol es requerido");

            var role = await _roleRepository.GetByIdAsync(id);

            if (role == null)
                return (false, null, "Rol no encontrado");

            return (true, MapToDto(role), null);
        }

        public async Task<(bool Success, RoleDto? Role, TipoError Error, string? ErrorMessage)> CreateAsync(RoleDto roleDto)
        {
            ArgumentNullException.ThrowIfNull(roleDto);

            var nombre = roleDto.Name?.Trim();
            if (string.IsNullOrEmpty(nombre))
                return (false, null, TipoError.Validacion, MensajesAdministracion.RolSinNombre);
            if (await _roleRepository.GetByRoleAsync(nombre) != null)
                return (false, null, TipoError.Conflicto, MensajesAdministracion.RolRepetido);

            var (creado, rol) = await _roleRepository.CreateAsync(new ApplicationRole
            {
                Name = nombre,
                Description = roleDto.Description?.Trim() ?? ""
            });
            if (!creado || rol == null)
            {
                // Otra petición lo creó entre el control y el alta.
                return await _roleRepository.GetByRoleAsync(nombre) != null
                    ? (false, null, TipoError.Conflicto, MensajesAdministracion.RolRepetido)
                    : (false, null, TipoError.Validacion, MensajesAdministracion.RolNoGuardado);
            }

            return (true, MapToDto(rol), TipoError.Ninguno, null);
        }

        public async Task<(bool Success, RoleDto? Role, TipoError Error, string? ErrorMessage)> UpdateAsync(string id, RoleDto roleDto)
        {
            ArgumentNullException.ThrowIfNull(roleDto);

            var role = string.IsNullOrEmpty(id) ? null : await _roleRepository.GetByIdAsync(id);
            if (role == null)
                return (false, null, TipoError.NoEncontrado, MensajesAdministracion.RolNoEncontrado);

            var nombre = roleDto.Name?.Trim();
            if (string.IsNullOrEmpty(nombre))
                return (false, null, TipoError.Validacion, MensajesAdministracion.RolSinNombre);

            // Un rol del sistema no cambia de nombre, ni siquiera de mayúsculas: [Authorize] compara el nombre exacto.
            if (EsDelSistema(role.Name) && !string.Equals(nombre, role.Name, StringComparison.Ordinal))
                return (false, null, TipoError.Conflicto, MensajesAdministracion.RolDelSistema);

            if (!string.Equals(nombre, role.Name, StringComparison.OrdinalIgnoreCase))
            {
                var otro = await _roleRepository.GetByRoleAsync(nombre);
                if (otro != null && otro.Id != role.Id)
                    return (false, null, TipoError.Conflicto, MensajesAdministracion.RolRepetido);
            }

            role.Name = nombre;
            if (roleDto.Description != null)
                role.Description = roleDto.Description.Trim();

            if (!await _roleRepository.UpdateAsync(role))
            {
                // Otra petición tomó el nombre entre el control y la edición.
                var otro = await _roleRepository.GetByRoleAsync(nombre);
                return otro != null && otro.Id != role.Id
                    ? (false, null, TipoError.Conflicto, MensajesAdministracion.RolRepetido)
                    : (false, null, TipoError.Validacion, MensajesAdministracion.RolNoGuardado);
            }

            return (true, MapToDto(role), TipoError.Ninguno, null);
        }

        public async Task<(bool Success, TipoError Error, string? ErrorMessage)> DeleteAsync(string id)
        {
            var role = string.IsNullOrEmpty(id) ? null : await _roleRepository.GetByIdAsync(id);
            if (role == null)
                return (false, TipoError.NoEncontrado, MensajesAdministracion.RolNoEncontrado);

            if (EsDelSistema(role.Name))
                return (false, TipoError.Conflicto, MensajesAdministracion.RolDelSistema);

            var usuarios = await _roleRepository.ContarUsuariosAsync(role.Id);
            if (usuarios > 0)
                return (false, TipoError.Conflicto, MensajesAdministracion.RolConUsuarios(usuarios));

            if (!await _roleRepository.DeleteAsync(role.Id))
                return (false, TipoError.Validacion, MensajesAdministracion.RolNoBorrado);

            return (true, TipoError.Ninguno, null);
        }

        private static RoleDto MapToDto(ApplicationRole role)
        {
            return new RoleDto
            {
                Id = role.Id,
                Name = role.Name,
                Description = role.Description,
            };
        }
    }
}
