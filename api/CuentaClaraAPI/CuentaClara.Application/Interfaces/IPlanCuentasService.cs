using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Interfaces
{
    public interface IPlanCuentasService
    {
        /// <summary>El plan del cliente del contexto, o el modelo con "Todos los clientes" (EsModelo, SPEC 09, A7).</summary>
        Task<(bool Success, List<CuentaContableDto> Cuentas, bool EsModelo, string? ErrorMessage)> ListarAsync();

        /// <summary>NoEncontrado true: la categoría no tiene cuenta (404); si no, error de validación (400).</summary>
        Task<(bool Success, CuentaContableDto? Cuenta, string? ErrorMessage, bool NoEncontrado)> ActualizarAsync(
            CategoriaConcepto categoria, ActualizarCuentaContableDto dto);
    }
}
