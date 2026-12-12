using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Application.Notificaciones
{
    /// <summary>Cómo terminó un envío al servicio push.</summary>
    public enum ResultadoEnvioPush
    {
        /// <summary>El servicio push la aceptó.</summary>
        Enviada,

        /// <summary>El servicio push respondió 404 o 410: la suscripción ya no existe y hay que borrarla.</summary>
        Vencida,

        /// <summary>Otro error (red, 4xx o 5xx): se registra en el log, sin reintentos.</summary>
        Error,
    }

    /// <summary>
    /// Envía un payload a una suscripción Web Push con las claves VAPID (SPEC 11, E2). La implementación real usa
    /// Lib.Net.Http.WebPush (Infrastructure); los tests usan una falsa.
    /// </summary>
    public interface IEnviadorPush
    {
        /// <summary>Envía con TTL de 24 h. No lanza: los errores vuelven como resultado (salvo la cancelación).</summary>
        Task<ResultadoEnvioPush> EnviarAsync(SuscripcionPush suscripcion, string payload, CancellationToken cancellationToken = default);
    }
}
