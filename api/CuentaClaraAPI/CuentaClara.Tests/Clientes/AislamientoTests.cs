using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Tests.Liquidaciones;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Clientes
{
    /// <summary>
    /// SPEC 09, A3, A6 y A7: cada cliente ve y toca solo lo suyo (filtro global de EF), los duplicados son por
    /// cliente, el Admin ve todo o el cliente elegido, y el plan de cuentas es de cada cliente. EF Core InMemory.
    /// </summary>
    public class AislamientoTests
    {
        private static readonly UsuarioActual Ana = new("user-a", "Ana Pérez");
        private static readonly UsuarioActual Beto = new("user-b", "Beto Gómez");

        private readonly DbContextOptions<ApplicationDbContext> _opciones = PruebasClientes.Opciones("aislamiento");

        public AislamientoTests()
        {
            PruebasClientes.CrearClientesAyB(_opciones);
        }

        private static ContextoCliente AdminTodos() => ContextoCliente.DeAdmin(usuarioId: "admin-1", usuarioNombre: "Admin General (admin)");

        private static ContextoCliente AdminConA() =>
            ContextoCliente.DeAdmin(PruebasClientes.ClienteA, PruebasClientes.NombreA, "admin-1", "Admin General (admin)");

        private LiquidacionService Servicio(ContextoCliente cliente)
        {
            var db = PruebasClientes.Contexto(_opciones, cliente);
            return new LiquidacionService(
                new LiquidacionRepository(db),
                new CuentaContableRepository(db),
                EjemplosEsperados.Lectores(),
                new ExportadorLiquidacionExcel(),
                EjemplosEsperados.Generador,
                cliente,
                PruebasClientes.Registro(db, cliente),
                PruebasClientes.Notificador(db));
        }

        private PlanCuentasService Plan(ContextoCliente cliente)
        {
            var db = PruebasClientes.Contexto(_opciones, cliente);
            return new PlanCuentasService(new CuentaContableRepository(db), cliente, PruebasClientes.Registro(db, cliente));
        }

        private static (string Nombre, byte[] Contenido) Ejemplo(Procesadora procesadora, FormatoArchivo formato)
        {
            var archivo = EjemplosEsperados.Generador.Generar(procesadora, formato);
            return (archivo.NombreArchivo, archivo.Contenido);
        }

        private async Task<Guid> GuardarAsync(
            ContextoCliente cliente, UsuarioActual usuario, Procesadora procesadora = Procesadora.Payway, FormatoArchivo formato = FormatoArchivo.Pdf)
        {
            var (nombre, contenido) = Ejemplo(procesadora, formato);
            var resultado = await Servicio(cliente).GuardarAsync(procesadora, nombre, contenido, new List<CorreccionDto>(), usuario);
            Assert.True(resultado.Success, resultado.ErrorMessage);
            return resultado.Id!.Value;
        }

        private List<RegistroAccion> Registro()
        {
            using var db = PruebasClientes.Contexto(_opciones);
            return db.RegistroAcciones.AsNoTracking().OrderBy(r => r.Id).ToList();
        }

        // ---------- Liquidaciones (A3) ----------

        [Fact]
        public async Task OtroClienteNoVeNiTocaLasLiquidacionesDeA()
        {
            var id = await GuardarAsync(PruebasClientes.DeA(), Ana);
            var conceptoId = (await Servicio(PruebasClientes.DeA()).ObtenerAsync(id)).Liquidacion!.Conceptos.First().Id!.Value;

            Assert.Equal(0, (await Servicio(PruebasClientes.DeB()).ListarAsync(new ConsultaLiquidaciones())).Pagina.Total);
            Assert.Equal(0, (await Servicio(PruebasClientes.DeB()).ResumenAsync(null, null, null)).Resumen.Cantidad);
            Assert.False((await Servicio(PruebasClientes.DeB()).ObtenerAsync(id)).Success);
            Assert.True((await Servicio(PruebasClientes.DeB()).ActualizarCategoriaAsync(id, conceptoId, CategoriaConcepto.OtrosCargos)).NoEncontrado);
            Assert.False((await Servicio(PruebasClientes.DeB()).ExportarExcelAsync(id)).Success);
            Assert.False((await Servicio(PruebasClientes.DeB()).ObtenerOriginalAsync(id)).Success);
            Assert.False((await Servicio(PruebasClientes.DeB()).BorrarAsync(id)).Success);

            // A la sigue viendo igual.
            var deA = await Servicio(PruebasClientes.DeA()).ObtenerAsync(id);
            Assert.True(deA.Success);
            Assert.False(deA.Liquidacion!.Conceptos.Single(c => c.Id == conceptoId).ClasificadoManual);
            Assert.Equal(1, (await Servicio(PruebasClientes.DeA()).ListarAsync(new ConsultaLiquidaciones())).Pagina.Total);
        }

        [Fact]
        public async Task UnPedidoSinContextoNoVeNadaNiPuedeImportar()
        {
            await GuardarAsync(PruebasClientes.DeA(), Ana);
            var sinMiddleware = new ContextoCliente();

            Assert.Equal(0, (await Servicio(sinMiddleware).ListarAsync(new ConsultaLiquidaciones())).Pagina.Total);
            var (nombre, contenido) = Ejemplo(Procesadora.Getnet, FormatoArchivo.Pdf);
            var leer = await Servicio(sinMiddleware).LeerAsync(Procesadora.Getnet, nombre, contenido);
            Assert.False(leer.Success);
            Assert.Equal(MensajesClientes.ElegiClienteParaImportar, leer.ErrorMessage);
        }

        // ---------- Duplicados por cliente (A6) ----------

        [Fact]
        public async Task ElMismoArchivoEnOtroClienteNoEsDuplicadoYEnElMismoSi()
        {
            var deA = await GuardarAsync(PruebasClientes.DeA(), Ana);
            var deB = await GuardarAsync(PruebasClientes.DeB(), Beto);
            Assert.NotEqual(deA, deB);

            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);
            var otraVezEnA = await Servicio(PruebasClientes.DeA()).GuardarAsync(Procesadora.Payway, nombre, contenido, new List<CorreccionDto>(), Ana);
            Assert.False(otraVezEnA.Success);
            Assert.Equal(deA, otraVezEnA.LiquidacionExistenteId);

            // La planilla de la misma liquidación (mismo número) también es duplicada solo dentro del cliente.
            var (planilla, bytes) = Ejemplo(Procesadora.Payway, FormatoArchivo.Xlsx);
            var leerEnB = await Servicio(PruebasClientes.DeB()).LeerAsync(Procesadora.Payway, planilla, bytes);
            Assert.Equal(deB, leerEnB.LiquidacionExistenteId);
        }

        // ---------- Admin (A3) ----------

        [Fact]
        public async Task AdminConTodosLosClientesVeTodoConElNombreDelClienteYBuscaPorCliente()
        {
            await GuardarAsync(PruebasClientes.DeA(), Ana);
            await GuardarAsync(PruebasClientes.DeB(), Beto, Procesadora.Getnet);

            var todas = (await Servicio(AdminTodos()).ListarAsync(new ConsultaLiquidaciones { Orden = "cliente" })).Pagina;
            Assert.Equal(2, todas.Total);
            Assert.Equal(new[] { PruebasClientes.NombreA, PruebasClientes.NombreB }, todas.Items.Select(l => l.ClienteNombre));

            var deB = (await Servicio(AdminTodos()).ListarAsync(new ConsultaLiquidaciones { Busqueda = "cliente b" })).Pagina;
            Assert.Equal(Procesadora.Getnet, Assert.Single(deB.Items).Procesadora);
            Assert.Equal(2, (await Servicio(AdminTodos()).ResumenAsync(null, null, null)).Resumen.Cantidad);

            // Un usuario de A no busca por el nombre del cliente.
            Assert.Equal(0, (await Servicio(PruebasClientes.DeA()).ListarAsync(new ConsultaLiquidaciones { Busqueda = "cliente a" })).Pagina.Total);
        }

        [Fact]
        public async Task AdminConTodosLosClientesNoPuedeLeerNiGuardar()
        {
            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);

            var leer = await Servicio(AdminTodos()).LeerAsync(Procesadora.Payway, nombre, contenido);
            var guardar = await Servicio(AdminTodos()).GuardarAsync(Procesadora.Payway, nombre, contenido, new List<CorreccionDto>(), Ana);

            Assert.Equal(MensajesClientes.ElegiClienteParaImportar, leer.ErrorMessage);
            Assert.Equal(MensajesClientes.ElegiClienteParaImportar, guardar.ErrorMessage);
            Assert.Empty(Registro());
        }

        [Fact]
        public async Task AdminConUnClienteElegidoVeYCargaSoloEnEseYQuedaRegistrado()
        {
            await GuardarAsync(PruebasClientes.DeB(), Beto);
            var id = await GuardarAsync(AdminConA(), new UsuarioActual("admin-1", "Admin General"));

            var lista = (await Servicio(AdminConA()).ListarAsync(new ConsultaLiquidaciones())).Pagina;
            Assert.Equal(id, Assert.Single(lista.Items).Id);
            Assert.True((await Servicio(PruebasClientes.DeA()).ObtenerAsync(id)).Success);

            var fila = Registro().Last();
            Assert.Equal(TipoAccion.LiquidacionGuardada, fila.Accion);
            Assert.True(fila.PorAdmin);
            Assert.Equal(PruebasClientes.ClienteA, fila.ClienteId);
            Assert.Equal(PruebasClientes.NombreA, fila.ClienteNombre);
            Assert.Equal("Admin General (admin)", fila.UsuarioNombre);
        }

        [Fact]
        public async Task AdminConTodosLosClientesPuedeBorrarYElRegistroLlevaElClienteDeLaLiquidacion()
        {
            var id = await GuardarAsync(PruebasClientes.DeB(), Beto);

            Assert.True((await Servicio(AdminTodos()).BorrarAsync(id)).Success);

            Assert.Equal(0, (await Servicio(PruebasClientes.DeB()).ListarAsync(new ConsultaLiquidaciones())).Pagina.Total);
            var fila = Registro().Last();
            Assert.Equal(TipoAccion.LiquidacionBorrada, fila.Accion);
            Assert.Equal(PruebasClientes.ClienteB, fila.ClienteId);
            Assert.Equal(PruebasClientes.NombreB, fila.ClienteNombre);
            Assert.Equal(id.ToString(), fila.EntidadId);
        }

        // ---------- Registro de lo que hace un usuario (R1) ----------

        [Fact]
        public async Task Registro_GuardarYRecategorizarDelClienteYDescargasSoloDelAdmin()
        {
            var id = await GuardarAsync(PruebasClientes.DeA(), Ana);
            var concepto = (await Servicio(PruebasClientes.DeA()).ObtenerAsync(id)).Liquidacion!.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);
            Assert.True((await Servicio(PruebasClientes.DeA()).ActualizarCategoriaAsync(id, concepto.Id!.Value, CategoriaConcepto.OtrosCargos)).Success);
            Assert.True((await Servicio(PruebasClientes.DeA()).ExportarExcelAsync(id)).Success);
            Assert.True((await Servicio(AdminTodos()).ExportarExcelAsync(id)).Success);
            Assert.True((await Servicio(AdminConA()).ObtenerOriginalAsync(id)).Success);

            var filas = Registro();
            Assert.Equal(
                new[] { TipoAccion.LiquidacionGuardada, TipoAccion.ConceptoRecategorizado, TipoAccion.ArchivoDescargado, TipoAccion.ArchivoDescargado },
                filas.Select(f => f.Accion));
            Assert.All(filas, f => Assert.Equal(PruebasClientes.ClienteA, f.ClienteId));
            Assert.All(filas, f => Assert.Equal(PruebasClientes.NombreA, f.ClienteNombre));
            Assert.Equal("Ana Pérez (ana)", filas[0].UsuarioNombre);
            Assert.False(filas[0].PorAdmin);
            Assert.Contains("Payway", filas[0].Detalle);
            Assert.All(filas.Skip(2), f => Assert.True(f.PorAdmin));
        }

        [Fact]
        public async Task Registro_UnDuplicadoNoDejaFila()
        {
            await GuardarAsync(PruebasClientes.DeA(), Ana);
            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);

            await Servicio(PruebasClientes.DeA()).GuardarAsync(Procesadora.Payway, nombre, contenido, new List<CorreccionDto>(), Ana);

            Assert.Single(Registro());
        }

        // ---------- Plan de cuentas (A7) ----------

        [Fact]
        public async Task PlanDeCuentas_CadaClienteEditaElSuyoYLaVistaPreviaLoUsa()
        {
            var editada = await Plan(PruebasClientes.DeA()).ActualizarAsync(
                CategoriaConcepto.Arancel, new ActualizarCuentaContableDto { Codigo = "5.1.01", Nombre = "Comisiones de A" });
            Assert.True(editada.Success, editada.ErrorMessage);

            var deA = await Plan(PruebasClientes.DeA()).ListarAsync();
            var deB = await Plan(PruebasClientes.DeB()).ListarAsync();
            var modelo = await Plan(AdminTodos()).ListarAsync();
            Assert.False(deA.EsModelo);
            Assert.True(modelo.EsModelo);
            Assert.Equal("5.1.01", deA.Cuentas.Single(c => c.Categoria == CategoriaConcepto.Arancel).Codigo);
            Assert.Equal("", deB.Cuentas.Single(c => c.Categoria == CategoriaConcepto.Arancel).Codigo);
            Assert.Equal("", modelo.Cuentas.Single(c => c.Categoria == CategoriaConcepto.Arancel).Codigo);

            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);
            var vistaA = (await Servicio(PruebasClientes.DeA()).LeerAsync(Procesadora.Payway, nombre, contenido)).Preview!;
            var vistaB = (await Servicio(PruebasClientes.DeB()).LeerAsync(Procesadora.Payway, nombre, contenido)).Preview!;
            Assert.Equal("Comisiones de A", vistaA.Conceptos.First(c => c.Categoria == CategoriaConcepto.Arancel).CuentaNombre);
            Assert.Equal("Arancel / comisión", vistaB.Conceptos.First(c => c.Categoria == CategoriaConcepto.Arancel).CuentaNombre);

            var fila = Assert.Single(Registro());
            Assert.Equal(TipoAccion.CuentaContableEditada, fila.Accion);
            Assert.Equal(PruebasClientes.ClienteA, fila.ClienteId);
            Assert.Contains("5.1.01 Comisiones de A", fila.Detalle);
        }

        [Fact]
        public async Task PlanModelo_LoEditaElAdminSinTocarLosClientesYLoCopianLosNuevos()
        {
            var editada = await Plan(AdminTodos()).ActualizarAsync(
                CategoriaConcepto.Arancel, new ActualizarCuentaContableDto { Codigo = "9.9", Nombre = "Arancel modelo" });
            Assert.True(editada.Success, editada.ErrorMessage);

            Assert.Equal("", (await Plan(PruebasClientes.DeA()).ListarAsync()).Cuentas.Single(c => c.Categoria == CategoriaConcepto.Arancel).Codigo);

            var nuevo = Guid.NewGuid();
            using (var db = PruebasClientes.Contexto(_opciones))
                Assert.True(await new ClienteRepository(db).AgregarConPlanAsync(new Cliente { Id = nuevo, Nombre = "Cliente C", FechaAltaUtc = DateTime.UtcNow }));
            var deC = await Plan(ContextoCliente.DeCliente(nuevo, "Cliente C")).ListarAsync();
            Assert.Equal(13, deC.Cuentas.Count);
            Assert.Equal("9.9", deC.Cuentas.Single(c => c.Categoria == CategoriaConcepto.Arancel).Codigo);

            var fila = Assert.Single(Registro());
            Assert.Null(fila.ClienteId);
            Assert.StartsWith("Plan modelo.", fila.Detalle);
        }

        [Fact]
        public async Task PlanDeCuentas_SiAlClienteLeFaltaUnaCategoriaUsaLaDelModeloYSePuedeEditar()
        {
            using (var db = PruebasClientes.Contexto(_opciones))
            {
                db.CuentasContables.RemoveRange(db.CuentasContables.Where(c => c.ClienteId == PruebasClientes.ClienteA && c.Categoria == CategoriaConcepto.Arancel));
                db.SaveChanges();
            }

            var plan = await Plan(PruebasClientes.DeA()).ListarAsync();
            Assert.Equal(13, plan.Cuentas.Count);
            Assert.Equal("Arancel / comisión", plan.Cuentas.Single(c => c.Categoria == CategoriaConcepto.Arancel).Nombre);

            Assert.True((await Plan(PruebasClientes.DeA()).ActualizarAsync(
                CategoriaConcepto.Arancel, new ActualizarCuentaContableDto { Codigo = "1", Nombre = "Agregada" })).Success);
            using var lectura = PruebasClientes.Contexto(_opciones);
            Assert.Equal("Agregada", lectura.CuentasContables.Single(c => c.ClienteId == PruebasClientes.ClienteA && c.Categoria == CategoriaConcepto.Arancel).Nombre);
        }
    }
}
