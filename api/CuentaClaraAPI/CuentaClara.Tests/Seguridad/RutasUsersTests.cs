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

        // ---------- SPEC 11 ----------

        [Theory]
        [InlineData("PUT", "/api/Users/me", nameof(UsersController.ActualizarPerfil))]
        [InlineData("PUT", "/api/Users/3f2a9c1e-0000-4000-8000-000000000001", nameof(UsersController.Update))]
        [InlineData("POST", "/api/Users/me/clave", nameof(UsersController.CambiarClave))]
        [InlineData("PUT", "/api/Users/me/apariencia", nameof(UsersController.GuardarApariencia))]
        [InlineData("PUT", "/api/Users/ME/Apariencia", nameof(UsersController.GuardarApariencia))]
        public async Task Put_LaRutaLiteralMeGanaAId(string metodo, string ruta, string accionEsperada)
        {
            var accion = await AccionPara(metodo, ruta);

            Assert.NotNull(accion);
            Assert.Equal(accionEsperada, accion.ActionName);
        }

        /// <summary>SPEC 12, E2: la apariencia es siempre la del usuario de la sesión; no hay una ruta con el id de otro.</summary>
        [Theory]
        [InlineData("PUT", "/api/Users/3f2a9c1e-0000-4000-8000-000000000001/apariencia")]
        [InlineData("POST", "/api/Users/me/apariencia")]
        [InlineData("GET", "/api/Users/me/apariencia")]
        public async Task Apariencia_SoloExistePutSobreMe(string metodo, string ruta)
        {
            var accion = await AccionPara(metodo, ruta);

            Assert.NotEqual(nameof(UsersController.GuardarApariencia), accion?.ActionName);
            if (metodo == HttpMethods.Put)
                Assert.Null(accion);
        }

        [Theory]
        [InlineData("/WeatherForecast")]
        [InlineData("/api/WeatherForecast")]
        public async Task WeatherForecast_NoTieneEndpoint(string ruta)
        {
            Assert.Null(await AccionPara(HttpMethods.Get, ruta));
        }

        [Theory]
        [InlineData("/api/Users/debug-auth")]
        [InlineData("/api/Users/UserLoggedIn")]
        public async Task DebugAuthYUserLoggedIn_YaNoTienenAccionPropia(string ruta)
        {
            // Caen en GET {id}: exige Admin y, para un Admin, el usuario no existe (404).
            var accion = await AccionPara(HttpMethods.Get, ruta);

            Assert.Equal(nameof(UsersController.GetById), accion?.ActionName);
        }

        [Theory]
        [InlineData("GET", "/api/Notificaciones", nameof(NotificacionesController.Listar))]
        [InlineData("GET", "/api/Notificaciones/no-leidas", nameof(NotificacionesController.NoLeidas))]
        [InlineData("POST", "/api/Notificaciones/4821/leida", nameof(NotificacionesController.MarcarLeida))]
        [InlineData("POST", "/api/Notificaciones/leidas", nameof(NotificacionesController.MarcarTodasLeidas))]
        [InlineData("POST", "/api/Notificaciones/anuncios", nameof(NotificacionesController.EnviarAnuncio))]
        [InlineData("GET", "/api/Notificaciones/preferencias", nameof(NotificacionesController.Preferencias))]
        [InlineData("PUT", "/api/Notificaciones/preferencias", nameof(NotificacionesController.GuardarPreferencias))]
        [InlineData("PUT", "/api/Notificaciones/suscripciones", nameof(NotificacionesController.GuardarSuscripcion))]
        [InlineData("POST", "/api/Notificaciones/suscripciones/baja", nameof(NotificacionesController.DarDeBajaSuscripcion))]
        [InlineData("POST", "/api/Notificaciones/suscripciones/prueba", nameof(NotificacionesController.ProbarSuscripcion))]
        public async Task Notificaciones_CadaRutaVaASuAccion(string metodo, string ruta, string accionEsperada)
        {
            var accion = await AccionPara(metodo, ruta);

            Assert.NotNull(accion);
            Assert.Equal("Notificaciones", accion.ControllerName);
            Assert.Equal(accionEsperada, accion.ActionName);
        }

        [Fact]
        public async Task Notificaciones_LeidaConIdNoNumericoNoTieneEndpoint()
        {
            Assert.Null(await AccionPara(HttpMethods.Post, "/api/Notificaciones/abc/leida"));
        }
    }
}
