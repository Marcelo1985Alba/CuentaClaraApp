using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Notificaciones;

namespace CuentaClara.Application.Interfaces
{
    /// <summary>Preferencias de push, suscripciones de los dispositivos y notificación de prueba (SPEC 11, E4).</summary>
    public interface ISuscripcionPushService
    {
        Task<PreferenciasNotificacionDto> PreferenciasAsync(string usuarioId);

        /// <summary>Deja silenciados exactamente esos tipos. Validacion (400) si incluye ClaveCambiada o un tipo que no existe.</summary>
        Task<(bool Success, PreferenciasNotificacionDto? Preferencias, TipoError Error, string? ErrorMessage)> GuardarPreferenciasAsync(
            string usuarioId, GuardarPreferenciasDto dto);

        /// <summary>
        /// Crea o actualiza la suscripción por el hash del endpoint y renueva UltimoUsoUtc. Si el endpoint era de otro
        /// usuario, pasa al de la sesión. Validacion (400): push apagado, endpoint que no es https:// o de más de 2048
        /// caracteres, claves vacías o idioma que no es es, en ni pt.
        /// </summary>
        Task<(bool Success, TipoError Error, string? ErrorMessage)> GuardarSuscripcionAsync(string usuarioId, SuscripcionPushDto dto);

        /// <summary>Borra la suscripción si es del usuario. No falla si no existe.</summary>
        Task DarDeBajaAsync(string usuarioId, EndpointPushDto dto);

        /// <summary>
        /// Envía en el momento una notificación de prueba a esa suscripción del usuario, sin guardarla. Validacion
        /// (400) si el push está apagado o el servicio push la rechaza; NoEncontrado (404) si no es una suscripción
        /// del usuario.
        /// </summary>
        Task<(bool Success, TipoError Error, string? ErrorMessage)> ProbarAsync(string usuarioId, EndpointPushDto dto);
    }
}
