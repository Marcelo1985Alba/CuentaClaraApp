using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Role;
using CuentaClara.Domain.Entities;

namespace CuentaClara.Tests.Administracion
{
    /// <summary>
    /// Resumen de roles (SPEC 07, B8) y reglas de roles (B9) con RoleService, RoleRepository e Identity sobre InMemory.
    /// Que el resumen sea una sola consulta SQL lo verifica la medición contra SQL Server (docs/rendimiento/volumen.md).
    /// </summary>
    public class RolesServiceTests : IdentityEnMemoria
    {
        private const string Admin = NombresRoles.Admin;
        private const string Cliente = NombresRoles.Cliente;

        private async Task<List<RolResumenDto>> ResumenAsync()
        {
            using var s = Nuevos();
            var resultado = await s.RoleService.ListarResumenAsync();
            Assert.True(resultado.Success);
            return resultado.Roles;
        }

        // ---------- Resumen (B8) ----------

        [Fact]
        public async Task Resumen_TraeCantidadHasta5UsuariosPorNombreYDelSistema()
        {
            await CrearRolAsync("Auditor", "Revisa sin tocar");
            await CrearUsuarioAsync("admin1", "Zoe", "Admin", imageUrl: "https://example.com/zoe.png", roles: [Admin]);
            var nombres = new[] { "Hugo", "Bea", "Ivan", "Ana", "Dani", "Carla", "Facu" };
            foreach (var nombre in nombres)
                await CrearUsuarioAsync($"cliente.{nombre.ToLowerInvariant()}", nombre, "Cliente", roles: [Cliente]);

            var roles = await ResumenAsync();

            Assert.Equal(new[] { Admin, "Auditor", Cliente }, roles.Select(r => r.Name));

            var admin = roles.Single(r => r.Name == Admin);
            Assert.True(admin.DelSistema);
            Assert.Equal(1, admin.CantidadUsuarios);
            var zoe = Assert.Single(admin.Usuarios);
            Assert.Equal("Zoe Admin", zoe.Nombre);
            Assert.Equal("https://example.com/zoe.png", zoe.ImageUrl);

            var cliente = roles.Single(r => r.Name == Cliente);
            Assert.True(cliente.DelSistema);
            Assert.Equal(7, cliente.CantidadUsuarios);
            Assert.Equal(new[] { "Ana Cliente", "Bea Cliente", "Carla Cliente", "Dani Cliente", "Facu Cliente" },
                cliente.Usuarios.Select(u => u.Nombre));
            Assert.All(cliente.Usuarios, u => Assert.Null(u.ImageUrl)); // "" pasa a null: el front muestra iniciales

            var auditor = roles.Single(r => r.Name == "Auditor");
            Assert.False(auditor.DelSistema);
            Assert.Equal(0, auditor.CantidadUsuarios);
            Assert.Empty(auditor.Usuarios);
            Assert.Equal("Revisa sin tocar", auditor.Description);
        }

        // ---------- Borrar (B9) ----------

        [Theory]
        [InlineData(NombresRoles.Admin)]
        [InlineData(NombresRoles.Cliente)]
        public async Task Borrar_UnRolDelSistemaEsConflicto(string nombre)
        {
            var id = await IdDeRolAsync(nombre);
            using var s = Nuevos();

            var resultado = await s.RoleService.DeleteAsync(id);

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("Admin y Cliente son roles del sistema: no se pueden borrar ni renombrar.", resultado.ErrorMessage);
            Assert.NotNull(await s.RoleManager.FindByIdAsync(id));
        }

        [Fact]
        public async Task Borrar_UnRolConUsuariosEsConflictoConLaCantidad()
        {
            var id = await CrearRolAsync("Auditor");
            await CrearUsuarioAsync("uno", roles: ["Auditor"]);
            await CrearUsuarioAsync("dos", roles: ["Auditor"]);
            using var s = Nuevos();

            var resultado = await s.RoleService.DeleteAsync(id);

            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("El rol tiene 2 usuarios. Quitáselo antes de borrarlo.", resultado.ErrorMessage);
        }

        [Fact]
        public async Task Borrar_UnRolConUnSoloUsuarioUsaElSingular()
        {
            var id = await CrearRolAsync("Auditor");
            await CrearUsuarioAsync("uno", roles: ["Auditor"]);
            using var s = Nuevos();

            var resultado = await s.RoleService.DeleteAsync(id);

            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("El rol tiene 1 usuario. Quitáselo antes de borrarlo.", resultado.ErrorMessage);
        }

        [Fact]
        public async Task Borrar_UnRolSinUsuariosLoBorra()
        {
            var id = await CrearRolAsync("Temporal");
            using var s = Nuevos();

            var resultado = await s.RoleService.DeleteAsync(id);

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Null(await s.RoleManager.FindByIdAsync(id));
        }

        [Fact]
        public async Task Borrar_UnRolInexistenteEsNoEncontrado()
        {
            using var s = Nuevos();
            Assert.Equal(TipoError.NoEncontrado, (await s.RoleService.DeleteAsync("no-existe")).Error);
        }

        // ---------- Crear y editar (B9) ----------

        [Fact]
        public async Task Editar_RenombrarAdminEsConflictoYCambiarSoloLaDescripcionFunciona()
        {
            var id = await IdDeRolAsync(Admin);

            using (var s = Nuevos())
            {
                var renombrar = await s.RoleService.UpdateAsync(id, new RoleDto { Name = "Administrador", Description = "x" });
                Assert.Equal(TipoError.Conflicto, renombrar.Error);
                Assert.Equal("Admin y Cliente son roles del sistema: no se pueden borrar ni renombrar.", renombrar.ErrorMessage);

                var minusculas = await s.RoleService.UpdateAsync(id, new RoleDto { Name = "admin", Description = "x" });
                Assert.Equal(TipoError.Conflicto, minusculas.Error);
            }

            using (var s = Nuevos())
            {
                var descripcion = await s.RoleService.UpdateAsync(id, new RoleDto { Name = Admin, Description = "Nueva descripción" });
                Assert.True(descripcion.Success, descripcion.ErrorMessage);
                Assert.Equal("Nueva descripción", descripcion.Role!.Description);
            }

            using var lectura = Nuevos();
            var guardado = await lectura.RoleManager.FindByIdAsync(id);
            Assert.Equal(Admin, guardado!.Name);
            Assert.Equal("Nueva descripción", guardado.Description);
        }

        [Fact]
        public async Task Editar_ConElNombreDeOtroRolEsConflicto()
        {
            var id = await CrearRolAsync("Auditor");
            using var s = Nuevos();

            var resultado = await s.RoleService.UpdateAsync(id, new RoleDto { Name = "cliente", Description = "x" });

            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("Ya existe un rol con ese nombre.", resultado.ErrorMessage);
        }

        [Fact]
        public async Task Editar_RenombraUnRolPropioYConservaSusUsuarios()
        {
            var id = await CrearRolAsync("Auditor");
            var usuario = await CrearUsuarioAsync("uno", roles: ["Auditor"]);

            using (var s = Nuevos())
                Assert.True((await s.RoleService.UpdateAsync(id, new RoleDto { Name = "Auditoría", Description = null })).Success);

            Assert.Equal(new[] { "Auditoría" }, await RolesDeAsync(usuario));
            using var lectura = Nuevos();
            Assert.Equal("Rol de prueba", (await lectura.RoleManager.FindByIdAsync(id))!.Description); // null no la cambia
        }

        [Fact]
        public async Task Editar_InexistenteEsNoEncontrado()
        {
            using var s = Nuevos();
            Assert.Equal(TipoError.NoEncontrado,
                (await s.RoleService.UpdateAsync("no-existe", new RoleDto { Name = "x", Description = "x" })).Error);
        }

        [Theory]
        [InlineData("Admin")]
        [InlineData("cliente")]
        public async Task Crear_ConUnNombreRepetidoEsConflicto(string nombre)
        {
            using var s = Nuevos();

            var resultado = await s.RoleService.CreateAsync(new RoleDto { Name = nombre, Description = "x" });

            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("Ya existe un rol con ese nombre.", resultado.ErrorMessage);
        }

        [Fact]
        public async Task Crear_DevuelveElRolConSuId()
        {
            using var s = Nuevos();

            var resultado = await s.RoleService.CreateAsync(new RoleDto { Name = "  Auditor ", Description = null });

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Equal("Auditor", resultado.Role!.Name);
            Assert.Equal("", resultado.Role.Description);
            Assert.NotNull(await s.RoleManager.FindByIdAsync(resultado.Role.Id!));
        }

        [Fact]
        public async Task Crear_SinNombreEsValidacion()
        {
            using var s = Nuevos();
            Assert.Equal(TipoError.Validacion, (await s.RoleService.CreateAsync(new RoleDto { Name = "  " })).Error);
        }
    }
}
