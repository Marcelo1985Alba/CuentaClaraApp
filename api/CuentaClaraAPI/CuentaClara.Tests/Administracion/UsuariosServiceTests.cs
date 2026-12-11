using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs;
using CuentaClara.Domain.Entities;

namespace CuentaClara.Tests.Administracion
{
    /// <summary>
    /// Usuarios paginados con filtro por rol (SPEC 07, B5), alta con roles y errores en español (B6) y
    /// las 3 protecciones de administración (B7), con UserService, UserRepository e Identity sobre InMemory.
    /// </summary>
    public class UsuariosServiceTests : IdentityEnMemoria
    {
        private const string Admin = NombresRoles.Admin;
        private const string Cliente = NombresRoles.Cliente;

        private async Task<(IReadOnlyList<UserDto> Items, int Total)> ListarAsync(ConsultaUsuarios consulta)
        {
            using var s = Nuevos();
            var resultado = await s.UserService.ListarAsync(consulta);
            Assert.True(resultado.Success);
            return (resultado.Pagina.Items, resultado.Pagina.Total);
        }

        private static CreateUserDto Alta(string userName, string? password = ClaveValida, params string[] roles) => new()
        {
            UserName = userName,
            Email = $"{userName}@example.com",
            Password = password!,
            FirstName = "Nuevo",
            LastName = "Usuario",
            PhoneNumber = "",
            ImageUrl = null,
            Roles = roles.ToList(),
            ClienteId = roles.Contains(Admin) ? null : ClientePruebas
        };

        /// <summary>Edición con los datos de prueba; si no es Admin, el usuario sigue en "Cliente de pruebas" (SPEC 09).</summary>
        private static UpdateUserDto Edicion(string[]? roles, string? email = null) => new()
        {
            FirstName = "Editado",
            LastName = "Usuario",
            PhoneNumber = "011 4444-5555",
            ImageUrl = "",
            Email = email,
            Roles = roles,
            ClienteId = roles?.Contains(Admin) == true ? null : ClientePruebas
        };

        // ---------- Lista paginada (B5) ----------

        [Fact]
        public async Task Listar_PaginaConSusRolesYElTotalReal()
        {
            await CrearUsuarioAsync("ana", "Ana", "Alvarez", roles: [Admin, Cliente]);
            await CrearUsuarioAsync("bruno", "Bruno", "Benitez", roles: [Cliente]);
            await CrearUsuarioAsync("carla", "Carla", "Castro");
            await CrearUsuarioAsync("dario", "Dario", "Diaz", roles: [Cliente]);
            await CrearUsuarioAsync("elena", "Elena", "Espinoza");

            var primera = await ListarAsync(new ConsultaUsuarios { Take = 2 });
            var resto = await ListarAsync(new ConsultaUsuarios { Skip = 2, Take = 10 });

            Assert.Equal(5, primera.Total);
            Assert.Equal(new[] { "ana", "bruno" }, primera.Items.Select(u => u.UserName));
            Assert.Equal(new[] { Admin, Cliente }, primera.Items[0].Roles.OrderBy(r => r));
            Assert.Equal(new[] { Cliente }, primera.Items[1].Roles);
            Assert.Equal(new[] { "carla", "dario", "elena" }, resto.Items.Select(u => u.UserName));
            Assert.Empty(resto.Items[0].Roles);
        }

        [Fact]
        public async Task Listar_SinRolDevuelveSoloLosUsuariosSinRoles()
        {
            await CrearUsuarioAsync("ana", roles: [Admin]);
            await CrearUsuarioAsync("bruno", roles: [Cliente]);
            var sinRol1 = await CrearUsuarioAsync("carla");
            var sinRol2 = await CrearUsuarioAsync("dario");

            var (items, total) = await ListarAsync(new ConsultaUsuarios { Rol = "sin-rol" });

            Assert.Equal(2, total);
            Assert.Equal(new[] { sinRol1, sinRol2 }.OrderBy(i => i), items.Select(u => u.Id).OrderBy(i => i));
            Assert.All(items, u => Assert.Empty(u.Roles));
        }

        [Fact]
        public async Task Listar_RolAdminDevuelveSoloAdministradoresConTodosSusRoles()
        {
            var ana = await CrearUsuarioAsync("ana", roles: [Admin, Cliente]);
            var bruno = await CrearUsuarioAsync("bruno", roles: [Admin]);
            await CrearUsuarioAsync("carla", roles: [Cliente]);
            await CrearUsuarioAsync("dario");

            var (items, total) = await ListarAsync(new ConsultaUsuarios { Rol = "Admin" });

            Assert.Equal(2, total);
            Assert.Equal(new[] { ana, bruno }.OrderBy(i => i), items.Select(u => u.Id).OrderBy(i => i));
            Assert.All(items, u => Assert.Contains(Admin, u.Roles));
            Assert.Contains(Cliente, items.Single(u => u.Id == ana).Roles);
        }

        [Fact]
        public async Task Listar_RolClienteNoIncluyeALosSinRolYOtroRolFiltraPorEseRol()
        {
            await CrearUsuarioAsync("ana", roles: [Cliente]);
            await CrearUsuarioAsync("bruno");
            await CrearRolAsync("Auditor");
            var carla = await CrearUsuarioAsync("carla", roles: ["Auditor"]);

            var clientes = await ListarAsync(new ConsultaUsuarios { Rol = "cliente" });
            var auditores = await ListarAsync(new ConsultaUsuarios { Rol = "Auditor" });
            var inexistente = await ListarAsync(new ConsultaUsuarios { Rol = "NoExiste" });

            Assert.Equal("ana", Assert.Single(clientes.Items).UserName);
            Assert.Equal(carla, Assert.Single(auditores.Items).Id);
            Assert.Equal(0, inexistente.Total);
        }

        [Theory]
        [InlineData("PEREZ", "jperez")]
        [InlineData("juli", "jperez")]
        [InlineData("garcia.m", "mgarcia")]
        [InlineData("mgar", "mgarcia")]
        public async Task Listar_BuscaEnUsuarioNombreApellidoYEmailSinDistinguirMayusculas(string busqueda, string esperado)
        {
            await CrearUsuarioAsync("jperez", "Julián", "Perez", "julian@example.com");
            await CrearUsuarioAsync("mgarcia", "María", "Lopez", "garcia.m@example.com");
            await CrearUsuarioAsync("otro", "Otro", "Usuario", "otro@example.com");

            var (items, total) = await ListarAsync(new ConsultaUsuarios { Busqueda = busqueda });

            Assert.Equal(1, total);
            Assert.Equal(esperado, Assert.Single(items).UserName);
        }

        [Fact]
        public async Task Listar_OrdenaPorNombreUsuarioYEmailConDesempateEstable()
        {
            await CrearUsuarioAsync("z.usuario", "Ana", "Zeta", "b@example.com");
            await CrearUsuarioAsync("a.usuario", "Ana", "Alfa", "c@example.com");
            await CrearUsuarioAsync("m.usuario", "Bruno", "Medio", "a@example.com");

            var porNombre = await ListarAsync(new ConsultaUsuarios());
            var porNombreDesc = await ListarAsync(new ConsultaUsuarios { Orden = "-nombre" });
            var porUsuario = await ListarAsync(new ConsultaUsuarios { Orden = "usuario" });
            var porEmail = await ListarAsync(new ConsultaUsuarios { Orden = "email" });

            Assert.Equal(new[] { "a.usuario", "z.usuario", "m.usuario" }, porNombre.Items.Select(u => u.UserName));
            Assert.Equal(new[] { "m.usuario", "z.usuario", "a.usuario" }, porNombreDesc.Items.Select(u => u.UserName));
            Assert.Equal(new[] { "a.usuario", "m.usuario", "z.usuario" }, porUsuario.Items.Select(u => u.UserName));
            Assert.Equal(new[] { "m.usuario", "z.usuario", "a.usuario" }, porEmail.Items.Select(u => u.UserName));
        }

        [Theory]
        [InlineData(0, 201, null)]
        [InlineData(-1, 50, null)]
        [InlineData(0, 50, "telefono")]
        public async Task Listar_PaginadoUOrdenNoValidoLanzaArgumentException(int skip, int take, string? orden)
        {
            using var s = Nuevos();
            await Assert.ThrowsAsync<ArgumentException>(() =>
                s.UserService.ListarAsync(new ConsultaUsuarios { Skip = skip, Take = take, Orden = orden }));
        }

        // ---------- Alta (B6) ----------

        [Fact]
        public async Task Alta_ConRolClienteCreaElUsuarioConEseRol()
        {
            using var s = Nuevos();
            var resultado = await s.UserService.CreateAsync(Alta("nuevo.cliente", roles: [Cliente]));

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Equal(TipoError.Ninguno, resultado.Error);
            var usuario = resultado.User!;
            Assert.False(string.IsNullOrEmpty(usuario.Id));
            Assert.Equal("nuevo.cliente", usuario.UserName);
            Assert.Equal(new[] { Cliente }, usuario.Roles);
            Assert.Equal(new[] { Cliente }, await RolesDeAsync(usuario.Id));
            Assert.True(await s.UserManager.CheckPasswordAsync((await s.UserManager.FindByIdAsync(usuario.Id))!, ClaveValida));
        }

        [Fact]
        public async Task Alta_SinRolesNiTelefonoNiImagenFunciona()
        {
            using var s = Nuevos();
            var dto = Alta("sin.nada");
            dto.PhoneNumber = null;

            var resultado = await s.UserService.CreateAsync(dto);

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Empty(resultado.User!.Roles);
            Assert.Equal("", resultado.User.ImageUrl);
        }

        [Fact]
        public async Task Alta_ConContraseniaAbcDevuelveErroresDeValidacionEnEspanol()
        {
            using var s = Nuevos();
            var resultado = await s.UserService.CreateAsync(Alta("clave.corta", "abc", Cliente));

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Validacion, resultado.Error);
            Assert.Equal("No se pudo crear el usuario.", resultado.ErrorMessage);
            Assert.Contains("La contraseña tiene que tener al menos 8 caracteres.", resultado.Errores);
            Assert.Contains("La contraseña tiene que tener al menos un número.", resultado.Errores);
            Assert.Contains("La contraseña tiene que tener al menos una mayúscula.", resultado.Errores);
            Assert.Contains("La contraseña tiene que tener al menos un símbolo (por ejemplo ! @ # $).", resultado.Errores);
            Assert.DoesNotContain(resultado.Errores, e => e.Contains("Passwords", StringComparison.OrdinalIgnoreCase));
            Assert.Null(await s.UserManager.FindByNameAsync("clave.corta"));
        }

        [Fact]
        public async Task Alta_ConNombreDeUsuarioNoValidoDevuelveElErrorEnEspanol()
        {
            using var s = Nuevos();
            var dto = Alta("con espacio");
            dto.Email = "con.espacio@example.com";

            var resultado = await s.UserService.CreateAsync(dto);

            Assert.Equal(TipoError.Validacion, resultado.Error);
            Assert.Contains(resultado.Errores, e => e.StartsWith("El nombre de usuario 'con espacio' no es válido"));
        }

        [Fact]
        public async Task Alta_ConNombreDeUsuarioExistenteEsConflicto()
        {
            await CrearUsuarioAsync("repetido", email: "uno@example.com");
            using var s = Nuevos();
            var dto = Alta("REPETIDO");
            dto.Email = "otro@example.com";

            var resultado = await s.UserService.CreateAsync(dto);

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("Ya existe un usuario con ese nombre de usuario o email.", resultado.ErrorMessage);
        }

        [Fact]
        public async Task Alta_ConEmailExistenteEsConflicto()
        {
            await CrearUsuarioAsync("primero", email: "compartido@example.com");
            using var s = Nuevos();
            var dto = Alta("segundo");
            dto.Email = "Compartido@Example.com";

            var resultado = await s.UserService.CreateAsync(dto);

            Assert.Equal(TipoError.Conflicto, resultado.Error);
        }

        [Fact]
        public async Task Alta_ConRolInexistenteEsValidacionYNoCreaNada()
        {
            using var s = Nuevos();
            var resultado = await s.UserService.CreateAsync(Alta("con.rol.raro", roles: ["Gerente"]));

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Validacion, resultado.Error);
            Assert.Equal("El rol 'Gerente' no existe.", resultado.ErrorMessage);
            Assert.Null(await s.UserManager.FindByNameAsync("con.rol.raro"));
        }

        // ---------- Edición (B7) ----------

        [Fact]
        public async Task Editar_SinRolesEnElBodyNoCambiaLosRoles()
        {
            var id = await CrearUsuarioAsync("ana", roles: [Cliente]);
            using var s = Nuevos();

            var resultado = await s.UserService.UpdateAsync(id, Edicion(roles: null), "otro");

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Equal(new[] { Cliente }, await RolesDeAsync(id));
            Assert.Equal("Editado", resultado.User!.FirstName);
            Assert.Equal("011 4444-5555", resultado.User.PhoneNumber);
        }

        [Fact]
        public async Task Editar_ConListaVaciaLeQuitaTodosLosRolesYConOtraLosReemplaza()
        {
            var id = await CrearUsuarioAsync("ana", roles: [Cliente]);
            await CrearRolAsync("Auditor");

            using (var s = Nuevos())
                Assert.True((await s.UserService.UpdateAsync(id, Edicion(roles: []), "otro")).Success);
            Assert.Empty(await RolesDeAsync(id));

            using (var s = Nuevos())
                Assert.True((await s.UserService.UpdateAsync(id, Edicion(roles: ["auditor", Cliente]), "otro")).Success);
            Assert.Equal(new[] { "Auditor", Cliente }, (await RolesDeAsync(id)).OrderBy(r => r));
        }

        [Fact]
        public async Task Editar_ConRolInexistenteEsValidacion()
        {
            var id = await CrearUsuarioAsync("ana", roles: [Cliente]);
            using var s = Nuevos();

            var resultado = await s.UserService.UpdateAsync(id, Edicion(roles: ["Gerente"]), "otro");

            Assert.Equal(TipoError.Validacion, resultado.Error);
            Assert.Equal(new[] { Cliente }, await RolesDeAsync(id));
        }

        [Fact]
        public async Task Editar_ConEmailDeOtroUsuarioEsConflicto()
        {
            await CrearUsuarioAsync("ana", email: "ana@example.com");
            var bruno = await CrearUsuarioAsync("bruno", email: "bruno@example.com");
            using var s = Nuevos();

            var resultado = await s.UserService.UpdateAsync(bruno, Edicion(roles: null, email: "ana@example.com"), "otro");

            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("Ya existe un usuario con ese nombre de usuario o email.", resultado.ErrorMessage);
        }

        [Fact]
        public async Task Editar_CambiaElEmail()
        {
            var id = await CrearUsuarioAsync("ana", email: "ana@example.com");
            using (var s = Nuevos())
                Assert.True((await s.UserService.UpdateAsync(id, Edicion(roles: null, email: "ana.nueva@example.com"), "otro")).Success);

            using var lectura = Nuevos();
            Assert.Equal(id, (await lectura.UserManager.FindByEmailAsync("ana.nueva@example.com"))?.Id);
        }

        [Fact]
        public async Task Editar_InexistenteEsNoEncontrado()
        {
            using var s = Nuevos();
            var resultado = await s.UserService.UpdateAsync("no-existe", Edicion(roles: null), "otro");

            Assert.Equal(TipoError.NoEncontrado, resultado.Error);
        }

        // ---------- Protecciones (B7) ----------

        [Fact]
        public async Task Borrar_ElPropioUsuarioEsConflictoYNoLoBorra()
        {
            var yo = await CrearUsuarioAsync("yo", roles: [Admin]);
            await CrearUsuarioAsync("otro.admin", roles: [Admin]);
            using var s = Nuevos();

            // El claim puede traer el Id con otras mayúsculas: SQL Server lo compararía igual.
            var resultado = await s.UserService.DeleteAsync(yo, yo.ToUpperInvariant());

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("No podés borrar tu propio usuario.", resultado.ErrorMessage);
            Assert.NotNull(await s.UserManager.FindByIdAsync(yo));
        }

        [Fact]
        public async Task Editar_QuitarseAdminASiMismoEsConflictoYLosRolesNoCambian()
        {
            var yo = await CrearUsuarioAsync("yo", roles: [Admin, Cliente]);
            await CrearUsuarioAsync("otro.admin", roles: [Admin]);
            using var s = Nuevos();

            var resultado = await s.UserService.UpdateAsync(yo, Edicion(roles: [Cliente]), yo);

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("No podés quitarte el rol de administrador.", resultado.ErrorMessage);
            Assert.Equal(new[] { Admin, Cliente }, (await RolesDeAsync(yo)).OrderBy(r => r));
        }

        [Fact]
        public async Task Editar_QuitarseTodosLosRolesASiMismoTambienEsConflicto()
        {
            var yo = await CrearUsuarioAsync("yo", roles: [Admin]);
            await CrearUsuarioAsync("otro.admin", roles: [Admin]);
            using var s = Nuevos();

            var resultado = await s.UserService.UpdateAsync(yo, Edicion(roles: []), yo);

            Assert.Equal("No podés quitarte el rol de administrador.", resultado.ErrorMessage);
            Assert.Equal(new[] { Admin }, await RolesDeAsync(yo));
        }

        [Fact]
        public async Task Editar_QuitarleAdminAlUltimoAdministradorEsConflicto()
        {
            var unico = await CrearUsuarioAsync("unico.admin", roles: [Admin]);
            using var s = Nuevos();

            var resultado = await s.UserService.UpdateAsync(unico, Edicion(roles: [Cliente]), "otro-usuario");

            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("Tiene que quedar al menos un administrador.", resultado.ErrorMessage);
            Assert.Equal(new[] { Admin }, await RolesDeAsync(unico));
        }

        [Fact]
        public async Task Borrar_ElUltimoAdministradorEsConflicto()
        {
            var unico = await CrearUsuarioAsync("unico.admin", roles: [Admin]);
            using var s = Nuevos();

            var resultado = await s.UserService.DeleteAsync(unico, "otro-usuario");

            Assert.Equal(TipoError.Conflicto, resultado.Error);
            Assert.Equal("Tiene que quedar al menos un administrador.", resultado.ErrorMessage);
            Assert.NotNull(await s.UserManager.FindByIdAsync(unico));
        }

        [Fact]
        public async Task ConOtroAdministradorSePuedeQuitarAdminYBorrarAOtro()
        {
            var yo = await CrearUsuarioAsync("yo", roles: [Admin]);
            var otro = await CrearUsuarioAsync("otro.admin", roles: [Admin]);
            var cliente = await CrearUsuarioAsync("cliente", roles: [Cliente]);

            using (var s = Nuevos())
                Assert.True((await s.UserService.UpdateAsync(otro, Edicion(roles: [Cliente]), yo)).Success);
            Assert.Equal(new[] { Cliente }, await RolesDeAsync(otro));

            using (var s = Nuevos())
            {
                var borrado = await s.UserService.DeleteAsync(cliente, yo);
                Assert.True(borrado.Success, borrado.ErrorMessage);
                Assert.Null(await s.UserManager.FindByIdAsync(cliente));
                // Ahora yo es el único Admin: no se puede quitar ni borrar.
                Assert.Equal(TipoError.Conflicto, (await s.UserService.DeleteAsync(yo, otro)).Error);
            }
        }

        [Fact]
        public async Task Borrar_InexistenteEsNoEncontrado()
        {
            using var s = Nuevos();
            Assert.Equal(TipoError.NoEncontrado, (await s.UserService.DeleteAsync("no-existe", "yo")).Error);
        }
    }
}
