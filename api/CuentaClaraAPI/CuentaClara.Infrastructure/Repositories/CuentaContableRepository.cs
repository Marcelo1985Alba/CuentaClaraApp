using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    public class CuentaContableRepository : ICuentaContableRepository
    {
        private readonly ApplicationDbContext _context;

        public CuentaContableRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<IReadOnlyList<CuentaContable>> ListarAsync()
        {
            var cuentas = await _context.CuentasContables.AsNoTracking().ToListAsync();

            // La categoría se guarda como string: se ordena en memoria por el valor del enum, no alfabéticamente.
            return cuentas.OrderBy(c => (int)c.Categoria).ToList();
        }

        public async Task<CuentaContable?> ObtenerAsync(CategoriaConcepto categoria)
        {
            return await _context.CuentasContables
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.Categoria == categoria);
        }

        public async Task<bool> ActualizarAsync(CuentaContable cuenta)
        {
            var existente = await _context.CuentasContables.FirstOrDefaultAsync(c => c.Categoria == cuenta.Categoria);
            if (existente == null)
                return false;

            existente.Codigo = cuenta.Codigo;
            existente.Nombre = cuenta.Nombre;
            await _context.SaveChangesAsync();
            return true;
        }
    }
}
