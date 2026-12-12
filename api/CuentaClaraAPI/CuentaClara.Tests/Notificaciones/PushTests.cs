using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using CuentaClara.Application.Clientes;
using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Notificaciones;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Infrastructure.Notificaciones.Push;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Tests.Clientes;
using CuentaClara.Tests.Liquidaciones;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace CuentaClara.Tests.Notificaciones
{
    /// <summary>
    /// SPEC 11, E1–E4: configuración, preferencias, suscripciones, reglas de envío, payload, textos en 3 idiomas, el
    /// enviador real contra un servicio push simulado y el envío en segundo plano (la acción no lo espera).
    /// </summary>
    public class PushTests
    {
        private const string Ana = "user-a";
        private const string Beto = "user-a2";
        private const string DeSuspendido = "user-s";
        private static readonly Guid ClienteSuspendido = Guid.Parse("cccccccc-0000-0000-0000-00000000000c");

        private readonly DbContextOptions<ApplicationDbContext> _opciones = PruebasClientes.Opciones("push");
        private readonly EnviadorFalso _enviador = new();

        public PushTests()
        {
            PruebasClientes.CrearClientesAyB(_opciones);
            PruebasClientes.CrearCliente(_opciones, ClienteSuspendido, "Cliente suspendido", activo: false);
            PruebasNotificaciones.CrearUsuario(_opciones, Ana, PruebasClientes.ClienteA);
            PruebasNotificaciones.CrearUsuario(_opciones, Beto, PruebasClientes.ClienteA);
            PruebasNotificaciones.CrearUsuario(_opciones, DeSuspendido, ClienteSuspendido);
        }

        private SuscripcionPushService Servicio(OpcionesPush opciones)
        {
            var db = PruebasClientes.Contexto(_opciones);
            return new SuscripcionPushService(new SuscripcionPushRepository(db), new NotificacionRepository(db), _enviador, opciones);
        }

        private DespachadorPush Despachador(OpcionesPush? opciones = null)
        {
            var db = PruebasClientes.Contexto(_opciones);
            return new DespachadorPush(new NotificacionRepository(db), new SuscripcionPushRepository(db), _enviador,
                opciones ?? PruebasNotificaciones.PushEncendido());
        }

        private List<SuscripcionPush> Suscripciones()
        {
            using var db = PruebasClientes.Contexto(_opciones);
            return db.SuscripcionesPush.AsNoTracking().OrderBy(s => s.Id).ToList();
        }

        private void Guardar(params SuscripcionPush[] suscripciones)
        {
            using var db = PruebasClientes.Contexto(_opciones);
            db.SuscripcionesPush.AddRange(suscripciones);
            db.SaveChanges();
        }

        private static SuscripcionPushDto Dto(string endpoint, string idioma = "es") => new()
        {
            Endpoint = endpoint,
            P256dh = Base64Url.Codificar(new byte[65]),
            Auth = Base64Url.Codificar(new byte[16]),
            Idioma = idioma
        };

        private static JsonElement Notificacion(string payload) => JsonDocument.Parse(payload).RootElement.GetProperty("notification");

        // ---------- E1: configuración ----------

        [Fact]
        public void Opciones_SinClavesQuedaApagadoYDiceQueFalta()
        {
            var (opciones, problema) = OpcionesPush.Crear(null, "", "  ");

            Assert.False(opciones.Habilitado);
            Assert.Null(opciones.ClavePublica);
            Assert.Contains("Push:ClavePublica", problema);
            Assert.Contains("Push:ClavePrivada", problema);
            Assert.Contains("Push:Asunto", problema);
        }

        [Theory]
        [InlineData("no-es-base64!", null, "https://localhost:7062")]
        [InlineData(null, "AAAA", "https://localhost:7062")]
        [InlineData(null, null, "http://localhost:7062")]
        [InlineData(null, null, "localhost")]
        public void Opciones_ClavesOAsuntoInvalidosQuedaApagado(string? publica, string? privada, string asunto)
        {
            var (publicaValida, privadaValida) = PruebasNotificaciones.ParVapid();

            var (opciones, problema) = OpcionesPush.Crear(publica ?? publicaValida, privada ?? privadaValida, asunto);

            Assert.False(opciones.Habilitado);
            Assert.NotNull(problema);
        }

        [Fact]
        public void Opciones_ConMailtoQuedaEncendido()
        {
            var (publica, privada) = PruebasNotificaciones.ParVapid();

            var (opciones, problema) = OpcionesPush.Crear(publica, privada, "mailto:soporte@example.com");

            Assert.Null(problema);
            Assert.True(opciones.Habilitado);
            Assert.Equal(publica, opciones.ClavePublica);
        }

        // ---------- E4: preferencias y suscripciones ----------

        [Fact]
        public async Task SinPush_PreferenciasDiceApagadoYSuscribirseEsValidacion()
        {
            var servicio = Servicio(OpcionesPush.Apagado);

            var preferencias = await servicio.PreferenciasAsync(Ana);
            var suscribir = await servicio.GuardarSuscripcionAsync(Ana, Dto("https://push.example.com/1"));
            var probar = await servicio.ProbarAsync(Ana, new EndpointPushDto { Endpoint = "https://push.example.com/1" });

            Assert.False(preferencias.PushHabilitado);
            Assert.Null(preferencias.ClavePublica);
            Assert.Empty(preferencias.Silenciadas);
            Assert.Equal(TipoError.Validacion, suscribir.Error); // 400
            Assert.Equal(MensajesNotificaciones.PushApagado, suscribir.ErrorMessage);
            Assert.Equal(TipoError.Validacion, probar.Error);
            Assert.Empty(Suscripciones());
        }

        [Fact]
        public async Task Preferencias_GuardaYReemplazaLasSilenciadasPeroNoClaveCambiada()
        {
            var opciones = PruebasNotificaciones.PushEncendido();

            var conClave = await Servicio(opciones).GuardarPreferenciasAsync(Ana,
                new GuardarPreferenciasDto { Silenciadas = [TipoNotificacion.Anuncio, TipoNotificacion.ClaveCambiada] });
            var invalido = await Servicio(opciones).GuardarPreferenciasAsync(Ana,
                new GuardarPreferenciasDto { Silenciadas = [(TipoNotificacion)99] });
            var primera = await Servicio(opciones).GuardarPreferenciasAsync(Ana,
                new GuardarPreferenciasDto { Silenciadas = [TipoNotificacion.LiquidacionNueva, TipoNotificacion.Anuncio, TipoNotificacion.Anuncio] });
            var segunda = await Servicio(opciones).GuardarPreferenciasAsync(Ana,
                new GuardarPreferenciasDto { Silenciadas = [TipoNotificacion.LiquidacionBorrada] });
            var deBeto = await Servicio(opciones).PreferenciasAsync(Beto);

            Assert.Equal(TipoError.Validacion, conClave.Error); // 400
            Assert.Equal(MensajesNotificaciones.ClaveCambiadaNoSeSilencia, conClave.ErrorMessage);
            Assert.Equal(TipoError.Validacion, invalido.Error);
            Assert.Equal(new[] { TipoNotificacion.LiquidacionNueva, TipoNotificacion.Anuncio }, primera.Preferencias!.Silenciadas);
            Assert.True(primera.Preferencias.PushHabilitado);
            Assert.Equal(opciones.ClavePublica, primera.Preferencias.ClavePublica);
            Assert.Equal(new[] { TipoNotificacion.LiquidacionBorrada }, segunda.Preferencias!.Silenciadas);
            Assert.Empty(deBeto.Silenciadas);
        }

        [Theory]
        [InlineData("http://push.example.com/1", "es")]
        [InlineData("ftp://push.example.com/1", "es")]
        [InlineData("", "es")]
        [InlineData("https://push.example.com/1", "fr")]
        [InlineData("https://push.example.com/1", "")]
        public async Task Suscripcion_EndpointOIdiomaInvalidoEsValidacion(string endpoint, string idioma)
        {
            var resultado = await Servicio(PruebasNotificaciones.PushEncendido()).GuardarSuscripcionAsync(Ana, Dto(endpoint, idioma));

            Assert.Equal(TipoError.Validacion, resultado.Error); // 400
            Assert.Empty(Suscripciones());
        }

        [Fact]
        public async Task Suscripcion_EndpointLargoOClavesInvalidasEsValidacion()
        {
            var opciones = PruebasNotificaciones.PushEncendido();
            var largo = "https://push.example.com/" + new string('a', 2049 - "https://push.example.com/".Length);

            var muyLargo = await Servicio(opciones).GuardarSuscripcionAsync(Ana, Dto(largo));
            var sinClaves = await Servicio(opciones).GuardarSuscripcionAsync(Ana,
                new SuscripcionPushDto { Endpoint = "https://push.example.com/1", P256dh = "", Auth = "!!", Idioma = "es" });

            Assert.Equal(2049, largo.Length);
            Assert.Equal(MensajesNotificaciones.EndpointNoValido, muyLargo.ErrorMessage);
            Assert.Equal(MensajesNotificaciones.ClavesNoValidas, sinClaves.ErrorMessage);
            Assert.Empty(Suscripciones());
        }

        [Fact]
        public async Task Suscripcion_ElMismoEndpointDesdeOtroUsuarioPasaAEseUsuarioYQuedaUnaFila()
        {
            var opciones = PruebasNotificaciones.PushEncendido();
            const string endpoint = "https://fcm.googleapis.com/fcm/send/abc123";

            Assert.True((await Servicio(opciones).GuardarSuscripcionAsync(Ana, Dto(endpoint, "es"))).Success);
            var creada = Assert.Single(Suscripciones());
            Assert.True((await Servicio(opciones).GuardarSuscripcionAsync(Beto, Dto(endpoint, "PT"))).Success);

            var fila = Assert.Single(Suscripciones());
            Assert.Equal(creada.Id, fila.Id);
            Assert.Equal(Beto, fila.UsuarioId);
            Assert.Equal("pt", fila.Idioma);
            Assert.Equal(SuscripcionPushService.HashEndpoint(endpoint), fila.EndpointHash);
            Assert.Equal(64, fila.EndpointHash.Length);
            Assert.Matches("^[0-9a-f]{64}$", fila.EndpointHash);
            Assert.True(fila.UltimoUsoUtc >= creada.UltimoUsoUtc);
        }

        [Fact]
        public async Task Suscripcion_CambiarDeIdiomaDejaUnaSolaFila()
        {
            var opciones = PruebasNotificaciones.PushEncendido();
            const string endpoint = "https://updates.push.services.mozilla.com/wpush/v2/xyz";

            await Servicio(opciones).GuardarSuscripcionAsync(Ana, Dto(endpoint, "es"));
            await Servicio(opciones).GuardarSuscripcionAsync(Ana, Dto(endpoint, "en"));

            var fila = Assert.Single(Suscripciones());
            Assert.Equal("en", fila.Idioma);
        }

        [Fact]
        public async Task Baja_SoloBorraLaDelUsuarioYNoFallaSiNoExiste()
        {
            var opciones = PruebasNotificaciones.PushEncendido();
            const string endpoint = "https://push.example.com/ana";
            await Servicio(opciones).GuardarSuscripcionAsync(Ana, Dto(endpoint));

            await Servicio(opciones).DarDeBajaAsync(Beto, new EndpointPushDto { Endpoint = endpoint });
            Assert.Single(Suscripciones());
            await Servicio(opciones).DarDeBajaAsync(Ana, new EndpointPushDto { Endpoint = "https://push.example.com/otro" });
            await Servicio(opciones).DarDeBajaAsync(Ana, new EndpointPushDto { Endpoint = null });
            Assert.Single(Suscripciones());
            await Servicio(opciones).DarDeBajaAsync(Ana, new EndpointPushDto { Endpoint = endpoint });

            Assert.Empty(Suscripciones());
        }

        [Fact]
        public async Task Prueba_SaleEnElIdiomaDeLaSuscripcionSinIdNiEnlace()
        {
            var opciones = PruebasNotificaciones.PushEncendido();
            const string endpoint = "https://push.example.com/ana";
            await Servicio(opciones).GuardarSuscripcionAsync(Ana, Dto(endpoint, "en"));

            var ajena = await Servicio(opciones).ProbarAsync(Beto, new EndpointPushDto { Endpoint = endpoint });
            var propia = await Servicio(opciones).ProbarAsync(Ana, new EndpointPushDto { Endpoint = endpoint });

            Assert.Equal(TipoError.NoEncontrado, ajena.Error); // 404
            Assert.True(propia.Success, propia.ErrorMessage);
            var (_, payload) = Assert.Single(_enviador.Envios);
            var notificacion = Notificacion(payload);
            Assert.Equal("CuentaClara", notificacion.GetProperty("title").GetString());
            Assert.Equal("CuentaClara notifications work on this device.", notificacion.GetProperty("body").GetString());
            Assert.Equal("cc-prueba", notificacion.GetProperty("tag").GetString());
            Assert.Equal("en", notificacion.GetProperty("lang").GetString());
            Assert.False(notificacion.GetProperty("data").TryGetProperty("notificacionId", out _));
            var accion = notificacion.GetProperty("data").GetProperty("onActionClick").GetProperty("default");
            Assert.Equal("focusLastFocusedOrOpen", accion.GetProperty("operation").GetString());
            Assert.Empty(PruebasNotificaciones.Notificaciones(_opciones)); // la prueba no se guarda
        }

        [Theory]
        [InlineData(ResultadoEnvioPush.Vencida, true)]
        [InlineData(ResultadoEnvioPush.Error, false)]
        public async Task Prueba_RechazadaEsValidacionYSiVencioBorraLaSuscripcion(ResultadoEnvioPush resultado, bool seBorra)
        {
            var opciones = PruebasNotificaciones.PushEncendido();
            const string endpoint = "https://push.example.com/ana";
            await Servicio(opciones).GuardarSuscripcionAsync(Ana, Dto(endpoint));
            _enviador.Resultado = _ => resultado;

            var prueba = await Servicio(opciones).ProbarAsync(Ana, new EndpointPushDto { Endpoint = endpoint });

            Assert.Equal(TipoError.Validacion, prueba.Error); // 400
            Assert.Equal(MensajesNotificaciones.PruebaNoEnviada, prueba.ErrorMessage);
            Assert.Equal(seBorra, Suscripciones().Count == 0);
        }

        // ---------- E2: reglas de envío ----------

        [Fact]
        public async Task Despachar_SaleUnaVezPorSuscripcionEnSuIdioma()
        {
            Guardar(
                PruebasNotificaciones.Suscripcion(Ana, "es"),
                PruebasNotificaciones.Suscripcion(Ana, "en"),
                PruebasNotificaciones.Suscripcion(Beto, "pt"));
            var ids = PruebasNotificaciones.Agregar(_opciones,
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.LiquidacionNueva),
                PruebasNotificaciones.Nueva(Beto, TipoNotificacion.LiquidacionBorrada),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio));

            var resumen = await Despachador().EnviarAsync(ids);

            Assert.Equal(new ResumenEnvioPush(5, 0, 0), resumen);
            var envios = _enviador.Envios.Select(e => (e.Suscripcion, Json: Notificacion(e.Payload))).ToList();
            Assert.Equal(5, envios.Count);
            Assert.All(envios, e => Assert.Equal(e.Suscripcion.Idioma, e.Json.GetProperty("lang").GetString()));
            Assert.Equal(new[] { "Liquidación nueva", "New settlement" },
                envios.Where(e => e.Json.GetProperty("tag").GetString() == $"cc-{ids[0]}")
                    .Select(e => e.Json.GetProperty("title").GetString()).OrderBy(t => t, StringComparer.Ordinal));
            var borrada = Assert.Single(envios, e => e.Json.GetProperty("tag").GetString() == $"cc-{ids[1]}");
            Assert.Equal("Liquidação excluída", borrada.Json.GetProperty("title").GetString());
            Assert.Equal(2, envios.Count(e => e.Json.GetProperty("tag").GetString() == $"cc-{ids[2]}"));
        }

        [Fact]
        public async Task Despachar_NoSaleSiEstaSilenciadoSalvoClaveCambiada()
        {
            Guardar(PruebasNotificaciones.Suscripcion(Ana, "es"));
            using (var db = PruebasClientes.Contexto(_opciones))
            {
                db.NotificacionesSilenciadas.AddRange(
                    new NotificacionSilenciada { UsuarioId = Ana, Tipo = TipoNotificacion.LiquidacionNueva },
                    // No se puede guardar desde la API; si estuviera, igual se envía.
                    new NotificacionSilenciada { UsuarioId = Ana, Tipo = TipoNotificacion.ClaveCambiada });
                db.SaveChanges();
            }
            var ids = PruebasNotificaciones.Agregar(_opciones,
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.LiquidacionNueva),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.ClaveCambiada),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio));

            await Despachador().EnviarAsync(ids);

            Assert.Equal(new[] { $"cc-{ids[1]}", $"cc-{ids[2]}" },
                _enviador.Envios.Select(e => Notificacion(e.Payload).GetProperty("tag").GetString()).OrderBy(t => t));
        }

        [Fact]
        public async Task Despachar_NoSaleAUsuariosDeUnClienteSuspendidoNiASuscripcionesSinUsoEn30Dias()
        {
            Guardar(
                PruebasNotificaciones.Suscripcion(DeSuspendido, "es"),
                PruebasNotificaciones.Suscripcion(Ana, "es", DateTime.UtcNow.AddDays(-31)),
                PruebasNotificaciones.Suscripcion(Beto, "es", DateTime.UtcNow.AddDays(-29)));
            var ids = PruebasNotificaciones.Agregar(_opciones,
                PruebasNotificaciones.Nueva(DeSuspendido, TipoNotificacion.ClaveCambiada),
                PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio),
                PruebasNotificaciones.Nueva(Beto, TipoNotificacion.Anuncio));

            await Despachador().EnviarAsync(ids);

            var (suscripcion, _) = Assert.Single(_enviador.Envios);
            Assert.Equal(Beto, suscripcion.UsuarioId);
        }

        [Fact]
        public async Task Despachar_404O410BorraLaSuscripcionYOtrosErroresNo()
        {
            var vencida = PruebasNotificaciones.Suscripcion(Ana, "es");
            var conError = PruebasNotificaciones.Suscripcion(Ana, "en");
            var buena = PruebasNotificaciones.Suscripcion(Ana, "pt");
            Guardar(vencida, conError, buena);
            _enviador.Resultado = s => s.Id == vencida.Id ? ResultadoEnvioPush.Vencida
                : s.Id == conError.Id ? ResultadoEnvioPush.Error
                : ResultadoEnvioPush.Enviada;
            var ids = PruebasNotificaciones.Agregar(_opciones, PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio));

            var resumen = await Despachador().EnviarAsync(ids);

            Assert.Equal(new ResumenEnvioPush(1, 1, 1), resumen);
            Assert.Equal(new[] { conError.Id, buena.Id }, Suscripciones().Select(s => s.Id));
        }

        [Fact]
        public async Task Despachar_ConElPushApagadoNoEnvia()
        {
            Guardar(PruebasNotificaciones.Suscripcion(Ana, "es"));
            var ids = PruebasNotificaciones.Agregar(_opciones, PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio));

            var resumen = await Despachador(OpcionesPush.Apagado).EnviarAsync(ids);

            Assert.Equal(ResumenEnvioPush.Vacio, resumen);
            Assert.Empty(_enviador.Envios);
        }

        // ---------- Payload ----------

        [Fact]
        public void Payload_TieneTituloTextoIconosTagYLaAccionConElEnlace()
        {
            var notificacion = PruebasNotificaciones.Nueva(Ana, TipoNotificacion.LiquidacionNueva);
            notificacion.Id = 4821;
            var liquidacionId = Guid.NewGuid();
            notificacion.Enlace = EnlacesNotificacion.Liquidacion(liquidacionId);

            var json = Notificacion(PayloadPush.Armar(notificacion, "es"));

            Assert.Equal("Liquidación nueva", json.GetProperty("title").GetString());
            Assert.Equal("Ana Pérez importó la liquidación N.º 000123 de Payway. Tiene 2 conceptos sin clasificar.",
                json.GetProperty("body").GetString());
            Assert.Equal("assets/icons/icon-192.png", json.GetProperty("icon").GetString());
            Assert.Equal("assets/icons/badge-96.png", json.GetProperty("badge").GetString());
            Assert.Equal("cc-4821", json.GetProperty("tag").GetString());
            Assert.Equal("es", json.GetProperty("lang").GetString());
            var data = json.GetProperty("data");
            Assert.Equal(4821, data.GetProperty("notificacionId").GetInt64());
            var accion = data.GetProperty("onActionClick").GetProperty("default");
            Assert.Equal("navigateLastFocusedOrOpen", accion.GetProperty("operation").GetString());
            Assert.Equal($"./#/liquidaciones/historial?id={liquidacionId}&notificacion=4821", accion.GetProperty("url").GetString());
        }

        [Theory]
        [InlineData("/mi-cuenta", 7L, "./#/mi-cuenta?notificacion=7")]
        [InlineData("/liquidaciones/historial?id=x&cliente=y", 8L, "./#/liquidaciones/historial?id=x&cliente=y&notificacion=8")]
        public void Payload_AccionAgregaNotificacionAlEnlace(string enlace, long id, string url)
        {
            Assert.Equal(("navigateLastFocusedOrOpen", url), PayloadPush.Accion(enlace, id));
        }

        [Fact]
        public void Payload_UnAnuncioSinEnlaceEnfocaLaApp()
        {
            var anuncio = PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio);
            anuncio.Id = 9;

            var json = Notificacion(PayloadPush.Armar(anuncio, "pt"));

            Assert.Equal("Mantenimiento", json.GetProperty("title").GetString());
            Assert.Equal("El sábado no hay servicio.", json.GetProperty("body").GetString());
            var accion = json.GetProperty("data").GetProperty("onActionClick").GetProperty("default");
            Assert.Equal("focusLastFocusedOrOpen", accion.GetProperty("operation").GetString());
            Assert.Equal("./", accion.GetProperty("url").GetString());
        }

        [Fact]
        public async Task Payload_NoTieneImportesCuitNiNombresDeArchivo()
        {
            const string cuit = "30712345678";
            using (var db = PruebasClientes.Contexto(_opciones))
            {
                var cliente = db.Clientes.Single(c => c.Id == PruebasClientes.ClienteA);
                cliente.Cuit = cuit;
                db.SaveChanges();
            }
            PruebasNotificaciones.CrearUsuario(_opciones, "admin-1", null, admin: true);
            var contextoCliente = PruebasClientes.DeA(Ana, "Ana Pérez (ana)");
            var contexto = PruebasClientes.Contexto(_opciones, contextoCliente);
            var servicio = new LiquidacionService(
                new LiquidacionRepository(contexto), new CuentaContableRepository(contexto), EjemplosEsperados.Lectores(),
                new ExportadorLiquidacionExcel(), EjemplosEsperados.Generador, contextoCliente,
                PruebasClientes.Registro(contexto, contextoCliente), PruebasClientes.Notificador(contexto));
            var archivo = EjemplosEsperados.Generador.Generar(Procesadora.Payway, FormatoArchivo.Pdf);
            Assert.True((await servicio.GuardarAsync(Procesadora.Payway, archivo.NombreArchivo, archivo.Contenido, [],
                new UsuarioActual(Ana, "Ana Pérez"))).Success);
            var cabecera = EjemplosEsperados.CabeceraDe(Procesadora.Payway);

            var notificaciones = PruebasNotificaciones.Notificaciones(_opciones);
            Assert.Equal(2, notificaciones.Count); // LiquidacionNueva para Beto y ConceptosSinClasificar para el Admin
            foreach (var notificacion in notificaciones)
            foreach (var idioma in TextosPush.Idiomas)
            {
                var payload = PayloadPush.Armar(notificacion, idioma);
                Assert.DoesNotContain(archivo.NombreArchivo, payload);
                Assert.DoesNotContain(Path.GetFileNameWithoutExtension(archivo.NombreArchivo), payload);
                Assert.DoesNotContain(cuit, payload);
                foreach (var importe in new[] { cabecera.Bruto, cabecera.Neto, cabecera.Neto - cabecera.Bruto })
                {
                    Assert.DoesNotContain(importe.ToString(CultureInfo.InvariantCulture), payload);
                    Assert.DoesNotContain(importe.ToString("N2", new CultureInfo("es-AR")), payload);
                    Assert.DoesNotContain(importe.ToString("N2", CultureInfo.InvariantCulture), payload);
                }
                Assert.DoesNotMatch(new Regex(@"\$\s?\d"), payload);
            }
        }

        // ---------- Textos en es, en y pt ----------

        public static TheoryData<TipoNotificacion, string> TiposEIdiomas()
        {
            var datos = new TheoryData<TipoNotificacion, string>();
            foreach (var tipo in Enum.GetValues<TipoNotificacion>())
            foreach (var idioma in TextosPush.Idiomas)
                datos.Add(tipo, idioma);
            return datos;
        }

        [Theory]
        [MemberData(nameof(TiposEIdiomas))]
        public void Textos_CadaTipoTieneTituloYTextoEnCadaIdioma(TipoNotificacion tipo, string idioma)
        {
            var (titulo, texto) = TextosPush.Armar(tipo, PruebasNotificaciones.DatosDe(tipo), idioma);

            Assert.False(string.IsNullOrWhiteSpace(titulo));
            Assert.False(string.IsNullOrWhiteSpace(texto));
            Assert.DoesNotContain("{", texto);
            if (tipo != TipoNotificacion.Anuncio && idioma != TextosPush.Espanol)
            {
                // Traducidos: distintos del español (el anuncio va tal como lo escribió el Admin).
                var (tituloEs, textoEs) = TextosPush.Armar(tipo, PruebasNotificaciones.DatosDe(tipo), TextosPush.Espanol);
                Assert.NotEqual(tituloEs, titulo);
                Assert.NotEqual(textoEs, texto);
            }
        }

        [Fact]
        public void Textos_SonLosSeisTipos()
        {
            Assert.Equal(6, Enum.GetValues<TipoNotificacion>().Length);
        }

        [Theory]
        [InlineData("es", 1, "Tiene 1 concepto sin clasificar.")]
        [InlineData("es", 3, "Tiene 3 conceptos sin clasificar.")]
        [InlineData("en", 1, "It has 1 unclassified line item.")]
        [InlineData("en", 3, "It has 3 unclassified line items.")]
        [InlineData("pt", 1, "Tem 1 lançamento sem classificação.")]
        [InlineData("pt", 3, "Tem 3 lançamentos sem classificação.")]
        public void Textos_SingularYPluralDeLosPendientes(string idioma, int pendientes, string final)
        {
            var datos = PruebasNotificaciones.DatosDe(TipoNotificacion.LiquidacionNueva);
            datos.Pendientes = pendientes;

            var (_, texto) = TextosPush.Armar(TipoNotificacion.LiquidacionNueva, datos, idioma);

            Assert.EndsWith(final, texto);
        }

        [Fact]
        public void Textos_SinPendientesNiAutor()
        {
            var datos = new DatosNotificacion { Procesadora = "MercadoPago", Numero = "1", Pendientes = 0 };

            Assert.Equal("Alguien de tu empresa importó la liquidación N.º 1 de Mercado Pago.",
                TextosPush.Armar(TipoNotificacion.LiquidacionNueva, datos, "es").Texto);
            Assert.Equal("Liquidación nueva", TextosPush.Armar(TipoNotificacion.LiquidacionNueva, datos, "de").Titulo);
        }

        // ---------- El enviador real (Lib.Net.Http.WebPush) contra un servicio push simulado ----------

        private sealed class ServicioPushSimulado : HttpMessageHandler
        {
            private readonly HttpStatusCode _estado;

            public ServicioPushSimulado(HttpStatusCode estado) => _estado = estado;

            public List<HttpRequestMessage> Pedidos { get; } = [];

            protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            {
                Pedidos.Add(request);
                var respuesta = new HttpResponseMessage(_estado) { RequestMessage = request };
                if (_estado == HttpStatusCode.TooManyRequests)
                    respuesta.Headers.RetryAfter = new System.Net.Http.Headers.RetryConditionHeaderValue(TimeSpan.FromSeconds(1));
                return Task.FromResult(respuesta);
            }
        }

        private static SuscripcionPush SuscripcionReal()
        {
            using var ecdh = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
            var suscripcion = PruebasNotificaciones.Suscripcion(Ana, "es");
            suscripcion.Id = 17;
            suscripcion.P256dh = Base64Url.Codificar(PruebasNotificaciones.PuntoSinComprimir(ecdh.ExportParameters(false).Q));
            suscripcion.Auth = Base64Url.Codificar(RandomNumberGenerator.GetBytes(16));
            return suscripcion;
        }

        [Theory]
        [InlineData(HttpStatusCode.Created, ResultadoEnvioPush.Enviada)]
        [InlineData(HttpStatusCode.Gone, ResultadoEnvioPush.Vencida)]
        [InlineData(HttpStatusCode.NotFound, ResultadoEnvioPush.Vencida)]
        [InlineData(HttpStatusCode.InternalServerError, ResultadoEnvioPush.Error)]
        [InlineData(HttpStatusCode.TooManyRequests, ResultadoEnvioPush.Error)]
        [InlineData(HttpStatusCode.Forbidden, ResultadoEnvioPush.Error)]
        public async Task EnviadorReal_MapeaLaRespuestaDelServicioPush(HttpStatusCode estado, ResultadoEnvioPush esperado)
        {
            var servicioPush = new ServicioPushSimulado(estado);
            using var enviador = new EnviadorPushWebPush(PruebasNotificaciones.PushEncendido(), NullLogger<EnviadorPushWebPush>.Instance, servicioPush);
            var suscripcion = SuscripcionReal();

            var resultado = await enviador.EnviarAsync(suscripcion, PayloadPush.Prueba("es"));

            Assert.Equal(esperado, resultado);
            var pedido = Assert.Single(servicioPush.Pedidos); // sin reintentos
            Assert.Equal(HttpMethod.Post, pedido.Method);
            Assert.Equal(suscripcion.Endpoint, pedido.RequestUri!.ToString());
            Assert.Equal("86400", pedido.Headers.GetValues("TTL").Single());
            Assert.Equal("vapid", pedido.Headers.Authorization!.Scheme);
            Assert.Contains("aes128gcm", pedido.Content!.Headers.ContentEncoding);
        }

        [Fact]
        public async Task EnviadorReal_ConElPushApagadoNoEnvia()
        {
            var servicioPush = new ServicioPushSimulado(HttpStatusCode.Created);
            using var enviador = new EnviadorPushWebPush(OpcionesPush.Apagado, NullLogger<EnviadorPushWebPush>.Instance, servicioPush);

            Assert.Equal(ResultadoEnvioPush.Error, await enviador.EnviarAsync(SuscripcionReal(), PayloadPush.Prueba("es")));
            Assert.Empty(servicioPush.Pedidos);
        }

        // ---------- E2: el interceptor y el envío en segundo plano ----------

        [Fact]
        public async Task Interceptor_EncolaLasNotificacionesGuardadasYNadaSiElGuardadoFalla()
        {
            var cola = new ColaPush();
            var opciones = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseInMemoryDatabase($"interceptor-{Guid.NewGuid()}")
                .AddInterceptors(new NotificacionesGuardadasInterceptor(cola))
                .Options;

            List<long> ids;
            await using (var db = new ApplicationDbContext(opciones, ContextoCliente.Sistema()))
            {
                var nuevas = new[]
                {
                    PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio), PruebasNotificaciones.Nueva(Beto, TipoNotificacion.Anuncio)
                };
                db.Notificaciones.AddRange(nuevas);
                db.Clientes.Add(new Cliente { Id = PruebasClientes.ClienteA, Nombre = "A", FechaAltaUtc = DateTime.UtcNow });
                await db.SaveChangesAsync();
                ids = nuevas.Select(n => n.Id).ToList();

                // Sin notificaciones nuevas no encola nada.
                db.Clientes.Single().Nombre = "A2";
                db.SaveChanges();
            }
            Assert.Equal(ids, Leer(cola));

            await using (var db = new ApplicationDbContext(opciones, ContextoCliente.Sistema()))
            {
                db.Notificaciones.Add(PruebasNotificaciones.Nueva(Ana, TipoNotificacion.Anuncio));
                // Mismo Id que un cliente que ya existe: el SaveChanges falla.
                db.Clientes.Add(new Cliente { Id = PruebasClientes.ClienteA, Nombre = "Repetido", FechaAltaUtc = DateTime.UtcNow });
                await Assert.ThrowsAnyAsync<Exception>(() => db.SaveChangesAsync());
            }
            Assert.Empty(Leer(cola));

            static List<long> Leer(ColaPush cola)
            {
                var leidos = new List<long>();
                while (cola.Lector.TryRead(out var id))
                    leidos.Add(id);
                return leidos;
            }
        }

        [Fact]
        public async Task SegundoPlano_LaAccionRespondeSinEsperarElEnvio()
        {
            var enviador = new EnviadorFalso { Demora = TimeSpan.FromSeconds(2) };
            var nombre = $"segundo-plano-{Guid.NewGuid()}";
            var servicios = new ServiceCollection();
            servicios.AddLogging();
            servicios.AddSingleton<ColaPush>();
            servicios.AddSingleton<NotificacionesGuardadasInterceptor>();
            servicios.AddScoped(_ => ContextoCliente.DeAdmin(usuarioId: "admin-1", usuarioNombre: "Admin Uno (admin1)"));
            servicios.AddScoped<IContextoCliente>(sp => sp.GetRequiredService<ContextoCliente>());
            servicios.AddDbContext<ApplicationDbContext>((sp, o) =>
                o.UseInMemoryDatabase(nombre).AddInterceptors(sp.GetRequiredService<NotificacionesGuardadasInterceptor>()));
            servicios.AddScoped<INotificacionRepository, NotificacionRepository>();
            servicios.AddScoped<ISuscripcionPushRepository, SuscripcionPushRepository>();
            servicios.AddScoped<IDespachadorPush, DespachadorPush>();
            servicios.AddSingleton(PruebasNotificaciones.PushEncendido());
            servicios.AddSingleton<IEnviadorPush>(enviador);
            servicios.AddSingleton<ServicioEnvioPush>();
            await using var proveedor = servicios.BuildServiceProvider();

            await using (var scope = proveedor.CreateAsyncScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                db.Clientes.Add(new Cliente { Id = PruebasClientes.ClienteA, Nombre = PruebasClientes.NombreA, FechaAltaUtc = DateTime.UtcNow });
                db.Users.Add(new AppUser
                {
                    Id = Ana, UserName = Ana, Email = "ana@example.com", FirstName = "Ana", LastName = "Pérez",
                    PhoneNumber = "", ImageUrl = "", ClienteId = PruebasClientes.ClienteA
                });
                db.SuscripcionesPush.Add(PruebasNotificaciones.Suscripcion(Ana, "es"));
                await db.SaveChangesAsync();
            }

            var envio = proveedor.GetRequiredService<ServicioEnvioPush>();
            await envio.StartAsync(CancellationToken.None);
            try
            {
                var reloj = Stopwatch.StartNew();
                await using (var scope = proveedor.CreateAsyncScope())
                {
                    var sp = scope.ServiceProvider;
                    var db = sp.GetRequiredService<ApplicationDbContext>();
                    var servicio = new NotificacionService(sp.GetRequiredService<INotificacionRepository>(),
                        PruebasClientes.Notificador(db), new ClienteRepository(db),
                        PruebasClientes.Registro(db, sp.GetRequiredService<IContextoCliente>()));
                    var resultado = await servicio.EnviarAnuncioAsync(new NuevoAnuncioDto
                    {
                        Titulo = "Hola", Mensaje = "Prueba", ClienteId = PruebasClientes.ClienteA
                    });
                    Assert.True(resultado.Success, resultado.ErrorMessage);
                }
                var duracionAccion = reloj.Elapsed;

                while (enviador.Envios.Count == 0 && reloj.Elapsed < TimeSpan.FromSeconds(15))
                    await Task.Delay(50);

                Assert.True(duracionAccion < TimeSpan.FromSeconds(1), $"La acción tardó {duracionAccion.TotalMilliseconds} ms.");
                var (suscripcion, payload) = Assert.Single(enviador.Envios);
                Assert.Equal(Ana, suscripcion.UsuarioId);
                Assert.Equal("Hola", Notificacion(payload).GetProperty("title").GetString());
                Assert.True(reloj.Elapsed >= TimeSpan.FromSeconds(2));
            }
            finally
            {
                await envio.StopAsync(CancellationToken.None);
            }
        }

        [Fact]
        public async Task SegundoPlano_ConElPushApagadoVaciaLaColaSinEnviar()
        {
            var cola = new ColaPush();
            var servicios = new ServiceCollection().BuildServiceProvider();
            var envio = new ServicioEnvioPush(cola, servicios.GetRequiredService<IServiceScopeFactory>(), OpcionesPush.Apagado,
                NullLogger<ServicioEnvioPush>.Instance);
            await envio.StartAsync(CancellationToken.None);

            cola.Encolar([1, 2, 3]);
            // La cola es de un solo lector: se mira recién con el servicio parado. Sin push no crea scopes (no envía).
            await Task.Delay(300);
            await envio.StopAsync(CancellationToken.None);

            Assert.False(cola.Lector.TryRead(out _));
        }
    }
}
