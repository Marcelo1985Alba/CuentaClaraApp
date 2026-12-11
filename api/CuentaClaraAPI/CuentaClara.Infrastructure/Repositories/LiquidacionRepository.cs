using System.Linq.Expressions;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>
    /// Liquidaciones. El filtro global de ApplicationDbContext (SPEC 09, A3) deja ver solo las del cliente del
    /// contexto; los conceptos y los archivos se cargan siempre a través de Liquidaciones.
    /// </summary>
    public class LiquidacionRepository : ILiquidacionRepository
    {
        private readonly ApplicationDbContext _context;

        public LiquidacionRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<Guid?> ObtenerIdPorHashAsync(Guid clienteId, string hashSha256)
        {
            return await _context.Liquidaciones
                .AsNoTracking()
                .Where(l => l.ClienteId == clienteId && l.HashSha256 == hashSha256)
                .Select(l => (Guid?)l.Id)
                .FirstOrDefaultAsync();
        }

        public async Task<Guid?> ObtenerIdPorNumeroAsync(Guid clienteId, Procesadora procesadora, string numeroLiquidacion)
        {
            return await _context.Liquidaciones
                .AsNoTracking()
                .Where(l => l.ClienteId == clienteId && l.Procesadora == procesadora && l.NumeroLiquidacion == numeroLiquidacion)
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
            catch (DbUpdateException ex) when (ErroresSql.EsClaveDuplicada(ex))
            {
                // Otra petición guardó la misma liquidación entre el control de duplicados y el guardado.
                _context.ChangeTracker.Clear();
                return false;
            }
        }

        public async Task<(IReadOnlyList<LiquidacionResumen> Items, int Total)> ListarAsync(
            FiltroLiquidaciones filtro, CriterioPagina<CampoOrdenLiquidaciones> pagina)
        {
            var consulta = Filtrar(_context.Liquidaciones.AsNoTracking(), filtro);

            var total = await consulta.CountAsync();
            if (total == 0 || pagina.Skip >= total)
                return ([], total);

            // Lee las columnas guardadas (SPEC 07, B4): sin subconsultas sobre los conceptos.
            var items = await Ordenar(consulta, pagina)
                .Skip(pagina.Skip)
                .Take(pagina.Take)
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
                    TotalDeducciones = l.TotalDeducciones,
                    SinClasificar = l.ConceptosSinClasificar,
                    SubidoPorNombre = l.SubidoPorNombre,
                    ClienteNombre = _context.Clientes.Where(c => c.Id == l.ClienteId).Select(c => c.Nombre).FirstOrDefault(),
                    FechaCargaUtc = l.FechaCargaUtc
                })
                .ToListAsync();

            return (items, total);
        }

        public async Task<IReadOnlyList<TotalesProcesadora>> TotalesPorProcesadoraAsync(FiltroLiquidaciones filtro)
        {
            return await Filtrar(_context.Liquidaciones.AsNoTracking(), filtro)
                .GroupBy(l => l.Procesadora)
                .Select(g => new TotalesProcesadora(
                    g.Key,
                    g.Count(),
                    g.Sum(l => l.ImporteNeto),
                    g.Count(l => l.ConceptosSinClasificar > 0)))
                .ToListAsync();
        }

        public async Task<DateOnly?> UltimaFechaLiquidacionAsync(FiltroLiquidaciones filtro)
        {
            return await Filtrar(_context.Liquidaciones.AsNoTracking(), filtro)
                .MaxAsync(l => (DateOnly?)l.FechaLiquidacion);
        }

        public async Task<IReadOnlyList<NetoMensual>> NetoPorMesAsync(FiltroLiquidaciones filtro)
        {
            return await Filtrar(_context.Liquidaciones.AsNoTracking(), filtro)
                .GroupBy(l => new { l.FechaLiquidacion.Year, l.FechaLiquidacion.Month })
                .Select(g => new NetoMensual(g.Key.Year, g.Key.Month, g.Sum(l => l.ImporteNeto)))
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

        public async Task<Liquidacion?> ObtenerParaEditarAsync(Guid id)
        {
            return await _context.Liquidaciones
                .Include(l => l.Conceptos)
                .FirstOrDefaultAsync(l => l.Id == id);
        }

        public async Task GuardarCambiosAsync()
        {
            // Un solo SaveChanges: EF lo envuelve en una transacción (concepto y columnas guardadas juntos).
            await _context.SaveChangesAsync();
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

        // ---------- Consultas del historial (SPEC 07) ----------

        /// <summary>
        /// Filtros de B2: período inclusivo, procesadora, pendientes y búsqueda con LIKE (con "Todos los clientes",
        /// también en el nombre del cliente).
        /// </summary>
        private IQueryable<Liquidacion> Filtrar(IQueryable<Liquidacion> consulta, FiltroLiquidaciones filtro)
        {
            if (filtro.Desde is { } desde)
                consulta = consulta.Where(l => l.FechaLiquidacion >= desde);
            if (filtro.Hasta is { } hasta)
                consulta = consulta.Where(l => l.FechaLiquidacion <= hasta);
            if (filtro.Procesadora is { } procesadora)
                consulta = consulta.Where(l => l.Procesadora == procesadora);
            if (filtro.ConPendientes)
                consulta = consulta.Where(l => l.ConceptosSinClasificar > 0);
            if (!string.IsNullOrEmpty(filtro.Busqueda))
            {
                var patron = PatronLike.Contiene(filtro.Busqueda);
                consulta = filtro.BusquedaIncluyeCliente
                    ? consulta.Where(l =>
                        EF.Functions.Like(l.NumeroLiquidacion, patron, PatronLike.Escape)
                        || EF.Functions.Like(l.NumeroComercio!, patron, PatronLike.Escape)
                        || EF.Functions.Like(l.SubidoPorNombre, patron, PatronLike.Escape)
                        || _context.Clientes.Any(c => c.Id == l.ClienteId && EF.Functions.Like(c.Nombre, patron, PatronLike.Escape)))
                    : consulta.Where(l =>
                        EF.Functions.Like(l.NumeroLiquidacion, patron, PatronLike.Escape)
                        || EF.Functions.Like(l.NumeroComercio!, patron, PatronLike.Escape)
                        || EF.Functions.Like(l.SubidoPorNombre, patron, PatronLike.Escape));
            }
            return consulta;
        }

        /// <summary>Orden de la lista blanca, con Id como desempate en la misma dirección (orden estable para Skip).</summary>
        private IQueryable<Liquidacion> Ordenar(IQueryable<Liquidacion> consulta, CriterioPagina<CampoOrdenLiquidaciones> pagina)
        {
            return pagina.Campo switch
            {
                CampoOrdenLiquidaciones.FechaLiquidacion => OrdenarPor(consulta, l => l.FechaLiquidacion, pagina.Descendente),
                CampoOrdenLiquidaciones.FechaCarga => OrdenarPor(consulta, l => l.FechaCargaUtc, pagina.Descendente),
                CampoOrdenLiquidaciones.Procesadora => OrdenarPor(consulta, l => l.Procesadora, pagina.Descendente),
                CampoOrdenLiquidaciones.NumeroLiquidacion => OrdenarPor(consulta, l => l.NumeroLiquidacion, pagina.Descendente),
                CampoOrdenLiquidaciones.ImporteBruto => OrdenarPor(consulta, l => l.ImporteBruto, pagina.Descendente),
                CampoOrdenLiquidaciones.TotalDeducciones => OrdenarPor(consulta, l => l.TotalDeducciones, pagina.Descendente),
                CampoOrdenLiquidaciones.ImporteNeto => OrdenarPor(consulta, l => l.ImporteNeto, pagina.Descendente),
                CampoOrdenLiquidaciones.SinClasificar => OrdenarPor(consulta, l => l.ConceptosSinClasificar, pagina.Descendente),
                CampoOrdenLiquidaciones.Cliente => OrdenarPor(consulta,
                    l => _context.Clientes.Where(c => c.Id == l.ClienteId).Select(c => c.Nombre).FirstOrDefault(), pagina.Descendente),
                _ => throw new ArgumentOutOfRangeException(nameof(pagina), pagina.Campo, "Campo de orden no previsto.")
            };
        }

        private static IQueryable<Liquidacion> OrdenarPor<TClave>(
            IQueryable<Liquidacion> consulta, Expression<Func<Liquidacion, TClave>> clave, bool descendente)
        {
            return descendente
                ? consulta.OrderByDescending(clave).ThenByDescending(l => l.Id)
                : consulta.OrderBy(clave).ThenBy(l => l.Id);
        }
    }
}
