using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using CuentaClara.API.Controllers;
using CuentaClara.Application.DTOs;
using CuentaClara.Application.DTOs.Clientes;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Apariencia;
using CuentaClara.Tests.Administracion;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit.Abstractions;

namespace CuentaClara.Tests.Apariencia
{
    /// <summary>
    /// SPEC 12, E2 y E3 de punta a punta en el pipeline de MVC (sin servidor): ruteo, [Authorize], el filtro
    /// ModeloInvalidoComoApiResult, UsersController y las opciones de JSON de Program.cs (camelCase y
    /// JsonStringEnumConverter), con el UserService real sobre Identity en memoria. La sesión la da un esquema de
    /// prueba que toma el id del usuario de un encabezado y lo pone en el claim NameIdentifier, como JwtBearer.
    /// </summary>
    public class AparienciaApiTests : IdentityEnMemoria
    {
        private const string Esquema = "Prueba";
        private const string EncabezadoUsuario = "X-Usuario-Prueba";
        private const string Ruta = "/api/Users/me/apariencia";

        /// <summary>Las de AddJsonOptions en Program.cs: las de MVC (Web, camelCase) más los enums como texto.</summary>
        private static readonly JsonSerializerOptions OpcionesApi =
            new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

        private readonly ITestOutputHelper _salida;

        public AparienciaApiTests(ITestOutputHelper salida)
        {
            _salida = salida;
        }

        private sealed record Respuesta(int Status, string Texto)
        {
            public JsonElement Json => JsonDocument.Parse(Texto).RootElement;
        }

        private async Task<Respuesta> EnviarAsync(string metodo, string ruta, string? json, string? usuarioId)
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions
            {
                ApplicationName = typeof(UsersController).Assembly.GetName().Name,
            });
            builder.Logging.ClearProviders();
            builder.Services.AddControllers()
                .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
            builder.Services.AddAuthentication(Esquema).AddScheme<AuthenticationSchemeOptions, SesionDePrueba>(Esquema, null);
            builder.Services.AddAuthorization();
            var abiertos = new List<IDisposable>();
            builder.Services.AddScoped<IUserService>(_ =>
            {
                var s = Nuevos();
                abiertos.Add(s);
                return s.UserService;
            });

            await using var app = builder.Build();
            app.UseRouting();
            app.UseAuthentication();
            app.UseAuthorization();
            app.UseEndpoints(_ => { });
            app.MapControllers();
            var pipeline = ((IApplicationBuilder)app).Build();

            try
            {
                using var scope = app.Services.CreateScope();
                var contexto = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
                contexto.Request.Method = metodo;
                contexto.Request.Path = ruta;
                if (json != null)
                {
                    var bytes = Encoding.UTF8.GetBytes(json);
                    contexto.Request.ContentType = "application/json";
                    contexto.Request.Body = new MemoryStream(bytes);
                    contexto.Request.ContentLength = bytes.Length;
                }
                if (usuarioId != null)
                    contexto.Request.Headers[EncabezadoUsuario] = usuarioId;
                var cuerpo = new MemoryStream();
                contexto.Response.Body = cuerpo;

                await pipeline(contexto);
                await contexto.Response.CompleteAsync();

                var respuesta = new Respuesta(contexto.Response.StatusCode, Encoding.UTF8.GetString(cuerpo.ToArray()));
                _salida.WriteLine($"{metodo} {ruta} {json} → {respuesta.Status} {respuesta.Texto}");
                return respuesta;
            }
            finally
            {
                abiertos.ForEach(s => s.Dispose());
            }
        }

        private async Task<AparienciaDto?> AparienciaGuardadaAsync(string id)
        {
            using var s = Nuevos();
            return (await s.UserService.GetByIdAsync(id)).User!.Apariencia;
        }

        // ---------- PUT /api/Users/me/apariencia ----------

        [Fact]
        public async Task Put_Responde200ConLaAparienciaYGetMeLaDevuelve()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var put = await EnviarAsync(HttpMethods.Put, Ruta, """{ "modo": "Oscuro", "acento": "Violeta", "altoContraste": null }""", id);

            Assert.Equal(StatusCodes.Status200OK, put.Status);
            Assert.True(put.Json.GetProperty("success").GetBoolean());
            Assert.Equal("Apariencia guardada.", put.Json.GetProperty("message").GetString());
            var data = put.Json.GetProperty("data");
            Assert.Equal("Oscuro", data.GetProperty("modo").GetString());
            Assert.Equal("Violeta", data.GetProperty("acento").GetString());
            Assert.Equal(JsonValueKind.Null, data.GetProperty("altoContraste").ValueKind);

            var me = await EnviarAsync(HttpMethods.Get, "/api/Users/me", null, id);
            Assert.Equal(StatusCodes.Status200OK, me.Status);
            var apariencia = me.Json.GetProperty("data").GetProperty("apariencia");
            Assert.Equal("Oscuro", apariencia.GetProperty("modo").GetString());
            Assert.Equal("Violeta", apariencia.GetProperty("acento").GetString());
            Assert.Equal(JsonValueKind.Null, apariencia.GetProperty("altoContraste").ValueKind);
            Assert.Equal(JsonValueKind.Null, me.Json.GetProperty("data").GetProperty("clienteAcento").ValueKind);
        }

        [Fact]
        public async Task GetMe_DeUnaCuentaSinAparienciaTraeAparienciaNullYElColorDelCliente()
        {
            using (var s = Nuevos())
            {
                (await s.Contexto.Clientes.FindAsync(ClientePruebas))!.Acento = Acento.Azul;
                await s.Contexto.SaveChangesAsync();
            }
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var me = await EnviarAsync(HttpMethods.Get, "/api/Users/me", null, id);

            var data = me.Json.GetProperty("data");
            Assert.Equal(JsonValueKind.Null, data.GetProperty("apariencia").ValueKind);
            Assert.Equal("Azul", data.GetProperty("clienteAcento").GetString());
        }

        [Theory]
        [InlineData("""{ "modo": "Oscuro", "acento": "Rosa" }""")]
        [InlineData("""{ "modo": "Lila" }""")]
        [InlineData("""{ "modo": "Claro", "altoContraste": "si" }""")]
        public async Task Put_ConUnValorDesconocidoEs400ConElApiResultYNoGuardaNada(string json)
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var put = await EnviarAsync(HttpMethods.Put, Ruta, json, id);

            Assert.Equal(StatusCodes.Status400BadRequest, put.Status);
            Assert.False(put.Json.GetProperty("success").GetBoolean());
            Assert.Equal("Los datos enviados no son válidos.", put.Json.GetProperty("message").GetString());
            Assert.NotEmpty(put.Json.GetProperty("errors").EnumerateArray());
            Assert.Null(await AparienciaGuardadaAsync(id));
        }

        [Theory]
        [InlineData("""{ "acento": "Violeta", "altoContraste": true }""")]
        [InlineData("""{ "modo": null, "acento": "Violeta" }""")]
        [InlineData("""{}""")]
        [InlineData("")]
        public async Task Put_SinModoEs400ConElApiResultYNoGuardaNada(string json)
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var put = await EnviarAsync(HttpMethods.Put, Ruta, json, id);

            Assert.Equal(StatusCodes.Status400BadRequest, put.Status);
            Assert.False(put.Json.GetProperty("success").GetBoolean());
            Assert.Equal("Los datos enviados no son válidos.", put.Json.GetProperty("message").GetString());
            Assert.NotEmpty(put.Json.GetProperty("errors").EnumerateArray());
            Assert.Null(await AparienciaGuardadaAsync(id));
        }

        [Fact]
        public async Task Put_ConUnNumeroQueNoEsUnModoEs400DelServicio()
        {
            var id = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);

            var put = await EnviarAsync(HttpMethods.Put, Ruta, """{ "modo": 7 }""", id);

            Assert.Equal(StatusCodes.Status400BadRequest, put.Status);
            Assert.False(put.Json.GetProperty("success").GetBoolean());
            Assert.Equal("La apariencia no es válida.", put.Json.GetProperty("message").GetString());
            Assert.Null(await AparienciaGuardadaAsync(id));
        }

        [Fact]
        public async Task Put_SiempreGuardaLaDelUsuarioDeLaSesionAunqueElBodyNombreAOtro()
        {
            var ana = await CrearUsuarioAsync("ana", roles: NombresRoles.Cliente);
            var beto = await CrearUsuarioAsync("beto", roles: NombresRoles.Cliente);

            var put = await EnviarAsync(HttpMethods.Put, Ruta,
                $$"""{ "modo": "Oscuro", "acento": "Cian", "id": "{{beto}}", "userId": "{{beto}}" }""", ana);

            Assert.Equal(StatusCodes.Status200OK, put.Status);
            Assert.Equal(Acento.Cian, (await AparienciaGuardadaAsync(ana))!.Acento);
            Assert.Null(await AparienciaGuardadaAsync(beto));
        }

        [Fact]
        public async Task Put_SinSesionEs401()
        {
            var put = await EnviarAsync(HttpMethods.Put, Ruta, """{ "modo": "Oscuro" }""", usuarioId: null);

            Assert.Equal(StatusCodes.Status401Unauthorized, put.Status);
        }

        [Fact]
        public async Task Put_ConElIdDeOtroUsuarioEnLaRutaNoTieneEndpoint()
        {
            var ana = await CrearUsuarioAsync("ana", roles: NombresRoles.Admin);
            var beto = await CrearUsuarioAsync("beto", roles: NombresRoles.Cliente);

            var put = await EnviarAsync(HttpMethods.Put, $"/api/Users/{beto}/apariencia", """{ "modo": "Oscuro" }""", ana);

            Assert.Equal(StatusCodes.Status404NotFound, put.Status);
            Assert.Null(await AparienciaGuardadaAsync(beto));
        }

        // ---------- Serialización: los enums viajan como texto ----------

        [Fact]
        public void UserDto_SerializaLaAparienciaYElColorDelClienteComoTexto()
        {
            var dto = new UserDto
            {
                Id = "1",
                UserName = "ana",
                Email = "ana@example.com",
                FirstName = "Ana",
                LastName = "Pérez",
                PhoneNumber = "",
                ClienteAcento = Acento.Azul,
                Apariencia = new AparienciaDto { Modo = ModoApariencia.Sistema, Acento = Acento.Violeta, AltoContraste = true }
            };

            var json = JsonSerializer.SerializeToElement(dto, OpcionesApi);

            Assert.Equal("Azul", json.GetProperty("clienteAcento").GetString());
            var apariencia = json.GetProperty("apariencia");
            Assert.Equal("Sistema", apariencia.GetProperty("modo").GetString());
            Assert.Equal("Violeta", apariencia.GetProperty("acento").GetString());
            Assert.True(apariencia.GetProperty("altoContraste").GetBoolean());

            var sinApariencia = JsonSerializer.SerializeToElement(new UserDto(), OpcionesApi);
            Assert.Equal(JsonValueKind.Null, sinApariencia.GetProperty("apariencia").ValueKind);
            Assert.Equal(JsonValueKind.Null, sinApariencia.GetProperty("clienteAcento").ValueKind);
        }

        [Fact]
        public void Clientes_SerializanYLeenElColorComoTexto()
        {
            var resumen = JsonSerializer.SerializeToElement(new ClienteResumenDto { Nombre = "Empresa", Acento = Acento.Grafito }, OpcionesApi);
            var detalle = JsonSerializer.SerializeToElement(new ClienteDto { Nombre = "Empresa", Acento = Acento.Indigo }, OpcionesApi);
            var leido = JsonSerializer.Deserialize<GuardarClienteDto>("""{ "nombre": "Empresa", "acento": "Violeta" }""", OpcionesApi)!;

            Assert.Equal("Grafito", resumen.GetProperty("acento").GetString());
            Assert.Equal("Indigo", detalle.GetProperty("acento").GetString());
            Assert.Equal(Acento.Violeta, leido.Acento);
            Assert.Throws<JsonException>(() =>
                JsonSerializer.Deserialize<GuardarClienteDto>("""{ "nombre": "Empresa", "acento": "Rosa" }""", OpcionesApi));
        }

        [Fact]
        public void Enums_TienenLosIdsYElOrdenDelSpec()
        {
            // npm run temas compara estos ids con $cc-acentos y ACENTOS (SPEC 12, T1).
            Assert.Equal(new[] { "Esmeralda", "Cian", "Azul", "Indigo", "Violeta", "Grafito" }, Enum.GetNames<Acento>());
            Assert.Equal(new[] { "Claro", "Oscuro", "Sistema" }, Enum.GetNames<ModoApariencia>());
        }

        /// <summary>Sesión de prueba: el id del usuario viene en un encabezado y va al claim NameIdentifier, como el JWT.</summary>
        private sealed class SesionDePrueba : AuthenticationHandler<AuthenticationSchemeOptions>
        {
            public SesionDePrueba(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
                : base(options, logger, encoder)
            {
            }

            protected override Task<AuthenticateResult> HandleAuthenticateAsync()
            {
                var id = Request.Headers[EncabezadoUsuario].ToString();
                if (string.IsNullOrEmpty(id))
                    return Task.FromResult(AuthenticateResult.NoResult());

                var identidad = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, id)], Esquema);
                return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identidad), Esquema)));
            }
        }
    }
}
