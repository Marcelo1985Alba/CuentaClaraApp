using System.Security.Claims;
using CuentaClara.Application.Clientes;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Infrastructure.Security;
using CuentaClara.Tests.Clientes;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace CuentaClara.Tests.Administracion
{
    /// <summary>
    /// Identity sobre EF Core InMemory con las opciones de Program.cs (contraseña de 8 con dígito, minúscula,
    /// mayúscula y símbolo; email único) y DescriptorErroresIdentity. Una base por instancia; Admin y Cliente
    /// sembrados con SembradorRoles. SPEC 09: hay un cliente activo ("Cliente de pruebas") y otro suspendido; los
    /// servicios corren como un Admin con "Todos los clientes" salvo que se pida otro contexto.
    /// </summary>
    public abstract class IdentityEnMemoria : IDisposable
    {
        protected const string ClaveValida = "Clave.Valida1";
        protected static readonly Guid ClientePruebas = Guid.Parse("5f0c6a2e-2b9e-4c1a-9d3e-0c11e9000009");
        protected const string NombreClientePruebas = "Cliente de pruebas";
        protected static readonly Guid ClienteSuspendido = Guid.Parse("5f0c6a2e-2b9e-4c1a-9d3e-0c11e90000aa");
        protected const string NombreClienteSuspendido = "Cliente suspendido";

        private readonly ServiceProvider _servicios;

        protected IdentityEnMemoria()
        {
            var nombreBase = $"administracion-{Guid.NewGuid()}";
            var servicios = new ServiceCollection();
            servicios.AddLogging();
            servicios.AddScoped(_ => ContextoCliente.DeAdmin(usuarioId: "admin-de-prueba", usuarioNombre: "Admin de prueba (admin)"));
            servicios.AddScoped<IContextoCliente>(sp => sp.GetRequiredService<ContextoCliente>());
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
                .AddErrorDescriber<DescriptorErroresIdentity>()
                .AddDefaultTokenProviders(); // restablecer contraseña (SPEC 09, K2), como en Program.cs
            servicios.AddDataProtection();
            _servicios = servicios.BuildServiceProvider();

            using var scope = _servicios.CreateScope();
            var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            // Antes de guardar nada: InMemory aplica el seed (el plan modelo) solo al crear la base.
            contexto.Database.EnsureCreated();
            SembradorRoles.SembrarAsync(scope.ServiceProvider.GetRequiredService<RoleManager<AppUserRole>>())
                .GetAwaiter().GetResult();

            contexto.Clientes.AddRange(
                new Cliente { Id = ClientePruebas, Nombre = NombreClientePruebas, FechaAltaUtc = DateTime.UtcNow },
                new Cliente { Id = ClienteSuspendido, Nombre = NombreClienteSuspendido, Activo = false, FechaAltaUtc = DateTime.UtcNow, FechaSuspensionUtc = DateTime.UtcNow });
            contexto.SaveChanges();
        }

        public void Dispose() => _servicios.Dispose();

        /// <summary>
        /// Servicios con un scope nuevo (un DbContext nuevo), como en cada request. Con <paramref name="preparar"/>
        /// se ajusta el contexto del cliente antes de crear el DbContext (por ejemplo, otro usuario).
        /// </summary>
        protected Servicios Nuevos(Action<ContextoCliente>? preparar = null)
        {
            var scope = _servicios.CreateScope();
            var proveedor = scope.ServiceProvider;
            var cliente = proveedor.GetRequiredService<ContextoCliente>();
            preparar?.Invoke(cliente);
            var contexto = proveedor.GetRequiredService<ApplicationDbContext>();
            var userManager = proveedor.GetRequiredService<UserManager<AppUser>>();
            var roleManager = proveedor.GetRequiredService<RoleManager<AppUserRole>>();
            var usuarios = new UserRepository(userManager, contexto);
            var roles = new RoleRepository(roleManager, contexto);
            var clientes = new ClienteRepository(contexto);
            var registro = PruebasClientes.Registro(contexto, cliente);
            var notificador = PruebasClientes.Notificador(contexto);
            return new Servicios(scope, contexto, userManager, roleManager, usuarios, roles,
                new UserService(usuarios, roles, new JwtFalso(), clientes, registro, notificador),
                new RoleService(roles))
            {
                ClienteService = new ClienteService(clientes, registro, notificador),
                RegistroService = new RegistroService(new RegistroAccionRepository(contexto))
            };
        }

        /// <summary>
        /// Crea un usuario sin contraseña (sin hashear, para que sea rápido) con esos roles. Devuelve su Id. Si no es
        /// Admin queda en "Cliente de pruebas" (SPEC 09, A1).
        /// </summary>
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
                ClienteId = roles.Contains(NombresRoles.Admin) ? null : ClientePruebas,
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
            public ClienteRepository Clientes => new(Contexto);
            public ClienteService ClienteService { get; init; } = null!;
            public RegistroService RegistroService { get; init; } = null!;

            public void Dispose() => _scope.Dispose();
        }

        /// <summary>Las filas del registro de acciones, en orden.</summary>
        protected List<Domain.Entities.Registro.RegistroAccion> Registro()
        {
            using var s = Nuevos();
            return s.Contexto.RegistroAcciones.AsNoTracking().OrderBy(r => r.Id).ToList();
        }

        /// <summary>Usuario de un cliente (sin rol) con contraseña, para probar el login y el cambio de contraseña.</summary>
        protected async Task<string> CrearUsuarioConClaveAsync(string userName, string clave, Guid? clienteId)
        {
            using var s = Nuevos();
            var usuario = new AppUser
            {
                UserName = userName,
                Email = $"{userName}@example.com",
                FirstName = "Nombre",
                LastName = "Apellido",
                PhoneNumber = "",
                ImageUrl = "",
                ClienteId = clienteId,
            };
            var creado = await s.UserManager.CreateAsync(usuario, clave);
            Assert.True(creado.Succeeded, string.Join(", ", creado.Errors.Select(e => e.Description)));
            return usuario.Id;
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
