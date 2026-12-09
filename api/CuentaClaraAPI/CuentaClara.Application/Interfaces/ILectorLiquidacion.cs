using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Interfaces
{
    /// <summary>Lee la liquidación de una procesadora en uno o más formatos (implementaciones en Infrastructure).</summary>
    public interface ILectorLiquidacion
    {
        Procesadora Procesadora { get; }

        /// <summary>Formatos que lee este lector.</summary>
        IReadOnlyCollection<FormatoArchivo> Formatos { get; }

        /// <summary>
        /// Lee el archivo. Si no es una liquidación de la procesadora (o no se puede leer), lanza
        /// <see cref="LecturaLiquidacionException"/> con el mensaje de formatos.md 1.11.
        /// </summary>
        LiquidacionLeida Leer(byte[] contenido, FormatoArchivo formato);
    }
}
