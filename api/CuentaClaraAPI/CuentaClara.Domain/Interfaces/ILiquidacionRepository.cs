using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Domain.Interfaces
{
    public interface ILiquidacionRepository
    {
        /// <summary>
        /// Id de la liquidación del cliente con ese SHA-256 (hex en minúsculas), o null si no existe. Los duplicados
        /// son por cliente (SPEC 09, A3).
        /// </summary>
        Task<Guid?> ObtenerIdPorHashAsync(Guid clienteId, string hashSha256);

        /// <summary>Id de la liquidación del cliente con esa procesadora y número, o null si no existe.</summary>
        Task<Guid?> ObtenerIdPorNumeroAsync(Guid clienteId, Procesadora procesadora, string numeroLiquidacion);

        /// <summary>
        /// Guarda la liquidación con sus conceptos y su archivo original.
        /// Devuelve false si la BD la rechaza por duplicada (índice único de hash o de procesadora + número),
        /// por ejemplo si otra petición la guardó entre el control de duplicados y el guardado.
        /// </summary>
        Task<bool> AgregarAsync(Liquidacion liquidacion);

        /// <summary>
        /// Una página del historial filtrado (SPEC 07, B2), sin conceptos ni archivo, y el total de filas que cumplen
        /// el filtro. Lee las columnas guardadas TotalDeducciones y ConceptosSinClasificar.
        /// </summary>
        Task<(IReadOnlyList<LiquidacionResumen> Items, int Total)> ListarAsync(
            FiltroLiquidaciones filtro, CriterioPagina<CampoOrdenLiquidaciones> pagina);

        /// <summary>Cantidad, neto y pendientes por procesadora de las liquidaciones filtradas (SPEC 07, B3). Solo las procesadoras con filas.</summary>
        Task<IReadOnlyList<TotalesProcesadora>> TotalesPorProcesadoraAsync(FiltroLiquidaciones filtro);

        /// <summary>FechaLiquidacion más reciente de las liquidaciones filtradas, o null si no hay ninguna.</summary>
        Task<DateOnly?> UltimaFechaLiquidacionAsync(FiltroLiquidaciones filtro);

        /// <summary>Neto por mes de FechaLiquidacion de las liquidaciones filtradas (SPEC 07, B3). Solo los meses con filas.</summary>
        Task<IReadOnlyList<NetoMensual>> NetoPorMesAsync(FiltroLiquidaciones filtro);

        /// <summary>Cabecera y conceptos (ordenados por Orden), sin el archivo original. Null si no existe.</summary>
        Task<Liquidacion?> ObtenerConConceptosAsync(Guid id);

        /// <summary>Cabecera y archivo original, sin los conceptos. Null si no existe.</summary>
        Task<Liquidacion?> ObtenerConArchivoAsync(Guid id);

        /// <summary>
        /// Cabecera y conceptos con seguimiento de cambios, para editarlos y guardarlos con GuardarCambiosAsync
        /// (por ejemplo, recategorizar un concepto y recalcular las columnas guardadas). Null si no existe.
        /// </summary>
        Task<Liquidacion?> ObtenerParaEditarAsync(Guid id);

        /// <summary>Guarda en una sola transacción los cambios de lo obtenido con ObtenerParaEditarAsync.</summary>
        Task GuardarCambiosAsync();

        /// <summary>Borra la liquidación con sus conceptos y su archivo. False si no existe.</summary>
        Task<bool> BorrarAsync(Guid id);
    }
}
