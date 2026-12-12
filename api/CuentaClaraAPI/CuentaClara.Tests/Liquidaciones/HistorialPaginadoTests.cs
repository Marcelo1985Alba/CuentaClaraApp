using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Tests.Clientes;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>
    /// Historial paginado (SPEC 07, B1 y B2) y resumen (B3) de LiquidacionService sobre EF Core InMemory.
    /// InMemory no valida la traducción a SQL: eso lo cubren CuentaClara.Volumen medir y la prueba real.
    /// </summary>
    public class HistorialPaginadoTests
    {
        private readonly DbContextOptions<ApplicationDbContext> _opciones = PruebasClientes.Opciones("historial");

        private int _numero;

        // Las liquidaciones de Nueva son de "Cliente A" y el servicio es el de un usuario de ese cliente (SPEC 09).
        public HistorialPaginadoTests()
        {
            PruebasClientes.CrearClientesAyB(_opciones);
        }

        private ApplicationDbContext NuevoContexto() => PruebasClientes.Contexto(_opciones);

        private LiquidacionService Servicio()
        {
            var cliente = PruebasClientes.DeA();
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

        /// <summary>
        /// Una liquidación con conceptos de ventas, arancel y, si se pide, conceptos sin clasificar; las columnas
        /// guardadas se calculan como en LiquidacionService.
        /// </summary>
        private Liquidacion Nueva(
            Procesadora procesadora = Procesadora.MercadoPago,
            DateOnly? fecha = null,
            DateTime? carga = null,
            decimal neto = 900m,
            int sinClasificar = 0,
            string? numero = null,
            string? comercio = null,
            string subidoPor = "Ana Pérez")
        {
            _numero++;
            var id = Guid.NewGuid();
            var conceptos = new List<ConceptoLiquidacion>
            {
                new() { Id = Guid.NewGuid(), LiquidacionId = id, Orden = 1, ConceptoOriginal = "Ventas", Importe = neto + 100m, Categoria = CategoriaConcepto.VentasBrutas },
                new() { Id = Guid.NewGuid(), LiquidacionId = id, Orden = 2, ConceptoOriginal = "Arancel", Importe = -100m, Categoria = CategoriaConcepto.Arancel },
            };
            for (var i = 0; i < sinClasificar; i++)
                conceptos.Add(new() { Id = Guid.NewGuid(), LiquidacionId = id, Orden = 3 + i, ConceptoOriginal = $"Raro {i}", Importe = 0m, Categoria = CategoriaConcepto.SinClasificar });

            var liquidacion = new Liquidacion
            {
                Id = id,
                ClienteId = PruebasClientes.ClienteA,
                Procesadora = procesadora,
                Formato = FormatoArchivo.Pdf,
                NumeroLiquidacion = numero ?? $"LIQ-{_numero:D4}",
                FechaLiquidacion = fecha ?? new DateOnly(2026, 11, 15),
                NumeroComercio = comercio ?? $"COM-{_numero:D3}",
                ImporteBruto = neto + 100m,
                ImporteNeto = neto,
                NombreArchivo = $"liq-{_numero}.pdf",
                HashSha256 = $"hash-{_numero}",
                SubidoPorNombre = subidoPor,
                FechaCargaUtc = carga ?? new DateTime(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc).AddMinutes(_numero),
                Conceptos = conceptos
            };
            TotalesLiquidacion.Recalcular(liquidacion);
            return liquidacion;
        }

        private async Task SembrarAsync(params Liquidacion[] liquidaciones)
        {
            using var contexto = NuevoContexto();
            contexto.Liquidaciones.AddRange(liquidaciones);
            await contexto.SaveChangesAsync();
        }

        private async Task<(IReadOnlyList<LiquidacionResumenDto> Items, int Total)> ListarAsync(ConsultaLiquidaciones consulta)
        {
            var resultado = await Servicio().ListarAsync(consulta);
            Assert.True(resultado.Success);
            return (resultado.Pagina.Items, resultado.Pagina.Total);
        }

        // ---------- Paginado (B1) ----------

        [Fact]
        public async Task Listar_TakeLimitaLosItemsYTotalEsElReal()
        {
            await SembrarAsync(Enumerable.Range(0, 15).Select(_ => Nueva()).ToArray());

            var primera = await ListarAsync(new ConsultaLiquidaciones { Take = 10 });
            var segunda = await ListarAsync(new ConsultaLiquidaciones { Skip = 10, Take = 10 });
            var fuera = await ListarAsync(new ConsultaLiquidaciones { Skip = 20, Take = 10 });

            Assert.Equal(10, primera.Items.Count);
            Assert.Equal(15, primera.Total);
            Assert.Equal(5, segunda.Items.Count);
            Assert.Equal(15, segunda.Total);
            Assert.Empty(fuera.Items);
            Assert.Equal(15, fuera.Total);
            Assert.Empty(primera.Items.Select(i => i.Id).Intersect(segunda.Items.Select(i => i.Id)));
        }

        [Fact]
        public async Task Listar_SinTakeUsa50()
        {
            await SembrarAsync(Enumerable.Range(0, 60).Select(_ => Nueva()).ToArray());

            var (items, total) = await ListarAsync(new ConsultaLiquidaciones());

            Assert.Equal(50, items.Count);
            Assert.Equal(60, total);
        }

        [Theory]
        [InlineData(0, 201, null)]
        [InlineData(0, 0, null)]
        [InlineData(-1, 50, null)]
        [InlineData(0, 50, "foo")]
        [InlineData(0, 50, "-foo")]
        [InlineData(0, 50, "-")]
        [InlineData(0, 50, "subidoPor")]
        public async Task Listar_PaginadoUOrdenNoValidoLanzaArgumentException(int skip, int take, string? orden)
        {
            await SembrarAsync(Nueva());

            await Assert.ThrowsAsync<ArgumentException>(() =>
                Servicio().ListarAsync(new ConsultaLiquidaciones { Skip = skip, Take = take, Orden = orden }));
        }

        [Fact]
        public async Task Listar_DesdePosteriorAHastaLanzaArgumentException()
        {
            await Assert.ThrowsAsync<ArgumentException>(() => Servicio().ListarAsync(new ConsultaLiquidaciones
            {
                Desde = new DateOnly(2026, 11, 2),
                Hasta = new DateOnly(2026, 11, 1)
            }));
        }

        [Fact]
        public async Task Listar_Take200EsElMaximoAdmitido()
        {
            await SembrarAsync(Nueva());

            var (items, total) = await ListarAsync(new ConsultaLiquidaciones { Take = 200 });

            Assert.Single(items);
            Assert.Equal(1, total);
        }

        // ---------- Orden (B2) ----------

        [Fact]
        public async Task Listar_PorDefectoOrdenaPorFechaDeCargaDescendente()
        {
            var vieja = Nueva(carga: new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc));
            var nueva = Nueva(carga: new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc));
            var media = Nueva(carga: new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc));
            await SembrarAsync(vieja, nueva, media);

            var (items, _) = await ListarAsync(new ConsultaLiquidaciones());

            Assert.Equal(new[] { nueva.Id, media.Id, vieja.Id }, items.Select(i => i.Id));
        }

        [Fact]
        public async Task Listar_OrdenMenosSinClasificarDevuelveDeMayorAMenor()
        {
            await SembrarAsync(Nueva(sinClasificar: 1), Nueva(sinClasificar: 3), Nueva(sinClasificar: 0), Nueva(sinClasificar: 2));

            var desc = await ListarAsync(new ConsultaLiquidaciones { Orden = "-sinClasificar" });
            var asc = await ListarAsync(new ConsultaLiquidaciones { Orden = "sinClasificar" });

            Assert.Equal(new[] { 3, 2, 1, 0 }, desc.Items.Select(i => i.SinClasificar));
            Assert.Equal(new[] { 0, 1, 2, 3 }, asc.Items.Select(i => i.SinClasificar));
        }

        [Theory]
        [InlineData("fechaLiquidacion")]
        [InlineData("fechaCarga")]
        [InlineData("procesadora")]
        [InlineData("numeroLiquidacion")]
        [InlineData("importeBruto")]
        [InlineData("totalDeducciones")]
        [InlineData("importeNeto")]
        [InlineData("sinClasificar")]
        [InlineData("IMPORTENETO")]
        public async Task Listar_AceptaLosCamposDeLaListaBlancaEnLasDosDirecciones(string campo)
        {
            await SembrarAsync(
                Nueva(Procesadora.Payway, new DateOnly(2026, 3, 1), neto: 300m, sinClasificar: 2),
                Nueva(Procesadora.Getnet, new DateOnly(2026, 1, 1), neto: 100m),
                Nueva(Procesadora.MercadoPago, new DateOnly(2026, 2, 1), neto: 200m, sinClasificar: 1));

            var asc = await ListarAsync(new ConsultaLiquidaciones { Orden = campo });
            var desc = await ListarAsync(new ConsultaLiquidaciones { Orden = "-" + campo });

            Assert.Equal(3, asc.Items.Count);
            Assert.Equal(asc.Items.Select(i => i.Id).Reverse(), desc.Items.Select(i => i.Id));
        }

        [Fact]
        public async Task Listar_ConEmpatesElOrdenEsEstableEntrePaginas()
        {
            // Todas con la misma fecha de carga: el desempate por Id evita repetir o saltear filas entre páginas.
            var misma = new DateTime(2026, 12, 1, 9, 0, 0, DateTimeKind.Utc);
            var todas = Enumerable.Range(0, 10).Select(_ => Nueva(carga: misma)).ToArray();
            await SembrarAsync(todas);

            var ids = new List<Guid>();
            for (var skip = 0; skip < 10; skip += 3)
                ids.AddRange((await ListarAsync(new ConsultaLiquidaciones { Skip = skip, Take = 3 })).Items.Select(i => i.Id));

            Assert.Equal(10, ids.Count);
            Assert.Equal(todas.Select(l => l.Id).OrderBy(id => id), ids.OrderBy(id => id));
        }

        // ---------- Filtros (B2) ----------

        [Fact]
        public async Task Listar_FiltraPorPeriodoInclusivoYTotalCuentaSoloLoFiltrado()
        {
            var antes = Nueva(fecha: new DateOnly(2026, 9, 30));
            var primerDia = Nueva(fecha: new DateOnly(2026, 10, 1));
            var ultimoDia = Nueva(fecha: new DateOnly(2026, 10, 31));
            var despues = Nueva(fecha: new DateOnly(2026, 11, 1));
            await SembrarAsync(antes, primerDia, ultimoDia, despues);

            var (items, total) = await ListarAsync(new ConsultaLiquidaciones
            {
                Desde = new DateOnly(2026, 10, 1),
                Hasta = new DateOnly(2026, 10, 31)
            });

            Assert.Equal(2, total);
            Assert.Equal(new[] { primerDia.Id, ultimoDia.Id }.OrderBy(i => i), items.Select(i => i.Id).OrderBy(i => i));
        }

        [Fact]
        public async Task Listar_FiltraPorProcesadoraYPendientes()
        {
            var payway = Nueva(Procesadora.Payway);
            var paywayPendiente = Nueva(Procesadora.Payway, sinClasificar: 1);
            var getnetPendiente = Nueva(Procesadora.Getnet, sinClasificar: 2);
            await SembrarAsync(payway, paywayPendiente, getnetPendiente, Nueva(Procesadora.MercadoPago));

            var soloPayway = await ListarAsync(new ConsultaLiquidaciones { Procesadora = Procesadora.Payway });
            var pendientes = await ListarAsync(new ConsultaLiquidaciones { ConPendientes = true });
            var paywayConPendientes = await ListarAsync(new ConsultaLiquidaciones { Procesadora = Procesadora.Payway, ConPendientes = true });

            Assert.Equal(2, soloPayway.Total);
            Assert.All(soloPayway.Items, i => Assert.Equal(Procesadora.Payway, i.Procesadora));
            Assert.Equal(2, pendientes.Total);
            Assert.All(pendientes.Items, i => Assert.True(i.SinClasificar > 0));
            Assert.Equal(paywayPendiente.Id, Assert.Single(paywayConPendientes.Items).Id);
            Assert.Equal(1, paywayConPendientes.Total);
        }

        [Theory]
        [InlineData("mp-77", "numero")]
        [InlineData("  MP-77 ", "numero")]
        [InlineData("comercio-x", "comercio")]
        [InlineData("gómez", "subido")]
        public async Task Listar_BuscaEnNumeroComercioYQuienLaSubioSinDistinguirMayusculas(string busqueda, string esperada)
        {
            var porNumero = Nueva(numero: "MP-7701");
            var porComercio = Nueva(comercio: "COMERCIO-X1");
            var porSubido = Nueva(subidoPor: "Laura Gómez");
            await SembrarAsync(porNumero, porComercio, porSubido, Nueva());

            var (items, total) = await ListarAsync(new ConsultaLiquidaciones { Busqueda = busqueda });

            var id = esperada switch { "numero" => porNumero.Id, "comercio" => porComercio.Id, _ => porSubido.Id };
            Assert.Equal(1, total);
            Assert.Equal(id, Assert.Single(items).Id);
        }

        // "[" también se escapa (PatronLike), pero el LIKE de EF InMemory no admite "\[" con escape:
        // ese caso se probó contra SQL Server (docs/rendimiento/volumen.md).
        [Theory]
        [InlineData("%")]
        [InlineData("_")]
        public async Task Listar_LosComodinesDeLaBusquedaSeBuscanTalCual(string comodin)
        {
            var conComodin = Nueva(numero: $"LIQ{comodin}99");
            await SembrarAsync(conComodin, Nueva(), Nueva());

            var (items, total) = await ListarAsync(new ConsultaLiquidaciones { Busqueda = comodin });

            Assert.Equal(1, total);
            Assert.Equal(conComodin.Id, Assert.Single(items).Id);
        }

        [Fact]
        public async Task Listar_BusquedaVaciaNoFiltra()
        {
            await SembrarAsync(Nueva(), Nueva());

            Assert.Equal(2, (await ListarAsync(new ConsultaLiquidaciones { Busqueda = "   " })).Total);
        }

        // ---------- Resumen (B3) ----------

        [Fact]
        public async Task Resumen_SinDatosTraeLasTresProcesadorasEnCeroYDoceMeses()
        {
            var resultado = await Servicio().ResumenAsync(null, null, null);

            Assert.True(resultado.Success);
            var resumen = resultado.Resumen;
            Assert.Equal(0, resumen.Cantidad);
            Assert.Equal(0m, resumen.ImporteNeto);
            Assert.Equal(0, resumen.ConPendientes);
            Assert.Equal(new[] { Procesadora.MercadoPago, Procesadora.Payway, Procesadora.Getnet }, resumen.PorProcesadora.Select(p => p.Procesadora));
            Assert.All(resumen.PorProcesadora, p => Assert.Equal(0, p.Cantidad));
            Assert.Equal(12, resumen.PorMes.Count);
            Assert.Equal(DateTime.Now.ToString("yyyy-MM", System.Globalization.CultureInfo.InvariantCulture), resumen.PorMes[^1].Mes);
            Assert.All(resumen.PorMes, m => Assert.Equal(0m, m.ImporteNeto));
        }

        [Fact]
        public async Task Resumen_CuentaCantidadNetoPendientesYPorProcesadora()
        {
            await SembrarAsync(
                Nueva(Procesadora.MercadoPago, neto: 100m),
                Nueva(Procesadora.MercadoPago, neto: 250m, sinClasificar: 1),
                Nueva(Procesadora.Getnet, neto: 50m, sinClasificar: 3));

            var resumen = (await Servicio().ResumenAsync(null, null, null)).Resumen;

            Assert.Equal(3, resumen.Cantidad);
            Assert.Equal(400m, resumen.ImporteNeto);
            Assert.Equal(2, resumen.ConPendientes);
            Assert.Equal(3, resumen.PorProcesadora.Count);
            Assert.Equal(new ResumenProcesadoraDto(Procesadora.MercadoPago, 2, 350m), resumen.PorProcesadora[0]);
            Assert.Equal(new ResumenProcesadoraDto(Procesadora.Payway, 0, 0m), resumen.PorProcesadora[1]);
            Assert.Equal(new ResumenProcesadoraDto(Procesadora.Getnet, 1, 50m), resumen.PorProcesadora[2]);
        }

        [Fact]
        public async Task Resumen_ConProcesadoraFiltraLosTotalesYConservaLasTres()
        {
            await SembrarAsync(Nueva(Procesadora.MercadoPago, neto: 100m), Nueva(Procesadora.Payway, neto: 70m, sinClasificar: 1));

            var resumen = (await Servicio().ResumenAsync(null, null, Procesadora.Payway)).Resumen;

            Assert.Equal(1, resumen.Cantidad);
            Assert.Equal(70m, resumen.ImporteNeto);
            Assert.Equal(1, resumen.ConPendientes);
            Assert.Equal(3, resumen.PorProcesadora.Count);
            Assert.Equal(0, resumen.PorProcesadora.Single(p => p.Procesadora == Procesadora.MercadoPago).Cantidad);
            Assert.Equal(70m, resumen.PorMes.Sum(m => m.ImporteNeto));
        }

        [Fact]
        public async Task Resumen_TodoTerminaEnElUltimoMesConDatosConMesesContinuosYAloSumo12()
        {
            await SembrarAsync(
                Nueva(fecha: new DateOnly(2025, 1, 10), neto: 1m),   // fuera de los 12 meses
                Nueva(fecha: new DateOnly(2025, 12, 31), neto: 10m),
                Nueva(fecha: new DateOnly(2026, 3, 1), neto: 20m),
                Nueva(fecha: new DateOnly(2026, 3, 15), neto: 5m),
                Nueva(fecha: new DateOnly(2026, 11, 30), neto: 30m));

            var resumen = (await Servicio().ResumenAsync(null, null, null)).Resumen;

            Assert.Equal(5, resumen.Cantidad);
            Assert.Equal(12, resumen.PorMes.Count);
            Assert.Equal("2025-12", resumen.PorMes[0].Mes);
            Assert.Equal("2026-11", resumen.PorMes[^1].Mes);
            Assert.Equal(10m, resumen.PorMes[0].ImporteNeto);
            Assert.Equal(25m, resumen.PorMes.Single(m => m.Mes == "2026-03").ImporteNeto);
            Assert.Equal(0m, resumen.PorMes.Single(m => m.Mes == "2026-04").ImporteNeto);
            Assert.Equal(30m, resumen.PorMes[^1].ImporteNeto);
        }

        [Fact]
        public async Task Resumen_ConDesdeYHastaVaDelMesDeDesdeAlMesDeHasta()
        {
            await SembrarAsync(
                Nueva(fecha: new DateOnly(2026, 9, 30), neto: 1m),
                Nueva(fecha: new DateOnly(2026, 10, 1), neto: 10m),
                Nueva(fecha: new DateOnly(2026, 12, 10), neto: 30m),
                Nueva(fecha: new DateOnly(2026, 12, 11), neto: 1000m));

            var resumen = (await Servicio().ResumenAsync(new DateOnly(2026, 10, 1), new DateOnly(2026, 12, 10), null)).Resumen;

            Assert.Equal(2, resumen.Cantidad);
            Assert.Equal(40m, resumen.ImporteNeto);
            Assert.Equal(new[] { "2026-10", "2026-11", "2026-12" }, resumen.PorMes.Select(m => m.Mes));
            Assert.Equal(new[] { 10m, 0m, 30m }, resumen.PorMes.Select(m => m.ImporteNeto));
        }

        [Fact]
        public async Task Resumen_UnAnioCompletoConHastaTrae12MesesYNoMas()
        {
            await SembrarAsync(Nueva(fecha: new DateOnly(2024, 6, 1)), Nueva(fecha: new DateOnly(2026, 6, 1)));

            var resumen = (await Servicio().ResumenAsync(new DateOnly(2024, 1, 1), new DateOnly(2026, 12, 10), null)).Resumen;

            Assert.Equal(2, resumen.Cantidad);
            Assert.Equal(12, resumen.PorMes.Count);
            Assert.Equal("2026-01", resumen.PorMes[0].Mes);
            Assert.Equal("2026-12", resumen.PorMes[^1].Mes);
        }

        [Fact]
        public async Task Resumen_DesdePosteriorAHastaLanzaArgumentException()
        {
            await Assert.ThrowsAsync<ArgumentException>(() =>
                Servicio().ResumenAsync(new DateOnly(2026, 12, 2), new DateOnly(2026, 12, 1), null));
        }
    }
}
