using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Interfaces
{
    public interface ILiquidacionService
    {
        /// <summary>
        /// Lee el archivo sin guardar nada. Error de lectura: Success false y ErrorMessage (400).
        /// Duplicada (mismo hash, o misma procesadora y número): Success false y LiquidacionExistenteId (409).
        /// </summary>
        Task<(bool Success, LiquidacionPreviewDto? Preview, string? ErrorMessage, Guid? LiquidacionExistenteId)> LeerAsync(
            Procesadora procesadora, string nombreArchivo, byte[] contenido);

        /// <summary>
        /// Vuelve a leer el archivo, aplica las correcciones (ClasificadoManual) y lo guarda con el original.
        /// El ContentType del original sale del formato (.pdf, .xlsx o .csv).
        /// </summary>
        Task<(bool Success, Guid? Id, string? ErrorMessage, Guid? LiquidacionExistenteId)> GuardarAsync(
            Procesadora procesadora, string nombreArchivo, byte[] contenido,
            IReadOnlyList<CorreccionDto> correcciones, UsuarioActual usuario);

        /// <summary>
        /// Una página del historial filtrado (SPEC 07, B1 y B2). Lanza ArgumentException (400) si skip, take,
        /// orden o el período no son válidos.
        /// </summary>
        Task<(bool Success, Pagina<LiquidacionResumenDto> Pagina, string? ErrorMessage)> ListarAsync(ConsultaLiquidaciones consulta);

        /// <summary>
        /// KPIs de Historial con agregados en SQL (SPEC 07, B3): cantidad, neto, con pendientes, las 3 procesadoras
        /// y hasta 12 meses. Lanza ArgumentException (400) si desde es posterior a hasta.
        /// </summary>
        Task<(bool Success, ResumenLiquidacionesDto Resumen, string? ErrorMessage)> ResumenAsync(
            DateOnly? desde, DateOnly? hasta, Procesadora? procesadora);

        Task<(bool Success, LiquidacionDto? Liquidacion, string? ErrorMessage)> ObtenerAsync(Guid id);

        /// <summary>
        /// Recategoriza el concepto (queda manual) y recalcula las columnas guardadas de la liquidación en la misma
        /// transacción. NoEncontrado true: la liquidación o el concepto no existen (404); si no, error de validación (400).
        /// </summary>
        Task<(bool Success, ConceptoActualizadoDto? Concepto, string? ErrorMessage, bool NoEncontrado)> ActualizarCategoriaAsync(
            Guid id, Guid conceptoId, CategoriaConcepto categoria);

        Task<(bool Success, string? ErrorMessage)> BorrarAsync(Guid id);

        Task<(bool Success, ArchivoDescarga? Archivo, string? ErrorMessage)> ExportarExcelAsync(Guid id);

        Task<(bool Success, ArchivoDescarga? Archivo, string? ErrorMessage)> ObtenerOriginalAsync(Guid id);

        /// <summary>formato: "pdf" o "xlsx" (sin distinguir mayúsculas).</summary>
        (bool Success, ArchivoDescarga? Archivo, string? ErrorMessage) ObtenerEjemplo(Procesadora procesadora, string formato);
    }
}
