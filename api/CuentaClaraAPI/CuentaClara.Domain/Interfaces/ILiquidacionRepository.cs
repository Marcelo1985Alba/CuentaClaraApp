using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Domain.Interfaces
{
    public interface ILiquidacionRepository
    {
        /// <summary>Id de la liquidación con ese SHA-256 (hex en minúsculas), o null si no existe.</summary>
        Task<Guid?> ObtenerIdPorHashAsync(string hashSha256);

        /// <summary>Id de la liquidación con esa procesadora y número, o null si no existe.</summary>
        Task<Guid?> ObtenerIdPorNumeroAsync(Procesadora procesadora, string numeroLiquidacion);

        /// <summary>
        /// Guarda la liquidación con sus conceptos y su archivo original.
        /// Devuelve false si la BD la rechaza por duplicada (índice único de hash o de procesadora + número),
        /// por ejemplo si otra petición la guardó entre el control de duplicados y el guardado.
        /// </summary>
        Task<bool> AgregarAsync(Liquidacion liquidacion);

        /// <summary>Historial completo, de la carga más reciente a la más vieja, sin conceptos ni archivo.</summary>
        Task<IReadOnlyList<LiquidacionResumen>> ListarAsync();

        /// <summary>Cabecera y conceptos (ordenados por Orden), sin el archivo original. Null si no existe.</summary>
        Task<Liquidacion?> ObtenerConConceptosAsync(Guid id);

        /// <summary>Cabecera y archivo original, sin los conceptos. Null si no existe.</summary>
        Task<Liquidacion?> ObtenerConArchivoAsync(Guid id);

        /// <summary>
        /// Cambia la categoría de un concepto de esa liquidación y lo marca como ClasificadoManual.
        /// Devuelve el concepto actualizado, o null si el concepto no existe o es de otra liquidación.
        /// </summary>
        Task<ConceptoLiquidacion?> ActualizarCategoriaConceptoAsync(Guid liquidacionId, Guid conceptoId, CategoriaConcepto categoria);

        /// <summary>Borra la liquidación con sus conceptos y su archivo. False si no existe.</summary>
        Task<bool> BorrarAsync(Guid id);
    }
}
