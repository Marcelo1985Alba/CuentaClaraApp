using System.Reflection;
using CuentaClara.API.Controllers;
using CuentaClara.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.Tests.Seguridad
{
    /// <summary>
    /// Permisos de Administración (SPEC 06, B3) leídos por reflexión: todo exige Admin salvo
    /// login y logout (anónimos) y me (cualquier usuario con sesión). Los atributos van por
    /// acción: un [Authorize(Roles = Admin)] en la clase se combinaría con el de /me.
    /// </summary>
    public class PermisosControllersTests
    {
        /// <summary>Acciones anónimas de UsersController.</summary>
        private static readonly string[] Anonimas = { nameof(UsersController.Login), nameof(UsersController.Logout) };

        /// <summary>Acciones que solo piden sesión, sin rol.</summary>
        private static readonly string[] SoloSesion = { nameof(UsersController.Me) };

        public static TheoryData<Type> Controladores => new() { typeof(UsersController), typeof(RolesController) };

        /// <summary>Las acciones públicas declaradas en el controlador (las que MVC expone).</summary>
        private static List<MethodInfo> Acciones(Type controlador) =>
            controlador.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => !m.IsSpecialName && m.GetCustomAttribute<NonActionAttribute>() == null)
                .ToList();

        private static List<AuthorizeAttribute> Authorize(MemberInfo miembro) =>
            miembro.GetCustomAttributes<AuthorizeAttribute>(inherit: true).ToList();

        private static bool EsAnonima(MemberInfo miembro) =>
            miembro.GetCustomAttributes<AllowAnonymousAttribute>(inherit: true).Any();

        [Theory]
        [MemberData(nameof(Controladores))]
        public void LaClaseNoTieneAuthorizeNiAllowAnonymous(Type controlador)
        {
            Assert.Empty(Authorize(controlador));
            Assert.False(EsAnonima(controlador), $"{controlador.Name} no debe ser anónimo a nivel de clase.");
        }

        [Theory]
        [MemberData(nameof(Controladores))]
        public void TodasLasAccionesExigenAdminSalvoLoginLogoutYMe(Type controlador)
        {
            var acciones = Acciones(controlador);
            Assert.NotEmpty(acciones);

            foreach (var accion in acciones.Where(a => !Anonimas.Contains(a.Name) && !SoloSesion.Contains(a.Name)))
            {
                var authorize = Assert.Single(Authorize(accion));
                Assert.True(authorize.Roles == NombresRoles.Admin,
                    $"{controlador.Name}.{accion.Name} debe exigir [Authorize(Roles = NombresRoles.Admin)] (tiene Roles = '{authorize.Roles}').");
                Assert.Null(authorize.Policy);
                Assert.False(EsAnonima(accion), $"{controlador.Name}.{accion.Name} no debe tener [AllowAnonymous].");
            }
        }

        [Fact]
        public void UsersController_TieneLasAccionesEsperadas()
        {
            // Si se agrega o renombra una acción, este test obliga a revisar sus permisos.
            var nombres = Acciones(typeof(UsersController)).Select(a => a.Name).OrderBy(n => n).ToArray();
            Assert.Equal(new[]
            {
                nameof(UsersController.DebugAuth),
                nameof(UsersController.Delete),
                nameof(UsersController.GetAll),
                nameof(UsersController.GetById),
                nameof(UsersController.GetUserLoggedIn),
                nameof(UsersController.Login),
                nameof(UsersController.Logout),
                nameof(UsersController.Me),
                nameof(UsersController.Register),
                nameof(UsersController.Update),
            }.OrderBy(n => n), nombres);
        }

        [Theory]
        [InlineData(nameof(UsersController.Login))]
        [InlineData(nameof(UsersController.Logout))]
        public void LoginYLogoutSonAnonimos(string nombre)
        {
            var accion = Assert.Single(Acciones(typeof(UsersController)), a => a.Name == nombre);
            Assert.True(EsAnonima(accion), $"UsersController.{nombre} debe tener [AllowAnonymous].");
            Assert.Empty(Authorize(accion));
        }

        [Fact]
        public void MeExigeSesionSinRol()
        {
            var me = Assert.Single(Acciones(typeof(UsersController)), a => a.Name == nameof(UsersController.Me));
            var authorize = Assert.Single(Authorize(me));
            Assert.True(string.IsNullOrEmpty(authorize.Roles), $"Me no debe exigir rol (tiene Roles = '{authorize.Roles}').");
            Assert.Null(authorize.Policy);
            Assert.False(EsAnonima(me));

            var get = me.GetCustomAttribute<HttpGetAttribute>();
            Assert.NotNull(get);
            Assert.Equal("me", get.Template);
        }

        [Fact]
        public void RolesController_TieneLasAccionesEsperadas()
        {
            // SPEC 07, B10: Delete es nueva y exige Admin (lo verifica TodasLasAccionesExigenAdminSalvoLoginLogoutYMe).
            var nombres = Acciones(typeof(RolesController)).Select(a => a.Name).OrderBy(n => n).ToArray();
            Assert.Equal(new[]
            {
                nameof(RolesController.Create),
                nameof(RolesController.Delete),
                nameof(RolesController.GetAll),
                nameof(RolesController.GetById),
                nameof(RolesController.Update),
            }.OrderBy(n => n), nombres);
        }

        [Fact]
        public void RolesController_DeleteEsHttpDeleteConIdYExigeAdmin()
        {
            var delete = Assert.Single(Acciones(typeof(RolesController)), a => a.Name == nameof(RolesController.Delete));
            Assert.Equal("{id}", delete.GetCustomAttribute<HttpDeleteAttribute>()?.Template);
            Assert.Equal(NombresRoles.Admin, Assert.Single(Authorize(delete)).Roles);
        }

        [Fact]
        public void LiquidacionesController_ResumenExigeSesionSinRol()
        {
            // SPEC 07, B10: resumen lleva [Authorize] (cualquier rol), además del [Authorize] de la clase.
            var resumen = Assert.Single(Acciones(typeof(LiquidacionesController)), a => a.Name == nameof(LiquidacionesController.Resumen));
            var authorize = Assert.Single(Authorize(resumen));
            Assert.True(string.IsNullOrEmpty(authorize.Roles), $"Resumen no debe exigir rol (tiene Roles = '{authorize.Roles}').");
            Assert.Null(authorize.Policy);
            Assert.False(EsAnonima(resumen));
            Assert.Equal("resumen", resumen.GetCustomAttribute<HttpGetAttribute>()?.Template);
        }

        [Fact]
        public void LiquidacionesController_SoloBorrarExigeAdmin()
        {
            // El historial paginado, el resumen y el resto son para cualquier usuario con sesión.
            foreach (var accion in Acciones(typeof(LiquidacionesController)))
            {
                Assert.False(EsAnonima(accion), $"LiquidacionesController.{accion.Name} no debe ser anónima.");
                var conRol = Authorize(accion).Where(a => !string.IsNullOrEmpty(a.Roles)).ToList();
                if (accion.Name == nameof(LiquidacionesController.Borrar))
                    Assert.Equal(NombresRoles.Admin, Assert.Single(conRol).Roles);
                else
                    Assert.Empty(conRol);
            }
        }

        [Fact]
        public void RolesController_NoTieneAccionesAnonimasNiSoloSesion()
        {
            Assert.All(Acciones(typeof(RolesController)), accion =>
            {
                Assert.DoesNotContain(accion.Name, Anonimas.Concat(SoloSesion));
                Assert.False(EsAnonima(accion));
            });
        }

        /// <summary>Liquidaciones y Plan de cuentas conservan sus permisos: sesión en la clase y Admin para borrar o editar.</summary>
        [Theory]
        [InlineData(typeof(LiquidacionesController), nameof(LiquidacionesController.Borrar))]
        [InlineData(typeof(PlanCuentasController), nameof(PlanCuentasController.Actualizar))]
        public void LiquidacionesYPlanCuentas_SoloAdminBorraOEdita(Type controlador, string accionAdmin)
        {
            var deClase = Assert.Single(Authorize(controlador));
            Assert.True(string.IsNullOrEmpty(deClase.Roles));

            var accion = Assert.Single(Acciones(controlador), a => a.Name == accionAdmin);
            Assert.Equal(NombresRoles.Admin, Assert.Single(Authorize(accion)).Roles);
        }
    }
}
