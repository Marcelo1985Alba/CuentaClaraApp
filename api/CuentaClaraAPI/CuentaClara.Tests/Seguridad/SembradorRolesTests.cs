using CuentaClara.Application.Clientes;
using CuentaClara.Domain.Entities;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Infrastructure.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace CuentaClara.Tests.Seguridad
{
    /// <summary>SembradorRoles (SPEC 06, B4) con Identity sobre EF Core InMemory.</summary>
    public class SembradorRolesTests : IDisposable
    {
        private const string DescripcionAdmin = "Administra usuarios, roles y el plan de cuentas, y borra liquidaciones.";
        private const string DescripcionCliente = "Importa, revisa y descarga liquidaciones.";

        private readonly ServiceProvider _servicios;

        public SembradorRolesTests()
        {
            // Una base InMemory por test, con Identity configurado como en Program.cs (AppUser + AppUserRole).
            var nombreBase = $"roles-{Guid.NewGuid()}";
            var servicios = new ServiceCollection();
            servicios.AddLogging();
            servicios.AddScoped<IContextoCliente>(_ => ContextoCliente.Sistema());
            servicios.AddDbContext<ApplicationDbContext>(o => o.UseInMemoryDatabase(nombreBase));
            servicios.AddIdentityCore<AppUser>()
                .AddRoles<AppUserRole>()
                .AddEntityFrameworkStores<ApplicationDbContext>();
            _servicios = servicios.BuildServiceProvider();
        }

        public void Dispose() => _servicios.Dispose();

        /// <summary>Corre el sembrador en un scope propio, como Program.cs al arrancar.</summary>
        private async Task SembrarAsync()
        {
            using var scope = _servicios.CreateScope();
            await SembradorRoles.SembrarAsync(scope.ServiceProvider.GetRequiredService<RoleManager<AppUserRole>>());
        }

        /// <summary>Los roles guardados, leídos con un contexto nuevo.</summary>
        private List<AppUserRole> RolesGuardados()
        {
            using var scope = _servicios.CreateScope();
            var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            return contexto.Set<AppUserRole>().AsNoTracking().OrderBy(r => r.Name).ToList();
        }

        [Fact]
        public async Task CreaAdminYClienteConSuDescription()
        {
            await SembrarAsync();

            var roles = RolesGuardados();
            Assert.Collection(roles,
                admin =>
                {
                    Assert.Equal(NombresRoles.Admin, admin.Name);
                    Assert.Equal("ADMIN", admin.NormalizedName);
                    Assert.Equal(DescripcionAdmin, admin.Description);
                },
                cliente =>
                {
                    Assert.Equal(NombresRoles.Cliente, cliente.Name);
                    Assert.Equal("CLIENTE", cliente.NormalizedName);
                    Assert.Equal(DescripcionCliente, cliente.Description);
                });
        }

        [Fact]
        public async Task UnaSegundaCorridaNoDuplica()
        {
            await SembrarAsync();
            var primera = RolesGuardados().ToDictionary(r => r.Name!, r => r.Id);

            await SembrarAsync();

            var segunda = RolesGuardados();
            Assert.Equal(2, segunda.Count);
            // Los mismos roles, con los mismos Id: no se recrearon.
            Assert.All(segunda, r => Assert.Equal(primera[r.Name!], r.Id));
        }

        [Fact]
        public async Task SiAdminYaExistiaNoLoDuplicaNiLoModifica()
        {
            // Admin creado a mano antes del SPEC 06, con otro Id y otra Description.
            using (var scope = _servicios.CreateScope())
            {
                var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<AppUserRole>>();
                var creado = await roleManager.CreateAsync(new AppUserRole
                {
                    Id = "admin-a-mano",
                    Name = "Admin",
                    Description = "Creado a mano",
                });
                Assert.True(creado.Succeeded);
            }

            await SembrarAsync();

            var roles = RolesGuardados();
            Assert.Equal(2, roles.Count);
            var admin = Assert.Single(roles, r => r.Name == NombresRoles.Admin);
            Assert.Equal("admin-a-mano", admin.Id);
            Assert.Equal("Creado a mano", admin.Description);
            var cliente = Assert.Single(roles, r => r.Name == NombresRoles.Cliente);
            Assert.Equal(DescripcionCliente, cliente.Description);
        }

        [Fact]
        public async Task NoAsignaRolesALosUsuarios()
        {
            string idUsuario;
            using (var scope = _servicios.CreateScope())
            {
                var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
                var usuario = new AppUser
                {
                    UserName = "qa.usuario",
                    Email = "qa.usuario@example.com",
                    FirstName = "QA",
                    LastName = "Usuario",
                    ImageUrl = "",
                };
                Assert.True((await userManager.CreateAsync(usuario)).Succeeded);
                idUsuario = usuario.Id;
            }

            await SembrarAsync();

            using (var scope = _servicios.CreateScope())
            {
                var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
                var usuario = await userManager.FindByIdAsync(idUsuario);
                Assert.NotNull(usuario);
                Assert.Empty(await userManager.GetRolesAsync(usuario));

                var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                Assert.Empty(contexto.UserRoles);
            }
        }
    }
}
