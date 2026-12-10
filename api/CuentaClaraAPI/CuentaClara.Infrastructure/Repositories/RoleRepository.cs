using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    public class RoleRepository : IRoleRepository
    {
        private readonly RoleManager<AppUserRole> _roleManager;
        private readonly ApplicationDbContext _context;

        public RoleRepository(RoleManager<AppUserRole> roleManager, ApplicationDbContext context)
        {
            _roleManager = roleManager;
            _context = context;
        }

        public async Task<(bool Succeeded, ApplicationRole? applicationRole)> CreateAsync(ApplicationRole role)
        {
            var appRole = new AppUserRole
            {
                Name = role.Name,
                Description = role.Description ?? string.Empty,
            };

            // RoleManager valida el nombre (vacío o repetido) con DescriptorErroresIdentity.
            var result = await _roleManager.CreateAsync(appRole);
            return (result.Succeeded, result.Succeeded ? MapToDomainModel(appRole) : null);
        }

        public async Task<bool> DeleteAsync(string id)
        {
            var role = await _roleManager.FindByIdAsync(id);
            if (role == null) return false;

            var result = await _roleManager.DeleteAsync(role);
            return result.Succeeded;
        }

        public async Task<IEnumerable<ApplicationRole>> GetAllAsync()
        {
            var roles = await _roleManager.Roles.AsNoTracking().ToListAsync();
            return roles.Select(MapToDomainModel).ToList();
        }

        public async Task<IReadOnlyList<RolResumen>> ListarResumenAsync(int maxUsuarios)
        {
            // Una sola consulta SQL (SPEC 07, B8): la cantidad con COUNT y los primeros usuarios con ROW_NUMBER
            // por rol, sin importar cuántos usuarios haya.
            var filas = await _context.Roles
                .AsNoTracking()
                .OrderBy(r => r.Name)
                .Select(r => new
                {
                    r.Id,
                    r.Name,
                    r.Description,
                    Cantidad = _context.UserRoles.Count(ur => ur.RoleId == r.Id),
                    Usuarios = _context.UserRoles
                        .Where(ur => ur.RoleId == r.Id)
                        .Join(_context.Users, ur => ur.UserId, u => u.Id, (ur, u) => u)
                        .OrderBy(u => u.FirstName)
                        .ThenBy(u => u.LastName)
                        .ThenBy(u => u.Id)
                        .Take(maxUsuarios)
                        .Select(u => new { u.Id, u.FirstName, u.LastName, u.ImageUrl })
                        .ToList()
                })
                .ToListAsync();

            return filas.Select(r => new RolResumen
            {
                Id = r.Id,
                Name = r.Name ?? string.Empty,
                Description = r.Description ?? string.Empty,
                CantidadUsuarios = r.Cantidad,
                Usuarios = r.Usuarios
                    .Select(u => new UsuarioMiniatura(u.Id, u.FirstName, u.LastName, u.ImageUrl))
                    .ToList()
            }).ToList();
        }

        public async Task<int> ContarUsuariosAsync(string id)
        {
            return await _context.UserRoles.CountAsync(ur => ur.RoleId == id);
        }

        public async Task<ApplicationRole?> GetByIdAsync(string id)
        {
            var appUser = await _roleManager.FindByIdAsync(id);
            return appUser != null ? MapToDomainModel(appUser) : null;
        }

        private static ApplicationRole MapToDomainModel(AppUserRole appRole)
        {
            return new ApplicationRole
            {
                Id = appRole.Id,
                Name = appRole.Name ?? string.Empty,
                Description = appRole.Description,
            };
        }

        public async Task<ApplicationRole?> GetByRoleAsync(string role)
        {
            var appUser = await _roleManager.FindByNameAsync(role);
            return appUser != null ? MapToDomainModel(appUser) : null;
        }

        public async Task<bool> UpdateAsync(ApplicationRole role)
        {
            var appRole = await _roleManager.FindByIdAsync(role.Id);
            if (appRole == null) return false;

            appRole.Name = role.Name;
            appRole.Description = role.Description ?? string.Empty;

            // UpdateAsync valida el nombre (repetido) y actualiza NormalizedName.
            var result = await _roleManager.UpdateAsync(appRole);
            return result.Succeeded;
        }
    }
}
