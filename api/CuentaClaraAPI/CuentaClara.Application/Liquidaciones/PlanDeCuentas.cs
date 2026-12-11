using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Plan de cuentas efectivo de un cliente (SPEC 09, A7).</summary>
    public static class PlanDeCuentas
    {
        /// <summary>
        /// Las cuentas del cliente y, para las categorías que le falten, las del modelo (con su ClienteId). Filtra
        /// explícitamente por clienteId: con "Todos los clientes" el filtro global devolvería los planes de todos.
        /// </summary>
        public static async Task<IReadOnlyList<CuentaContable>> DelClienteAsync(ICuentaContableRepository cuentas, Guid clienteId)
        {
            var propias = await cuentas.ListarAsync(clienteId);
            var modelo = await cuentas.ListarModeloAsync();
            var faltantes = modelo
                .Where(m => propias.All(p => p.Categoria != m.Categoria))
                .Select(m => new CuentaContable { ClienteId = clienteId, Categoria = m.Categoria, Codigo = m.Codigo, Nombre = m.Nombre });

            return propias.Concat(faltantes).OrderBy(c => (int)c.Categoria).ToList();
        }
    }
}
