using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>Plan de cuentas de las categorías de liquidaciones (C4). Solo Admin lo edita (lo controla el controlador).</summary>
    public class PlanCuentasService : IPlanCuentasService
    {
        private const int LargoCodigo = 50;
        private const int LargoNombre = 200;

        private readonly ICuentaContableRepository _cuentas;

        public PlanCuentasService(ICuentaContableRepository cuentas)
        {
            _cuentas = cuentas;
        }

        public async Task<(bool Success, List<CuentaContableDto> Cuentas, string? ErrorMessage)> ListarAsync()
        {
            var cuentas = await _cuentas.ListarAsync();
            return (true, cuentas.Select(MapearCuenta).ToList(), null);
        }

        public async Task<(bool Success, CuentaContableDto? Cuenta, string? ErrorMessage, bool NoEncontrado)> ActualizarAsync(
            CategoriaConcepto categoria, ActualizarCuentaContableDto dto)
        {
            if (!Enum.IsDefined(categoria) || categoria == CategoriaConcepto.SinClasificar)
                return (false, null, "Cuenta contable no encontrada.", true);

            var codigo = dto.Codigo?.Trim() ?? "";
            var nombre = dto.Nombre?.Trim() ?? "";

            if (nombre.Length == 0)
                return (false, null, "El nombre de la cuenta es obligatorio.", false);
            if (nombre.Length > LargoNombre)
                return (false, null, $"El nombre de la cuenta admite hasta {LargoNombre} caracteres.", false);
            if (codigo.Length > LargoCodigo)
                return (false, null, $"El código de la cuenta admite hasta {LargoCodigo} caracteres.", false);

            var cuenta = new CuentaContable { Categoria = categoria, Codigo = codigo, Nombre = nombre };
            if (!await _cuentas.ActualizarAsync(cuenta))
                return (false, null, "Cuenta contable no encontrada.", true);

            return (true, MapearCuenta(cuenta), null, false);
        }

        private static CuentaContableDto MapearCuenta(CuentaContable cuenta) => new()
        {
            Categoria = cuenta.Categoria,
            Tipo = Categorias.Tipo(cuenta.Categoria),
            Codigo = cuenta.Codigo,
            Nombre = cuenta.Nombre
        };
    }
}
