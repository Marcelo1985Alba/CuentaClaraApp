using System.Linq.Expressions;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>
    /// Clientes (SPEC 09, A5) y pertenencia de los usuarios (A2). Los conteos de liquidaciones usan
    /// IgnoreQueryFilters: son de endpoints solo para Admin, y con un cliente elegido en el selector el filtro global
    /// contaría solo las de ese cliente. Siempre filtran explícitamente por ClienteId.
    /// </summary>
    public class ClienteRepository : IClienteRepository
    {
        private readonly ApplicationDbContext _context;

        public ClienteRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<(IReadOnlyList<ClienteResumen> Items, int Total)> ListarAsync(
            FiltroClientes filtro, CriterioPagina<CampoOrdenClientes> pagina)
        {
            var consulta = Filtrar(_context.Clientes.AsNoTracking(), filtro);

            var total = await consulta.CountAsync();
            if (total == 0 || pagina.Skip >= total)
                return ([], total);

            // Una sola consulta para la página y sus conteos (sin N+1).
            var items = await Resumir(Ordenar(consulta, pagina).Skip(pagina.Skip).Take(pagina.Take)).ToListAsync();
            return (items, total);
        }

        public async Task<ClienteResumen?> ObtenerResumenAsync(Guid id)
        {
            return await Resumir(_context.Clientes.AsNoTracking().Where(c => c.Id == id)).FirstOrDefaultAsync();
        }

        public async Task<Cliente?> ObtenerAsync(Guid id)
        {
            return await _context.Clientes.FirstOrDefaultAsync(c => c.Id == id);
        }

        public async Task<string?> ObtenerNombreAsync(Guid id)
        {
            return await _context.Clientes.AsNoTracking().Where(c => c.Id == id).Select(c => c.Nombre).FirstOrDefaultAsync();
        }

        public async Task<bool> ExisteNombreAsync(string nombre, Guid? excepto)
        {
            return await _context.Clientes.AsNoTracking().AnyAsync(c => c.Nombre == nombre && (excepto == null || c.Id != excepto));
        }

        public async Task<bool> ExisteCuitAsync(string cuit, Guid? excepto)
        {
            return await _context.Clientes.AsNoTracking().AnyAsync(c => c.Cuit == cuit && (excepto == null || c.Id != excepto));
        }

        public async Task<bool> AgregarConPlanAsync(Cliente cliente)
        {
            var modelo = await _context.CuentasContablesModelo.AsNoTracking().ToListAsync();
            _context.Clientes.Add(cliente);
            _context.CuentasContables.AddRange(modelo.Select(m => new CuentaContable
            {
                ClienteId = cliente.Id,
                Categoria = m.Categoria,
                Codigo = m.Codigo,
                Nombre = m.Nombre
            }));
            return await GuardarCambiosAsync();
        }

        public async Task<bool> GuardarCambiosAsync()
        {
            try
            {
                await _context.SaveChangesAsync();
                return true;
            }
            catch (DbUpdateException ex) when (ErroresSql.EsClaveDuplicada(ex))
            {
                // Otro pedido guardó el mismo nombre o CUIT entre el control y el guardado.
                _context.ChangeTracker.Clear();
                return false;
            }
        }

        public async Task<(int Usuarios, int Liquidaciones)> ContarDatosAsync(Guid id)
        {
            var usuarios = await _context.Users.CountAsync(u => u.ClienteId == id);
            var liquidaciones = await _context.Liquidaciones.IgnoreQueryFilters().CountAsync(l => l.ClienteId == id);
            return (usuarios, liquidaciones);
        }

        public async Task BorrarAsync(Cliente cliente)
        {
            // En SQL Server el plan cae en cascada; se borra también acá para que funcione sin BD relacional (tests InMemory).
            var plan = await _context.CuentasContables.IgnoreQueryFilters().Where(c => c.ClienteId == cliente.Id).ToListAsync();
            _context.CuentasContables.RemoveRange(plan);
            _context.Clientes.Remove(cliente);
            await _context.SaveChangesAsync();
        }

        public async Task<PertenenciaUsuario> ObtenerPertenenciaAsync(string userId)
        {
            var fila = await _context.Users.AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => new
                {
                    u.ClienteId,
                    Cliente = _context.Clientes.Where(c => c.Id == u.ClienteId).Select(c => new { c.Nombre, c.Activo }).FirstOrDefault()
                })
                .FirstOrDefaultAsync();

            if (fila == null)
                return PertenenciaUsuario.Inexistente;
            return new PertenenciaUsuario(true, fila.Cliente == null ? null : fila.ClienteId, fila.Cliente?.Nombre, fila.Cliente?.Activo ?? false);
        }

        // ---------- Consultas de la lista ----------

        private IQueryable<ClienteResumen> Resumir(IQueryable<Cliente> clientes) =>
            clientes.Select(c => new ClienteResumen
            {
                Cliente = c,
                CantidadUsuarios = _context.Users.Count(u => u.ClienteId == c.Id),
                CantidadLiquidaciones = _context.Liquidaciones.IgnoreQueryFilters().Count(l => l.ClienteId == c.Id),
                UltimaCargaUtc = _context.Liquidaciones.IgnoreQueryFilters()
                    .Where(l => l.ClienteId == c.Id)
                    .Max(l => (DateTime?)l.FechaCargaUtc)
            });

        /// <summary>Búsqueda con LIKE en nombre, CUIT (sin guiones) y email, y filtro por estado.</summary>
        private static IQueryable<Cliente> Filtrar(IQueryable<Cliente> consulta, FiltroClientes filtro)
        {
            if (filtro.Activo is { } activo)
                consulta = consulta.Where(c => c.Activo == activo);

            if (!string.IsNullOrEmpty(filtro.Busqueda))
            {
                var patron = PatronLike.Contiene(filtro.Busqueda);
                var digitos = new string(filtro.Busqueda.Where(char.IsAsciiDigit).ToArray());
                var patronCuit = digitos.Length > 0 ? PatronLike.Contiene(digitos) : patron;
                consulta = consulta.Where(c =>
                    EF.Functions.Like(c.Nombre, patron, PatronLike.Escape)
                    || EF.Functions.Like(c.Cuit!, patronCuit, PatronLike.Escape)
                    || EF.Functions.Like(c.EmailContacto!, patron, PatronLike.Escape));
            }
            return consulta;
        }

        private static IQueryable<Cliente> Ordenar(IQueryable<Cliente> consulta, CriterioPagina<CampoOrdenClientes> pagina)
        {
            return pagina.Campo switch
            {
                CampoOrdenClientes.Nombre => OrdenarPor(consulta, c => c.Nombre, pagina.Descendente),
                CampoOrdenClientes.Alta => OrdenarPor(consulta, c => c.FechaAltaUtc, pagina.Descendente),
                _ => throw new ArgumentOutOfRangeException(nameof(pagina), pagina.Campo, "Campo de orden no previsto.")
            };
        }

        private static IQueryable<Cliente> OrdenarPor<TClave>(
            IQueryable<Cliente> consulta, Expression<Func<Cliente, TClave>> clave, bool descendente)
        {
            return descendente
                ? consulta.OrderByDescending(clave).ThenByDescending(c => c.Id)
                : consulta.OrderBy(clave).ThenBy(c => c.Id);
        }
    }
}
