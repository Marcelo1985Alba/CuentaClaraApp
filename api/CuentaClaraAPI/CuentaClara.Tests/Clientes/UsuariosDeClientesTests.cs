using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Tests.Administracion;

namespace CuentaClara.Tests.Clientes
{
    /// <summary>
    /// SPEC 09: usuarios de cada cliente (A1), login de un cliente suspendido o sin cliente (A4), cambio y
    /// restablecimiento de contraseña (K1 y K2) y su registro (R1), con UserService e Identity sobre InMemory.
    /// </summary>
    public class UsuariosDeClientesTests : IdentityEnMemoria
    {
        private const string Admin = NombresRoles.Admin;
        private const string Cliente = NombresRoles.Cliente;
        private const string ClaveNueva = "Otra.Clave2";

        private static CreateUserDto Alta(string userName, Guid? clienteId, params string[] roles) => new()
        {
            UserName = userName,
            Email = $"{userName}@example.com",
            Password = ClaveValida,
            FirstName = "Nuevo",
            LastName = "Usuario",
            Roles = roles.ToList(),
            ClienteId = clienteId
        };

        // ---------- Alta y edición (A1) ----------

        [Fact]
        public async Task Alta_SinClienteConClienteInexistenteOAdminConClienteEsValidacion()
        {
            using var s = Nuevos();

            var sinCliente = await s.UserService.CreateAsync(Alta("sin.cliente", null, Cliente));
            var sinRolNiCliente = await s.UserService.CreateAsync(Alta("sin.nada", null));
            var inexistente = await s.UserService.CreateAsync(Alta("cliente.raro", Guid.NewGuid(), Cliente));
            var adminConCliente = await s.UserService.CreateAsync(Alta("admin.cliente", ClientePruebas, Admin));

            Assert.Equal(MensajesClientes.ElegiClienteDelUsuario, sinCliente.ErrorMessage);
            Assert.Equal(MensajesClientes.ElegiClienteDelUsuario, sinRolNiCliente.ErrorMessage);
            Assert.Equal(MensajesClientes.ClienteElegidoInexistente, inexistente.ErrorMessage);
            Assert.Equal(MensajesClientes.AdminSinCliente, adminConCliente.ErrorMessage);
            Assert.All(new[] { sinCliente.Error, sinRolNiCliente.Error, inexistente.Error, adminConCliente.Error },
                e => Assert.Equal(TipoError.Validacion, e));
            Assert.Null(await s.UserManager.FindByNameAsync("sin.cliente"));
            Assert.Empty(Registro());
        }

        [Fact]
        public async Task Alta_ConClienteDevuelveElClienteYRegistraSinLaClave()
        {
            using (var s = Nuevos())
            {
                var resultado = await s.UserService.CreateAsync(Alta("ana", ClientePruebas, Cliente));
                Assert.True(resultado.Success, resultado.ErrorMessage);
                Assert.Equal(ClientePruebas, resultado.User!.ClienteId);
                Assert.Equal(NombreClientePruebas, resultado.User.ClienteNombre);

                var admin = await s.UserService.CreateAsync(Alta("otro.admin", null, Admin));
                Assert.True(admin.Success, admin.ErrorMessage);
                Assert.Null(admin.User!.ClienteId);
            }

            var filas = Registro();
            Assert.Equal(new[] { TipoAccion.UsuarioCreado, TipoAccion.UsuarioCreado }, filas.Select(f => f.Accion));
            Assert.Equal(ClientePruebas, filas[0].ClienteId);
            Assert.Null(filas[1].ClienteId);
            Assert.All(filas, f => Assert.DoesNotContain(ClaveValida, f.Detalle));
        }

        [Fact]
        public async Task Editar_CambiarDeClienteQuedaRegistrado()
        {
            var id = await CrearUsuarioAsync("ana", roles: [Cliente]);
            using (var s = Nuevos())
            {
                var resultado = await s.UserService.UpdateAsync(id, new UpdateUserDto
                {
                    FirstName = "Ana",
                    LastName = "Pérez",
                    Roles = [Cliente],
                    ClienteId = ClienteSuspendido
                }, "otro");
                Assert.True(resultado.Success, resultado.ErrorMessage);
                Assert.Equal(NombreClienteSuspendido, resultado.User!.ClienteNombre);
            }

            var fila = Assert.Single(Registro());
            Assert.Equal(TipoAccion.UsuarioEditado, fila.Accion);
            Assert.Contains($"cliente: {NombreClientePruebas} → {NombreClienteSuspendido}", fila.Detalle);
        }

        [Fact]
        public async Task Listar_FiltraPorClienteYSinCliente()
        {
            await CrearUsuarioAsync("ana", roles: [Cliente]);
            await CrearUsuarioAsync("jefa", roles: [Admin]);
            using var s = Nuevos();

            var dePruebas = await s.UserService.ListarAsync(new ConsultaUsuarios { Cliente = ClientePruebas.ToString() });
            var sinCliente = await s.UserService.ListarAsync(new ConsultaUsuarios { Cliente = ConsultaUsuarios.SinCliente });
            var deOtro = await s.UserService.ListarAsync(new ConsultaUsuarios { Cliente = ClienteSuspendido.ToString() });

            var ana = Assert.Single(dePruebas.Pagina.Items);
            Assert.Equal("ana", ana.UserName);
            Assert.Equal(NombreClientePruebas, ana.ClienteNombre);
            Assert.Equal("jefa", Assert.Single(sinCliente.Pagina.Items).UserName);
            Assert.Empty(deOtro.Pagina.Items);
            await Assert.ThrowsAsync<ArgumentException>(() => s.UserService.ListarAsync(new ConsultaUsuarios { Cliente = "x" }));
        }

        // ---------- Login (A4) ----------

        [Fact]
        public async Task Login_ClienteSuspendidoOSinClienteDevuelveElCodigoSoloConLaClaveCorrecta()
        {
            await CrearUsuarioConClaveAsync("de.suspendido", ClaveValida, ClienteSuspendido);
            await CrearUsuarioConClaveAsync("sin.cliente", ClaveValida, null);
            await CrearUsuarioConClaveAsync("activo", ClaveValida, ClientePruebas);
            using var s = Nuevos();

            var suspendido = (await s.UserService.LoginAsync(new LoginDto { UserName = "de.suspendido", Password = ClaveValida })).result;
            var claveMala = (await s.UserService.LoginAsync(new LoginDto { UserName = "de.suspendido", Password = "Mala.Clave1" })).result;
            var sinCliente = (await s.UserService.LoginAsync(new LoginDto { UserName = "sin.cliente", Password = ClaveValida })).result;
            var (activo, token) = await s.UserService.LoginAsync(new LoginDto { UserName = "activo", Password = ClaveValida });

            Assert.False(suspendido.Success);
            Assert.Equal(MensajesClientes.CodigoClienteSuspendido, suspendido.Codigo);
            Assert.Contains(NombreClienteSuspendido, suspendido.ErrorMessage);
            Assert.False(claveMala.Success);
            Assert.Null(claveMala.Codigo);
            Assert.Equal(MensajesClientes.CodigoSinCliente, sinCliente.Codigo);
            Assert.True(activo.Success);
            Assert.NotNull(token);
            Assert.Equal(NombreClientePruebas, activo.User!.ClienteNombre);
        }

        [Fact]
        public async Task Login_UnAdminSinClienteEntra()
        {
            var id = await CrearUsuarioConClaveAsync("jefa", ClaveValida, null);
            using (var s = Nuevos())
                Assert.True((await s.UserManager.AddToRoleAsync((await s.UserManager.FindByIdAsync(id))!, Admin)).Succeeded);

            using var lectura = Nuevos();
            var (resultado, _) = await lectura.UserService.LoginAsync(new LoginDto { UserName = "jefa", Password = ClaveValida });
            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Null(resultado.Codigo);
        }

        // ---------- Contraseñas (K1 y K2) ----------

        [Fact]
        public async Task CambiarClave_ValidaLaActualYLasReglasYRegistraSinLaClave()
        {
            var id = await CrearUsuarioConClaveAsync("ana", ClaveValida, ClientePruebas);
            using (var s = Nuevos())
            {
                var actualMala = await s.UserService.CambiarClaveAsync(id, new CambiarClaveDto { ClaveActual = "Mala.Clave1", ClaveNueva = ClaveNueva });
                var debil = await s.UserService.CambiarClaveAsync(id, new CambiarClaveDto { ClaveActual = ClaveValida, ClaveNueva = "abc" });
                var vacia = await s.UserService.CambiarClaveAsync(id, new CambiarClaveDto { ClaveActual = ClaveValida, ClaveNueva = "" });

                Assert.Equal(MensajesClientes.ClaveActualIncorrecta, actualMala.ErrorMessage);
                Assert.Equal(TipoError.Validacion, debil.Error);
                Assert.NotEmpty(debil.Errores);
                Assert.All(debil.Errores, e => Assert.DoesNotContain("Passwords", e));
                Assert.Equal(MensajesClientes.ClaveNuevaObligatoria, vacia.ErrorMessage);
            }
            using (var s = Nuevos(c => c.EstablecerUsuario(id, "Nombre Apellido (ana)", esAdmin: false)))
                Assert.True((await s.UserService.CambiarClaveAsync(id, new CambiarClaveDto { ClaveActual = ClaveValida, ClaveNueva = ClaveNueva })).Success);

            using var lectura = Nuevos();
            var usuario = (await lectura.UserManager.FindByIdAsync(id))!;
            Assert.True(await lectura.UserManager.CheckPasswordAsync(usuario, ClaveNueva));
            var fila = Assert.Single(Registro());
            Assert.Equal(TipoAccion.ClaveCambiada, fila.Accion);
            Assert.Equal(ClientePruebas, fila.ClienteId);
            Assert.False(fila.PorAdmin);
            Assert.DoesNotContain(ClaveNueva, fila.Detalle);
            Assert.DoesNotContain(ClaveValida, fila.Detalle);
        }

        [Fact]
        public async Task RestablecerClave_LaPoneElAdminConLasMismasReglas()
        {
            var id = await CrearUsuarioConClaveAsync("ana", ClaveValida, ClientePruebas);
            using (var s = Nuevos())
            {
                var debil = await s.UserService.RestablecerClaveAsync(id, new RestablecerClaveDto { ClaveNueva = "abc" });
                var inexistente = await s.UserService.RestablecerClaveAsync("no-existe", new RestablecerClaveDto { ClaveNueva = ClaveNueva });
                Assert.Equal(TipoError.Validacion, debil.Error);
                Assert.NotEmpty(debil.Errores);
                Assert.Equal(TipoError.NoEncontrado, inexistente.Error);
            }
            using (var s = Nuevos())
                Assert.True((await s.UserService.RestablecerClaveAsync(id, new RestablecerClaveDto { ClaveNueva = ClaveNueva })).Success);

            using var lectura = Nuevos();
            var usuario = (await lectura.UserManager.FindByIdAsync(id))!;
            Assert.True(await lectura.UserManager.CheckPasswordAsync(usuario, ClaveNueva));
            Assert.False(await lectura.UserManager.CheckPasswordAsync(usuario, ClaveValida));
            var fila = Assert.Single(Registro());
            Assert.Equal(TipoAccion.ClaveRestablecida, fila.Accion);
            Assert.True(fila.PorAdmin);
            Assert.Equal(NombreClientePruebas, fila.ClienteNombre);
            Assert.DoesNotContain(ClaveNueva, fila.Detalle);
        }
    }
}
