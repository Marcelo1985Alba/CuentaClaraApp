using System.Linq.Expressions;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Apariencia;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    public class UserRepository : IUserRepository
    {
        private readonly UserManager<AppUser> _userManager;
        private readonly ApplicationDbContext _context;

        public UserRepository(UserManager<AppUser> userManager, ApplicationDbContext context)
        {
            _userManager = userManager;
            _context = context;
        }

        public async Task<ApplicationUser?> GetByIdAsync(string id)
        {
            var appUser = await _userManager.FindByIdAsync(id);
            return appUser != null ? await MapToDomainModel(appUser) : null;
        }

        public async Task<ApplicationUser?> GetByEmailAsync(string email)
        {
            var appUser = await _userManager.FindByEmailAsync(email);
            return appUser != null ? await MapToDomainModel(appUser) : null;
        }

        public async Task<ApplicationUser?> GetByUsernameAsync(string username)
        {
            var appUser = await _userManager.FindByNameAsync(username);

            return appUser != null ? await MapToDomainModel(appUser) : null;
        }

        public async Task<(IReadOnlyList<ApplicationUser> Items, int Total)> ListarAsync(
            FiltroUsuarios filtro, CriterioPagina<CampoOrdenUsuarios> pagina)
        {
            var consulta = Filtrar(_context.Users.AsNoTracking(), filtro);

            var total = await consulta.CountAsync();
            if (total == 0 || pagina.Skip >= total)
                return ([], total);

            // Una sola consulta para la página y los roles de sus usuarios (sin N+1, SPEC 07, B5).
            var filas = await Ordenar(consulta, pagina)
                .Skip(pagina.Skip)
                .Take(pagina.Take)
                .Select(u => new
                {
                    u.Id,
                    u.UserName,
                    u.Email,
                    u.PhoneNumber,
                    u.EmailConfirmed,
                    u.PhoneNumberConfirmed,
                    u.TwoFactorEnabled,
                    u.LockoutEnabled,
                    u.AccessFailedCount,
                    u.FirstName,
                    u.LastName,
                    u.ImageUrl,
                    u.ClienteId,
                    ClienteNombre = _context.Clientes.Where(c => c.Id == u.ClienteId).Select(c => c.Nombre).FirstOrDefault(),
                    ClienteAcento = _context.Clientes.Where(c => c.Id == u.ClienteId).Select(c => c.Acento).FirstOrDefault(),
                    u.AparienciaModo,
                    u.AparienciaAcento,
                    u.AparienciaAltoContraste,
                    Roles = _context.UserRoles
                        .Where(ur => ur.UserId == u.Id)
                        .Join(_context.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => r.Name!)
                        .OrderBy(nombre => nombre)
                        .ToList()
                })
                .ToListAsync();

            var usuarios = filas.Select(u => new ApplicationUser
            {
                Id = u.Id,
                UserName = u.UserName ?? string.Empty,
                Email = u.Email ?? string.Empty,
                PhoneNumber = u.PhoneNumber ?? string.Empty,
                EmailConfirmed = u.EmailConfirmed,
                PhoneNumberConfirmed = u.PhoneNumberConfirmed,
                TwoFactorEnabled = u.TwoFactorEnabled,
                LockoutEnabled = u.LockoutEnabled,
                AccessFailedCount = u.AccessFailedCount,
                FirstName = u.FirstName,
                LastName = u.LastName,
                ImageUrl = u.ImageUrl,
                ClienteId = u.ClienteId,
                ClienteNombre = u.ClienteNombre,
                ClienteAcento = u.ClienteAcento,
                AparienciaModo = u.AparienciaModo,
                AparienciaAcento = u.AparienciaAcento,
                AparienciaAltoContraste = u.AparienciaAltoContraste,
                Roles = u.Roles
            }).ToList();

            return (usuarios, total);
        }

        public async Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> CreateAsync(ApplicationUser user, string password)
        {
            var appUser = new AppUser
            {
                UserName = user.UserName,
                Email = user.Email,
                FirstName = user.FirstName,
                LastName = user.LastName,
                PhoneNumber = user.PhoneNumber,
                ImageUrl = user.ImageUrl ?? string.Empty,
                ClienteId = user.ClienteId
            };

            var result = await _userManager.CreateAsync(appUser, password);
            if (!result.Succeeded)
                return (false, Errores(result));

            var roles = (user.Roles ?? []).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (roles.Count > 0)
            {
                var resultRoles = await _userManager.AddToRolesAsync(appUser, roles);
                if (!resultRoles.Succeeded)
                {
                    // No dejar un usuario sin los roles pedidos: se borra y se devuelven los errores.
                    await _userManager.DeleteAsync(appUser);
                    return (false, Errores(resultRoles));
                }
            }

            user.Id = appUser.Id;
            user.Roles = roles;
            return (true, []);
        }

        public async Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> UpdateAsync(ApplicationUser user)
        {
            var appUser = await _userManager.FindByIdAsync(user.Id);
            if (appUser == null)
                return (false, [new ErrorUsuario("UsuarioNoEncontrado", "Usuario no encontrado.")]);

            appUser.FirstName = user.FirstName;
            appUser.LastName = user.LastName;
            appUser.PhoneNumber = user.PhoneNumber;
            appUser.ImageUrl = user.ImageUrl ?? string.Empty;
            appUser.Email = user.Email;
            appUser.ClienteId = user.ClienteId;

            // UpdateAsync valida el email (único) y actualiza NormalizedEmail.
            var result = await _userManager.UpdateAsync(appUser);
            if (!result.Succeeded)
                return (false, Errores(result));

            // Los roles quedan exactamente como user.Roles (el servicio pasa los actuales si no cambian).
            var rolesNuevos = (user.Roles ?? []).ToList();
            var rolesActuales = await _userManager.GetRolesAsync(appUser);
            var rolesToAdd = rolesNuevos.Except(rolesActuales, StringComparer.OrdinalIgnoreCase).ToList();
            var rolesToRemove = rolesActuales.Except(rolesNuevos, StringComparer.OrdinalIgnoreCase).ToList();
            if (rolesToAdd.Count > 0)
            {
                var resultAddRoles = await _userManager.AddToRolesAsync(appUser, rolesToAdd);
                if (!resultAddRoles.Succeeded)
                    return (false, Errores(resultAddRoles));
            }
            if (rolesToRemove.Count > 0)
            {
                var resultRemoveRoles = await _userManager.RemoveFromRolesAsync(appUser, rolesToRemove);
                if (!resultRemoveRoles.Succeeded)
                    return (false, Errores(resultRemoveRoles));
            }

            return (true, []);
        }

        public async Task<bool> DeleteAsync(string id)
        {
            var appUser = await _userManager.FindByIdAsync(id);
            if (appUser == null) return false;

            var result = await _userManager.DeleteAsync(appUser);
            return result.Succeeded;
        }

        public async Task<bool> CheckPasswordAsync(ApplicationUser user, string password)
        {
            var appUser = await _userManager.FindByIdAsync(user.Id);
            if (appUser == null) return false;

            return await _userManager.CheckPasswordAsync(appUser, password);
        }

        public async Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> CambiarClaveAsync(
            string id, string claveActual, string claveNueva)
        {
            var appUser = await _userManager.FindByIdAsync(id);
            if (appUser == null)
                return (false, [new ErrorUsuario("UsuarioNoEncontrado", "Usuario no encontrado.")]);

            var result = await _userManager.ChangePasswordAsync(appUser, claveActual, claveNueva);
            return result.Succeeded ? (true, []) : (false, Errores(result));
        }

        public async Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> RestablecerClaveAsync(string id, string claveNueva)
        {
            var appUser = await _userManager.FindByIdAsync(id);
            if (appUser == null)
                return (false, [new ErrorUsuario("UsuarioNoEncontrado", "Usuario no encontrado.")]);

            // Con el token, Identity valida la clave nueva antes de cambiarla: si no cumple, la anterior queda.
            var token = await _userManager.GeneratePasswordResetTokenAsync(appUser);
            var result = await _userManager.ResetPasswordAsync(appUser, token, claveNueva);
            return result.Succeeded ? (true, []) : (false, Errores(result));
        }

        public async Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> ActualizarPerfilAsync(
            string id, string firstName, string lastName, string phoneNumber, string imageUrl)
        {
            var appUser = await _userManager.FindByIdAsync(id);
            if (appUser == null)
                return (false, [new ErrorUsuario("UsuarioNoEncontrado", "Usuario no encontrado.")]);

            appUser.FirstName = firstName;
            appUser.LastName = lastName;
            appUser.PhoneNumber = phoneNumber;
            appUser.ImageUrl = imageUrl;

            var result = await _userManager.UpdateAsync(appUser);
            return result.Succeeded ? (true, []) : (false, Errores(result));
        }

        public async Task<(bool Succeeded, IReadOnlyList<ErrorUsuario> Errores)> GuardarAparienciaAsync(
            string id, ModoApariencia modo, Acento? acento, bool? altoContraste)
        {
            var appUser = await _userManager.FindByIdAsync(id);
            if (appUser == null)
                return (false, [new ErrorUsuario("UsuarioNoEncontrado", "Usuario no encontrado.")]);

            appUser.AparienciaModo = modo;
            appUser.AparienciaAcento = acento;
            appUser.AparienciaAltoContraste = altoContraste;

            var result = await _userManager.UpdateAsync(appUser);
            return result.Succeeded ? (true, []) : (false, Errores(result));
        }

        public async Task<int> ContarEnRolAsync(string rol)
        {
            var normalizado = _userManager.NormalizeName(rol);
            return await _context.UserRoles
                .Join(_context.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => r.NormalizedName)
                .CountAsync(nombre => nombre == normalizado);
        }

        // ---------- Consultas de la lista (SPEC 07, B5) ----------

        /// <summary>Búsqueda con LIKE en usuario, nombre, apellido y email, y filtros por rol (o sin rol) y por cliente (o sin cliente).</summary>
        private IQueryable<AppUser> Filtrar(IQueryable<AppUser> consulta, FiltroUsuarios filtro)
        {
            if (filtro.SinCliente)
                consulta = consulta.Where(u => u.ClienteId == null);
            else if (filtro.ClienteId is { } clienteId)
                consulta = consulta.Where(u => u.ClienteId == clienteId);

            if (!string.IsNullOrEmpty(filtro.Busqueda))
            {
                var patron = PatronLike.Contiene(filtro.Busqueda);
                consulta = consulta.Where(u =>
                    EF.Functions.Like(u.UserName!, patron, PatronLike.Escape)
                    || EF.Functions.Like(u.FirstName, patron, PatronLike.Escape)
                    || EF.Functions.Like(u.LastName, patron, PatronLike.Escape)
                    || EF.Functions.Like(u.Email!, patron, PatronLike.Escape));
            }

            if (filtro.SinRol)
            {
                consulta = consulta.Where(u => !_context.UserRoles.Any(ur => ur.UserId == u.Id));
            }
            else if (!string.IsNullOrEmpty(filtro.Rol))
            {
                var normalizado = _userManager.NormalizeName(filtro.Rol);
                consulta = consulta.Where(u => _context.UserRoles.Any(ur =>
                    ur.UserId == u.Id
                    && _context.Roles.Any(r => r.Id == ur.RoleId && r.NormalizedName == normalizado)));
            }

            return consulta;
        }

        /// <summary>Orden de la lista blanca, con Id como desempate en la misma dirección (orden estable para Skip).</summary>
        private static IQueryable<AppUser> Ordenar(IQueryable<AppUser> consulta, CriterioPagina<CampoOrdenUsuarios> pagina)
        {
            return pagina.Campo switch
            {
                CampoOrdenUsuarios.Nombre => pagina.Descendente
                    ? consulta.OrderByDescending(u => u.FirstName).ThenByDescending(u => u.LastName).ThenByDescending(u => u.Id)
                    : consulta.OrderBy(u => u.FirstName).ThenBy(u => u.LastName).ThenBy(u => u.Id),
                CampoOrdenUsuarios.Usuario => OrdenarPor(consulta, u => u.UserName, pagina.Descendente),
                CampoOrdenUsuarios.Email => OrdenarPor(consulta, u => u.Email, pagina.Descendente),
                _ => throw new ArgumentOutOfRangeException(nameof(pagina), pagina.Campo, "Campo de orden no previsto.")
            };
        }

        private static IQueryable<AppUser> OrdenarPor<TClave>(
            IQueryable<AppUser> consulta, Expression<Func<AppUser, TClave>> clave, bool descendente)
        {
            return descendente
                ? consulta.OrderByDescending(clave).ThenByDescending(u => u.Id)
                : consulta.OrderBy(clave).ThenBy(u => u.Id);
        }

        private static List<ErrorUsuario> Errores(IdentityResult resultado) =>
            resultado.Errors.Select(e => new ErrorUsuario(e.Code, e.Description)).ToList();

        private async Task<ApplicationUser> MapToDomainModel(AppUser appUser)
        {
            var roles = await _userManager.GetRolesAsync(appUser);
            // El color del cliente (SPEC 12, E3) sale en la misma consulta que el nombre: el login y /me no suman consultas.
            var cliente = appUser.ClienteId is { } clienteId
                ? await _context.Clientes.AsNoTracking().Where(c => c.Id == clienteId).Select(c => new { c.Nombre, c.Activo, c.Acento }).FirstOrDefaultAsync()
                : null;
            return new ApplicationUser
            {
                Id = appUser.Id,
                UserName = appUser.UserName ?? string.Empty,
                Email = appUser.Email ?? string.Empty,
                PhoneNumber = appUser.PhoneNumber ?? string.Empty,
                EmailConfirmed = appUser.EmailConfirmed,
                PhoneNumberConfirmed = appUser.PhoneNumberConfirmed,
                TwoFactorEnabled = appUser.TwoFactorEnabled,
                LockoutEnabled = appUser.LockoutEnabled,
                AccessFailedCount = appUser.AccessFailedCount,
                FirstName = appUser.FirstName,
                LastName = appUser.LastName,
                ImageUrl = appUser.ImageUrl,
                ClienteId = appUser.ClienteId,
                ClienteNombre = cliente?.Nombre,
                ClienteActivo = cliente?.Activo ?? false,
                ClienteAcento = cliente?.Acento,
                AparienciaModo = appUser.AparienciaModo,
                AparienciaAcento = appUser.AparienciaAcento,
                AparienciaAltoContraste = appUser.AparienciaAltoContraste,
                Roles = roles
            };
        }
    }
}
