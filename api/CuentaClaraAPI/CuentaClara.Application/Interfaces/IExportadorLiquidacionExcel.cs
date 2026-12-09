using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Interfaces
{
    /// <summary>Genera el Excel de una liquidación guardada (hojas Movimientos y Resumen, siempre en español).</summary>
    public interface IExportadorLiquidacionExcel
    {
        /// <summary>La liquidación tiene que traer sus conceptos; las cuentas son el plan de cuentas actual.</summary>
        ArchivoDescarga Exportar(Liquidacion liquidacion, IReadOnlyList<CuentaContable> cuentas);
    }
}
