using System.Reflection;
using CuentaClara.API.Controllers;
using CuentaClara.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;

namespace CuentaClara.Tests.Seguridad
{
    /// <summary>
    /// Permisos de NotificacionesController (SPEC 11, N3 y E4) leídos por reflexión: nada en la clase, todas las acciones
    /// piden sesión sin rol salvo enviar anuncios (Admin), y ninguna es anónima.
    /// </summary>
    public class PermisosNotificacionesTests
    {
        private static readonly (string Accion, string Metodo, string Ruta)[] Esperadas =
        {
            (nameof(NotificacionesController.Listar), "GET", ""),
            (nameof(NotificacionesController.NoLeidas), "GET", "no-leidas"),
            (nameof(NotificacionesController.MarcarLeida), "POST", "{id:long}/leida"),
            (nameof(NotificacionesController.MarcarTodasLeidas), "POST", "leidas"),
            (nameof(NotificacionesController.EnviarAnuncio), "POST", "anuncios"),
            (nameof(NotificacionesController.Preferencias), "GET", "preferencias"),
            (nameof(NotificacionesController.GuardarPreferencias), "PUT", "preferencias"),
            (nameof(NotificacionesController.GuardarSuscripcion), "PUT", "suscripciones"),
            (nameof(NotificacionesController.DarDeBajaSuscripcion), "POST", "suscripciones/baja"),
            (nameof(NotificacionesController.ProbarSuscripcion), "POST", "suscripciones/prueba"),
        };

        private static List<MethodInfo> Acciones() =>
            typeof(NotificacionesController).GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => !m.IsSpecialName && m.GetCustomAttribute<NonActionAttribute>() == null)
                .ToList();

        [Fact]
        public void TieneLasDiezAccionesEsperadasConSusRutas()
        {
            // Si se agrega o renombra una acción, este test obliga a revisar sus permisos.
            var acciones = Acciones();
            Assert.Equal(Esperadas.Select(e => e.Accion).OrderBy(n => n), acciones.Select(a => a.Name).OrderBy(n => n));

            foreach (var (nombre, metodo, ruta) in Esperadas)
            {
                var http = Assert.Single(acciones.Single(a => a.Name == nombre).GetCustomAttributes<HttpMethodAttribute>());
                Assert.Equal(new[] { metodo }, http.HttpMethods);
                Assert.Equal(ruta, http.Template ?? "");
            }
            var rutaClase = typeof(NotificacionesController).GetCustomAttribute<RouteAttribute>();
            Assert.Equal("api/[controller]", rutaClase!.Template);
        }

        [Fact]
        public void LaClaseNoTieneAuthorizeNiAllowAnonymous()
        {
            Assert.Empty(typeof(NotificacionesController).GetCustomAttributes<AuthorizeAttribute>(inherit: true));
            Assert.Empty(typeof(NotificacionesController).GetCustomAttributes<AllowAnonymousAttribute>(inherit: true));
        }

        [Fact]
        public void TodasPidenSesionYAnunciosExigeAdmin()
        {
            foreach (var accion in Acciones())
            {
                var authorize = Assert.Single(accion.GetCustomAttributes<AuthorizeAttribute>(inherit: true));
                Assert.Empty(accion.GetCustomAttributes<AllowAnonymousAttribute>(inherit: true));
                Assert.Null(authorize.Policy);
                if (accion.Name == nameof(NotificacionesController.EnviarAnuncio))
                    Assert.Equal(NombresRoles.Admin, authorize.Roles);
                else
                    Assert.True(string.IsNullOrEmpty(authorize.Roles), $"{accion.Name} no debe exigir rol (tiene '{authorize.Roles}').");
            }
        }

        [Fact]
        public void ActualizarPerfil_EsPutMeConSesionSinRol()
        {
            var accion = typeof(UsersController).GetMethod(nameof(UsersController.ActualizarPerfil))!;

            var http = Assert.IsType<HttpPutAttribute>(Assert.Single(accion.GetCustomAttributes<HttpMethodAttribute>()));
            Assert.Equal("me", http.Template);
            var authorize = Assert.Single(accion.GetCustomAttributes<AuthorizeAttribute>(inherit: true));
            Assert.True(string.IsNullOrEmpty(authorize.Roles));
            Assert.Empty(accion.GetCustomAttributes<AllowAnonymousAttribute>(inherit: true));
        }

        [Fact]
        public void NoQuedanWeatherForecastNiLasAccionesDeDepuracion()
        {
            var ensamblado = typeof(UsersController).Assembly;
            Assert.DoesNotContain(ensamblado.GetTypes(), t => t.Name.Contains("WeatherForecast", StringComparison.Ordinal));
            var acciones = typeof(UsersController).GetMethods().Select(m => m.Name).ToList();
            Assert.DoesNotContain("DebugAuth", acciones);
            Assert.DoesNotContain("GetUserLoggedIn", acciones);
        }
    }
}
