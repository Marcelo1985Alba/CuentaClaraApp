using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>Registro de acciones (SPEC 09, R1 y R2).</summary>
    public class RegistroAccionRepository : IRegistroAccionRepository
    {
        private readonly ApplicationDbContext _context;

        public RegistroAccionRepository(ApplicationDbContext context)
        {
            _context = context;
        }

        public void Agregar(RegistroAccion accion) => _context.RegistroAcciones.Add(accion);

        public async Task GuardarAsync() => await _context.SaveChangesAsync();

        public void Descartar(RegistroAccion accion) => _context.Entry(accion).State = EntityState.Detached;

        public async Task<(IReadOnlyList<RegistroAccion> Items, int Total)> ListarAsync(
            FiltroRegistro filtro, CriterioPagina<CampoOrdenRegistro> pagina)
        {
            var consulta = _context.RegistroAcciones.AsNoTracking();
            if (filtro.DesdeUtc is { } desde)
                consulta = consulta.Where(r => r.FechaUtc >= desde);
            if (filtro.HastaUtc is { } hasta)
                consulta = consulta.Where(r => r.FechaUtc < hasta);
            if (filtro.ClienteId is { } clienteId)
                consulta = consulta.Where(r => r.ClienteId == clienteId);
            if (filtro.Accion is { } accion)
                consulta = consulta.Where(r => r.Accion == accion);
            if (!string.IsNullOrEmpty(filtro.Busqueda))
            {
                var patron = PatronLike.Contiene(filtro.Busqueda);
                consulta = consulta.Where(r =>
                    EF.Functions.Like(r.UsuarioNombre, patron, PatronLike.Escape)
                    || EF.Functions.Like(r.Detalle, patron, PatronLike.Escape));
            }

            var total = await consulta.CountAsync();
            if (total == 0 || pagina.Skip >= total)
                return ([], total);

            // Un solo campo de orden (la fecha), con Id como desempate.
            var ordenada = pagina.Descendente
                ? consulta.OrderByDescending(r => r.FechaUtc).ThenByDescending(r => r.Id)
                : consulta.OrderBy(r => r.FechaUtc).ThenBy(r => r.Id);
            var items = await ordenada.Skip(pagina.Skip).Take(pagina.Take).ToListAsync();
            return (items, total);
        }
    }
}
