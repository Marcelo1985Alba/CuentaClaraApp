using CuentaClara.Application.Clientes;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Application.Registro;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>
    /// Plan de cuentas (SPEC 09, A7): el del cliente del contexto, o el modelo con "Todos los clientes". Lo editan
    /// todos los usuarios (cada uno el de su cliente) y cada cambio se registra en el mismo SaveChanges.
    /// </summary>
    public class PlanCuentasService : IPlanCuentasService
    {
        private const int LargoCodigo = 50;
        private const int LargoNombre = 200;
        private const string NoEncontrada = "Cuenta contable no encontrada.";

        private readonly ICuentaContableRepository _cuentas;
        private readonly IContextoCliente _contexto;
        private readonly IRegistroAcciones _registro;

        public PlanCuentasService(ICuentaContableRepository cuentas, IContextoCliente contexto, IRegistroAcciones registro)
        {
            _cuentas = cuentas;
            _contexto = contexto;
            _registro = registro;
        }

        public async Task<(bool Success, List<CuentaContableDto> Cuentas, bool EsModelo, string? ErrorMessage)> ListarAsync()
        {
            if (_contexto.VerTodos)
            {
                var modelo = await _cuentas.ListarModeloAsync();
                return (true, modelo.Select(c => Mapear(c.Categoria, c.Codigo, c.Nombre)).ToList(), true, null);
            }

            if (_contexto.ClienteElegido() is not { } clienteId)
                return (true, new List<CuentaContableDto>(), false, null);

            var cuentas = await PlanDeCuentas.DelClienteAsync(_cuentas, clienteId);
            return (true, cuentas.Select(c => Mapear(c.Categoria, c.Codigo, c.Nombre)).ToList(), false, null);
        }

        public async Task<(bool Success, CuentaContableDto? Cuenta, string? ErrorMessage, bool NoEncontrado)> ActualizarAsync(
            CategoriaConcepto categoria, ActualizarCuentaContableDto dto)
        {
            if (!Enum.IsDefined(categoria) || categoria == CategoriaConcepto.SinClasificar)
                return (false, null, NoEncontrada, true);

            var codigo = dto.Codigo?.Trim() ?? "";
            var nombre = dto.Nombre?.Trim() ?? "";

            if (nombre.Length == 0)
                return (false, null, "El nombre de la cuenta es obligatorio.", false);
            if (nombre.Length > LargoNombre)
                return (false, null, $"El nombre de la cuenta admite hasta {LargoNombre} caracteres.", false);
            if (codigo.Length > LargoCodigo)
                return (false, null, $"El código de la cuenta admite hasta {LargoCodigo} caracteres.", false);

            if (_contexto.VerTodos)
            {
                var anterior = await _cuentas.ObtenerModeloAsync(categoria);
                if (anterior == null)
                    return (false, null, NoEncontrada, true);

                await _registro.AgregarAsync(TipoAccion.CuentaContableEditada, categoria.ToString(),
                    "Plan modelo. " + Cambio(categoria, anterior.Codigo, anterior.Nombre, codigo, nombre), ClienteAfectado.Ninguno);
                if (!await _cuentas.ActualizarModeloAsync(new CuentaContableModelo { Categoria = categoria, Codigo = codigo, Nombre = nombre }))
                    return (false, null, NoEncontrada, true);
                return (true, Mapear(categoria, codigo, nombre), null, false);
            }

            if (_contexto.ClienteElegido() is not { } clienteId)
                return (false, null, NoEncontrada, true);

            // Si al cliente le falta la categoría (una nueva), el valor anterior es el del modelo.
            var actual = (await _cuentas.ObtenerAsync(clienteId, categoria)) is { } propia
                ? (propia.Codigo, propia.Nombre)
                : (await _cuentas.ObtenerModeloAsync(categoria)) is { } delModelo
                    ? (delModelo.Codigo, delModelo.Nombre)
                    : ((string, string)?)null;
            if (actual is not { } previo)
                return (false, null, NoEncontrada, true);

            await _registro.AgregarAsync(TipoAccion.CuentaContableEditada, categoria.ToString(),
                Cambio(categoria, previo.Item1, previo.Item2, codigo, nombre));
            var cuenta = new CuentaContable { ClienteId = clienteId, Categoria = categoria, Codigo = codigo, Nombre = nombre };
            if (!await _cuentas.ActualizarAsync(cuenta))
                return (false, null, NoEncontrada, true);

            return (true, Mapear(categoria, codigo, nombre), null, false);
        }

        private static string Cambio(CategoriaConcepto categoria, string codigoAntes, string nombreAntes, string codigo, string nombre) =>
            $"{Categorias.Nombre(categoria)}: {Cuenta(codigoAntes, nombreAntes)} → {Cuenta(codigo, nombre)}.";

        private static string Cuenta(string codigo, string nombre) =>
            string.IsNullOrEmpty(codigo) ? nombre : $"{codigo} {nombre}";

        private static CuentaContableDto Mapear(CategoriaConcepto categoria, string codigo, string nombre) => new()
        {
            Categoria = categoria,
            Tipo = Categorias.Tipo(categoria),
            Codigo = codigo,
            Nombre = nombre
        };
    }
}
