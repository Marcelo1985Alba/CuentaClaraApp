using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Application.DTOs.Notificaciones
{
    /// <summary>
    /// Respuesta de GET y PUT /api/Notificaciones/preferencias (SPEC 11, E4). ClavePublica es la clave VAPID para
    /// suscribirse (null con el push apagado); Silenciadas, los tipos que no llegan como push.
    /// </summary>
    public class PreferenciasNotificacionDto
    {
        public bool PushHabilitado { get; init; }
        public string? ClavePublica { get; init; }
        public IReadOnlyList<TipoNotificacion> Silenciadas { get; init; } = [];
    }

    /// <summary>Body de PUT /api/Notificaciones/preferencias. Null o vacío: no se silencia nada.</summary>
    public class GuardarPreferenciasDto
    {
        public List<TipoNotificacion>? Silenciadas { get; set; }
    }

    /// <summary>Body de PUT /api/Notificaciones/suscripciones: la PushSubscription del navegador y el idioma de la app.</summary>
    public class SuscripcionPushDto
    {
        public string? Endpoint { get; set; }
        public string? P256dh { get; set; }
        public string? Auth { get; set; }

        /// <summary>es, en o pt.</summary>
        public string? Idioma { get; set; }
    }

    /// <summary>Body de POST /api/Notificaciones/suscripciones/baja y /prueba.</summary>
    public class EndpointPushDto
    {
        public string? Endpoint { get; set; }
    }
}
