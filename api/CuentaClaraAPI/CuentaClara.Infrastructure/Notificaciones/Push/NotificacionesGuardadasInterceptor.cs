using System.Runtime.CompilerServices;
using CuentaClara.Domain.Entities.Notificaciones;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace CuentaClara.Infrastructure.Notificaciones.Push
{
    /// <summary>
    /// Junta las <see cref="Notificacion"/> agregadas en cada SaveChanges y, si el guardado sale bien, encola sus ids
    /// (ya asignados por la base) en <see cref="ColaPush"/> (SPEC 11, E2). Si el guardado falla o se cancela, no encola
    /// nada: una acción que falla no deja notificaciones ni push. Es un singleton (lo registra Program.cs con
    /// AddInterceptors): lo pendiente de cada DbContext se guarda aparte, en una tabla débil.
    /// </summary>
    public sealed class NotificacionesGuardadasInterceptor : SaveChangesInterceptor
    {
        private readonly ColaPush _cola;
        private readonly ConditionalWeakTable<DbContext, List<Notificacion>> _pendientes = new();

        public NotificacionesGuardadasInterceptor(ColaPush cola)
        {
            _cola = cola;
        }

        public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
        {
            Juntar(eventData.Context);
            return result;
        }

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            Juntar(eventData.Context);
            return ValueTask.FromResult(result);
        }

        public override int SavedChanges(SaveChangesCompletedEventData eventData, int result)
        {
            Encolar(eventData.Context);
            return result;
        }

        public override ValueTask<int> SavedChangesAsync(
            SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
        {
            Encolar(eventData.Context);
            return ValueTask.FromResult(result);
        }

        public override void SaveChangesFailed(DbContextErrorEventData eventData) => Olvidar(eventData.Context);

        public override Task SaveChangesFailedAsync(DbContextErrorEventData eventData, CancellationToken cancellationToken = default)
        {
            Olvidar(eventData.Context);
            return Task.CompletedTask;
        }

        public override void SaveChangesCanceled(DbContextEventData eventData) => Olvidar(eventData.Context);

        public override Task SaveChangesCanceledAsync(DbContextEventData eventData, CancellationToken cancellationToken = default)
        {
            Olvidar(eventData.Context);
            return Task.CompletedTask;
        }

        private void Juntar(DbContext? contexto)
        {
            if (contexto == null)
                return;

            var agregadas = contexto.ChangeTracker.Entries<Notificacion>()
                .Where(e => e.State == EntityState.Added)
                .Select(e => e.Entity)
                .ToList();
            if (agregadas.Count == 0)
                _pendientes.Remove(contexto);
            else
                _pendientes.AddOrUpdate(contexto, agregadas);
        }

        private void Encolar(DbContext? contexto)
        {
            if (contexto == null || !_pendientes.TryGetValue(contexto, out var guardadas))
                return;

            _pendientes.Remove(contexto);
            _cola.Encolar(guardadas.Select(n => n.Id).Where(id => id > 0));
        }

        private void Olvidar(DbContext? contexto)
        {
            if (contexto != null)
                _pendientes.Remove(contexto);
        }
    }
}
