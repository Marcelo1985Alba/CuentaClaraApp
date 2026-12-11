using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Domain.Interfaces
{
    /// <summary>Plan de cuentas de cada cliente y plan modelo (SPEC 09, A7).</summary>
    public interface ICuentaContableRepository
    {
        /// <summary>El plan del cliente, en el orden de las categorías. Filtra explícitamente por clienteId.</summary>
        Task<IReadOnlyList<CuentaContable>> ListarAsync(Guid clienteId);

        /// <summary>El plan modelo, en el orden de las categorías.</summary>
        Task<IReadOnlyList<CuentaContableModelo>> ListarModeloAsync();

        Task<CuentaContable?> ObtenerAsync(Guid clienteId, CategoriaConcepto categoria);

        Task<CuentaContableModelo?> ObtenerModeloAsync(CategoriaConcepto categoria);

        /// <summary>
        /// Guarda código y nombre de la cuenta del cliente (y lo pendiente, como el registro). Si al cliente le falta
        /// la categoría pero el modelo la tiene, la agrega. False si la categoría no tiene cuenta.
        /// </summary>
        Task<bool> ActualizarAsync(CuentaContable cuenta);

        /// <summary>Guarda código y nombre de la cuenta del modelo (y lo pendiente). False si no existe.</summary>
        Task<bool> ActualizarModeloAsync(CuentaContableModelo cuenta);
    }
}
