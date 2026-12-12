using System.Text.Json;
using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Tests.Administracion;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Notificaciones
{
    /// <summary>
    /// SPEC 11: las notificaciones de Identity y de clientes (N2: ClaveCambiada y ClienteReactivado), Mi cuenta
    /// (M3: PUT /api/Users/me) y el borrado en cascada al borrar un usuario, con UserService e Identity sobre InMemory.
    /// </summary>
    public class NotificacionesDeUsuariosTests : IdentityEnMemoria
    {
        private const string ClaveNueva = "Otra.Clave2";

        private List<Notificacion> Notificaciones()
        {
            using var s = Nuevos();
            return s.Contexto.Notificaciones.AsNoTracking().OrderBy(n => n.Id).ToList();
        }

        // ---------- N2: contraseñas ----------

        [Fact]
        public async Task CambiarLaPropiaClave_AvisaAlDuenoConMiCuenta()
        {
            var id = await CrearUsuarioConClaveAsync("ana", ClaveValida, ClientePruebas);
            var otro = await CrearUsuarioConClaveAsync("beto", ClaveValida, ClientePruebas);

            using (var s = Nuevos(c => c.EstablecerUsuario(id, "Nombre Apellido (ana)", esAdmin: false)))
                Assert.True((await s.UserService.CambiarClaveAsync(id, new CambiarClaveDto { ClaveActual = ClaveValida, ClaveNueva = ClaveNueva })).Success);

            var notificacion = Assert.Single(Notificaciones());
            Assert.Equal(id, notificacion.UsuarioId);
            Assert.Equal(TipoNotificacion.ClaveCambiada, notificacion.Tipo);
            Assert.Equal("/mi-cuenta", notificacion.Enlace);
            Assert.False(notificacion.Datos.PorAdmin);
            Assert.DoesNotContain(Notificaciones(), n => n.UsuarioId == otro);
        }

        [Fact]
        public async Task RestablecerLaClaveDeOtro_AvisaAlDuenoPorAdmin()
        {
            var id = await CrearUsuarioConClaveAsync("ana", ClaveValida, ClientePruebas);

            using (var s = Nuevos())
                Assert.True((await s.UserService.RestablecerClaveAsync(id, new RestablecerClaveDto { ClaveNueva = ClaveNueva })).Success);

            var notificacion = Assert.Single(Notificaciones());
            Assert.Equal(id, notificacion.UsuarioId);
            Assert.Equal(TipoNotificacion.ClaveCambiada, notificacion.Tipo);
            Assert.Equal("/mi-cuenta", notificacion.Enlace);
            Assert.True(notificacion.Datos.PorAdmin);
        }

        [Fact]
        public async Task CambiarClaveQueFalla_NoAvisa()
        {
            var id = await CrearUsuarioConClaveAsync("ana", ClaveValida, ClientePruebas);

            using (var s = Nuevos())
            {
                Assert.False((await s.UserService.CambiarClaveAsync(id, new CambiarClaveDto { ClaveActual = "Mala.Clave1", ClaveNueva = ClaveNueva })).Success);
                Assert.False((await s.UserService.RestablecerClaveAsync(id, new RestablecerClaveDto { ClaveNueva = "abc" })).Success);
            }

            Assert.Empty(Notificaciones());
        }

        // ---------- N2: reactivar un cliente ----------

        [Fact]
        public async Task ReactivarUnCliente_AvisaASusUsuariosConImportar()
        {
            var ana = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            var beto = await CrearUsuarioAsync("beto", roles: NombresRoles.Cliente);
            await CrearUsuarioAsync("admin", roles: NombresRoles.Admin);
            using (var s = Nuevos())
                Assert.True((await s.ClienteService.SuspenderAsync(ClientePruebas)).Success);
            Assert.Empty(Notificaciones());

            using (var s = Nuevos())
                Assert.True((await s.ClienteService.ReactivarAsync(ClientePruebas)).Success);

            var avisos = Notificaciones();
            Assert.Equal(new[] { ana, beto }.OrderBy(i => i), avisos.Select(n => n.UsuarioId).OrderBy(i => i));
            Assert.All(avisos, n =>
            {
                Assert.Equal(TipoNotificacion.ClienteReactivado, n.Tipo);
                Assert.Equal("/liquidaciones/importar", n.Enlace);
                Assert.Equal(ClientePruebas, n.Datos.ClienteId);
                Assert.Equal(NombreClientePruebas, n.Datos.Cliente);
            });
        }

        // ---------- M3: PUT /api/Users/me ----------

        [Fact]
        public async Task ActualizarPerfil_CambiaSoloLosCuatroCamposYRegistraPerfilEditado()
        {
            var id = await CrearUsuarioAsync("ana", firstName: "Ana", lastName: "Pérez", email: "ana@example.com", roles: NombresRoles.Cliente);
            // El body trae email y roles: ActualizarPerfilDto no los tiene y el deserializador los ignora.
            var dto = JsonSerializer.Deserialize<ActualizarPerfilDto>(
                """{ "firstName": " Ana María ", "lastName": "Pérez", "phoneNumber": "+54 11 5555-0000", "imageUrl": "/uploads/users/ana.png", "email": "otra@example.com", "roles": ["Admin"] }""",
                new JsonSerializerOptions(JsonSerializerDefaults.Web))!;

            using (var s = Nuevos(c => c.EstablecerUsuario(id, "Ana Pérez (ana)", esAdmin: false)))
            {
                var resultado = await s.UserService.ActualizarPerfilAsync(id, dto);

                Assert.True(resultado.Success, resultado.ErrorMessage);
                Assert.Equal("Ana María", resultado.User!.FirstName);
                Assert.Equal("ana@example.com", resultado.User.Email);
            }

            using (var s = Nuevos())
            {
                var usuario = (await s.UserManager.FindByIdAsync(id))!;
                Assert.Equal("Ana María", usuario.FirstName);
                Assert.Equal("Pérez", usuario.LastName);
                Assert.Equal("+54 11 5555-0000", usuario.PhoneNumber);
                Assert.Equal("/uploads/users/ana.png", usuario.ImageUrl);
                Assert.Equal("ana@example.com", usuario.Email);
                Assert.Equal(ClientePruebas, usuario.ClienteId);
            }
            Assert.Equal(new[] { NombresRoles.Cliente }, await RolesDeAsync(id));
            var fila = Assert.Single(Registro());
            Assert.Equal(TipoAccion.PerfilEditado, fila.Accion);
            Assert.Equal(id, fila.EntidadId);
            Assert.Equal(ClientePruebas, fila.ClienteId);
            Assert.Contains("nombre", fila.Detalle);
            Assert.Contains("teléfono", fila.Detalle);
            Assert.Contains("foto", fila.Detalle);
            Assert.DoesNotContain("apellido", fila.Detalle);
        }

        [Fact]
        public async Task ActualizarPerfil_SinCambiosNoRegistra()
        {
            var id = await CrearUsuarioAsync("ana", firstName: "Ana", lastName: "Pérez", roles: NombresRoles.Cliente);

            using (var s = Nuevos())
            {
                var resultado = await s.UserService.ActualizarPerfilAsync(id,
                    new ActualizarPerfilDto { FirstName = "Ana", LastName = "Pérez", PhoneNumber = "", ImageUrl = null });
                Assert.True(resultado.Success, resultado.ErrorMessage);
            }

            Assert.Empty(Registro());
        }

        [Fact]
        public async Task ActualizarPerfil_ValidaNombreYApellidoYElUsuario()
        {
            var id = await CrearUsuarioAsync("ana", firstName: "Ana", lastName: "Pérez", roles: NombresRoles.Cliente);

            using var s = Nuevos();
            var sinNombre = await s.UserService.ActualizarPerfilAsync(id, new ActualizarPerfilDto { FirstName = "  ", LastName = "Pérez" });
            var sinApellido = await s.UserService.ActualizarPerfilAsync(id, new ActualizarPerfilDto { FirstName = "Ana", LastName = "" });
            var inexistente = await s.UserService.ActualizarPerfilAsync("no-existe", new ActualizarPerfilDto { FirstName = "Ana", LastName = "Pérez" });

            Assert.Equal(TipoError.Validacion, sinNombre.Error);
            Assert.Equal(MensajesAdministracion.NombreObligatorio, sinNombre.ErrorMessage);
            Assert.Equal(TipoError.Validacion, sinApellido.Error);
            Assert.Equal(MensajesAdministracion.ApellidoObligatorio, sinApellido.ErrorMessage);
            Assert.Equal(TipoError.NoEncontrado, inexistente.Error);
            Assert.Empty(Registro());
        }

        // ---------- Borrar un usuario ----------

        [Theory]
        [InlineData(typeof(Notificacion))]
        [InlineData(typeof(SuscripcionPush))]
        [InlineData(typeof(NotificacionSilenciada))]
        public void BorrarUnUsuario_BorraEnCascadaSusNotificacionesSuscripcionesYSilenciadas(Type entidad)
        {
            // EF InMemory solo borra en cascada lo que está cargado: se comprueba el modelo (la migración crea las FK con
            // ON DELETE CASCADE, verificado también contra SQL Server).
            using var s = Nuevos();
            var tipo = s.Contexto.Model.FindEntityType(entidad)!;
            var fk = Assert.Single(tipo.GetForeignKeys());
            Assert.Equal(typeof(AppUser), fk.PrincipalEntityType.ClrType);
            Assert.Equal("UsuarioId", Assert.Single(fk.Properties).Name);
            Assert.Equal(DeleteBehavior.Cascade, fk.DeleteBehavior);
        }

        [Fact]
        public async Task BorrarUnUsuario_ConSusFilasCargadasLasBorra()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            await CrearUsuarioAsync("admin", roles: NombresRoles.Admin);
            using (var s = Nuevos())
            {
                s.Contexto.Notificaciones.Add(PruebasNotificaciones.Nueva(id, TipoNotificacion.Anuncio));
                s.Contexto.SuscripcionesPush.Add(PruebasNotificaciones.Suscripcion(id, "es"));
                s.Contexto.NotificacionesSilenciadas.Add(new NotificacionSilenciada { UsuarioId = id, Tipo = TipoNotificacion.Anuncio });
                await s.Contexto.SaveChangesAsync();
            }

            using (var s = Nuevos())
            {
                // Con las filas cargadas, InMemory aplica la misma cascada que SQL Server.
                await s.Contexto.Notificaciones.LoadAsync();
                await s.Contexto.SuscripcionesPush.LoadAsync();
                await s.Contexto.NotificacionesSilenciadas.LoadAsync();
                var borrado = await s.UserService.DeleteAsync(id, "otro-admin");
                Assert.True(borrado.Success, borrado.ErrorMessage);
            }

            using var lectura = Nuevos();
            Assert.Empty(lectura.Contexto.Notificaciones);
            Assert.Empty(lectura.Contexto.SuscripcionesPush);
            Assert.Empty(lectura.Contexto.NotificacionesSilenciadas);
        }
    }
}
