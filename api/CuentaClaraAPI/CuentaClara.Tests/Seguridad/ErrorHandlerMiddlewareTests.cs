using System.Text.Json;
using CuentaClara.API.Middleware;
using CuentaClara.Application.DTOs.Liquidaciones;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;

namespace CuentaClara.Tests.Seguridad
{
    /// <summary>
    /// El 400 de B1 (SPEC 07): un paginado u orden no válido lanza ArgumentException en Application, y
    /// ErrorHandlerMiddleware lo responde como ApiResult con 400.
    /// </summary>
    public class ErrorHandlerMiddlewareTests
    {
        private static async Task<(int Status, JsonElement Cuerpo)> EjecutarAsync(RequestDelegate siguiente)
        {
            var middleware = new ErrorHandlerMiddleware(siguiente, NullLogger<ErrorHandlerMiddleware>.Instance);
            var contexto = new DefaultHttpContext();
            contexto.Response.Body = new MemoryStream();

            await middleware.Invoke(contexto);

            contexto.Response.Body.Position = 0;
            using var documento = await JsonDocument.ParseAsync(contexto.Response.Body);
            return (contexto.Response.StatusCode, documento.RootElement.Clone());
        }

        [Theory]
        [InlineData(0, 201, null)]
        [InlineData(-1, 50, null)]
        [InlineData(0, 50, "foo")]
        public async Task PaginadoNoValido_Responde400ComoApiResult(int skip, int take, string? orden)
        {
            var consulta = new ConsultaLiquidaciones { Skip = skip, Take = take, Orden = orden };

            var (status, cuerpo) = await EjecutarAsync(_ => { consulta.Criterio(); return Task.CompletedTask; });

            Assert.Equal(StatusCodes.Status400BadRequest, status);
            Assert.False(cuerpo.GetProperty("success").GetBoolean());
            Assert.StartsWith("Solicitud inválida: ", cuerpo.GetProperty("message").GetString());
        }

        [Fact]
        public async Task ErrorNoManejado_Responde500SinElMensajeDeLaExcepcion()
        {
            var (status, cuerpo) = await EjecutarAsync(_ =>
                throw new InvalidOperationException("An exception has been raised that is likely due to a transient failure."));

            Assert.Equal(StatusCodes.Status500InternalServerError, status);
            Assert.False(cuerpo.GetProperty("success").GetBoolean());
            Assert.Equal(ErrorHandlerMiddleware.MensajeErrorInterno, cuerpo.GetProperty("message").GetString());
        }

        [Fact]
        public async Task OrdenDesconocido_ExplicaLosCamposPermitidos()
        {
            var consulta = new ConsultaLiquidaciones { Orden = "-foo" };

            var (_, cuerpo) = await EjecutarAsync(_ => { consulta.Criterio(); return Task.CompletedTask; });

            var mensaje = cuerpo.GetProperty("message").GetString();
            Assert.Contains("'foo'", mensaje);
            Assert.Contains("sinClasificar", mensaje);
        }
    }
}
