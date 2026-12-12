using System.Globalization;
using System.Security.Cryptography;
using CuentaClara.Application.Clientes;
using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Application.Registro;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>
    /// Lectura, control de cuadre, duplicados, guardado con correcciones, recategorización, borrado y descargas
    /// de las liquidaciones (SPEC 03). Los errores de negocio vuelven en la tupla, sin excepciones.
    /// Cada liquidación es de un cliente (SPEC 09): se guarda en el cliente del contexto, los filtros globales de EF
    /// esconden las de otros clientes y cada modificación (y cada descarga de un Admin) queda en el registro.
    /// Guardar y borrar generan notificaciones (SPEC 11, N2) en el mismo SaveChanges; recategorizar, no.
    /// </summary>
    public class LiquidacionService : ILiquidacionService
    {
        // Largos de las columnas (ApplicationDbContext.ConfigurarLiquidaciones).
        private const int LargoNumeroLiquidacion = 100;
        private const int LargoNumeroComercio = 50;
        private const int LargoNombreArchivo = 260;
        private const int LargoSubidoPor = 200;
        private const int LargoConcepto = 500;
        private const int LargoReferencia = 100;

        private const string NoEncontrada = "Liquidación no encontrada.";

        /// <summary>Máximo de meses de la serie mensual del resumen (SPEC 07, B3).</summary>
        private const int MesesResumen = 12;

        private readonly ILiquidacionRepository _liquidaciones;
        private readonly ICuentaContableRepository _cuentas;
        private readonly IEnumerable<ILectorLiquidacion> _lectores;
        private readonly IExportadorLiquidacionExcel _exportador;
        private readonly IGeneradorEjemplos _generador;
        private readonly IContextoCliente _contexto;
        private readonly IRegistroAcciones _registro;
        private readonly INotificador _notificador;

        public LiquidacionService(
            ILiquidacionRepository liquidaciones,
            ICuentaContableRepository cuentas,
            IEnumerable<ILectorLiquidacion> lectores,
            IExportadorLiquidacionExcel exportador,
            IGeneradorEjemplos generador,
            IContextoCliente contexto,
            IRegistroAcciones registro,
            INotificador notificador)
        {
            _liquidaciones = liquidaciones;
            _cuentas = cuentas;
            _lectores = lectores;
            _exportador = exportador;
            _generador = generador;
            _contexto = contexto;
            _registro = registro;
            _notificador = notificador;
        }

        public async Task<(bool Success, LiquidacionPreviewDto? Preview, string? ErrorMessage, Guid? LiquidacionExistenteId)> LeerAsync(
            Procesadora procesadora, string nombreArchivo, byte[] contenido)
        {
            // Con "Todos los clientes" no se sabe en qué cliente se importaría (SPEC 09, A3).
            if (_contexto.ClienteElegido() is not { } clienteId)
                return (false, null, MensajesClientes.ElegiClienteParaImportar, null);

            var (liquidacion, error) = Construir(procesadora, nombreArchivo, contenido, null);
            if (liquidacion == null)
                return (false, null, error, null);

            liquidacion.ClienteId = clienteId;
            var existente = await BuscarDuplicadaAsync(liquidacion);
            if (existente != null)
                return (false, null, MensajesLiquidacion.Duplicada, existente);

            var cuentas = await CuentasPorCategoriaAsync(clienteId);
            var preview = new LiquidacionPreviewDto();
            CompletarPreview(preview, liquidacion, cuentas);
            return (true, preview, null, null);
        }

        public async Task<(bool Success, Guid? Id, string? ErrorMessage, Guid? LiquidacionExistenteId)> GuardarAsync(
            Procesadora procesadora, string nombreArchivo, byte[] contenido,
            IReadOnlyList<CorreccionDto> correcciones, UsuarioActual usuario)
        {
            if (_contexto.ClienteElegido() is not { } clienteId)
                return (false, null, MensajesClientes.ElegiClienteParaImportar, null);

            var (liquidacion, error) = Construir(procesadora, nombreArchivo, contenido, correcciones);
            if (liquidacion == null)
                return (false, null, error, null);

            liquidacion.ClienteId = clienteId;
            var existente = await BuscarDuplicadaAsync(liquidacion);
            if (existente != null)
                return (false, null, MensajesLiquidacion.Duplicada, existente);

            liquidacion.SubidoPorUserId = string.IsNullOrWhiteSpace(usuario.Id) ? null : usuario.Id;
            liquidacion.SubidoPorNombre = Truncar(
                string.IsNullOrWhiteSpace(usuario.Nombre) ? "Usuario desconocido" : usuario.Nombre.Trim(), LargoSubidoPor);
            liquidacion.FechaCargaUtc = DateTime.UtcNow;
            liquidacion.Archivo = new LiquidacionArchivo
            {
                LiquidacionId = liquidacion.Id,
                Contenido = contenido,
                ContentType = FormatosLiquidacion.ContentType(liquidacion.Formato)
            };

            // El registro va en el mismo SaveChanges: si la liquidación no se guarda, tampoco el registro.
            await _registro.AgregarAsync(TipoAccion.LiquidacionGuardada, liquidacion.Id.ToString(),
                $"{Describir(liquidacion)} ({liquidacion.Conceptos.Count} conceptos).");
            // Notificaciones (SPEC 11, N2): también en el mismo SaveChanges. Si es un duplicado, se descartan con todo.
            await _notificador.LiquidacionGuardadaAsync(liquidacion, _contexto.ClienteNombre);
            if (!await _liquidaciones.AgregarAsync(liquidacion))
            {
                // Otra petición la guardó entre el control de duplicados y el guardado.
                existente = await BuscarDuplicadaAsync(liquidacion);
                return existente != null
                    ? (false, null, MensajesLiquidacion.Duplicada, existente)
                    : (false, null, "No se pudo guardar la liquidación.", null);
            }

            return (true, liquidacion.Id, null, null);
        }

        public async Task<(bool Success, Pagina<LiquidacionResumenDto> Pagina, string? ErrorMessage)> ListarAsync(
            ConsultaLiquidaciones consulta)
        {
            ArgumentNullException.ThrowIfNull(consulta);

            // Lanzan ArgumentException (400 en ErrorHandlerMiddleware) si el paginado, el orden o el período no son válidos.
            var criterio = consulta.Criterio();
            var filtro = consulta.Filtro(busquedaIncluyeCliente: _contexto.VerTodos);

            var (filas, total) = await _liquidaciones.ListarAsync(filtro, criterio);
            var items = filas.Select(l => new LiquidacionResumenDto
            {
                Id = l.Id,
                Procesadora = l.Procesadora,
                NumeroLiquidacion = l.NumeroLiquidacion,
                FechaLiquidacion = l.FechaLiquidacion,
                NumeroComercio = l.NumeroComercio,
                ImporteBruto = l.ImporteBruto,
                TotalDeducciones = l.TotalDeducciones,
                ImporteNeto = l.ImporteNeto,
                SinClasificar = l.SinClasificar,
                SubidoPor = l.SubidoPorNombre,
                ClienteNombre = l.ClienteNombre,
                FechaCarga = DateTime.SpecifyKind(l.FechaCargaUtc, DateTimeKind.Utc)
            }).ToList();

            return (true, new Pagina<LiquidacionResumenDto> { Items = items, Total = total }, null);
        }

        public async Task<(bool Success, ResumenLiquidacionesDto Resumen, string? ErrorMessage)> ResumenAsync(
            DateOnly? desde, DateOnly? hasta, Procesadora? procesadora)
        {
            ConsultaLiquidaciones.ValidarPeriodo(desde, hasta, procesadora);
            var filtro = new FiltroLiquidaciones { Desde = desde, Hasta = hasta, Procesadora = procesadora };

            // Las 3 procesadoras siempre, con 0 en las que no tienen liquidaciones (o no son la filtrada).
            var totales = await _liquidaciones.TotalesPorProcesadoraAsync(filtro);
            var porProcesadora = Enum.GetValues<Procesadora>()
                .Select(p =>
                {
                    var total = totales.FirstOrDefault(t => t.Procesadora == p);
                    return new ResumenProcesadoraDto(p, total?.Cantidad ?? 0, total?.ImporteNeto ?? 0m);
                })
                .ToList();

            return (true, new ResumenLiquidacionesDto
            {
                Cantidad = totales.Sum(t => t.Cantidad),
                ImporteNeto = totales.Sum(t => t.ImporteNeto),
                ConPendientes = totales.Sum(t => t.ConPendientes),
                PorProcesadora = porProcesadora,
                PorMes = await SerieMensualAsync(filtro)
            }, null);
        }

        /// <summary>
        /// Meses continuos (con 0 si no hay datos), a lo sumo 12. El último es el de hasta o, sin hasta, el de la
        /// FechaLiquidacion más reciente que cumple el filtro (o el mes actual si no hay ninguna). El primero es el
        /// mayor entre el mes de desde y 11 meses antes del último.
        /// </summary>
        private async Task<List<ResumenMesDto>> SerieMensualAsync(FiltroLiquidaciones filtro)
        {
            var ultimaFecha = filtro.Hasta
                ?? await _liquidaciones.UltimaFechaLiquidacionAsync(filtro)
                ?? DateOnly.FromDateTime(DateTime.Now);
            var ultimoMes = PrimerDiaDelMes(ultimaFecha);
            var primerMes = ultimoMes.AddMonths(-(MesesResumen - 1));
            if (filtro.Desde is { } desde && PrimerDiaDelMes(desde) > primerMes)
                primerMes = PrimerDiaDelMes(desde);

            var meses = new List<ResumenMesDto>();
            if (primerMes > ultimoMes)
                return meses;

            var finDelUltimoMes = ultimoMes.AddMonths(1).AddDays(-1);
            var netos = await _liquidaciones.NetoPorMesAsync(new FiltroLiquidaciones
            {
                Desde = filtro.Desde > primerMes ? filtro.Desde : primerMes,
                Hasta = filtro.Hasta < finDelUltimoMes ? filtro.Hasta : finDelUltimoMes,
                Procesadora = filtro.Procesadora
            });

            for (var mes = primerMes; mes <= ultimoMes; mes = mes.AddMonths(1))
            {
                var neto = netos.FirstOrDefault(n => n.Anio == mes.Year && n.Mes == mes.Month)?.ImporteNeto ?? 0m;
                meses.Add(new ResumenMesDto(mes.ToString("yyyy-MM", CultureInfo.InvariantCulture), neto));
            }
            return meses;
        }

        private static DateOnly PrimerDiaDelMes(DateOnly fecha) => new(fecha.Year, fecha.Month, 1);

        public async Task<(bool Success, LiquidacionDto? Liquidacion, string? ErrorMessage)> ObtenerAsync(Guid id)
        {
            var liquidacion = await _liquidaciones.ObtenerConConceptosAsync(id);
            if (liquidacion == null)
                return (false, null, NoEncontrada);

            var cuentas = await CuentasPorCategoriaAsync(liquidacion.ClienteId);
            var dto = new LiquidacionDto
            {
                Id = liquidacion.Id,
                NombreArchivo = liquidacion.NombreArchivo,
                SubidoPor = liquidacion.SubidoPorNombre,
                FechaCarga = DateTime.SpecifyKind(liquidacion.FechaCargaUtc, DateTimeKind.Utc)
            };
            CompletarPreview(dto, liquidacion, cuentas);
            return (true, dto, null);
        }

        public async Task<(bool Success, ConceptoActualizadoDto? Concepto, string? ErrorMessage, bool NoEncontrado)> ActualizarCategoriaAsync(
            Guid id, Guid conceptoId, CategoriaConcepto categoria)
        {
            if (!Enum.IsDefined(categoria))
                return (false, null, "La categoría no es válida.", false);

            var liquidacion = await _liquidaciones.ObtenerParaEditarAsync(id);
            var concepto = liquidacion?.Conceptos.FirstOrDefault(c => c.Id == conceptoId);
            if (liquidacion == null || concepto == null)
                return (false, null, "Concepto no encontrado.", true);

            var anterior = concepto.Categoria;
            concepto.Categoria = categoria;
            concepto.ClasificadoManual = true;
            // Las columnas guardadas se recalculan y se guardan en la misma transacción que el concepto (SPEC 07, B4),
            // junto con el registro de la acción (SPEC 09, R1).
            TotalesLiquidacion.Recalcular(liquidacion);
            await _registro.AgregarAsync(TipoAccion.ConceptoRecategorizado, liquidacion.Id.ToString(),
                $"{Describir(liquidacion)}, concepto {concepto.Orden}: {Categorias.Nombre(anterior)} → {Categorias.Nombre(categoria)}.",
                new ClienteAfectado(liquidacion.ClienteId, null));
            await _liquidaciones.GuardarCambiosAsync();

            var cuentas = await CuentasPorCategoriaAsync(liquidacion.ClienteId);
            var dto = MapearConcepto<ConceptoActualizadoDto>(concepto, cuentas, conId: true);
            dto.TotalDeducciones = liquidacion.TotalDeducciones;
            dto.SinClasificar = liquidacion.ConceptosSinClasificar;
            return (true, dto, null, false);
        }

        public async Task<(bool Success, string? ErrorMessage)> BorrarAsync(Guid id)
        {
            var liquidacion = await _liquidaciones.ObtenerParaEditarAsync(id);
            if (liquidacion == null)
                return (false, NoEncontrada);

            await _registro.AgregarAsync(TipoAccion.LiquidacionBorrada, liquidacion.Id.ToString(),
                $"{Describir(liquidacion)}.", new ClienteAfectado(liquidacion.ClienteId, null));
            await _notificador.LiquidacionBorradaAsync(liquidacion);
            return await _liquidaciones.BorrarAsync(id)
                ? (true, null)
                : (false, NoEncontrada);
        }

        public async Task<(bool Success, ArchivoDescarga? Archivo, string? ErrorMessage)> ExportarExcelAsync(Guid id)
        {
            var liquidacion = await _liquidaciones.ObtenerConConceptosAsync(id);
            if (liquidacion == null)
                return (false, null, NoEncontrada);

            var cuentas = await PlanDeCuentas.DelClienteAsync(_cuentas, liquidacion.ClienteId);
            await RegistrarDescargaAsync(liquidacion, $"Excel de {Describir(liquidacion)}.");
            return (true, _exportador.Exportar(liquidacion, cuentas), null);
        }

        public async Task<(bool Success, ArchivoDescarga? Archivo, string? ErrorMessage)> ObtenerOriginalAsync(Guid id)
        {
            var liquidacion = await _liquidaciones.ObtenerConArchivoAsync(id);
            if (liquidacion?.Archivo == null)
                return (false, null, NoEncontrada);

            await RegistrarDescargaAsync(liquidacion, $"Original de {Describir(liquidacion)} ({liquidacion.NombreArchivo}).");
            return (true, new ArchivoDescarga(liquidacion.Archivo.Contenido, liquidacion.Archivo.ContentType, liquidacion.NombreArchivo), null);
        }

        public (bool Success, ArchivoDescarga? Archivo, string? ErrorMessage) ObtenerEjemplo(Procesadora procesadora, string formato)
        {
            if (!Enum.IsDefined(procesadora))
                return (false, null, "Procesadora no válida.");

            FormatoArchivo? formatoArchivo = formato?.Trim().ToLowerInvariant() switch
            {
                "pdf" => FormatoArchivo.Pdf,
                "xlsx" => FormatoArchivo.Xlsx,
                _ => null
            };
            if (formatoArchivo == null)
                return (false, null, "Formato de ejemplo no admitido. Use pdf o xlsx.");

            return (true, _generador.Generar(procesadora, formatoArchivo.Value), null);
        }

        // ---------- Lectura y armado ----------

        /// <summary>
        /// Valida el formato y el tamaño, lee el archivo con el lector de la procesadora, clasifica los conceptos,
        /// aplica las correcciones (si las hay) y arma la entidad sin guardarla.
        /// </summary>
        private (Liquidacion? Liquidacion, string? Error) Construir(
            Procesadora procesadora, string nombreArchivo, byte[] contenido, IReadOnlyList<CorreccionDto>? correcciones)
        {
            if (!Enum.IsDefined(procesadora))
                return (null, "Procesadora no válida.");

            var formato = FormatosLiquidacion.DesdeNombreArchivo(nombreArchivo);
            if (formato == null)
                return (null, MensajesLiquidacion.FormatoNoAdmitido);

            if (contenido.LongLength > FormatosLiquidacion.TamanoMaximoBytes)
                return (null, MensajesLiquidacion.ArchivoDemasiadoGrande);

            var lector = _lectores.FirstOrDefault(l => l.Procesadora == procesadora && l.Formatos.Contains(formato.Value));
            if (lector == null)
                return (null, MensajesLiquidacion.FormatoNoAdmitido);

            LiquidacionLeida leida;
            try
            {
                leida = lector.Leer(contenido, formato.Value);
            }
            catch (LecturaLiquidacionException ex)
            {
                return (null, ex.Message);
            }

            var id = Guid.NewGuid();
            var conceptos = leida.Conceptos.Select((c, i) => new ConceptoLiquidacion
            {
                Id = Guid.NewGuid(),
                LiquidacionId = id,
                Orden = i + 1,
                Fecha = c.Fecha,
                ConceptoOriginal = Truncar(c.ConceptoOriginal.Trim(), LargoConcepto),
                Referencia = TruncarONull(c.Referencia, LargoReferencia),
                Importe = Math.Round(c.Importe, 2, MidpointRounding.AwayFromZero),
                Categoria = ClasificadorConceptos.Clasificar(procesadora, c),
                ClasificadoManual = false
            }).ToList();

            if (correcciones != null)
            {
                foreach (var correccion in correcciones)
                {
                    var concepto = conceptos.FirstOrDefault(c => c.Orden == correccion.Orden);
                    if (concepto == null)
                        return (null, $"La corrección del concepto {correccion.Orden} no corresponde a ningún concepto de la liquidación.");
                    if (!Enum.IsDefined(correccion.Categoria))
                        return (null, $"La categoría de la corrección del concepto {correccion.Orden} no es válida.");

                    concepto.Categoria = correccion.Categoria;
                    concepto.ClasificadoManual = true;
                }
            }

            var liquidacion = new Liquidacion
            {
                Id = id,
                Procesadora = procesadora,
                Formato = formato.Value,
                NumeroLiquidacion = Truncar(leida.NumeroLiquidacion.Trim().ToUpperInvariant(), LargoNumeroLiquidacion),
                FechaLiquidacion = leida.FechaLiquidacion,
                PeriodoDesde = leida.PeriodoDesde,
                PeriodoHasta = leida.PeriodoHasta,
                NumeroComercio = TruncarONull(leida.NumeroComercio?.ToUpperInvariant(), LargoNumeroComercio),
                // Si la procesadora no informa el bruto, es la suma de las ventas (después de las correcciones).
                ImporteBruto = leida.ImporteBruto
                    ?? conceptos.Where(c => c.Categoria == CategoriaConcepto.VentasBrutas).Sum(c => c.Importe),
                ImporteNeto = leida.ImporteNeto,
                NombreArchivo = Truncar(Path.GetFileName(nombreArchivo).Trim(), LargoNombreArchivo),
                HashSha256 = Convert.ToHexString(SHA256.HashData(contenido)).ToLowerInvariant(),
                Conceptos = conceptos
            };
            // Columnas guardadas (SPEC 07, B4): se guardan junto con los conceptos, en el mismo SaveChanges.
            TotalesLiquidacion.Recalcular(liquidacion);

            return (liquidacion, null);
        }

        /// <summary>
        /// Id de la liquidación del mismo cliente guardada con el mismo hash, o con la misma procesadora y número
        /// (los duplicados son por cliente, SPEC 09, A3).
        /// </summary>
        private async Task<Guid?> BuscarDuplicadaAsync(Liquidacion liquidacion)
        {
            return await _liquidaciones.ObtenerIdPorHashAsync(liquidacion.ClienteId, liquidacion.HashSha256)
                ?? await _liquidaciones.ObtenerIdPorNumeroAsync(liquidacion.ClienteId, liquidacion.Procesadora, liquidacion.NumeroLiquidacion);
        }

        /// <summary>El plan de cuentas del cliente de la liquidación, con el modelo para las categorías que le falten.</summary>
        private async Task<Dictionary<CategoriaConcepto, CuentaContable>> CuentasPorCategoriaAsync(Guid clienteId)
        {
            var cuentas = await PlanDeCuentas.DelClienteAsync(_cuentas, clienteId);
            return cuentas.ToDictionary(c => c.Categoria);
        }

        /// <summary>Las descargas de un Admin de la liquidación de un cliente quedan en el registro (SPEC 09, R1).</summary>
        private async Task RegistrarDescargaAsync(Liquidacion liquidacion, string detalle)
        {
            if (_contexto.EsAdmin)
                await _registro.RegistrarAsync(TipoAccion.ArchivoDescargado, liquidacion.Id.ToString(), detalle,
                    new ClienteAfectado(liquidacion.ClienteId, null));
        }

        /// <summary>"Mercado Pago N° 123 del 05/11/2026", para el registro.</summary>
        private static string Describir(Liquidacion liquidacion) =>
            $"{Procesadoras.Nombre(liquidacion.Procesadora)} N° {liquidacion.NumeroLiquidacion} del " +
            liquidacion.FechaLiquidacion.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);

        /// <summary>Cabecera, conceptos y valores derivados (formatos.md 1.6): neto calculado, diferencia y deducciones.</summary>
        private static void CompletarPreview(
            LiquidacionPreviewDto dto, Liquidacion liquidacion, IReadOnlyDictionary<CategoriaConcepto, CuentaContable> cuentas)
        {
            var conceptos = liquidacion.Conceptos.OrderBy(c => c.Orden).ToList();
            var netoCalculado = conceptos.Sum(c => c.Importe);

            dto.Procesadora = liquidacion.Procesadora;
            dto.Formato = liquidacion.Formato;
            dto.NumeroLiquidacion = liquidacion.NumeroLiquidacion;
            dto.FechaLiquidacion = liquidacion.FechaLiquidacion;
            dto.PeriodoDesde = liquidacion.PeriodoDesde;
            dto.PeriodoHasta = liquidacion.PeriodoHasta;
            dto.NumeroComercio = liquidacion.NumeroComercio;
            dto.ImporteBruto = liquidacion.ImporteBruto;
            dto.ImporteNeto = liquidacion.ImporteNeto;
            dto.NetoCalculado = netoCalculado;
            dto.Diferencia = liquidacion.ImporteNeto - netoCalculado;
            dto.TotalDeducciones = TotalesLiquidacion.TotalDeducciones(conceptos);
            dto.Conceptos = conceptos
                .Select(c => MapearConcepto<ConceptoDto>(c, cuentas, conId: dto is LiquidacionDto))
                .ToList();
        }

        private static T MapearConcepto<T>(
            ConceptoLiquidacion concepto, IReadOnlyDictionary<CategoriaConcepto, CuentaContable> cuentas, bool conId)
            where T : ConceptoDto, new()
        {
            cuentas.TryGetValue(concepto.Categoria, out var cuenta);
            return new T
            {
                Id = conId ? concepto.Id : null,
                Orden = concepto.Orden,
                Fecha = concepto.Fecha,
                ConceptoOriginal = concepto.ConceptoOriginal,
                Referencia = concepto.Referencia,
                Importe = concepto.Importe,
                Categoria = concepto.Categoria,
                Tipo = Categorias.Tipo(concepto.Categoria),
                ClasificadoManual = concepto.ClasificadoManual,
                CuentaCodigo = cuenta?.Codigo,
                CuentaNombre = cuenta?.Nombre
            };
        }

        private static string Truncar(string texto, int largo) =>
            texto.Length <= largo ? texto : texto[..largo];

        private static string? TruncarONull(string? texto, int largo) =>
            string.IsNullOrWhiteSpace(texto) ? null : Truncar(texto.Trim(), largo);
    }
}
