using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using CuentaClara.API.Models;
using CuentaClara.Application.Comun;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Clientes;

namespace CuentaClara.API.Middleware
{
    /// <summary>
    /// Establece qué cliente ve cada pedido autenticado a la API (SPEC 09, A2). Va entre UseAuthentication y
    /// UseAuthorization. Lee el cliente del usuario de la base en cada pedido (una consulta, sin caché), así una
    /// suspensión o un cambio de cliente rige desde el pedido siguiente:
    /// <list type="bullet">
    /// <item>Admin: sin X-Cliente-Id ve todos los clientes; con uno existente, solo ese (aunque esté suspendido);
    /// con uno que no existe, 404 con errors ["cliente-inexistente"].</item>
    /// <item>El resto: su cliente. X-Cliente-Id se ignora. Sin cliente → 403 ["sin-cliente"]; con el cliente
    /// suspendido → 403 ["cliente-suspendido"].</item>
    /// </list>
    /// Login y logout no pasan por acá: un token viejo no tiene que impedir iniciar otra sesión.
    /// </summary>
    public class ContextoClienteMiddleware
    {
        public const string EncabezadoCliente = "X-Cliente-Id";

        private static readonly JsonSerializerOptions OpcionesJson = new(JsonSerializerDefaults.Web);

        private readonly RequestDelegate _next;

        public ContextoClienteMiddleware(RequestDelegate next)
        {
            _next = next;
        }

        public async Task InvokeAsync(HttpContext http, ContextoCliente contexto, IClienteRepository clientes)
        {
            var ruta = http.Request.Path;
            if (http.User.Identity?.IsAuthenticated != true
                || !ruta.StartsWithSegments("/api")
                || ruta.StartsWithSegments("/api/Users/login")
                || ruta.StartsWithSegments("/api/Users/logout"))
            {
                await _next(http);
                return;
            }

            var userId = http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? http.User.FindFirstValue(JwtRegisteredClaimNames.NameId);
            var pertenencia = string.IsNullOrEmpty(userId) ? null : await clientes.ObtenerPertenenciaAsync(userId);
            if (pertenencia is not { UsuarioExiste: true })
            {
                await ResponderAsync(http, StatusCodes.Status401Unauthorized, "Sesión inválida", null);
                return;
            }

            var esAdmin = http.User.IsInRole(NombresRoles.Admin);
            contexto.EstablecerUsuario(userId, NombreUsuario(http.User), esAdmin);

            if (esAdmin)
            {
                var elegido = http.Request.Headers[EncabezadoCliente].ToString().Trim();
                if (elegido.Length == 0)
                {
                    contexto.VerTodosLosClientes();
                }
                else if (Guid.TryParse(elegido, out var clienteId) && await clientes.ObtenerNombreAsync(clienteId) is { } nombre)
                {
                    contexto.ElegirCliente(clienteId, nombre);
                }
                else
                {
                    await ResponderAsync(http, StatusCodes.Status404NotFound,
                        MensajesClientes.ClienteElegidoInexistente, MensajesClientes.CodigoClienteInexistente);
                    return;
                }
            }
            else if (pertenencia.ClienteId is not { } propio)
            {
                await ResponderAsync(http, StatusCodes.Status403Forbidden, MensajesClientes.SinCliente, MensajesClientes.CodigoSinCliente);
                return;
            }
            else if (!pertenencia.ClienteActivo)
            {
                await ResponderAsync(http, StatusCodes.Status403Forbidden,
                    MensajesClientes.Suspendido(pertenencia.ClienteNombre), MensajesClientes.CodigoClienteSuspendido);
                return;
            }
            else
            {
                contexto.ElegirCliente(propio, pertenencia.ClienteNombre ?? "");
            }

            await _next(http);
        }

        /// <summary>"Nombre Apellido (usuario)" de los claims del JWT (JwtGenerator), para el registro de acciones.</summary>
        private static string NombreUsuario(ClaimsPrincipal usuario)
        {
            var nombre = $"{usuario.FindFirstValue("firstName")} {usuario.FindFirstValue("lastName")}".Trim();
            var cuenta = usuario.FindFirstValue(ClaimTypes.Name) ?? usuario.FindFirstValue(JwtRegisteredClaimNames.UniqueName);
            if (nombre.Length == 0)
                return cuenta ?? "Usuario desconocido";
            return string.IsNullOrEmpty(cuenta) ? nombre : $"{nombre} ({cuenta})";
        }

        private static async Task ResponderAsync(HttpContext http, int estado, string mensaje, string? codigo)
        {
            var resultado = new ApiResult(false, mensaje) { Errors = codigo == null ? null : [codigo] };
            http.Response.StatusCode = estado;
            http.Response.ContentType = "application/json";
            await http.Response.WriteAsync(JsonSerializer.Serialize(resultado, OpcionesJson));
        }
    }

    public static class ContextoClienteMiddlewareExtensions
    {
        public static IApplicationBuilder UseContextoCliente(this IApplicationBuilder app) =>
            app.UseMiddleware<ContextoClienteMiddleware>();
    }
}
