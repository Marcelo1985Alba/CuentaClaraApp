using CuentaClara.Application.Clientes;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Tests.Clientes;
using CuentaClara.Tests.Liquidaciones;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Notificaciones
{
    /// <summary>
    /// SPEC 11, N2: qué notificaciones dejan guardar y borrar una liquidación, y qué acciones no dejan ninguna. Los
    /// ejemplos sintéticos traen un concepto sin clasificar.
    /// </summary>
    public class GenerarNotificacionesTests
    {
        private const string Autora = "user-a";
        private const string CompaneroA = "user-a2";
        private const string OtroDeA = "user-a3";
        private const string DeB = "user-b";
        private const string Admin1 = "admin-1";
        private const string Admin2 = "admin-2";
        private static readonly UsuarioActual Ana = new(Autora, "Ana Pérez");

        private readonly DbContextOptions<ApplicationDbContext> _opciones = PruebasClientes.Opciones("generar-notificaciones");

        public GenerarNotificacionesTests()
        {
            PruebasClientes.CrearClientesAyB(_opciones);
            PruebasNotificaciones.CrearUsuario(_opciones, Autora, PruebasClientes.ClienteA);
            PruebasNotificaciones.CrearUsuario(_opciones, CompaneroA, PruebasClientes.ClienteA);
            PruebasNotificaciones.CrearUsuario(_opciones, OtroDeA, PruebasClientes.ClienteA);
            PruebasNotificaciones.CrearUsuario(_opciones, DeB, PruebasClientes.ClienteB);
            PruebasNotificaciones.CrearUsuario(_opciones, Admin1, null, admin: true);
            PruebasNotificaciones.CrearUsuario(_opciones, Admin2, null, admin: true);
        }

        private LiquidacionService Servicio(IContextoCliente? contextoCliente = null)
        {
            var cliente = contextoCliente ?? PruebasClientes.DeA(Autora, "Ana Pérez (ana)");
            var contexto = PruebasClientes.Contexto(_opciones, cliente);
            return new LiquidacionService(
                new LiquidacionRepository(contexto),
                new CuentaContableRepository(contexto),
                EjemplosEsperados.Lectores(),
                new ExportadorLiquidacionExcel(),
                EjemplosEsperados.Generador,
                cliente,
                PruebasClientes.Registro(contexto, cliente),
                PruebasClientes.Notificador(contexto));
        }

        private async Task<Guid> GuardarAsync(
            Procesadora procesadora = Procesadora.Payway, IContextoCliente? contexto = null, UsuarioActual? usuario = null,
            IReadOnlyList<CorreccionDto>? correcciones = null)
        {
            var archivo = EjemplosEsperados.Generador.Generar(procesadora, FormatoArchivo.Pdf);
            var resultado = await Servicio(contexto).GuardarAsync(
                procesadora, archivo.NombreArchivo, archivo.Contenido, correcciones ?? [], usuario ?? Ana);
            Assert.True(resultado.Success, resultado.ErrorMessage);
            return resultado.Id!.Value;
        }

        private List<Notificacion> Notificaciones() => PruebasNotificaciones.Notificaciones(_opciones);

        [Fact]
        public async Task Guardar_AvisaALosDelClienteMenosQuienGuardoYANadieDeOtroCliente()
        {
            var id = await GuardarAsync();

            var nuevas = Notificaciones().Where(n => n.Tipo == TipoNotificacion.LiquidacionNueva).ToList();
            Assert.Equal(new[] { CompaneroA, OtroDeA }, nuevas.Select(n => n.UsuarioId).OrderBy(u => u));
            var cabecera = EjemplosEsperados.CabeceraDe(Procesadora.Payway);
            Assert.All(nuevas, n =>
            {
                Assert.Equal($"/liquidaciones/historial?id={id}", n.Enlace);
                Assert.Null(n.LeidaUtc);
                Assert.Equal(id, n.Datos.LiquidacionId);
                Assert.Equal("Payway", n.Datos.Procesadora);
                Assert.Equal(cabecera.NumeroLiquidacion, n.Datos.Numero);
                Assert.Equal(1, n.Datos.Pendientes);
                Assert.Equal("Ana Pérez", n.Datos.Autor);
                Assert.Null(n.Datos.Cliente);
            });
            Assert.DoesNotContain(Notificaciones(), n => n.UsuarioId == DeB || n.UsuarioId == Autora);
        }

        [Fact]
        public async Task Guardar_ConPendientesAvisaALosAdminConElCliente()
        {
            var id = await GuardarAsync();

            var pendientes = Notificaciones().Where(n => n.Tipo == TipoNotificacion.ConceptosSinClasificar).ToList();
            Assert.Equal(new[] { Admin1, Admin2 }, pendientes.Select(n => n.UsuarioId).OrderBy(u => u));
            Assert.All(pendientes, n =>
            {
                Assert.Equal($"/liquidaciones/historial?id={id}&cliente={PruebasClientes.ClienteA}", n.Enlace);
                Assert.Equal(PruebasClientes.ClienteA, n.Datos.ClienteId);
                Assert.Equal(PruebasClientes.NombreA, n.Datos.Cliente);
                Assert.Equal(1, n.Datos.Pendientes);
                Assert.Equal("Payway", n.Datos.Procesadora);
            });
        }

        [Fact]
        public async Task Guardar_ElAdminQueGuardaNoSeAvisaASiMismo()
        {
            var contexto = ContextoCliente.DeAdmin(PruebasClientes.ClienteA, PruebasClientes.NombreA, Admin1, "Admin Uno (admin1)");

            await GuardarAsync(contexto: contexto, usuario: new UsuarioActual(Admin1, "Admin Uno"));

            var todas = Notificaciones();
            Assert.Equal(new[] { Admin2 }, todas.Where(n => n.Tipo == TipoNotificacion.ConceptosSinClasificar).Select(n => n.UsuarioId));
            Assert.Equal(new[] { Autora, CompaneroA, OtroDeA },
                todas.Where(n => n.Tipo == TipoNotificacion.LiquidacionNueva).Select(n => n.UsuarioId).OrderBy(u => u));
            Assert.DoesNotContain(todas, n => n.UsuarioId == Admin1);
        }

        [Fact]
        public async Task Guardar_SinPendientesNoAvisaALosAdmin()
        {
            var archivo = EjemplosEsperados.Generador.Generar(Procesadora.Payway, FormatoArchivo.Pdf);
            var preview = (await Servicio().LeerAsync(Procesadora.Payway, archivo.NombreArchivo, archivo.Contenido)).Preview!;
            var sinClasificar = preview.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);

            await GuardarAsync(correcciones: [new CorreccionDto { Orden = sinClasificar.Orden, Categoria = CategoriaConcepto.OtrosCargos }]);

            var todas = Notificaciones();
            Assert.DoesNotContain(todas, n => n.Tipo == TipoNotificacion.ConceptosSinClasificar);
            Assert.All(todas.Where(n => n.Tipo == TipoNotificacion.LiquidacionNueva), n => Assert.Equal(0, n.Datos.Pendientes));
            Assert.Equal(2, todas.Count);
        }

        [Fact]
        public async Task Guardar_DeOtroClienteAvisaSoloASusUsuarios()
        {
            var contextoB = PruebasClientes.DeB(DeB, "Beto Gómez (beto)");

            await GuardarAsync(Procesadora.Getnet, contextoB, new UsuarioActual(DeB, "Beto Gómez"));

            var todas = Notificaciones();
            Assert.DoesNotContain(todas, n => n.Tipo == TipoNotificacion.LiquidacionNueva);
            Assert.All(todas.Where(n => n.Tipo == TipoNotificacion.ConceptosSinClasificar), n =>
            {
                Assert.Equal(PruebasClientes.ClienteB, n.Datos.ClienteId);
                Assert.Equal(PruebasClientes.NombreB, n.Datos.Cliente);
            });
            Assert.DoesNotContain(todas, n => n.UsuarioId is Autora or CompaneroA or OtroDeA);
        }

        [Fact]
        public async Task Guardar_DuplicadaNoDejaNotificaciones()
        {
            await GuardarAsync();
            var antes = Notificaciones().Count;

            var archivo = EjemplosEsperados.Generador.Generar(Procesadora.Payway, FormatoArchivo.Pdf);
            var duplicada = await Servicio().GuardarAsync(Procesadora.Payway, archivo.NombreArchivo, archivo.Contenido, [], Ana);

            Assert.False(duplicada.Success);
            Assert.NotNull(duplicada.LiquidacionExistenteId); // el controlador responde 409
            Assert.Equal(antes, Notificaciones().Count);
        }

        [Fact]
        public async Task Borrar_AvisaATodosLosDelClienteConElHistorial()
        {
            var id = await GuardarAsync();
            var antes = Notificaciones().Select(n => n.Id).ToHashSet();

            var resultado = await Servicio().BorrarAsync(id);

            Assert.True(resultado.Success, resultado.ErrorMessage);
            var borradas = Notificaciones().Where(n => !antes.Contains(n.Id)).ToList();
            Assert.All(borradas, n => Assert.Equal(TipoNotificacion.LiquidacionBorrada, n.Tipo));
            Assert.Equal(new[] { Autora, CompaneroA, OtroDeA }, borradas.Select(n => n.UsuarioId).OrderBy(u => u));
            Assert.All(borradas, n =>
            {
                Assert.Equal("/liquidaciones/historial", n.Enlace);
                Assert.Equal("Payway", n.Datos.Procesadora);
                Assert.Equal(EjemplosEsperados.CabeceraDe(Procesadora.Payway).NumeroLiquidacion, n.Datos.Numero);
                Assert.Null(n.Datos.LiquidacionId);
            });
        }

        [Fact]
        public async Task RecategorizarYEditarElPlanNoAvisan()
        {
            var id = await GuardarAsync();
            var antes = Notificaciones().Count;

            var concepto = (await Servicio().ObtenerAsync(id)).Liquidacion!.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);
            var recategorizado = await Servicio().ActualizarCategoriaAsync(id, concepto.Id!.Value, CategoriaConcepto.OtrosCargos);
            var cliente = PruebasClientes.DeA(Autora, "Ana Pérez (ana)");
            var contexto = PruebasClientes.Contexto(_opciones, cliente);
            var plan = await new PlanCuentasService(new CuentaContableRepository(contexto), cliente, PruebasClientes.Registro(contexto, cliente))
                .ActualizarAsync(CategoriaConcepto.Arancel, new ActualizarCuentaContableDto { Codigo = "5.1.01", Nombre = "Comisiones" });

            Assert.True(recategorizado.Success, recategorizado.ErrorMessage);
            Assert.True(plan.Success, plan.ErrorMessage);
            Assert.Equal(antes, Notificaciones().Count);
        }
    }
}
