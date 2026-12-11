using System.Security.Claims;
using System.Text.Json;
using CuentaClara.API.Middleware;
using CuentaClara.Application.Comun;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Clientes;
using Microsoft.AspNetCore.Http;

namespace CuentaClara.Tests.Clientes
{
    /// <summary>SPEC 09, A2 y A4: qué cliente ve cada pedido según el usuario, su rol, su cliente y X-Cliente-Id.</summary>
    public class ContextoClienteMiddlewareTests
    {
        private static readonly Guid ClienteA = PruebasClientes.ClienteA;
        private static readonly Guid ClienteB = PruebasClientes.ClienteB;

        private sealed record Resultado(bool Siguio, int Estado, string? Codigo, ContextoCliente Contexto);

        private static async Task<Resultado> EjecutarAsync(
            ClientesFalsos clientes, string? userId, bool admin = false, string? encabezado = null, string ruta = "/api/Liquidaciones")
        {
            var http = new DefaultHttpContext();
            http.Request.Path = ruta;
            http.Response.Body = new MemoryStream();
            if (encabezado != null)
                http.Request.Headers[ContextoClienteMiddleware.EncabezadoCliente] = encabezado;
            if (userId != null)
            {
                var claims = new List<Claim>
                {
                    new(ClaimTypes.NameIdentifier, userId),
                    new(ClaimTypes.Name, "ana"),
                    new("firstName", "Ana"),
                    new("lastName", "Pérez")
                };
                if (admin)
                    claims.Add(new Claim(ClaimTypes.Role, NombresRoles.Admin));
                http.User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Prueba"));
            }

            var siguio = false;
            var middleware = new ContextoClienteMiddleware(_ => { siguio = true; return Task.CompletedTask; });
            var contexto = new ContextoCliente();
            await middleware.InvokeAsync(http, contexto, clientes);

            string? codigo = null;
            if (http.Response.Body.Length > 0)
            {
                http.Response.Body.Position = 0;
                using var json = await JsonDocument.ParseAsync(http.Response.Body);
                Assert.False(json.RootElement.GetProperty("success").GetBoolean());
                var errores = json.RootElement.GetProperty("errors");
                codigo = errores.ValueKind == JsonValueKind.Array ? errores[0].GetString() : null;
            }
            return new Resultado(siguio, http.Response.StatusCode, codigo, contexto);
        }

        [Fact]
        public async Task UsuarioDeUnClienteActivoVeSoloSuClienteAunqueMandeOtro()
        {
            var clientes = new ClientesFalsos().ConUsuario("u1", ClienteA, "Cliente A", activo: true).ConCliente(ClienteB, "Cliente B");

            var r = await EjecutarAsync(clientes, "u1", encabezado: ClienteB.ToString());

            Assert.True(r.Siguio);
            Assert.False(r.Contexto.VerTodos);
            Assert.False(r.Contexto.EsAdmin);
            Assert.Equal(ClienteA, r.Contexto.ClienteId);
            Assert.Equal("Cliente A", r.Contexto.ClienteNombre);
            Assert.Equal("Ana Pérez (ana)", r.Contexto.UsuarioNombre);
            Assert.Equal("u1", r.Contexto.UsuarioId);
        }

        [Fact]
        public async Task UsuarioDeUnClienteSuspendidoEs403ClienteSuspendido()
        {
            var clientes = new ClientesFalsos().ConUsuario("u1", ClienteA, "Cliente A", activo: false);

            var r = await EjecutarAsync(clientes, "u1");

            Assert.False(r.Siguio);
            Assert.Equal(StatusCodes.Status403Forbidden, r.Estado);
            Assert.Equal(MensajesClientes.CodigoClienteSuspendido, r.Codigo);
        }

        [Fact]
        public async Task UsuarioSinClienteEs403SinCliente()
        {
            var r = await EjecutarAsync(new ClientesFalsos().ConUsuario("u1", null, null, activo: false), "u1");

            Assert.False(r.Siguio);
            Assert.Equal(StatusCodes.Status403Forbidden, r.Estado);
            Assert.Equal(MensajesClientes.CodigoSinCliente, r.Codigo);
        }

        [Fact]
        public async Task UsuarioBorradoEs401()
        {
            var r = await EjecutarAsync(new ClientesFalsos(), "borrado");

            Assert.False(r.Siguio);
            Assert.Equal(StatusCodes.Status401Unauthorized, r.Estado);
        }

        [Fact]
        public async Task AdminSinEncabezadoVeTodos()
        {
            var r = await EjecutarAsync(new ClientesFalsos().ConUsuario("admin", null, null, activo: false), "admin", admin: true);

            Assert.True(r.Siguio);
            Assert.True(r.Contexto.EsAdmin);
            Assert.True(r.Contexto.VerTodos);
            Assert.Null(r.Contexto.ClienteId);
        }

        [Fact]
        public async Task AdminConUnClienteExistenteLoVeAunqueEsteSuspendido()
        {
            var clientes = new ClientesFalsos().ConUsuario("admin", null, null, activo: false).ConCliente(ClienteB, "Cliente B");

            var r = await EjecutarAsync(clientes, "admin", admin: true, encabezado: ClienteB.ToString());

            Assert.True(r.Siguio);
            Assert.False(r.Contexto.VerTodos);
            Assert.Equal(ClienteB, r.Contexto.ClienteId);
            Assert.Equal("Cliente B", r.Contexto.ClienteNombre);
        }

        [Theory]
        [InlineData("aaaaaaaa-0000-0000-0000-0000000000ff")]
        [InlineData("no-es-un-guid")]
        public async Task AdminConUnClienteQueNoExisteEs404(string encabezado)
        {
            var r = await EjecutarAsync(new ClientesFalsos().ConUsuario("admin", null, null, activo: false), "admin", admin: true, encabezado: encabezado);

            Assert.False(r.Siguio);
            Assert.Equal(StatusCodes.Status404NotFound, r.Estado);
            Assert.Equal(MensajesClientes.CodigoClienteInexistente, r.Codigo);
        }

        [Theory]
        [InlineData("/api/Users/login")]
        [InlineData("/api/Users/logout")]
        [InlineData("/index.html")]
        public async Task LoginLogoutYArchivosNoPasanPorElControl(string ruta)
        {
            // Un usuario de un cliente suspendido puede volver al login o cerrar la sesión.
            var clientes = new ClientesFalsos().ConUsuario("u1", ClienteA, "Cliente A", activo: false);

            var r = await EjecutarAsync(clientes, "u1", ruta: ruta);

            Assert.True(r.Siguio);
            Assert.Equal(0, clientes.Consultas);
        }

        [Fact]
        public async Task SinSesionNoHaceNadaYElContextoNoVeNingunCliente()
        {
            var clientes = new ClientesFalsos();

            var r = await EjecutarAsync(clientes, null);

            Assert.True(r.Siguio);
            Assert.Equal(0, clientes.Consultas);
            Assert.False(r.Contexto.VerTodos);
            Assert.Equal(Guid.Empty, r.Contexto.ClienteId);
        }

        /// <summary>Solo lo que usa el middleware: pertenencia del usuario y nombre del cliente.</summary>
        private sealed class ClientesFalsos : IClienteRepository
        {
            private readonly Dictionary<string, PertenenciaUsuario> _usuarios = new();
            private readonly Dictionary<Guid, string> _clientes = new();

            public int Consultas { get; private set; }

            public ClientesFalsos ConUsuario(string id, Guid? clienteId, string? clienteNombre, bool activo)
            {
                _usuarios[id] = new PertenenciaUsuario(true, clienteId, clienteNombre, activo);
                if (clienteId is { } c && clienteNombre != null)
                    _clientes[c] = clienteNombre;
                return this;
            }

            public ClientesFalsos ConCliente(Guid id, string nombre)
            {
                _clientes[id] = nombre;
                return this;
            }

            public Task<PertenenciaUsuario> ObtenerPertenenciaAsync(string userId)
            {
                Consultas++;
                return Task.FromResult(_usuarios.GetValueOrDefault(userId, PertenenciaUsuario.Inexistente));
            }

            public Task<string?> ObtenerNombreAsync(Guid id) => Task.FromResult(_clientes.GetValueOrDefault(id));

            public Task<(IReadOnlyList<ClienteResumen> Items, int Total)> ListarAsync(FiltroClientes filtro, CriterioPagina<CampoOrdenClientes> pagina) => throw new NotSupportedException();
            public Task<ClienteResumen?> ObtenerResumenAsync(Guid id) => throw new NotSupportedException();
            public Task<Cliente?> ObtenerAsync(Guid id) => throw new NotSupportedException();
            public Task<bool> ExisteNombreAsync(string nombre, Guid? excepto) => throw new NotSupportedException();
            public Task<bool> ExisteCuitAsync(string cuit, Guid? excepto) => throw new NotSupportedException();
            public Task<bool> AgregarConPlanAsync(Cliente cliente) => throw new NotSupportedException();
            public Task<bool> GuardarCambiosAsync() => throw new NotSupportedException();
            public Task<(int Usuarios, int Liquidaciones)> ContarDatosAsync(Guid id) => throw new NotSupportedException();
            public Task BorrarAsync(Cliente cliente) => throw new NotSupportedException();
        }
    }
}
