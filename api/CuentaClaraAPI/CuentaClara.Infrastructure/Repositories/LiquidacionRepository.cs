using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    public class LiquidacionRepository : ILiquidacionRepository
    {
        // Errores de SQL Server por clave duplicada en un índice único (2601) o en una restricción UNIQUE/PK (2627).
        private const int ErrorIndiceUnico = 2601;
        private const int ErrorRestriccionUnica = 2627;

        private readonly ApplicationDbContext _context;

        public LiquidacionRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<Guid?> ObtenerIdPorHashAsync(string hashSha256)
        {
            return await _context.Liquidaciones
                .AsNoTracking()
                .Where(l => l.HashSha256 == hashSha256)
                .Select(l => (Guid?)l.Id)
                .FirstOrDefaultAsync();
        }

        public async Task<Guid?> ObtenerIdPorNumeroAsync(Procesadora procesadora, string numeroLiquidacion)
        {
            return await _context.Liquidaciones
                .AsNoTracking()
                .Where(l => l.Procesadora == procesadora && l.NumeroLiquidacion == numeroLiquidacion)
                .Select(l => (Guid?)l.Id)
                .FirstOrDefaultAsync();
        }

        public async Task<bool> AgregarAsync(Liquidacion liquidacion)
        {
            _context.Liquidaciones.Add(liquidacion);
            try
            {
                await _context.SaveChangesAsync();
                return true;
            }
            catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: ErrorIndiceUnico or ErrorRestriccionUnica })
            {
                // Otra petición guardó la misma liquidación entre el control de duplicados y el guardado.
                _context.ChangeTracker.Clear();
                return false;
            }
        }

        public async Task<IReadOnlyList<LiquidacionResumen>> ListarAsync()
        {
            return await _context.Liquidaciones
                .AsNoTracking()
                .OrderByDescending(l => l.FechaCargaUtc)
                .Select(l => new LiquidacionResumen
                {
                    Id = l.Id,
                    Procesadora = l.Procesadora,
                    Formato = l.Formato,
                    NumeroLiquidacion = l.NumeroLiquidacion,
                    FechaLiquidacion = l.FechaLiquidacion,
                    NumeroComercio = l.NumeroComercio,
                    ImporteBruto = l.ImporteBruto,
                    ImporteNeto = l.ImporteNeto,
                    TotalDeducciones = l.Conceptos
                        .Where(c => c.Categoria != CategoriaConcepto.VentasBrutas)
                        .Sum(c => c.Importe),
                    SinClasificar = l.Conceptos.Count(c => c.Categoria == CategoriaConcepto.SinClasificar),
                    SubidoPorNombre = l.SubidoPorNombre,
                    FechaCargaUtc = l.FechaCargaUtc
                })
                .ToListAsync();
        }

        public async Task<Liquidacion?> ObtenerConConceptosAsync(Guid id)
        {
            return await _context.Liquidaciones
                .AsNoTracking()
                .Include(l => l.Conceptos.OrderBy(c => c.Orden))
                .FirstOrDefaultAsync(l => l.Id == id);
        }

        public async Task<Liquidacion?> ObtenerConArchivoAsync(Guid id)
        {
            return await _context.Liquidaciones
                .AsNoTracking()
                .Include(l => l.Archivo)
                .FirstOrDefaultAsync(l => l.Id == id);
        }

        public async Task<ConceptoLiquidacion?> ActualizarCategoriaConceptoAsync(Guid liquidacionId, Guid conceptoId, CategoriaConcepto categoria)
        {
            var concepto = await _context.LiquidacionConceptos
                .FirstOrDefaultAsync(c => c.Id == conceptoId && c.LiquidacionId == liquidacionId);
            if (concepto == null)
                return null;

            concepto.Categoria = categoria;
            concepto.ClasificadoManual = true;
            await _context.SaveChangesAsync();
            return concepto;
        }

        public async Task<bool> BorrarAsync(Guid id)
        {
            // Se cargan los dependientes para que el borrado en cascada funcione también sin BD relacional (tests InMemory).
            var liquidacion = await _context.Liquidaciones
                .Include(l => l.Conceptos)
                .Include(l => l.Archivo)
                .FirstOrDefaultAsync(l => l.Id == id);
            if (liquidacion == null)
                return false;

            _context.Liquidaciones.Remove(liquidacion);
            await _context.SaveChangesAsync();
            return true;
        }
    }
}
