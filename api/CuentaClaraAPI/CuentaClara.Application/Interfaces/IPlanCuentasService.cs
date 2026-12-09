using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Interfaces
{
    public interface IPlanCuentasService
    {
        Task<(bool Success, List<CuentaContableDto> Cuentas, string? ErrorMessage)> ListarAsync();

        /// <summary>NoEncontrado true: la categoría no tiene cuenta (404); si no, error de validación (400).</summary>
        Task<(bool Success, CuentaContableDto? Cuenta, string? ErrorMessage, bool NoEncontrado)> ActualizarAsync(
            CategoriaConcepto categoria, ActualizarCuentaContableDto dto);
    }
}
