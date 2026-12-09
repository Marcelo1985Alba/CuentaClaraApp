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

        Task<(bool Success, List<LiquidacionResumenDto> Liquidaciones, string? ErrorMessage)> ListarAsync();

        Task<(bool Success, LiquidacionDto? Liquidacion, string? ErrorMessage)> ObtenerAsync(Guid id);

        /// <summary>NoEncontrado true: la liquidación o el concepto no existen (404); si no, error de validación (400).</summary>
        Task<(bool Success, ConceptoDto? Concepto, string? ErrorMessage, bool NoEncontrado)> ActualizarCategoriaAsync(
            Guid id, Guid conceptoId, CategoriaConcepto categoria);

        Task<(bool Success, string? ErrorMessage)> BorrarAsync(Guid id);

        Task<(bool Success, ArchivoDescarga? Archivo, string? ErrorMessage)> ExportarExcelAsync(Guid id);

        Task<(bool Success, ArchivoDescarga? Archivo, string? ErrorMessage)> ObtenerOriginalAsync(Guid id);

        /// <summary>formato: "pdf" o "xlsx" (sin distinguir mayúsculas).</summary>
        (bool Success, ArchivoDescarga? Archivo, string? ErrorMessage) ObtenerEjemplo(Procesadora procesadora, string formato);
    }
}
