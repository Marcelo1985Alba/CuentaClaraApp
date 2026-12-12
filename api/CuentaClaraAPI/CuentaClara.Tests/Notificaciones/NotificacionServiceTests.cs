using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Notificaciones;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Notificaciones;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Tests.Clientes;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Notificaciones
{
    /// <summary>
    /// SPEC 11, N3 y N4: la campana (listar, contar y marcar como leídas), los anuncios del Admin y la purga al
    /// arrancar, con NotificacionService sobre EF Core InMemory.
    /// </summary>
    public class NotificacionServiceTests
    {
        private const string Ana = "user-a";
        private const string Beto = "user-a2";
        private const string DeB = "user-b";
        private const string DeSuspendido = "user-s";
        private const string Admin = "admin-1";
        private static readonly Guid ClienteSuspendido = Guid.Parse("cccccccc-0000-0000-0000-00000000000c");

        private readonly DbContextOptions<ApplicationDbContext> _opciones = PruebasClientes.Opciones("notificacion-service");

        public NotificacionServiceTests()
        {
            PruebasClientes.CrearClientesAyB(_opciones);
            PruebasClientes.CrearCliente(_opciones, ClienteSuspendido, "Cliente suspendido", activo: false);
            PruebasNotificaciones.CrearUsuario(_opciones, Ana, PruebasClientes.ClienteA);
            PruebasNotificaciones.CrearUsuario(_opciones, Beto, PruebasClientes.ClienteA);
            PruebasNotificaciones.CrearUsuario(_opciones, DeB, PruebasClientes.ClienteB);
            PruebasNotificaciones.CrearUsuario(_opciones, DeSuspendido, ClienteSuspendido);
            PruebasNotificaciones.CrearUsuario(_opciones, Admin, null, admin: true);
        }

        private NotificacionService Servicio()
        {
            var cliente = ContextoCliente.DeAdmin(usuarioId: Admin, usuarioNombre: "Admin Uno (admin1)");
            var db = PruebasClientes.Contexto(_opciones, cliente);
            return new NotificacionService(
                new NotificacionRepository(db), PruebasClientes.Notificador(db), new ClienteRepository(db), PruebasClientes.Registro(db, cliente));
        }

        // ---------- Listar y contar ----------

        [Fact]
        public async Task Listar_DevuelveSoloLasDelUsuarioDeLaMasNuevaALaMasVieja()
        {
            var ahora = DateTime.UtcNow;
            var ids = PruebasNotificaciones.Agregar(_opciones,
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.LiquidacionNueva, ahora.AddMinutes(-30)),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio, ahora.AddMinutes(-5)),
                PruebasNotificaciones.Nueva(Beto, TipoNotificacion.Anuncio, ahora),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.LiquidacionBorrada, ahora.AddMinutes(-5)),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.ClaveCambiada, ahora.AddMinutes(-60)));
            Assert.True((await Servicio().MarcarLeidaAsync(Ana, ids[0])).Success);

            var resultado = await Servicio().ListarAsync(Ana, new ConsultaNotificaciones { Skip = 0, Take = 3 });

            Assert.True(resultado.Success, resultado.ErrorMessage);
            var pagina = resultado.Pagina!;
            Assert.Equal(4, pagina.Total);
            Assert.Equal(3, pagina.NoLeidas);
            // Misma fecha: desempata el Id (la más nueva primero).
            Assert.Equal(new[] { ids[3], ids[1], ids[0] }, pagina.Items.Select(i => i.Id));
            Assert.True(pagina.Items[2].Leida);
            Assert.False(pagina.Items[0].Leida);
            Assert.Equal(DateTimeKind.Utc, pagina.Items[0].Fecha.Kind);

            var siguiente = (await Servicio().ListarAsync(Ana, new ConsultaNotificaciones { Skip = 3, Take = 3 })).Pagina!;
            Assert.Equal(new[] { ids[4] }, siguiente.Items.Select(i => i.Id));
            Assert.Equal(3, await Servicio().ContarNoLeidasAsync(Ana));
            Assert.Equal(1, await Servicio().ContarNoLeidasAsync(Beto));
        }

        [Theory]
        [InlineData(0, 0)]
        [InlineData(0, 51)]
        [InlineData(-1, 20)]
        public async Task Listar_SkipOTakeFueraDeRangoEsValidacion(int skip, int take)
        {
            var resultado = await Servicio().ListarAsync(Ana, new ConsultaNotificaciones { Skip = skip, Take = take });

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Validacion, resultado.Error); // 400
        }

        [Fact]
        public void Listar_TakePorDefectoEs20YElMaximo50()
        {
            Assert.Equal(20, new ConsultaNotificaciones().Take);
            Assert.Equal(50, ConsultaNotificaciones.TakeMaximo);
        }

        [Fact]
        public async Task MarcarLeida_DeOtroUsuarioEsNoEncontrado()
        {
            var ids = PruebasNotificaciones.Agregar(_opciones, PruebasNotificaciones.Nueva(Beto, TipoNotificacion.Anuncio));

            var ajena = await Servicio().MarcarLeidaAsync(Ana, ids[0]);
            var inexistente = await Servicio().MarcarLeidaAsync(Ana, 999_999);
            var propia = await Servicio().MarcarLeidaAsync(Beto, ids[0]);
            var otraVez = await Servicio().MarcarLeidaAsync(Beto, ids[0]);

            Assert.Equal(TipoError.NoEncontrado, ajena.Error); // 404
            Assert.Equal(MensajesNotificaciones.NotificacionNoEncontrada, ajena.ErrorMessage);
            Assert.Equal(TipoError.NoEncontrado, inexistente.Error);
            Assert.True(propia.Success);
            Assert.True(otraVez.Success); // ya leída: 200 igual
            Assert.NotNull(PruebasNotificaciones.Notificaciones(_opciones).Single().LeidaUtc);
        }

        [Fact]
        public async Task MarcarTodasLeidas_SoloLasDelUsuario()
        {
            PruebasNotificaciones.Agregar(_opciones,
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.LiquidacionNueva),
                PruebasNotificaciones.Nueva(Beto, TipoNotificacion.Anuncio));

            var marcadas = await Servicio().MarcarTodasLeidasAsync(Ana);

            Assert.Equal(2, marcadas);
            Assert.Equal(0, await Servicio().ContarNoLeidasAsync(Ana));
            Assert.Equal(1, await Servicio().ContarNoLeidasAsync(Beto));
            Assert.Equal(0, await Servicio().MarcarTodasLeidasAsync(Ana));
        }

        // ---------- Anuncios ----------

        [Theory]
        [InlineData(null, "Mensaje", MensajesNotificaciones.TituloObligatorio)]
        [InlineData("   ", "Mensaje", MensajesNotificaciones.TituloObligatorio)]
        [InlineData("Título", "", MensajesNotificaciones.MensajeObligatorio)]
        [InlineData("Título", "\u0007\u0001", MensajesNotificaciones.MensajeObligatorio)]
        public async Task Anuncio_TituloOMensajeVacioEsValidacion(string? titulo, string? mensaje, string esperado)
        {
            var resultado = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto { Titulo = titulo, Mensaje = mensaje });

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Validacion, resultado.Error); // 400
            Assert.Equal(esperado, resultado.ErrorMessage);
            Assert.Empty(PruebasNotificaciones.Notificaciones(_opciones));
        }

        [Fact]
        public async Task Anuncio_LargosValidan80Y500()
        {
            var titulo81 = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto { Titulo = new string('t', 81), Mensaje = "m" });
            var mensaje501 = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto { Titulo = "t", Mensaje = new string('m', 501) });
            var justos = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto
            {
                Titulo = new string('á', 80), Mensaje = new string('ñ', 500), ClienteId = PruebasClientes.ClienteA
            });

            Assert.Equal(MensajesNotificaciones.TituloLargo, titulo81.ErrorMessage);
            Assert.Equal(MensajesNotificaciones.MensajeLargo, mensaje501.ErrorMessage);
            Assert.True(justos.Success, justos.ErrorMessage);
            Assert.All(PruebasNotificaciones.Notificaciones(_opciones), n => Assert.Equal(500, n.Datos.Mensaje!.Length));
        }

        [Fact]
        public async Task Anuncio_ClienteInexistenteEsNoEncontradoYSuspendidoEsConflicto()
        {
            var inexistente = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto { Titulo = "t", Mensaje = "m", ClienteId = Guid.NewGuid() });
            var suspendido = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto { Titulo = "t", Mensaje = "m", ClienteId = ClienteSuspendido });

            Assert.Equal(TipoError.NoEncontrado, inexistente.Error); // 404
            Assert.Equal(TipoError.Conflicto, suspendido.Error); // 409
            Assert.Equal("El cliente está suspendido.", suspendido.ErrorMessage);
            Assert.Empty(PruebasNotificaciones.Notificaciones(_opciones));
        }

        [Fact]
        public async Task Anuncio_ATodosAvisaALosDeClientesActivosYRegistraSinElMensaje()
        {
            var resultado = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto
            {
                Titulo = "  Mantenimiento\r\nprogramado ", Mensaje = "El sábado\r\nno hay servicio.\u0007", ClienteId = null
            });

            Assert.True(resultado.Success, resultado.ErrorMessage);
            Assert.Equal(3, resultado.Destinatarios);
            var avisos = PruebasNotificaciones.Notificaciones(_opciones);
            Assert.Equal(new[] { Ana, Beto, DeB }.OrderBy(u => u), avisos.Select(n => n.UsuarioId).OrderBy(u => u));
            Assert.All(avisos, n =>
            {
                Assert.Equal(TipoNotificacion.Anuncio, n.Tipo);
                Assert.Null(n.Enlace);
                Assert.Equal("Mantenimiento programado", n.Datos.Titulo);
                Assert.Equal("El sábado\nno hay servicio.", n.Datos.Mensaje);
            });

            using var db = PruebasClientes.Contexto(_opciones);
            var fila = Assert.Single(db.RegistroAcciones.AsNoTracking());
            Assert.Equal(TipoAccion.AnuncioEnviado, fila.Accion);
            Assert.Contains("Mantenimiento programado", fila.Detalle);
            Assert.Contains("3 usuarios", fila.Detalle);
            Assert.DoesNotContain("sábado", fila.Detalle);
            Assert.Null(fila.ClienteId);
        }

        [Fact]
        public async Task Anuncio_AUnClienteAvisaSoloASusUsuarios()
        {
            var resultado = await Servicio().EnviarAnuncioAsync(new NuevoAnuncioDto
            {
                Titulo = "Hola", Mensaje = "Para A", ClienteId = PruebasClientes.ClienteA
            });

            Assert.Equal(2, resultado.Destinatarios);
            Assert.Equal(new[] { Ana, Beto }, PruebasNotificaciones.Notificaciones(_opciones).Select(n => n.UsuarioId).OrderBy(u => u));
            using var db = PruebasClientes.Contexto(_opciones);
            var fila = Assert.Single(db.RegistroAcciones.AsNoTracking());
            Assert.Equal(PruebasClientes.ClienteA, fila.ClienteId);
            Assert.Contains(PruebasClientes.NombreA, fila.Detalle);
        }

        // ---------- Purga (N4) ----------

        [Fact]
        public async Task Purga_BorraLasDeMasDe90DiasYLasSuscripcionesSinUsoEn30()
        {
            var ahora = DateTime.UtcNow;
            PruebasNotificaciones.Agregar(_opciones,
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio, ahora.AddDays(-91)),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio, ahora.AddDays(-89)),
                PruebasNotificaciones.Nueva(Beto, TipoNotificacion.Anuncio, ahora));
            using (var db = PruebasClientes.Contexto(_opciones))
            {
                db.SuscripcionesPush.AddRange(
                    PruebasNotificaciones.Suscripcion(Ana, "es", ahora.AddDays(-31)),
                    PruebasNotificaciones.Suscripcion(Ana, "en", ahora.AddDays(-29)));
                db.SaveChanges();
            }

            using (var db = PruebasClientes.Contexto(_opciones))
            {
                var (notificaciones, suscripciones) = await PurgadorNotificaciones.PurgarAsync(db, ahora);
                Assert.Equal(1, notificaciones);
                Assert.Equal(1, suscripciones);
            }

            Assert.All(PruebasNotificaciones.Notificaciones(_opciones), n => Assert.True(n.FechaUtc > ahora.AddDays(-90)));
            Assert.Equal(2, PruebasNotificaciones.Notificaciones(_opciones).Count);
            using var lectura = PruebasClientes.Contexto(_opciones);
            Assert.Equal("en", Assert.Single(lectura.SuscripcionesPush).Idioma);
        }
    }
}
