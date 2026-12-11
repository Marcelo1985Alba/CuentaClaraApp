using CuentaClara.Domain.Entities;
using CuentaClara.Infrastructure.Security;
using Xunit;

namespace CuentaClara.Tests.Administracion
{
    /// <summary>Primer administrador desde AdminInicial:* (SPEC 08, D4).</summary>
    public class SembradorAdminTests : IdentityEnMemoria
    {
        [Fact]
        public async Task Crea_el_admin_con_la_clave_y_el_rol()
        {
            using (var s = Nuevos())
            {
                var resultado = await SembradorAdmin.SembrarAsync(s.UserManager, "admin.inicial", "admin@example.com", ClaveValida);
                Assert.Equal(EstadoSembradoAdmin.Creado, resultado.Estado);
            }

            using var v = Nuevos();
            var admin = await v.UserManager.FindByNameAsync("admin.inicial");
            Assert.NotNull(admin);
            Assert.Equal("admin@example.com", admin.Email);
            Assert.True(await v.UserManager.CheckPasswordAsync(admin, ClaveValida));
            Assert.Equal(new[] { NombresRoles.Admin }, await v.UserManager.GetRolesAsync(admin));
        }

        [Theory]
        [InlineData(null, "admin@example.com", ClaveValida)]
        [InlineData("admin.inicial", "", ClaveValida)]
        [InlineData("admin.inicial", "admin@example.com", "")]
        [InlineData("  ", "admin@example.com", ClaveValida)]
        public async Task Sin_configuracion_completa_no_hace_nada(string? usuario, string? email, string? clave)
        {
            using var s = Nuevos();
            var resultado = await SembradorAdmin.SembrarAsync(s.UserManager, usuario, email, clave);

            Assert.Equal(EstadoSembradoAdmin.SinConfiguracion, resultado.Estado);
            Assert.Empty(s.UserManager.Users);
        }

        [Fact]
        public async Task Si_ya_hay_un_admin_no_crea_otro()
        {
            await CrearUsuarioAsync("admin.existente", roles: NombresRoles.Admin);

            using var s = Nuevos();
            var resultado = await SembradorAdmin.SembrarAsync(s.UserManager, "admin.inicial", "admin@example.com", ClaveValida);

            Assert.Equal(EstadoSembradoAdmin.YaHayAdmin, resultado.Estado);
            Assert.Null(await s.UserManager.FindByNameAsync("admin.inicial"));
        }

        [Fact]
        public async Task No_toca_un_usuario_existente_con_ese_nombre()
        {
            var id = await CrearUsuarioAsync("admin.inicial", email: "otro@example.com", roles: NombresRoles.Cliente);

            using (var s = Nuevos())
            {
                var resultado = await SembradorAdmin.SembrarAsync(s.UserManager, "admin.inicial", "admin@example.com", ClaveValida);
                Assert.Equal(EstadoSembradoAdmin.UsuarioExistente, resultado.Estado);
            }

            Assert.Equal(new[] { NombresRoles.Cliente }, await RolesDeAsync(id));
        }

        [Fact]
        public async Task No_toca_un_usuario_existente_con_ese_email()
        {
            var id = await CrearUsuarioAsync("otro.usuario", email: "admin@example.com");

            using (var s = Nuevos())
            {
                var resultado = await SembradorAdmin.SembrarAsync(s.UserManager, "admin.inicial", "admin@example.com", ClaveValida);
                Assert.Equal(EstadoSembradoAdmin.UsuarioExistente, resultado.Estado);
            }

            Assert.Empty(await RolesDeAsync(id));
        }

        [Fact]
        public async Task Una_clave_invalida_devuelve_los_errores_sin_lanzar_ni_crear_el_usuario()
        {
            using var s = Nuevos();
            var resultado = await SembradorAdmin.SembrarAsync(s.UserManager, "admin.inicial", "admin@example.com", "abc");

            Assert.Equal(EstadoSembradoAdmin.Rechazado, resultado.Estado);
            Assert.NotEmpty(resultado.Errores);
            Assert.DoesNotContain(resultado.Errores, e => e.Contains("abc"));
            Assert.Null(await s.UserManager.FindByNameAsync("admin.inicial"));
        }

        [Fact]
        public async Task Correrlo_dos_veces_no_duplica()
        {
            using (var s = Nuevos())
                Assert.Equal(EstadoSembradoAdmin.Creado,
                    (await SembradorAdmin.SembrarAsync(s.UserManager, "admin.inicial", "admin@example.com", ClaveValida)).Estado);

            using (var s = Nuevos())
                Assert.Equal(EstadoSembradoAdmin.YaHayAdmin,
                    (await SembradorAdmin.SembrarAsync(s.UserManager, "admin.inicial", "admin@example.com", ClaveValida)).Estado);

            using var v = Nuevos();
            Assert.Single(v.UserManager.Users);
        }
    }
}
