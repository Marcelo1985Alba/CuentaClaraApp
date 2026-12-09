using CuentaClara.API.Controllers;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.Extensions.DependencyInjection;

namespace CuentaClara.Tests.Seguridad
{
    /// <summary>
    /// Ruteo de GET /api/Users/me frente a GET /api/Users/{id} (SPEC 06, B2). Arma el ruteo
    /// real de MVC con los controladores de la API, sin servidor ni base: solo resuelve qué
    /// acción le corresponde a cada URL.
    /// </summary>
    public class RutasUsersTests
    {
        private static async Task<ControllerActionDescriptor?> AccionPara(string metodo, string ruta)
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions
            {
                // Los controladores salen del ensamblado de la API (CuentaClara.API).
                ApplicationName = typeof(UsersController).Assembly.GetName().Name,
            });
            builder.Services.AddControllers();

            await using var app = builder.Build();
            Endpoint? encontrado = null;
            app.UseRouting();
            app.Use(_ => contexto =>
            {
                encontrado = contexto.GetEndpoint();
                return Task.CompletedTask;
            });
            app.MapControllers();
            var pipeline = ((IApplicationBuilder)app).Build();

            using var scope = app.Services.CreateScope();
            var contexto = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
            contexto.Request.Method = metodo;
            contexto.Request.Path = ruta;
            await pipeline(contexto);

            return encontrado?.Metadata.GetMetadata<ControllerActionDescriptor>();
        }

        [Theory]
        [InlineData("/api/Users/me", nameof(UsersController.Me))]
        [InlineData("/api/Users/ME", nameof(UsersController.Me))]
        [InlineData("/api/Users/3f2a9c1e-0000-4000-8000-000000000001", nameof(UsersController.GetById))]
        [InlineData("/api/Users", nameof(UsersController.GetAll))]
        public async Task Get_LaRutaLiteralMeGanaAId(string ruta, string accionEsperada)
        {
            var accion = await AccionPara(HttpMethods.Get, ruta);

            Assert.NotNull(accion);
            Assert.Equal(nameof(UsersController).Replace("Controller", ""), accion.ControllerName);
            Assert.Equal(accionEsperada, accion.ActionName);
        }
    }
}
