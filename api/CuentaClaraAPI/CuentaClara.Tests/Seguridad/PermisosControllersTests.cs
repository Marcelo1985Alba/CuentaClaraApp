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
    /// SPEC 09: Clientes y Registro son solo para Admin; cambiar la propia contraseña (me/clave) pide solo sesión.
    /// </summary>
    public class PermisosControllersTests
    {
        /// <summary>Acciones anónimas de UsersController.</summary>
        private static readonly string[] Anonimas = { nameof(UsersController.Login), nameof(UsersController.Logout) };

        /// <summary>Acciones que solo piden sesión, sin rol.</summary>
        private static readonly string[] SoloSesion =
        {
            nameof(UsersController.Me), nameof(UsersController.CambiarClave), nameof(UsersController.ActualizarPerfil),
            nameof(UsersController.GuardarApariencia)
        };

        public static TheoryData<Type> Controladores => new()
        {
            typeof(UsersController), typeof(RolesController), typeof(ClientesController), typeof(RegistroController)
        };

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
            // SPEC 11: sin debug-auth ni UserLoggedIn (L2) y con PUT me (M3). SPEC 12: con PUT me/apariencia (E2).
            Assert.Equal(new[]
            {
                nameof(UsersController.ActualizarPerfil),
                nameof(UsersController.CambiarClave),
                nameof(UsersController.Delete),
                nameof(UsersController.GetAll),
                nameof(UsersController.GetById),
                nameof(UsersController.GuardarApariencia),
                nameof(UsersController.Login),
                nameof(UsersController.Logout),
                nameof(UsersController.Me),
                nameof(UsersController.Register),
                nameof(UsersController.RestablecerClave),
                nameof(UsersController.Update),
            }.OrderBy(n => n), nombres);
        }

        [Fact]
        public void UsersController_CambiarClaveEsDeLaSesionYRestablecerEsDeAdmin()
        {
            var cambiar = Assert.Single(Acciones(typeof(UsersController)), a => a.Name == nameof(UsersController.CambiarClave));
            Assert.Equal("me/clave", cambiar.GetCustomAttribute<HttpPostAttribute>()?.Template);
            Assert.True(string.IsNullOrEmpty(Assert.Single(Authorize(cambiar)).Roles));
            Assert.False(EsAnonima(cambiar));

            var restablecer = Assert.Single(Acciones(typeof(UsersController)), a => a.Name == nameof(UsersController.RestablecerClave));
            Assert.Equal("{id}/clave", restablecer.GetCustomAttribute<HttpPostAttribute>()?.Template);
            Assert.Equal(NombresRoles.Admin, Assert.Single(Authorize(restablecer)).Roles);
        }

        /// <summary>SPEC 12, E2: PUT me/apariencia pide solo sesión, como PUT me; no hay una ruta con el id de otro usuario.</summary>
        [Fact]
        public void UsersController_GuardarAparienciaEsPutMeAparienciaConSesionSinRol()
        {
            var accion = Assert.Single(Acciones(typeof(UsersController)), a => a.Name == nameof(UsersController.GuardarApariencia));
            var put = accion.GetCustomAttribute<HttpPutAttribute>();
            Assert.NotNull(put);
            Assert.Equal("me/apariencia", put.Template);
            var authorize = Assert.Single(Authorize(accion));
            Assert.True(string.IsNullOrEmpty(authorize.Roles), $"GuardarApariencia no debe exigir rol (tiene Roles = '{authorize.Roles}').");
            Assert.Null(authorize.Policy);
            Assert.False(EsAnonima(accion));
            // El usuario sale del claim NameId: la acción no recibe un id.
            Assert.DoesNotContain(accion.GetParameters(), p => p.ParameterType == typeof(string));
        }

        [Fact]
        public void ClientesYRegistro_TienenLasAccionesEsperadas()
        {
            // Si se agrega o renombra una acción, este test obliga a revisar sus permisos (todas exigen Admin).
            Assert.Equal(new[]
            {
                nameof(ClientesController.Actualizar),
                nameof(ClientesController.Borrar),
                nameof(ClientesController.Crear),
                nameof(ClientesController.Listar),
                nameof(ClientesController.Obtener),
                nameof(ClientesController.Reactivar),
                nameof(ClientesController.Suspender),
            }, Acciones(typeof(ClientesController)).Select(a => a.Name).OrderBy(n => n).ToArray());
            Assert.Equal(new[] { nameof(RegistroController.Listar) },
                Acciones(typeof(RegistroController)).Select(a => a.Name).ToArray());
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

        [Theory]
        [InlineData(typeof(RolesController))]
        [InlineData(typeof(ClientesController))]
        [InlineData(typeof(RegistroController))]
        public void SoloAdmin_NoTieneAccionesAnonimasNiSoloSesion(Type controlador)
        {
            Assert.All(Acciones(controlador), accion =>
            {
                Assert.DoesNotContain(accion.Name, Anonimas.Concat(SoloSesion));
                Assert.False(EsAnonima(accion));
            });
        }

        /// <summary>Liquidaciones conserva sus permisos: sesión en la clase y Admin para borrar.</summary>
        [Fact]
        public void Liquidaciones_SoloAdminBorra()
        {
            var deClase = Assert.Single(Authorize(typeof(LiquidacionesController)));
            Assert.True(string.IsNullOrEmpty(deClase.Roles));

            var accion = Assert.Single(Acciones(typeof(LiquidacionesController)), a => a.Name == nameof(LiquidacionesController.Borrar));
            Assert.Equal(NombresRoles.Admin, Assert.Single(Authorize(accion)).Roles);
        }

        /// <summary>SPEC 09, A7: el plan de cuentas lo ven y lo editan todos (cada uno el de su cliente); solo pide sesión.</summary>
        [Fact]
        public void PlanCuentas_SoloPideSesion()
        {
            var deClase = Assert.Single(Authorize(typeof(PlanCuentasController)));
            Assert.True(string.IsNullOrEmpty(deClase.Roles));
            Assert.All(Acciones(typeof(PlanCuentasController)), accion =>
            {
                Assert.False(EsAnonima(accion));
                Assert.All(Authorize(accion), a => Assert.True(string.IsNullOrEmpty(a.Roles),
                    $"PlanCuentasController.{accion.Name} no debe exigir rol."));
            });
        }
    }
}
