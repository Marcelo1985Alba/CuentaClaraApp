using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Tests.Clientes;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Repositorios
{
    /// <summary>Repositorios de liquidaciones y plan de cuentas sobre EF Core InMemory.</summary>
    public class LiquidacionesRepositoriosTests
    {
        private readonly DbContextOptions<ApplicationDbContext> _opciones = PruebasClientes.Opciones("liquidaciones");

        public LiquidacionesRepositoriosTests()
        {
            PruebasClientes.CrearClientesAyB(_opciones);
        }

        /// <summary>Un contexto de "Cliente A" (el seed del plan modelo se aplica con EnsureCreated).</summary>
        private ApplicationDbContext NuevoContexto() => PruebasClientes.Contexto(_opciones, PruebasClientes.DeA());

        private static Liquidacion LiquidacionDeEjemplo(string hash = "abc123", string numero = "LIQ-0001")
        {
            var id = Guid.NewGuid();
            return new Liquidacion
            {
                Id = id,
                ClienteId = PruebasClientes.ClienteA,
                Procesadora = Procesadora.Payway,
                Formato = FormatoArchivo.Pdf,
                NumeroLiquidacion = numero,
                FechaLiquidacion = new DateOnly(2026, 11, 30),
                NumeroComercio = "12345678",
                ImporteBruto = 1000m,
                ImporteNeto = 820m,
                NombreArchivo = "liquidacion.pdf",
                HashSha256 = hash,
                SubidoPorNombre = "Usuaria de Prueba",
                FechaCargaUtc = new DateTime(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc),
                // Se agregan desordenados para probar que se devuelven por Orden.
                Conceptos = new List<ConceptoLiquidacion>
                {
                    new() { Id = Guid.NewGuid(), LiquidacionId = id, Orden = 3, ConceptoOriginal = "Concepto de ejemplo sin regla", Importe = -30m, Categoria = CategoriaConcepto.SinClasificar },
                    new() { Id = Guid.NewGuid(), LiquidacionId = id, Orden = 1, ConceptoOriginal = "Ventas", Importe = 1000m, Categoria = CategoriaConcepto.VentasBrutas },
                    new() { Id = Guid.NewGuid(), LiquidacionId = id, Orden = 2, ConceptoOriginal = "Arancel", Importe = -150m, Categoria = CategoriaConcepto.Arancel },
                },
                Archivo = new LiquidacionArchivo { LiquidacionId = id, Contenido = new byte[] { 1, 2, 3 }, ContentType = "application/pdf" }
            };
        }

        [Fact]
        public async Task Agregar_YBuscarDuplicadosPorHashYPorNumero()
        {
            var liquidacion = LiquidacionDeEjemplo();
            using (var contexto = NuevoContexto())
                Assert.True(await new LiquidacionRepository(contexto).AgregarAsync(liquidacion));

            using var lectura = NuevoContexto();
            var repo = new LiquidacionRepository(lectura);
            var a = PruebasClientes.ClienteA;
            Assert.Equal(liquidacion.Id, await repo.ObtenerIdPorHashAsync(a, "abc123"));
            Assert.Equal(liquidacion.Id, await repo.ObtenerIdPorNumeroAsync(a, Procesadora.Payway, "LIQ-0001"));
            Assert.Null(await repo.ObtenerIdPorHashAsync(a, "otro"));
            Assert.Null(await repo.ObtenerIdPorNumeroAsync(a, Procesadora.Getnet, "LIQ-0001"));

            // SPEC 09, A6: en otro cliente el mismo archivo no es duplicado.
            using var sistema = PruebasClientes.Contexto(_opciones);
            var deSistema = new LiquidacionRepository(sistema);
            Assert.Null(await deSistema.ObtenerIdPorHashAsync(PruebasClientes.ClienteB, "abc123"));
            Assert.Null(await deSistema.ObtenerIdPorNumeroAsync(PruebasClientes.ClienteB, Procesadora.Payway, "LIQ-0001"));
        }

        private static readonly CriterioPagina<CampoOrdenLiquidaciones> PrimeraPagina =
            new(0, 50, CampoOrdenLiquidaciones.FechaCarga, Descendente: true);

        [Fact]
        public async Task Listar_LeeLasColumnasGuardadasSinCargarConceptos()
        {
            var liquidacion = LiquidacionDeEjemplo();
            TotalesLiquidacion.Recalcular(liquidacion);
            using (var contexto = NuevoContexto())
                await new LiquidacionRepository(contexto).AgregarAsync(liquidacion);

            using var lectura = NuevoContexto();
            var (items, total) = await new LiquidacionRepository(lectura).ListarAsync(new FiltroLiquidaciones(), PrimeraPagina);
            Assert.Equal(1, total);
            var fila = Assert.Single(items);
            Assert.Equal(-180m, fila.TotalDeducciones);
            Assert.Equal(1, fila.SinClasificar);
            Assert.Equal(820m, fila.ImporteNeto);
            Assert.Equal("Usuaria de Prueba", fila.SubidoPorNombre);
        }

        [Fact]
        public async Task Listar_NoRecalculaLasColumnasGuardadas()
        {
            // El historial lee lo guardado: si nadie las calculó, quedan en 0 aunque haya conceptos.
            using (var contexto = NuevoContexto())
                await new LiquidacionRepository(contexto).AgregarAsync(LiquidacionDeEjemplo());

            using var lectura = NuevoContexto();
            var fila = Assert.Single((await new LiquidacionRepository(lectura).ListarAsync(new FiltroLiquidaciones(), PrimeraPagina)).Items);
            Assert.Equal(0m, fila.TotalDeducciones);
            Assert.Equal(0, fila.SinClasificar);
        }

        [Fact]
        public async Task ObtenerConConceptos_OrdenaPorOrdenYNoTraeElArchivo()
        {
            var liquidacion = LiquidacionDeEjemplo();
            using (var contexto = NuevoContexto())
                await new LiquidacionRepository(contexto).AgregarAsync(liquidacion);

            using var lectura = NuevoContexto();
            var leida = await new LiquidacionRepository(lectura).ObtenerConConceptosAsync(liquidacion.Id);

            Assert.NotNull(leida);
            Assert.Equal(new[] { 1, 2, 3 }, leida.Conceptos.Select(c => c.Orden));
            Assert.Null(leida.Archivo);
            Assert.Null(await new LiquidacionRepository(lectura).ObtenerConConceptosAsync(Guid.NewGuid()));
        }

        [Fact]
        public async Task ObtenerConArchivo_DevuelveElContenidoOriginal()
        {
            var liquidacion = LiquidacionDeEjemplo();
            using (var contexto = NuevoContexto())
                await new LiquidacionRepository(contexto).AgregarAsync(liquidacion);

            using var lectura = NuevoContexto();
            var leida = await new LiquidacionRepository(lectura).ObtenerConArchivoAsync(liquidacion.Id);

            Assert.NotNull(leida?.Archivo);
            Assert.Equal(new byte[] { 1, 2, 3 }, leida.Archivo.Contenido);
            Assert.Equal("application/pdf", leida.Archivo.ContentType);
            Assert.Equal("liquidacion.pdf", leida.NombreArchivo);
        }

        [Fact]
        public async Task ObtenerParaEditar_GuardaLosCambiosDelConceptoYDeLaCabeceraJuntos()
        {
            var liquidacion = LiquidacionDeEjemplo();
            TotalesLiquidacion.Recalcular(liquidacion);
            var sinClasificar = liquidacion.Conceptos.Single(c => c.Orden == 3);
            using (var contexto = NuevoContexto())
                await new LiquidacionRepository(contexto).AgregarAsync(liquidacion);

            using (var contexto = NuevoContexto())
            {
                var repo = new LiquidacionRepository(contexto);
                Assert.Null(await repo.ObtenerParaEditarAsync(Guid.NewGuid()));

                var editable = await repo.ObtenerParaEditarAsync(liquidacion.Id);
                Assert.NotNull(editable);
                Assert.Equal(3, editable.Conceptos.Count);
                var concepto = editable.Conceptos.Single(c => c.Id == sinClasificar.Id);
                concepto.Categoria = CategoriaConcepto.OtrosCargos;
                concepto.ClasificadoManual = true;
                TotalesLiquidacion.Recalcular(editable);
                await repo.GuardarCambiosAsync();
            }

            using var lectura = NuevoContexto();
            var fila = Assert.Single((await new LiquidacionRepository(lectura).ListarAsync(new FiltroLiquidaciones(), PrimeraPagina)).Items);
            Assert.Equal(0, fila.SinClasificar);
            Assert.Equal(-180m, fila.TotalDeducciones);
            var guardado = lectura.LiquidacionConceptos.Single(c => c.Id == sinClasificar.Id);
            Assert.Equal(CategoriaConcepto.OtrosCargos, guardado.Categoria);
            Assert.True(guardado.ClasificadoManual);
        }

        [Fact]
        public async Task Borrar_EliminaConceptosYArchivo()
        {
            var liquidacion = LiquidacionDeEjemplo();
            using (var contexto = NuevoContexto())
                await new LiquidacionRepository(contexto).AgregarAsync(liquidacion);

            using (var contexto = NuevoContexto())
            {
                var repo = new LiquidacionRepository(contexto);
                Assert.True(await repo.BorrarAsync(liquidacion.Id));
                Assert.False(await repo.BorrarAsync(liquidacion.Id));
            }

            using var lectura = NuevoContexto();
            Assert.Empty(lectura.Liquidaciones);
            Assert.Empty(lectura.LiquidacionConceptos);
            Assert.Empty(lectura.LiquidacionArchivos);
        }

        [Fact]
        public async Task PlanModelo_SeedCon13CuentasDeCodigoVacioEnOrdenDelEnum()
        {
            using var contexto = NuevoContexto();
            var cuentas = await new CuentaContableRepository(contexto).ListarModeloAsync();

            Assert.Equal(Categorias.ConCuenta.Select(c => c.Categoria), cuentas.Select(c => c.Categoria));
            Assert.All(cuentas, c =>
            {
                Assert.Equal("", c.Codigo);
                Assert.Equal(Categorias.Nombre(c.Categoria), c.Nombre);
            });
        }

        [Fact]
        public async Task PlanDeCuentas_ElClienteTieneUnaCopiaDelModeloEnOrdenDelEnum()
        {
            using var contexto = NuevoContexto();
            var cuentas = await new CuentaContableRepository(contexto).ListarAsync(PruebasClientes.ClienteA);

            Assert.Equal(Categorias.ConCuenta.Select(c => c.Categoria), cuentas.Select(c => c.Categoria));
            Assert.All(cuentas, c => Assert.Equal(PruebasClientes.ClienteA, c.ClienteId));
        }

        [Fact]
        public async Task PlanDeCuentas_ActualizarYObtener()
        {
            using (var contexto = NuevoContexto())
            {
                var repo = new CuentaContableRepository(contexto);
                Assert.True(await repo.ActualizarAsync(new CuentaContable { ClienteId = PruebasClientes.ClienteA, Categoria = CategoriaConcepto.Arancel, Codigo = "5.1.01", Nombre = "Comisiones bancarias" }));
                Assert.False(await repo.ActualizarAsync(new CuentaContable { ClienteId = PruebasClientes.ClienteA, Categoria = CategoriaConcepto.SinClasificar, Codigo = "x", Nombre = "x" }));
            }

            using var lectura = NuevoContexto();
            var cuenta = await new CuentaContableRepository(lectura).ObtenerAsync(PruebasClientes.ClienteA, CategoriaConcepto.Arancel);
            Assert.NotNull(cuenta);
            Assert.Equal("5.1.01", cuenta.Codigo);
            Assert.Equal("Comisiones bancarias", cuenta.Nombre);
            Assert.Null(await new CuentaContableRepository(lectura).ObtenerAsync(PruebasClientes.ClienteA, CategoriaConcepto.SinClasificar));

            // El modelo y el plan de otro cliente no cambian.
            using var sistema = PruebasClientes.Contexto(_opciones);
            Assert.Equal("", (await new CuentaContableRepository(sistema).ObtenerModeloAsync(CategoriaConcepto.Arancel))!.Codigo);
            Assert.Equal("", (await new CuentaContableRepository(sistema).ObtenerAsync(PruebasClientes.ClienteB, CategoriaConcepto.Arancel))!.Codigo);
        }
    }
}
