using System.Security.Cryptography;
using System.Text;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Application.Clientes;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Tests.Clientes;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Liquidaciones
{
    /// <summary>Paso 9: LiquidacionService y PlanCuentasService sobre EF Core InMemory (duplicados, correcciones, descargas).</summary>
    public class LiquidacionServiceTests
    {
        private static readonly UsuarioActual Usuaria = new("user-1", "Ana Pérez");

        private readonly DbContextOptions<ApplicationDbContext> _opciones = PruebasClientes.Opciones("servicio-liquidaciones");

        // Todo pasa dentro de "Cliente A" (SPEC 09): el aislamiento entre clientes está en Clientes/AislamientoTests.
        public LiquidacionServiceTests()
        {
            PruebasClientes.CrearClientesAyB(_opciones);
        }

        private ApplicationDbContext NuevoContexto(IContextoCliente? contexto = null) =>
            PruebasClientes.Contexto(_opciones, contexto ?? PruebasClientes.DeA());

        /// <summary>Un servicio nuevo con su propio contexto, como en cada request.</summary>
        private LiquidacionService Servicio(
            Func<ILiquidacionRepository, ILiquidacionRepository>? decorar = null, IContextoCliente? contextoCliente = null)
        {
            var cliente = contextoCliente ?? PruebasClientes.DeA();
            var contexto = NuevoContexto(cliente);
            ILiquidacionRepository repositorio = new LiquidacionRepository(contexto);
            if (decorar != null)
                repositorio = decorar(repositorio);

            return new LiquidacionService(
                repositorio,
                new CuentaContableRepository(contexto),
                EjemplosEsperados.Lectores(),
                new ExportadorLiquidacionExcel(),
                EjemplosEsperados.Generador,
                cliente,
                PruebasClientes.Registro(contexto, cliente),
                PruebasClientes.Notificador(contexto));
        }

        private PlanCuentasService ServicioPlan(IContextoCliente? contextoCliente = null)
        {
            var cliente = contextoCliente ?? PruebasClientes.DeA();
            var contexto = NuevoContexto(cliente);
            return new PlanCuentasService(new CuentaContableRepository(contexto), cliente, PruebasClientes.Registro(contexto, cliente));
        }

        private static (string Nombre, byte[] Contenido) Ejemplo(Procesadora procesadora, FormatoArchivo formato)
        {
            var archivo = EjemplosEsperados.Generador.Generar(procesadora, formato);
            return (archivo.NombreArchivo, archivo.Contenido);
        }

        private async Task<Guid> GuardarEjemploAsync(Procesadora procesadora, FormatoArchivo formato, IReadOnlyList<CorreccionDto>? correcciones = null)
        {
            var (nombre, contenido) = Ejemplo(procesadora, formato);
            var resultado = await Servicio().GuardarAsync(procesadora, nombre, contenido, correcciones ?? new List<CorreccionDto>(), Usuaria);
            Assert.True(resultado.Success, resultado.ErrorMessage);
            return resultado.Id!.Value;
        }

        // ---------- Leer ----------

        [Theory]
        [MemberData(nameof(EjemplosEsperados.ProcesadorasYFormatos), MemberType = typeof(EjemplosEsperados))]
        public async Task Leer_EjemploDevuelvePreviewQueCuadraConUnSinClasificar(Procesadora procesadora, FormatoArchivo formato)
        {
            var (nombre, contenido) = Ejemplo(procesadora, formato);

            var resultado = await Servicio().LeerAsync(procesadora, nombre, contenido);

            Assert.True(resultado.Success, resultado.ErrorMessage);
            var preview = resultado.Preview!;
            var esperada = EjemplosEsperados.CabeceraDe(procesadora);
            Assert.Equal(formato, preview.Formato);
            Assert.Equal(esperada.NumeroLiquidacion, preview.NumeroLiquidacion);
            Assert.Equal(esperada.Bruto, preview.ImporteBruto);
            Assert.Equal(esperada.Neto, preview.ImporteNeto);
            Assert.Equal(esperada.Neto, preview.NetoCalculado);
            Assert.Equal(0m, preview.Diferencia);
            Assert.Equal(esperada.Neto - esperada.Bruto, preview.TotalDeducciones);
            Assert.Single(preview.Conceptos, c => c.Categoria == CategoriaConcepto.SinClasificar);
            Assert.Equal(Enumerable.Range(1, preview.Conceptos.Count), preview.Conceptos.Select(c => c.Orden));
            Assert.All(preview.Conceptos, c => Assert.Null(c.Id));
            Assert.All(preview.Conceptos, c => Assert.False(c.ClasificadoManual));
        }

        [Fact]
        public async Task Leer_DevuelveTipoYCuentaDelPlan()
        {
            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);

            var preview = (await Servicio().LeerAsync(Procesadora.Payway, nombre, contenido)).Preview!;

            var arancel = preview.Conceptos.Single(c => c.Categoria == CategoriaConcepto.Arancel);
            Assert.Equal(TipoCategoria.Gasto, arancel.Tipo);
            Assert.Equal("", arancel.CuentaCodigo); // el seed deja el código vacío
            Assert.Equal("Arancel / comisión", arancel.CuentaNombre);
            var sinClasificar = preview.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);
            Assert.Equal(TipoCategoria.SinClasificar, sinClasificar.Tipo);
            Assert.Null(sinClasificar.CuentaCodigo);
            Assert.Null(sinClasificar.CuentaNombre);
        }

        [Fact]
        public async Task Leer_NoGuardaNada()
        {
            var (nombre, contenido) = Ejemplo(Procesadora.Getnet, FormatoArchivo.Xlsx);

            await Servicio().LeerAsync(Procesadora.Getnet, nombre, contenido);

            using var contexto = NuevoContexto();
            Assert.Equal(0, await contexto.Liquidaciones.CountAsync());
        }

        [Theory]
        [InlineData("liquidacion.xls")]
        [InlineData("liquidacion.docx")]
        [InlineData("liquidacion")]
        public async Task Leer_ConExtensionNoAdmitidaEsError(string nombre)
        {
            var resultado = await Servicio().LeerAsync(Procesadora.Payway, nombre, new byte[] { 1, 2, 3 });

            Assert.False(resultado.Success);
            Assert.Equal("Formato no admitido. Los formatos aceptados son .pdf, .xlsx y .csv.", resultado.ErrorMessage);
            Assert.Null(resultado.LiquidacionExistenteId);
        }

        [Fact]
        public async Task Leer_ConExtensionEnMayusculasSeAcepta()
        {
            var (_, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);

            var resultado = await Servicio().LeerAsync(Procesadora.Payway, "LIQUIDACION.PDF", contenido);

            Assert.True(resultado.Success, resultado.ErrorMessage);
        }

        [Fact]
        public async Task Leer_ArchivoDeMasDe10MbEsError()
        {
            var resultado = await Servicio().LeerAsync(Procesadora.Payway, "grande.pdf", new byte[10 * 1024 * 1024 + 1]);

            Assert.False(resultado.Success);
            Assert.Equal("El archivo supera el máximo de 10 MB.", resultado.ErrorMessage);
        }

        [Theory]
        [InlineData(FormatoArchivo.Pdf)]
        [InlineData(FormatoArchivo.Xlsx)]
        [InlineData(FormatoArchivo.Csv)]
        public async Task Leer_EjemploDeGetnetComoMercadoPagoNoPareceLiquidacion(FormatoArchivo formato)
        {
            var (nombre, contenido) = Ejemplo(Procesadora.Getnet, formato);

            var resultado = await Servicio().LeerAsync(Procesadora.MercadoPago, nombre, contenido);

            Assert.False(resultado.Success);
            Assert.StartsWith("El archivo no parece una liquidación de Mercado Pago.", resultado.ErrorMessage);
        }

        // ---------- Duplicados ----------

        [Fact]
        public async Task Duplicado_ElMismoArchivoEsDuplicadoPorHash()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);
            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);

            var lectura = await Servicio().LeerAsync(Procesadora.Payway, "otro-nombre.pdf", contenido);
            var guardado = await Servicio().GuardarAsync(Procesadora.Payway, nombre, contenido, new List<CorreccionDto>(), Usuaria);

            Assert.False(lectura.Success);
            Assert.Equal(id, lectura.LiquidacionExistenteId);
            Assert.Equal("La liquidación ya fue importada.", lectura.ErrorMessage);
            Assert.False(guardado.Success);
            Assert.Equal(id, guardado.LiquidacionExistenteId);
        }

        [Theory]
        [InlineData(FormatoArchivo.Xlsx)]
        [InlineData(FormatoArchivo.Csv)]
        public async Task Duplicado_LaPlanillaDeUnaLiquidacionGuardadaEnPdfEsDuplicadaPorNumero(FormatoArchivo formato)
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);
            var (nombre, contenido) = Ejemplo(Procesadora.Payway, formato);

            var resultado = await Servicio().LeerAsync(Procesadora.Payway, nombre, contenido);

            Assert.False(resultado.Success);
            Assert.Equal(id, resultado.LiquidacionExistenteId);
        }

        [Fact]
        public async Task Duplicado_MercadoPagoSeDetectaPorElNumeroArmadoConFechaYComercio()
        {
            var id = await GuardarEjemploAsync(Procesadora.MercadoPago, FormatoArchivo.Csv);
            var (nombre, contenido) = Ejemplo(Procesadora.MercadoPago, FormatoArchivo.Pdf);

            var resultado = await Servicio().LeerAsync(Procesadora.MercadoPago, nombre, contenido);

            Assert.Equal(id, resultado.LiquidacionExistenteId);
        }

        [Fact]
        public async Task Duplicado_ElMismoNumeroEnOtraProcesadoraNoEsDuplicado()
        {
            await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);
            var (nombre, contenido) = Ejemplo(Procesadora.Getnet, FormatoArchivo.Pdf);

            var resultado = await Servicio().LeerAsync(Procesadora.Getnet, nombre, contenido);

            Assert.True(resultado.Success, resultado.ErrorMessage);
        }

        [Fact]
        public async Task Duplicado_SiAgregarFallaPorElIndiceUnicoDevuelveLaExistente()
        {
            var existente = Guid.NewGuid();
            var (nombre, contenido) = Ejemplo(Procesadora.Getnet, FormatoArchivo.Pdf);

            var resultado = await Servicio(r => new RepositorioConCarrera(r, existente))
                .GuardarAsync(Procesadora.Getnet, nombre, contenido, new List<CorreccionDto>(), Usuaria);

            Assert.False(resultado.Success);
            Assert.Equal(existente, resultado.LiquidacionExistenteId);
            Assert.Equal("La liquidación ya fue importada.", resultado.ErrorMessage);
        }

        // ---------- Guardar ----------

        [Fact]
        public async Task Guardar_AplicaCorreccionesComoClasificacionManual()
        {
            var id = await GuardarEjemploAsync(Procesadora.MercadoPago, FormatoArchivo.Pdf,
                new List<CorreccionDto> { new() { Orden = 11, Categoria = CategoriaConcepto.OtrosCargos } });

            var detalle = (await Servicio().ObtenerAsync(id)).Liquidacion!;

            var corregido = detalle.Conceptos.Single(c => c.Orden == 11);
            Assert.Equal(CategoriaConcepto.OtrosCargos, corregido.Categoria);
            Assert.True(corregido.ClasificadoManual);
            Assert.Equal(TipoCategoria.Gasto, corregido.Tipo);
            Assert.DoesNotContain(detalle.Conceptos, c => c.Categoria == CategoriaConcepto.SinClasificar);
            Assert.All(detalle.Conceptos.Where(c => c.Orden != 11), c => Assert.False(c.ClasificadoManual));
        }

        [Fact]
        public async Task Guardar_CorreccionDeUnOrdenQueNoExisteEsError()
        {
            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);

            var resultado = await Servicio().GuardarAsync(Procesadora.Payway, nombre, contenido,
                new List<CorreccionDto> { new() { Orden = 99, Categoria = CategoriaConcepto.Arancel } }, Usuaria);

            Assert.False(resultado.Success);
            Assert.Null(resultado.LiquidacionExistenteId);
            Assert.Contains("99", resultado.ErrorMessage);
        }

        [Fact]
        public async Task Guardar_CompletaUsuarioArchivoYFechaDeCarga()
        {
            var antes = DateTime.UtcNow;
            var id = await GuardarEjemploAsync(Procesadora.Getnet, FormatoArchivo.Csv);

            using var contexto = NuevoContexto();
            var guardada = await contexto.Liquidaciones.Include(l => l.Archivo).SingleAsync(l => l.Id == id);
            Assert.Equal("user-1", guardada.SubidoPorUserId);
            Assert.Equal("Ana Pérez", guardada.SubidoPorNombre);
            Assert.Equal("Ejemplo_Getnet.csv", guardada.NombreArchivo);
            Assert.Equal(FormatoArchivo.Csv, guardada.Formato);
            Assert.InRange(guardada.FechaCargaUtc, antes.AddSeconds(-1), DateTime.UtcNow.AddSeconds(1));
            Assert.Equal("text/csv", guardada.Archivo!.ContentType);
            Assert.Equal(64, guardada.HashSha256.Length);
        }

        [Fact]
        public async Task Guardar_SinUsuarioIdQuedaNullYSinNombreUsaUnoPorDefecto()
        {
            var (nombre, contenido) = Ejemplo(Procesadora.Getnet, FormatoArchivo.Pdf);

            var resultado = await Servicio().GuardarAsync(Procesadora.Getnet, nombre, contenido, new List<CorreccionDto>(), new UsuarioActual(null, " "));

            using var contexto = NuevoContexto();
            var guardada = await contexto.Liquidaciones.SingleAsync(l => l.Id == resultado.Id);
            Assert.Null(guardada.SubidoPorUserId);
            Assert.Equal("Usuario desconocido", guardada.SubidoPorNombre);
        }

        [Fact]
        public async Task Guardar_TruncaConceptoOriginalA500YNombreDeArchivoA260()
        {
            var conceptoLargo = new string('x', 600);
            var csv = "Fecha de pago;N° de liquidación;N° de establecimiento;Neto a cobrar;Concepto;Importe\r\n" +
                      $"03/12/2026;1;1;-10,00;{conceptoLargo};-10,00\r\n";
            var nombreLargo = @"C:\carpeta\" + new string('n', 300) + ".csv";

            var resultado = await Servicio().GuardarAsync(Procesadora.Payway, nombreLargo, Encoding.UTF8.GetBytes(csv),
                new List<CorreccionDto>(), Usuaria);

            Assert.True(resultado.Success, resultado.ErrorMessage);
            using var contexto = NuevoContexto();
            var guardada = await contexto.Liquidaciones.Include(l => l.Conceptos).SingleAsync(l => l.Id == resultado.Id);
            Assert.Equal(500, guardada.Conceptos.Single().ConceptoOriginal.Length);
            Assert.Equal(260, guardada.NombreArchivo.Length);
            Assert.StartsWith("nnn", guardada.NombreArchivo);
        }

        [Fact]
        public async Task Guardar_ImporteBrutoDeMercadoPagoEsLaSumaDeVentas()
        {
            var id = await GuardarEjemploAsync(Procesadora.MercadoPago, FormatoArchivo.Xlsx);

            var detalle = (await Servicio().ObtenerAsync(id)).Liquidacion!;

            Assert.Equal(150000m, detalle.ImporteBruto);
            Assert.Equal("20261130-00000000", detalle.NumeroLiquidacion);
        }

        // ---------- Listar, obtener, recategorizar, borrar ----------

        [Fact]
        public async Task Listar_DevuelveResumenConFechaDeCargaUtc()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);

            var resultado = await Servicio().ListarAsync(new ConsultaLiquidaciones());

            Assert.Equal(1, resultado.Pagina.Total);
            var item = Assert.Single(resultado.Pagina.Items);
            Assert.Equal(id, item.Id);
            Assert.Equal(1, item.SinClasificar);
            Assert.Equal(-28726m, item.TotalDeducciones);
            Assert.Equal("Ana Pérez", item.SubidoPor);
            Assert.Equal(DateTimeKind.Utc, item.FechaCarga.Kind);
        }

        [Fact]
        public async Task Obtener_DevuelveDetalleConIdsDeConceptos()
        {
            var id = await GuardarEjemploAsync(Procesadora.Getnet, FormatoArchivo.Pdf);

            var resultado = await Servicio().ObtenerAsync(id);

            Assert.True(resultado.Success);
            var detalle = resultado.Liquidacion!;
            Assert.Equal(id, detalle.Id);
            Assert.Equal("Ejemplo_Getnet.pdf", detalle.NombreArchivo);
            Assert.Equal("Ana Pérez", detalle.SubidoPor);
            Assert.Equal(DateTimeKind.Utc, detalle.FechaCarga.Kind);
            Assert.Equal(0m, detalle.Diferencia);
            Assert.All(detalle.Conceptos, c => Assert.NotNull(c.Id));
        }

        [Fact]
        public async Task Obtener_InexistenteEsError()
        {
            var resultado = await Servicio().ObtenerAsync(Guid.NewGuid());

            Assert.False(resultado.Success);
            Assert.Equal("Liquidación no encontrada.", resultado.ErrorMessage);
        }

        [Fact]
        public async Task ActualizarCategoria_DevuelveElConceptoCompletoYQuedaManual()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);
            var concepto = (await Servicio().ObtenerAsync(id)).Liquidacion!.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);

            var resultado = await Servicio().ActualizarCategoriaAsync(id, concepto.Id!.Value, CategoriaConcepto.OtrosCargos);

            Assert.True(resultado.Success);
            Assert.Equal(concepto.Id, resultado.Concepto!.Id);
            Assert.Equal(CategoriaConcepto.OtrosCargos, resultado.Concepto.Categoria);
            Assert.Equal(TipoCategoria.Gasto, resultado.Concepto.Tipo);
            Assert.True(resultado.Concepto.ClasificadoManual);
            Assert.Equal("Otros cargos", resultado.Concepto.CuentaNombre);
            Assert.Equal(0, (await Servicio().ListarAsync(new ConsultaLiquidaciones())).Pagina.Items.Single().SinClasificar);
        }

        // ---------- Columnas guardadas (SPEC 07, B4) ----------

        /// <summary>Las columnas guardadas de la liquidación y lo que dan sus conceptos en la base.</summary>
        private (decimal Deducciones, int SinClasificar, decimal DeduccionesConceptos, int SinClasificarConceptos) Columnas(Guid id)
        {
            using var contexto = NuevoContexto();
            var liquidacion = contexto.Liquidaciones.AsNoTracking().Single(l => l.Id == id);
            var conceptos = contexto.LiquidacionConceptos.AsNoTracking().Where(c => c.LiquidacionId == id).ToList();
            return (liquidacion.TotalDeducciones, liquidacion.ConceptosSinClasificar,
                conceptos.Where(c => c.Categoria != CategoriaConcepto.VentasBrutas).Sum(c => c.Importe),
                conceptos.Count(c => c.Categoria == CategoriaConcepto.SinClasificar));
        }

        [Theory]
        [MemberData(nameof(EjemplosEsperados.ProcesadorasYFormatos), MemberType = typeof(EjemplosEsperados))]
        public async Task Guardar_CompletaLasColumnasGuardadasDesdeLosConceptos(Procesadora procesadora, FormatoArchivo formato)
        {
            var id = await GuardarEjemploAsync(procesadora, formato);

            var columnas = Columnas(id);
            var esperada = EjemplosEsperados.CabeceraDe(procesadora);
            Assert.Equal(1, columnas.SinClasificar);
            Assert.Equal(columnas.SinClasificarConceptos, columnas.SinClasificar);
            Assert.Equal(columnas.DeduccionesConceptos, columnas.Deducciones);
            Assert.Equal(esperada.Neto - esperada.Bruto, columnas.Deducciones);
        }

        [Fact]
        public async Task Guardar_LasColumnasGuardadasIncluyenLasCorrecciones()
        {
            var (nombre, contenido) = Ejemplo(Procesadora.Payway, FormatoArchivo.Pdf);
            var preview = (await Servicio().LeerAsync(Procesadora.Payway, nombre, contenido)).Preview!;
            var sinClasificar = preview.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);

            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf,
                new List<CorreccionDto> { new() { Orden = sinClasificar.Orden, Categoria = CategoriaConcepto.OtrosCargos } });

            var columnas = Columnas(id);
            Assert.Equal(0, columnas.SinClasificar);
            Assert.Equal(columnas.DeduccionesConceptos, columnas.Deducciones);
        }

        [Fact]
        public async Task ActualizarCategoria_DeSinClasificarBajaEnUnoYDevuelveLasColumnasEnLaMismaRespuesta()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);
            var antes = Columnas(id);
            var concepto = (await Servicio().ObtenerAsync(id)).Liquidacion!.Conceptos.Single(c => c.Categoria == CategoriaConcepto.SinClasificar);

            var resultado = await Servicio().ActualizarCategoriaAsync(id, concepto.Id!.Value, CategoriaConcepto.OtrosCargos);

            Assert.True(resultado.Success);
            Assert.Equal(antes.SinClasificar - 1, resultado.Concepto!.SinClasificar);
            // Sin clasificar y Otros cargos son deducciones: el total no cambia, pero se recalcula igual.
            Assert.Equal(antes.Deducciones, resultado.Concepto.TotalDeducciones);
            var despues = Columnas(id);
            Assert.Equal(antes.SinClasificar - 1, despues.SinClasificar);
            Assert.Equal(despues.DeduccionesConceptos, despues.Deducciones);
            Assert.Equal(despues.Deducciones, resultado.Concepto.TotalDeducciones);
        }

        [Fact]
        public async Task ActualizarCategoria_DeUnaVentaRecalculaTotalDeducciones()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);
            var antes = Columnas(id);
            var venta = (await Servicio().ObtenerAsync(id)).Liquidacion!.Conceptos.First(c => c.Categoria == CategoriaConcepto.VentasBrutas);

            var resultado = await Servicio().ActualizarCategoriaAsync(id, venta.Id!.Value, CategoriaConcepto.DevolucionesContracargos);

            Assert.True(resultado.Success);
            Assert.Equal(antes.Deducciones + venta.Importe, resultado.Concepto!.TotalDeducciones);
            Assert.Equal(antes.SinClasificar, resultado.Concepto.SinClasificar);
            var despues = Columnas(id);
            Assert.Equal(antes.Deducciones + venta.Importe, despues.Deducciones);
            Assert.Equal(despues.DeduccionesConceptos, despues.Deducciones);
        }

        [Fact]
        public async Task ActualizarCategoria_ConceptoDeOtraLiquidacionEsNoEncontrado()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);
            var otra = await GuardarEjemploAsync(Procesadora.Getnet, FormatoArchivo.Pdf);
            var conceptoDeOtra = (await Servicio().ObtenerAsync(otra)).Liquidacion!.Conceptos.First();

            var resultado = await Servicio().ActualizarCategoriaAsync(id, conceptoDeOtra.Id!.Value, CategoriaConcepto.Arancel);

            Assert.False(resultado.Success);
            Assert.True(resultado.NoEncontrado);
        }

        [Fact]
        public async Task ActualizarCategoria_ConceptoInexistenteEsNoEncontrado()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);

            var resultado = await Servicio().ActualizarCategoriaAsync(id, Guid.NewGuid(), CategoriaConcepto.Arancel);

            Assert.False(resultado.Success);
            Assert.True(resultado.NoEncontrado);
        }

        [Fact]
        public async Task ActualizarCategoria_CategoriaInvalidaEsError()
        {
            var resultado = await Servicio().ActualizarCategoriaAsync(Guid.NewGuid(), Guid.NewGuid(), (CategoriaConcepto)999);

            Assert.False(resultado.Success);
            Assert.False(resultado.NoEncontrado);
        }

        [Fact]
        public async Task Borrar_EliminaLiquidacionConceptosYArchivo()
        {
            var id = await GuardarEjemploAsync(Procesadora.Payway, FormatoArchivo.Pdf);

            var resultado = await Servicio().BorrarAsync(id);

            Assert.True(resultado.Success);
            using var contexto = NuevoContexto();
            Assert.False(await contexto.Liquidaciones.AnyAsync());
            Assert.False(await contexto.LiquidacionConceptos.AnyAsync(c => c.LiquidacionId == id));
            Assert.False(await contexto.LiquidacionArchivos.AnyAsync(a => a.LiquidacionId == id));
            Assert.False((await Servicio().BorrarAsync(id)).Success);
        }

        // ---------- Descargas ----------

        [Theory]
        [InlineData(FormatoArchivo.Pdf, "application/pdf")]
        [InlineData(FormatoArchivo.Xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")]
        [InlineData(FormatoArchivo.Csv, "text/csv")]
        public async Task Original_DevuelveLosMismosBytesConSuContentType(FormatoArchivo formato, string contentType)
        {
            // El .xlsx lleva la fecha de creación: se guardan y se comparan los mismos bytes.
            var (nombre, contenido) = Ejemplo(Procesadora.Getnet, formato);
            var id = (await Servicio().GuardarAsync(Procesadora.Getnet, nombre, contenido, new List<CorreccionDto>(), Usuaria)).Id!.Value;

            var resultado = await Servicio().ObtenerOriginalAsync(id);

            Assert.True(resultado.Success);
            Assert.Equal(SHA256.HashData(contenido), SHA256.HashData(resultado.Archivo!.Contenido));
            Assert.Equal(contentType, resultado.Archivo.ContentType);
            Assert.Equal(nombre, resultado.Archivo.NombreArchivo);
        }

        [Fact]
        public async Task Excel_UsaElNombreDeLaLiquidacion()
        {
            var id = await GuardarEjemploAsync(Procesadora.MercadoPago, FormatoArchivo.Pdf);

            var resultado = await Servicio().ExportarExcelAsync(id);

            Assert.True(resultado.Success);
            Assert.Equal("Liquidacion_MercadoPago_20261130-00000000.xlsx", resultado.Archivo!.NombreArchivo);
            Assert.False((await Servicio().ExportarExcelAsync(Guid.NewGuid())).Success);
        }

        [Theory]
        [InlineData("pdf", "application/pdf")]
        [InlineData("XLSX", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")]
        public void Ejemplo_PdfYXlsx(string formato, string contentType)
        {
            var resultado = Servicio().ObtenerEjemplo(Procesadora.Payway, formato);

            Assert.True(resultado.Success);
            Assert.Equal(contentType, resultado.Archivo!.ContentType);
        }

        [Theory]
        [InlineData("csv")]
        [InlineData("docx")]
        [InlineData("")]
        public void Ejemplo_OtroFormatoEsError(string formato)
        {
            var resultado = Servicio().ObtenerEjemplo(Procesadora.Payway, formato);

            Assert.False(resultado.Success);
            Assert.Equal("Formato de ejemplo no admitido. Use pdf o xlsx.", resultado.ErrorMessage);
        }

        // ---------- Plan de cuentas ----------

        [Fact]
        public async Task PlanCuentas_Lista13CuentasSinSinClasificar()
        {
            var servicio = ServicioPlan();

            var resultado = await servicio.ListarAsync();

            Assert.Equal(13, resultado.Cuentas.Count);
            Assert.DoesNotContain(resultado.Cuentas, c => c.Categoria == CategoriaConcepto.SinClasificar);
            Assert.Equal(TipoCategoria.Venta, resultado.Cuentas.First().Tipo);
        }

        [Fact]
        public async Task PlanCuentas_ActualizarYValidar()
        {
            var servicio = ServicioPlan();

            var ok = await servicio.ActualizarAsync(CategoriaConcepto.Arancel, new ActualizarCuentaContableDto { Codigo = " 5.1.01 ", Nombre = " Comisiones " });
            var sinNombre = await servicio.ActualizarAsync(CategoriaConcepto.Arancel, new ActualizarCuentaContableDto { Codigo = "1" });
            var sinClasificar = await servicio.ActualizarAsync(CategoriaConcepto.SinClasificar, new ActualizarCuentaContableDto { Nombre = "x" });
            var codigoLargo = await servicio.ActualizarAsync(CategoriaConcepto.Arancel, new ActualizarCuentaContableDto { Codigo = new string('1', 51), Nombre = "x" });

            Assert.True(ok.Success);
            Assert.Equal("5.1.01", ok.Cuenta!.Codigo);
            Assert.Equal("Comisiones", ok.Cuenta.Nombre);
            Assert.Equal(TipoCategoria.Gasto, ok.Cuenta.Tipo);
            Assert.False(sinNombre.Success);
            Assert.False(sinNombre.NoEncontrado);
            Assert.True(sinClasificar.NoEncontrado);
            Assert.False(codigoLargo.Success);

            var leida = await ServicioPlan().ListarAsync();
            Assert.Equal("5.1.01", leida.Cuentas.Single(c => c.Categoria == CategoriaConcepto.Arancel).Codigo);
        }

        /// <summary>Simula que otra petición guardó la misma liquidación entre el control de duplicados y el guardado.</summary>
        private sealed class RepositorioConCarrera : ILiquidacionRepository
        {
            private readonly ILiquidacionRepository _interno;
            private readonly Guid _existente;
            private bool _agregoFallido;

            public RepositorioConCarrera(ILiquidacionRepository interno, Guid existente)
            {
                _interno = interno;
                _existente = existente;
            }

            public Task<Guid?> ObtenerIdPorHashAsync(Guid clienteId, string hashSha256) =>
                Task.FromResult(_agregoFallido ? _existente : (Guid?)null);

            public Task<Guid?> ObtenerIdPorNumeroAsync(Guid clienteId, Procesadora procesadora, string numeroLiquidacion) =>
                Task.FromResult<Guid?>(null);

            public Task<bool> AgregarAsync(Liquidacion liquidacion)
            {
                _agregoFallido = true;
                return Task.FromResult(false);
            }

            public Task<(IReadOnlyList<LiquidacionResumen> Items, int Total)> ListarAsync(
                FiltroLiquidaciones filtro, CriterioPagina<CampoOrdenLiquidaciones> pagina) => _interno.ListarAsync(filtro, pagina);
            public Task<IReadOnlyList<TotalesProcesadora>> TotalesPorProcesadoraAsync(FiltroLiquidaciones filtro) =>
                _interno.TotalesPorProcesadoraAsync(filtro);
            public Task<DateOnly?> UltimaFechaLiquidacionAsync(FiltroLiquidaciones filtro) => _interno.UltimaFechaLiquidacionAsync(filtro);
            public Task<IReadOnlyList<NetoMensual>> NetoPorMesAsync(FiltroLiquidaciones filtro) => _interno.NetoPorMesAsync(filtro);
            public Task<Liquidacion?> ObtenerConConceptosAsync(Guid id) => _interno.ObtenerConConceptosAsync(id);
            public Task<Liquidacion?> ObtenerConArchivoAsync(Guid id) => _interno.ObtenerConArchivoAsync(id);
            public Task<Liquidacion?> ObtenerParaEditarAsync(Guid id) => _interno.ObtenerParaEditarAsync(id);
            public Task GuardarCambiosAsync() => _interno.GuardarCambiosAsync();
            public Task<bool> BorrarAsync(Guid id) => _interno.BorrarAsync(id);
        }
    }
}
