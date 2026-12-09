using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Domain.Interfaces
{
    public interface ICuentaContableRepository
    {
        /// <summary>Plan de cuentas completo, en el orden del enum CategoriaConcepto.</summary>
        Task<IReadOnlyList<CuentaContable>> ListarAsync();

        /// <summary>Cuenta de esa categoría, o null si no existe (SinClasificar no tiene cuenta).</summary>
        Task<CuentaContable?> ObtenerAsync(CategoriaConcepto categoria);

        /// <summary>Actualiza el código y el nombre de la cuenta de cuenta.Categoria. False si no existe.</summary>
        Task<bool> ActualizarAsync(CuentaContable cuenta);
    }
}
