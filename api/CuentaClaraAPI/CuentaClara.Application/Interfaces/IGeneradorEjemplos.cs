using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Interfaces
{
    /// <summary>Genera las liquidaciones de ejemplo sintéticas de docs/liquidaciones/formatos.md.</summary>
    public interface IGeneradorEjemplos
    {
        /// <summary>El PDF, el .xlsx y el .csv de una misma procesadora son la misma liquidación.</summary>
        ArchivoDescarga Generar(Procesadora procesadora, FormatoArchivo formato);
    }
}
