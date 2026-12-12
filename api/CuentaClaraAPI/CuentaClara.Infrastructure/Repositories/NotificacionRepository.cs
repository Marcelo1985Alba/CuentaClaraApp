using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>
    /// Notificaciones, destinatarios y tipos silenciados (SPEC 11). Las notificaciones no tienen filtro global de
    /// cliente: cada lectura filtra por el usuario. Marcar todas usa ExecuteUpdate en SQL Server; EF InMemory (tests)
    /// no lo soporta y ahí se cargan las filas.
    /// </summary>
    public class NotificacionRepository : INotificacionRepository
    {
        /// <summary>Nombre normalizado de Admin (Identity normaliza en mayúsculas invariantes).</summary>
        private static readonly string AdminNormalizado = NombresRoles.Admin.ToUpperInvariant();

        private readonly ApplicationDbContext _context;

        public NotificacionRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        // ---------- Destinatarios ----------

        public async Task<IReadOnlyList<string>> UsuariosDelClienteAsync(Guid clienteId, string? excepto)
        {
            return await _context.Users.AsNoTracking()
                .Where(u => u.ClienteId == clienteId && (excepto == null || u.Id != excepto))
                .Select(u => u.Id)
                .ToListAsync();
        }

        public async Task<IReadOnlyList<string>> AdministradoresAsync(string? excepto)
        {
            return await _context.UserRoles.AsNoTracking()
                .Where(ur => _context.Roles.Any(r => r.Id == ur.RoleId && r.NormalizedName == AdminNormalizado)
                    && (excepto == null || ur.UserId != excepto))
                .Select(ur => ur.UserId)
                .Distinct()
                .ToListAsync();
        }

        public async Task<IReadOnlyList<string>> UsuariosDeClientesActivosAsync()
        {
            return await _context.Users.AsNoTracking()
                .Where(u => u.ClienteId != null && _context.Clientes.Any(c => c.Id == u.ClienteId && c.Activo))
                .Select(u => u.Id)
                .ToListAsync();
        }

        // ---------- Alta ----------

        public void Agregar(IEnumerable<Notificacion> notificaciones) => _context.Notificaciones.AddRange(notificaciones);

        public async Task GuardarAsync() => await _context.SaveChangesAsync();

        public void Descartar(IEnumerable<Notificacion> notificaciones)
        {
            foreach (var notificacion in notificaciones)
                _context.Entry(notificacion).State = EntityState.Detached;
        }

        // ---------- Lectura ----------

        public async Task<(IReadOnlyList<Notificacion> Items, int Total)> ListarAsync(string usuarioId, int skip, int take)
        {
            var consulta = _context.Notificaciones.AsNoTracking().Where(n => n.UsuarioId == usuarioId);

            var total = await consulta.CountAsync();
            if (total == 0 || skip >= total)
                return ([], total);

            // Índice IX_Notificaciones_UsuarioId_FechaUtc_Id; Id desempata (orden estable para Skip).
            var items = await consulta
                .OrderByDescending(n => n.FechaUtc)
                .ThenByDescending(n => n.Id)
                .Skip(skip)
                .Take(take)
                .ToListAsync();
            return (items, total);
        }

        public async Task<int> ContarNoLeidasAsync(string usuarioId)
        {
            // Índice filtrado IX_Notificaciones_UsuarioId_NoLeidas (WHERE LeidaUtc IS NULL).
            return await _context.Notificaciones.CountAsync(n => n.UsuarioId == usuarioId && n.LeidaUtc == null);
        }

        public async Task<bool> MarcarLeidaAsync(string usuarioId, long id, DateTime leidaUtc)
        {
            // Un solo pedido: si ya estaba leída, conserva la fecha (COALESCE). 1 fila = existe y es del usuario.
            if (_context.Database.IsRelational())
                return await _context.Notificaciones
                    .Where(n => n.Id == id && n.UsuarioId == usuarioId)
                    .ExecuteUpdateAsync(s => s.SetProperty(n => n.LeidaUtc, n => n.LeidaUtc ?? leidaUtc)) > 0;

            var notificacion = await _context.Notificaciones.FirstOrDefaultAsync(n => n.Id == id && n.UsuarioId == usuarioId);
            if (notificacion == null)
                return false;

            if (notificacion.LeidaUtc == null)
            {
                notificacion.LeidaUtc = leidaUtc;
                await _context.SaveChangesAsync();
            }
            return true;
        }

        public async Task<int> MarcarTodasLeidasAsync(string usuarioId, DateTime leidaUtc)
        {
            var noLeidas = _context.Notificaciones.Where(n => n.UsuarioId == usuarioId && n.LeidaUtc == null);
            if (_context.Database.IsRelational())
                return await noLeidas.ExecuteUpdateAsync(s => s.SetProperty(n => n.LeidaUtc, leidaUtc));

            var filas = await noLeidas.ToListAsync();
            foreach (var fila in filas)
                fila.LeidaUtc = leidaUtc;
            await _context.SaveChangesAsync();
            return filas.Count;
        }

        // ---------- Push ----------

        public async Task<IReadOnlyList<Notificacion>> ObtenerAsync(IReadOnlyCollection<long> ids)
        {
            if (ids.Count == 0)
                return [];
            return await _context.Notificaciones.AsNoTracking().Where(n => ids.Contains(n.Id)).ToListAsync();
        }

        public async Task<IReadOnlyList<string>> UsuariosDeClientesSuspendidosAsync(IReadOnlyCollection<string> usuarioIds)
        {
            if (usuarioIds.Count == 0)
                return [];
            return await _context.Users.AsNoTracking()
                .Where(u => usuarioIds.Contains(u.Id) && _context.Clientes.Any(c => c.Id == u.ClienteId && !c.Activo))
                .Select(u => u.Id)
                .ToListAsync();
        }

        // ---------- Tipos silenciados ----------

        public async Task<IReadOnlyList<NotificacionSilenciada>> SilenciadasAsync(IReadOnlyCollection<string> usuarioIds)
        {
            if (usuarioIds.Count == 0)
                return [];
            return await _context.NotificacionesSilenciadas.AsNoTracking()
                .Where(s => usuarioIds.Contains(s.UsuarioId))
                .ToListAsync();
        }

        public async Task ReemplazarSilenciadasAsync(string usuarioId, IReadOnlyCollection<TipoNotificacion> tipos)
        {
            var actuales = await _context.NotificacionesSilenciadas.Where(s => s.UsuarioId == usuarioId).ToListAsync();
            _context.NotificacionesSilenciadas.RemoveRange(actuales.Where(s => !tipos.Contains(s.Tipo)));
            _context.NotificacionesSilenciadas.AddRange(tipos
                .Where(t => actuales.All(s => s.Tipo != t))
                .Select(t => new NotificacionSilenciada { UsuarioId = usuarioId, Tipo = t }));
            await _context.SaveChangesAsync();
        }
    }
}
