using System.Security.Claims;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Entities;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Infrastructure.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace CuentaClara.Tests.Administracion
{
    /// <summary>
    /// Identity sobre EF Core InMemory con las opciones de Program.cs (contraseña de 8 con dígito, minúscula,
    /// mayúscula y símbolo; email único) y DescriptorErroresIdentity. Una base por instancia; Admin y Cliente
    /// sembrados con SembradorRoles.
    /// </summary>
    public abstract class IdentityEnMemoria : IDisposable
    {
        protected const string ClaveValida = "Clave.Valida1";

        private readonly ServiceProvider _servicios;

        protected IdentityEnMemoria()
        {
            var nombreBase = $"administracion-{Guid.NewGuid()}";
            var servicios = new ServiceCollection();
            servicios.AddLogging();
            servicios.AddDbContext<ApplicationDbContext>(o => o.UseInMemoryDatabase(nombreBase));
            servicios.AddIdentityCore<AppUser>(options =>
                {
                    options.Password.RequireDigit = true;
                    options.Password.RequireLowercase = true;
                    options.Password.RequireUppercase = true;
                    options.Password.RequireNonAlphanumeric = true;
                    options.Password.RequiredLength = 8;
                    options.User.RequireUniqueEmail = true;
                })
                .AddRoles<AppUserRole>()
                .AddEntityFrameworkStores<ApplicationDbContext>()
                .AddErrorDescriber<DescriptorErroresIdentity>();
            _servicios = servicios.BuildServiceProvider();

            using var scope = _servicios.CreateScope();
            SembradorRoles.SembrarAsync(scope.ServiceProvider.GetRequiredService<RoleManager<AppUserRole>>())
                .GetAwaiter().GetResult();
        }

        public void Dispose() => _servicios.Dispose();

        /// <summary>Servicios con un scope nuevo (un DbContext nuevo), como en cada request.</summary>
        protected Servicios Nuevos()
        {
            var scope = _servicios.CreateScope();
            var proveedor = scope.ServiceProvider;
            var contexto = proveedor.GetRequiredService<ApplicationDbContext>();
            var userManager = proveedor.GetRequiredService<UserManager<AppUser>>();
            var roleManager = proveedor.GetRequiredService<RoleManager<AppUserRole>>();
            var usuarios = new UserRepository(userManager, contexto);
            var roles = new RoleRepository(roleManager, contexto);
            return new Servicios(scope, contexto, userManager, roleManager, usuarios, roles,
                new UserService(usuarios, roles, new JwtFalso()), new RoleService(roles));
        }

        /// <summary>Crea un usuario sin contraseña (sin hashear, para que sea rápido) con esos roles. Devuelve su Id.</summary>
        protected async Task<string> CrearUsuarioAsync(
            string userName, string firstName = "Nombre", string lastName = "Apellido", string? email = null,
            string? imageUrl = null, params string[] roles)
        {
            using var s = Nuevos();
            var usuario = new AppUser
            {
                UserName = userName,
                Email = email ?? $"{userName}@example.com",
                FirstName = firstName,
                LastName = lastName,
                PhoneNumber = "",
                ImageUrl = imageUrl ?? "",
            };
            var creado = await s.UserManager.CreateAsync(usuario);
            Assert.True(creado.Succeeded, string.Join(", ", creado.Errors.Select(e => e.Description)));
            if (roles.Length > 0)
                Assert.True((await s.UserManager.AddToRolesAsync(usuario, roles)).Succeeded);
            return usuario.Id;
        }

        protected async Task<string> CrearRolAsync(string nombre, string descripcion = "Rol de prueba")
        {
            using var s = Nuevos();
            var rol = new AppUserRole { Name = nombre, Description = descripcion };
            Assert.True((await s.RoleManager.CreateAsync(rol)).Succeeded);
            return rol.Id;
        }

        protected async Task<string> IdDeRolAsync(string nombre)
        {
            using var s = Nuevos();
            return (await s.RoleManager.FindByNameAsync(nombre))!.Id;
        }

        protected async Task<IList<string>> RolesDeAsync(string idUsuario)
        {
            using var s = Nuevos();
            var usuario = await s.UserManager.FindByIdAsync(idUsuario);
            Assert.NotNull(usuario);
            return await s.UserManager.GetRolesAsync(usuario);
        }

        protected sealed class Servicios : IDisposable
        {
            private readonly IServiceScope _scope;

            public Servicios(
                IServiceScope scope, ApplicationDbContext contexto, UserManager<AppUser> userManager,
                RoleManager<AppUserRole> roleManager, UserRepository usuarios, RoleRepository roles,
                UserService userService, RoleService roleService)
            {
                _scope = scope;
                Contexto = contexto;
                UserManager = userManager;
                RoleManager = roleManager;
                Usuarios = usuarios;
                Roles = roles;
                UserService = userService;
                RoleService = roleService;
            }

            public ApplicationDbContext Contexto { get; }
            public UserManager<AppUser> UserManager { get; }
            public RoleManager<AppUserRole> RoleManager { get; }
            public UserRepository Usuarios { get; }
            public RoleRepository Roles { get; }
            public UserService UserService { get; }
            public RoleService RoleService { get; }

            public void Dispose() => _scope.Dispose();
        }

        /// <summary>UserService solo lo usa en el login, que estos tests no prueban.</summary>
        private sealed class JwtFalso : IJwtGenerator
        {
            public string CreateToken(ApplicationUser user) => "token";
            public ClaimsPrincipal ValidateToken(string token) => new();
            public void InvalidateToken(string token) { }
        }
    }
}
