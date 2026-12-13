using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Apariencia;
using CuentaClara.Tests.Administracion;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Apariencia
{
    /// <summary>
    /// SPEC 12, E1 a E3: la apariencia de la cuenta (UserService.GuardarAparienciaAsync, que alimenta
    /// PUT /api/Users/me/apariencia) y lo que devuelven el login y GetByIdAsync (que alimenta GET /api/Users/me):
    /// UserDto.Apariencia y UserDto.ClienteAcento. Identity y EF sobre InMemory.
    /// </summary>
    public class AparienciaUsuariosTests : IdentityEnMemoria
    {
        private static AparienciaDto Apariencia(ModoApariencia modo, Acento? acento = null, bool? altoContraste = null) =>
            new() { Modo = modo, Acento = acento, AltoContraste = altoContraste };

        private async Task ColorDelClienteAsync(Guid clienteId, Acento? acento)
        {
            using var s = Nuevos();
            var cliente = await s.Contexto.Clientes.SingleAsync(c => c.Id == clienteId);
            cliente.Acento = acento;
            await s.Contexto.SaveChangesAsync();
        }

        private async Task<UserDto> MeAsync(string id)
        {
            using var s = Nuevos();
            var resultado = await s.UserService.GetByIdAsync(id);
            Assert.True(resultado.Success, resultado.ErrorMessage);
            return resultado.User!;
        }

        private async Task<(bool Success, AparienciaDto? Apariencia, TipoError Error, string? ErrorMessage)> GuardarAsync(
            string id, AparienciaDto dto)
        {
            using var s = Nuevos(c => c.EstablecerUsuario(id, "Usuario de prueba", esAdmin: false));
            return await s.UserService.GuardarAparienciaAsync(id, dto);
        }

        // ---------- E1 y E3: una cuenta que nunca guardó ----------

        [Fact]
        public async Task CuentaNueva_NoTieneAparienciaNiColorDeCliente()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var usuario = await MeAsync(id);

            Assert.Null(usuario.Apariencia);
            Assert.Null(usuario.ClienteAcento);
            using var s = Nuevos();
            var fila = await s.UserManager.FindByIdAsync(id);
            Assert.Null(fila!.AparienciaModo);
            Assert.Null(fila.AparienciaAcento);
            Assert.Null(fila.AparienciaAltoContraste);
        }

        // ---------- E2: guardar y leer ----------

        [Fact]
        public async Task Guardar_DevuelveLoGuardadoYMeLoTrae()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var resultado = await GuardarAsync(id, Apariencia(ModoApariencia.Oscuro, Acento.Violeta));

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Equal(TipoError.Ninguno, resultado.Error);
            Assert.Equal(ModoApariencia.Oscuro, resultado.Apariencia!.Modo);
            Assert.Equal(Acento.Violeta, resultado.Apariencia.Acento);
            Assert.Null(resultado.Apariencia.AltoContraste);

            var apariencia = (await MeAsync(id)).Apariencia;
            Assert.NotNull(apariencia);
            Assert.Equal(ModoApariencia.Oscuro, apariencia.Modo);
            Assert.Equal(Acento.Violeta, apariencia.Acento);
            Assert.Null(apariencia.AltoContraste);
        }

        [Fact]
        public async Task Guardar_ReemplazaLaAnteriorYVuelveAlPredeterminado()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            Assert.True((await GuardarAsync(id, Apariencia(ModoApariencia.Oscuro, Acento.Violeta, true))).Success);

            var resultado = await GuardarAsync(id, Apariencia(ModoApariencia.Sistema));

            Assert.True(resultado.Success, resultado.ErrorMessage);
            var apariencia = (await MeAsync(id)).Apariencia!;
            Assert.Equal(ModoApariencia.Sistema, apariencia.Modo);
            Assert.Null(apariencia.Acento);
            Assert.Null(apariencia.AltoContraste);
        }

        [Fact]
        public async Task Guardar_AltoContrasteActivadoYDesactivadoSeDistinguenDeSegunElSistema()
        {
            var ana = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            var beto = await CrearUsuarioAsync("beto", roles: NombresRoles.Cliente);

            Assert.True((await GuardarAsync(ana, Apariencia(ModoApariencia.Claro, altoContraste: true))).Success);
            Assert.True((await GuardarAsync(beto, Apariencia(ModoApariencia.Claro, altoContraste: false))).Success);

            Assert.True((await MeAsync(ana)).Apariencia!.AltoContraste);
            Assert.False((await MeAsync(beto)).Apariencia!.AltoContraste);
        }

        [Fact]
        public async Task Guardar_SoloCambiaAlUsuarioIndicadoYNoTocaSuPerfilNiSuCliente()
        {
            var ana = await CrearUsuarioAsync("ana", firstName: "Ana", lastName: "Pérez", roles: NombresRoles.Cliente);
            var beto = await CrearUsuarioAsync("beto", roles: NombresRoles.Cliente);

            Assert.True((await GuardarAsync(ana, Apariencia(ModoApariencia.Oscuro, Acento.Cian))).Success);

            Assert.Null((await MeAsync(beto)).Apariencia);
            var usuario = await MeAsync(ana);
            Assert.Equal("Ana", usuario.FirstName);
            Assert.Equal("Pérez", usuario.LastName);
            Assert.Equal(ClientePruebas, usuario.ClienteId);
            Assert.Equal(new[] { NombresRoles.Cliente }, usuario.Roles);
        }

        [Fact]
        public async Task Guardar_NoDejaNadaEnElRegistroDeAcciones()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            Assert.True((await GuardarAsync(id, Apariencia(ModoApariencia.Oscuro, Acento.Azul, true))).Success);
            Assert.True((await GuardarAsync(id, Apariencia(ModoApariencia.Claro))).Success);

            Assert.Empty(Registro());
        }

        [Fact]
        public async Task Guardar_LoMismoQueYaTieneNoFallaYDevuelveLaApariencia()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            Assert.True((await GuardarAsync(id, Apariencia(ModoApariencia.Oscuro, Acento.Azul))).Success);

            var resultado = await GuardarAsync(id, Apariencia(ModoApariencia.Oscuro, Acento.Azul));

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Equal(Acento.Azul, resultado.Apariencia!.Acento);
        }

        [Fact]
        public async Task Guardar_ConUnNumeroQueNoEsUnValorDelEnumEsValidacionYNoGuardaNada()
        {
            // JsonStringEnumConverter acepta números: { "modo": 7 } o { "acento": 42 } llegan al servicio.
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var modo = await GuardarAsync(id, new AparienciaDto { Modo = (ModoApariencia)7 });
            var acento = await GuardarAsync(id, new AparienciaDto { Modo = ModoApariencia.Claro, Acento = (Acento)42 });

            Assert.All(new[] { modo, acento }, r =>
            {
                Assert.False(r.Success);
                Assert.Equal(TipoError.Validacion, r.Error);
                Assert.Equal(MensajesAdministracion.AparienciaNoValida, r.ErrorMessage);
                Assert.Null(r.Apariencia);
            });
            Assert.Null((await MeAsync(id)).Apariencia);
        }

        [Fact]
        public async Task Guardar_DeUnUsuarioQueNoExisteEsNoEncontrado()
        {
            var resultado = await GuardarAsync("no-existe", Apariencia(ModoApariencia.Oscuro));

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.NoEncontrado, resultado.Error);
            Assert.Equal(MensajesAdministracion.UsuarioNoEncontrado, resultado.ErrorMessage);
        }

        // ---------- E3: el login y /me traen la apariencia y el color del cliente ----------

        [Fact]
        public async Task LoginYMe_DeUnUsuarioDeUnClienteAzulTraenClienteAcentoYSuApariencia()
        {
            await ColorDelClienteAsync(ClientePruebas, Acento.Azul);
            var id = await CrearUsuarioConClaveAsync("ana", ClaveValida, ClientePruebas);
            Assert.True((await GuardarAsync(id, Apariencia(ModoApariencia.Sistema, Acento.Violeta))).Success);

            using var s = Nuevos();
            var ((exito, usuario, error, _), token) = await s.UserService.LoginAsync(new LoginDto { UserName = "ana", Password = ClaveValida });
            var me = await MeAsync(id);

            Assert.True(exito, error);
            Assert.NotNull(token);
            foreach (var dto in new[] { usuario!, me })
            {
                Assert.Equal(Acento.Azul, dto.ClienteAcento);
                Assert.Equal(NombreClientePruebas, dto.ClienteNombre);
                Assert.Equal(ModoApariencia.Sistema, dto.Apariencia!.Modo);
                Assert.Equal(Acento.Violeta, dto.Apariencia.Acento);
            }
        }

        [Fact]
        public async Task Me_DeUnClienteSinColorODeUnAdminNoTraeClienteAcento()
        {
            var ana = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            var admin = await CrearUsuarioAsync("admin", roles: NombresRoles.Admin);
            await ColorDelClienteAsync(ClienteSuspendido, Acento.Grafito);

            Assert.Null((await MeAsync(ana)).ClienteAcento);
            Assert.Null((await MeAsync(admin)).ClienteAcento);
        }

        [Fact]
        public async Task Me_SigueAlColorDelClienteSiLoCambianDespues()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            await ColorDelClienteAsync(ClientePruebas, Acento.Indigo);
            Assert.Equal(Acento.Indigo, (await MeAsync(id)).ClienteAcento);

            await ColorDelClienteAsync(ClientePruebas, null);
            Assert.Null((await MeAsync(id)).ClienteAcento);
        }

        [Fact]
        public async Task Listado_TraeLaAparienciaYElColorDelCliente()
        {
            await ColorDelClienteAsync(ClientePruebas, Acento.Cian);
            var ana = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            await CrearUsuarioAsync("admin", roles: NombresRoles.Admin);
            Assert.True((await GuardarAsync(ana, Apariencia(ModoApariencia.Oscuro, altoContraste: true))).Success);

            using var s = Nuevos();
            var pagina = (await s.UserService.ListarAsync(new ConsultaUsuarios())).Pagina;

            var deAna = Assert.Single(pagina.Items, u => u.UserName == "ana");
            Assert.Equal(Acento.Cian, deAna.ClienteAcento);
            Assert.Equal(ModoApariencia.Oscuro, deAna.Apariencia!.Modo);
            Assert.True(deAna.Apariencia.AltoContraste);
            var deAdmin = Assert.Single(pagina.Items, u => u.UserName == "admin");
            Assert.Null(deAdmin.ClienteAcento);
            Assert.Null(deAdmin.Apariencia);
        }

        [Fact]
        public async Task EditarUsuario_AlCambiarDeClienteDevuelveElColorDelClienteNuevo()
        {
            await ColorDelClienteAsync(ClientePruebas, Acento.Azul);
            await ColorDelClienteAsync(ClienteSuspendido, Acento.Violeta);
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            using var s = Nuevos();
            var resultado = await s.UserService.UpdateAsync(id, new UpdateUserDto
            {
                FirstName = "Ana",
                LastName = "Pérez",
                Email = "ana@example.com",
                ClienteId = ClienteSuspendido
            }, idUsuarioActual: "admin-de-prueba");

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Equal(NombreClienteSuspendido, resultado.User!.ClienteNombre);
            Assert.Equal(Acento.Violeta, resultado.User.ClienteAcento);
        }
    }
}
