using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>
    /// Plan de cuentas de cada cliente y plan modelo (SPEC 09, A7). Las consultas del plan de un cliente filtran
    /// explícitamente por su ClienteId, además del filtro global.
    /// </summary>
    public class CuentaContableRepository : ICuentaContableRepository
    {
        private readonly ApplicationDbContext _context;

        public CuentaContableRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<IReadOnlyList<CuentaContable>> ListarAsync(Guid clienteId)
        {
            var cuentas = await _context.CuentasContables.AsNoTracking().Where(c => c.ClienteId == clienteId).ToListAsync();

            // La categoría se guarda como string: se ordena en memoria por el valor del enum, no alfabéticamente.
            return cuentas.OrderBy(c => (int)c.Categoria).ToList();
        }

        public async Task<IReadOnlyList<CuentaContableModelo>> ListarModeloAsync()
        {
            var cuentas = await _context.CuentasContablesModelo.AsNoTracking().ToListAsync();
            return cuentas.OrderBy(c => (int)c.Categoria).ToList();
        }

        public async Task<CuentaContable?> ObtenerAsync(Guid clienteId, CategoriaConcepto categoria)
        {
            return await _context.CuentasContables
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.ClienteId == clienteId && c.Categoria == categoria);
        }

        public async Task<CuentaContableModelo?> ObtenerModeloAsync(CategoriaConcepto categoria)
        {
            return await _context.CuentasContablesModelo.AsNoTracking().FirstOrDefaultAsync(c => c.Categoria == categoria);
        }

        public async Task<bool> ActualizarAsync(CuentaContable cuenta)
        {
            var existente = await _context.CuentasContables
                .FirstOrDefaultAsync(c => c.ClienteId == cuenta.ClienteId && c.Categoria == cuenta.Categoria);
            if (existente == null)
            {
                // Una categoría nueva que el cliente todavía no tiene: se agrega si el modelo la tiene.
                if (!await _context.CuentasContablesModelo.AnyAsync(m => m.Categoria == cuenta.Categoria))
                    return false;
                _context.CuentasContables.Add(new CuentaContable
                {
                    ClienteId = cuenta.ClienteId,
                    Categoria = cuenta.Categoria,
                    Codigo = cuenta.Codigo,
                    Nombre = cuenta.Nombre
                });
            }
            else
            {
                existente.Codigo = cuenta.Codigo;
                existente.Nombre = cuenta.Nombre;
            }

            await _context.SaveChangesAsync();
            return true;
        }

        public async Task<bool> ActualizarModeloAsync(CuentaContableModelo cuenta)
        {
            var existente = await _context.CuentasContablesModelo.FirstOrDefaultAsync(c => c.Categoria == cuenta.Categoria);
            if (existente == null)
                return false;

            existente.Codigo = cuenta.Codigo;
            existente.Nombre = cuenta.Nombre;
            await _context.SaveChangesAsync();
            return true;
        }
    }
}
