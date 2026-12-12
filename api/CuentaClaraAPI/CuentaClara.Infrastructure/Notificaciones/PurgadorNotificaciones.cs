using CuentaClara.Application.Notificaciones;
using CuentaClara.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Notificaciones
{
    /// <summary>
    /// Purga al arrancar la API (SPEC 11, N4), como los sembradores: borra las notificaciones de más de 90 días y las
    /// suscripciones push sin uso en 30 días. En SQL Server son dos DELETE (ExecuteDelete); EF InMemory (tests) no
    /// soporta ExecuteDelete y ahí se cargan y se borran las filas. Si la base no responde, Program.cs registra el
    /// error y la API arranca igual.
    /// </summary>
    public static class PurgadorNotificaciones
    {
        public static readonly TimeSpan AntiguedadMaxima = TimeSpan.FromDays(90);

        public static async Task<(int Notificaciones, int Suscripciones)> PurgarAsync(ApplicationDbContext db, DateTime ahoraUtc)
        {
            ArgumentNullException.ThrowIfNull(db);
            var limiteNotificaciones = ahoraUtc - AntiguedadMaxima;
            var limiteSuscripciones = ahoraUtc - DespachadorPush.SinUsoMaximo;

            var viejas = db.Notificaciones.Where(n => n.FechaUtc < limiteNotificaciones);
            var sinUso = db.SuscripcionesPush.Where(s => s.UltimoUsoUtc < limiteSuscripciones);

            if (db.Database.IsRelational())
                return (await viejas.ExecuteDeleteAsync(), await sinUso.ExecuteDeleteAsync());

            var notificaciones = await viejas.ToListAsync();
            var suscripciones = await sinUso.ToListAsync();
            db.Notificaciones.RemoveRange(notificaciones);
            db.SuscripcionesPush.RemoveRange(suscripciones);
            await db.SaveChangesAsync();
            return (notificaciones.Count, suscripciones.Count);
        }
    }
}
