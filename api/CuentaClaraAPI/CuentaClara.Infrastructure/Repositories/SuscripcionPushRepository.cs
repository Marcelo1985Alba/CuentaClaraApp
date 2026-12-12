using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>
    /// Suscripciones Web Push (SPEC 11, E2 y E4). Borrar las vencidas usa ExecuteDelete en SQL Server; EF InMemory
    /// (tests) no lo soporta y ahí se cargan las filas.
    /// </summary>
    public class SuscripcionPushRepository : ISuscripcionPushRepository
    {
        private readonly ApplicationDbContext _context;

        public SuscripcionPushRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<SuscripcionPush?> ObtenerPorHashAsync(string endpointHash)
        {
            return await _context.SuscripcionesPush.FirstOrDefaultAsync(s => s.EndpointHash == endpointHash);
        }

        public void Agregar(SuscripcionPush suscripcion) => _context.SuscripcionesPush.Add(suscripcion);

        public async Task<bool> GuardarAsync()
        {
            try
            {
                await _context.SaveChangesAsync();
                return true;
            }
            catch (DbUpdateException ex) when (ErroresSql.EsClaveDuplicada(ex))
            {
                // Otro pedido registró el mismo endpoint entre la búsqueda y el guardado.
                _context.ChangeTracker.Clear();
                return false;
            }
        }

        public async Task<bool> BorrarDelUsuarioAsync(string usuarioId, string endpointHash)
        {
            var suscripcion = await _context.SuscripcionesPush
                .FirstOrDefaultAsync(s => s.EndpointHash == endpointHash && s.UsuarioId == usuarioId);
            if (suscripcion == null)
                return false;

            _context.SuscripcionesPush.Remove(suscripcion);
            await _context.SaveChangesAsync();
            return true;
        }

        public async Task<IReadOnlyList<SuscripcionPush>> DeUsuariosAsync(IReadOnlyCollection<string> usuarioIds, DateTime usadasDesdeUtc)
        {
            if (usuarioIds.Count == 0)
                return [];
            return await _context.SuscripcionesPush.AsNoTracking()
                .Where(s => usuarioIds.Contains(s.UsuarioId) && s.UltimoUsoUtc >= usadasDesdeUtc)
                .ToListAsync();
        }

        public async Task BorrarAsync(IReadOnlyCollection<long> ids)
        {
            if (ids.Count == 0)
                return;

            var consulta = _context.SuscripcionesPush.Where(s => ids.Contains(s.Id));
            if (_context.Database.IsRelational())
            {
                await consulta.ExecuteDeleteAsync();
                return;
            }

            _context.SuscripcionesPush.RemoveRange(await consulta.ToListAsync());
            await _context.SaveChangesAsync();
        }
    }
}
