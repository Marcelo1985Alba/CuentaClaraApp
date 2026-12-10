using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Liquidaciones;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Controllers
{
    /// <summary>Importación, historial y descargas de liquidaciones de procesadoras (SPEC 03).</summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [ModeloInvalidoComoApiResult]
    public class LiquidacionesController : ControllerBase
    {
        /// <summary>Límite del request: 12 MB, para que la validación de 10 MB llegue a ejecutarse y responda 400.</summary>
        private const long LimiteRequest = 12 * 1024 * 1024;

        private static readonly JsonSerializerOptions OpcionesCorrecciones = new(JsonSerializerDefaults.Web)
        {
            Converters = { new JsonStringEnumConverter() }
        };

        private readonly ILiquidacionService _liquidacionService;

        public LiquidacionesController(ILiquidacionService liquidacionService)
        {
            _liquidacionService = liquidacionService;
        }

        /// <summary>Lee el archivo y devuelve la vista previa clasificada. No guarda nada.</summary>
        [HttpPost("leer")]
        [RequestSizeLimit(LimiteRequest)]
        [RequestFormLimits(MultipartBodyLengthLimit = LimiteRequest)]
        public async Task<IActionResult> Leer(IFormFile? archivo, [FromForm] string? procesadora)
        {
            var (valido, procesadoraElegida, contenido, error) = await ValidarArchivoAsync(archivo, procesadora);
            if (!valido)
                return this.BadRequestResult(error!);

            var resultado = await _liquidacionService.LeerAsync(procesadoraElegida, archivo!.FileName, contenido!);
            if (resultado.LiquidacionExistenteId is { } existente)
                return this.ConflictResult(new LiquidacionDuplicadaDto { LiquidacionId = existente }, resultado.ErrorMessage!);
            if (!resultado.Success)
                return this.BadRequestResult(resultado.ErrorMessage!);

            return this.OkResult(resultado.Preview, "Liquidación leída correctamente.");
        }

        /// <summary>Vuelve a leer el archivo, aplica las correcciones de categoría y guarda la liquidación.</summary>
        [HttpPost]
        [RequestSizeLimit(LimiteRequest)]
        [RequestFormLimits(MultipartBodyLengthLimit = LimiteRequest)]
        public async Task<IActionResult> Guardar(
            IFormFile? archivo, [FromForm] string? procesadora, [FromForm] string? correcciones)
        {
            var (valido, procesadoraElegida, contenido, error) = await ValidarArchivoAsync(archivo, procesadora);
            if (!valido)
                return this.BadRequestResult(error!);

            List<CorreccionDto> listaCorrecciones;
            try
            {
                listaCorrecciones = string.IsNullOrWhiteSpace(correcciones)
                    ? new List<CorreccionDto>()
                    : JsonSerializer.Deserialize<List<CorreccionDto>>(correcciones, OpcionesCorrecciones) ?? new List<CorreccionDto>();
            }
            catch (JsonException)
            {
                return this.BadRequestResult("Las correcciones no tienen un formato válido.");
            }

            var resultado = await _liquidacionService.GuardarAsync(
                procesadoraElegida, archivo!.FileName, contenido!, listaCorrecciones, UsuarioActual());
            if (resultado.LiquidacionExistenteId is { } existente)
                return this.ConflictResult(new LiquidacionDuplicadaDto { LiquidacionId = existente }, resultado.ErrorMessage!);
            if (!resultado.Success)
                return this.BadRequestResult(resultado.ErrorMessage!);

            return this.OkResult(new LiquidacionGuardadaDto { Id = resultado.Id!.Value }, "Liquidación guardada correctamente.");
        }

        /// <summary>
        /// Historial paginado en el servidor (SPEC 07, B1 y B2): skip, take (1 a 200), orden ("campo" o "-campo"),
        /// busqueda, desde y hasta (yyyy-MM-dd, inclusivos), procesadora y conPendientes. puedeBorrar indica si
        /// el usuario es Admin. Un paginado u orden no válido lanza ArgumentException: 400 en ErrorHandlerMiddleware.
        /// </summary>
        [HttpGet]
        public async Task<IActionResult> Listar([FromQuery] ConsultaLiquidaciones consulta)
        {
            var resultado = await _liquidacionService.ListarAsync(consulta);
            var pagina = new LiquidacionesPaginaDto
            {
                PuedeBorrar = User.IsInRole(NombresRoles.Admin),
                Items = resultado.Pagina.Items,
                Total = resultado.Pagina.Total
            };
            return this.OkResult(pagina, "Liquidaciones obtenidas correctamente.");
        }

        /// <summary>
        /// KPIs de Historial (SPEC 07, B3), con cualquier rol: los mismos filtros de la grilla salvo búsqueda y
        /// pendientes. Se calcula con agregados en SQL, sin traer filas.
        /// </summary>
        [HttpGet("resumen")]
        [Authorize]
        public async Task<IActionResult> Resumen(
            [FromQuery] DateOnly? desde, [FromQuery] DateOnly? hasta, [FromQuery] Procesadora? procesadora)
        {
            var resultado = await _liquidacionService.ResumenAsync(desde, hasta, procesadora);
            return this.OkResult(resultado.Resumen, "Resumen obtenido correctamente.");
        }

        [HttpGet("{id:guid}")]
        public async Task<IActionResult> Obtener(Guid id)
        {
            var resultado = await _liquidacionService.ObtenerAsync(id);
            if (!resultado.Success)
                return this.NotFoundResult(resultado.ErrorMessage!);

            return this.OkResult(resultado.Liquidacion, "Liquidación obtenida correctamente.");
        }

        /// <summary>Cambia la categoría de un concepto guardado (queda como clasificación manual).</summary>
        [HttpPut("{id:guid}/conceptos/{conceptoId:guid}")]
        public async Task<IActionResult> ActualizarCategoria(Guid id, Guid conceptoId, [FromBody] ActualizarCategoriaDto dto)
        {
            var resultado = await _liquidacionService.ActualizarCategoriaAsync(id, conceptoId, dto.Categoria);
            if (resultado.NoEncontrado)
                return this.NotFoundResult(resultado.ErrorMessage!);
            if (!resultado.Success)
                return this.BadRequestResult(resultado.ErrorMessage!);

            return this.OkResult(resultado.Concepto, "Categoría actualizada correctamente.");
        }

        /// <summary>Borra la liquidación con sus conceptos y su archivo original. Solo Admin.</summary>
        [HttpDelete("{id:guid}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Borrar(Guid id)
        {
            var resultado = await _liquidacionService.BorrarAsync(id);
            if (!resultado.Success)
                return this.NotFoundResult(resultado.ErrorMessage!);

            return this.OkResult("Liquidación borrada correctamente.");
        }

        /// <summary>Excel con las hojas Movimientos y Resumen, generado con la clasificación actual.</summary>
        [HttpGet("{id:guid}/excel")]
        public async Task<IActionResult> Excel(Guid id)
        {
            var resultado = await _liquidacionService.ExportarExcelAsync(id);
            if (!resultado.Success)
                return this.NotFoundResult(resultado.ErrorMessage!);

            var archivo = resultado.Archivo!;
            return File(archivo.Contenido, archivo.ContentType, archivo.NombreArchivo);
        }

        /// <summary>Archivo original tal como se subió, con su ContentType.</summary>
        [HttpGet("{id:guid}/original")]
        public async Task<IActionResult> Original(Guid id)
        {
            var resultado = await _liquidacionService.ObtenerOriginalAsync(id);
            if (!resultado.Success)
                return this.NotFoundResult(resultado.ErrorMessage!);

            var archivo = resultado.Archivo!;
            return File(archivo.Contenido, archivo.ContentType, archivo.NombreArchivo);
        }

        /// <summary>Liquidación de ejemplo sintética: formato pdf o xlsx.</summary>
        [HttpGet("ejemplos/{procesadora}/{formato}")]
        public IActionResult Ejemplo(string procesadora, string formato)
        {
            if (!TryParseProcesadora(procesadora, out var procesadoraElegida))
                return this.BadRequestResult(MensajeProcesadoraInvalida);

            var resultado = _liquidacionService.ObtenerEjemplo(procesadoraElegida, formato);
            if (!resultado.Success)
                return this.BadRequestResult(resultado.ErrorMessage!);

            var archivo = resultado.Archivo!;
            return File(archivo.Contenido, archivo.ContentType, archivo.NombreArchivo);
        }

        // ---------- Ayudas ----------

        private const string MensajeProcesadoraInvalida =
            "Procesadora no válida. Las procesadoras aceptadas son MercadoPago, Payway y Getnet.";

        /// <summary>Valida procesadora, archivo, extensión y tamaño (10 MB) y lee los bytes.</summary>
        private static async Task<(bool Valido, Procesadora Procesadora, byte[]? Contenido, string? Error)> ValidarArchivoAsync(
            IFormFile? archivo, string? procesadora)
        {
            if (!TryParseProcesadora(procesadora, out var procesadoraElegida))
                return (false, default, null, MensajeProcesadoraInvalida);

            if (archivo == null || archivo.Length == 0)
                return (false, default, null, "Seleccioná un archivo de liquidación.");

            if (FormatosLiquidacion.DesdeNombreArchivo(archivo.FileName) == null)
                return (false, default, null, MensajesLiquidacion.FormatoNoAdmitido);

            if (archivo.Length > FormatosLiquidacion.TamanoMaximoBytes)
                return (false, default, null, MensajesLiquidacion.ArchivoDemasiadoGrande);

            using var memoria = new MemoryStream();
            await archivo.CopyToAsync(memoria);
            return (true, procesadoraElegida, memoria.ToArray(), null);
        }

        /// <summary>Nombre del enum (sin distinguir mayúsculas). No acepta números.</summary>
        private static bool TryParseProcesadora(string? texto, out Procesadora procesadora)
        {
            procesadora = default;
            return !string.IsNullOrWhiteSpace(texto)
                && !texto.Trim().All(char.IsDigit)
                && Enum.TryParse(texto.Trim(), ignoreCase: true, out procesadora)
                && Enum.IsDefined(procesadora);
        }

        /// <summary>Id y nombre del usuario de la sesión (claims del JWT de JwtGenerator).</summary>
        private UsuarioActual UsuarioActual()
        {
            var id = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("nameid");
            var nombre = $"{User.FindFirstValue("firstName")} {User.FindFirstValue("lastName")}".Trim();
            if (nombre.Length == 0)
                nombre = User.FindFirstValue(ClaimTypes.Name) ?? User.FindFirstValue("unique_name") ?? "";

            return new UsuarioActual(id, nombre);
        }
    }
}
