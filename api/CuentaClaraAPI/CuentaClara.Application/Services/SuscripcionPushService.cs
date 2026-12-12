using System.Security.Cryptography;
using System.Text;
using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Notificaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>
    /// Preferencias de push, suscripciones Web Push y notificación de prueba (SPEC 11, E4). Una suscripción se
    /// identifica por el SHA-256 de su endpoint: el mismo dispositivo registrado desde otro usuario (equipo compartido)
    /// pasa al usuario de la sesión, y queda una sola fila.
    /// </summary>
    public class SuscripcionPushService : ISuscripcionPushService
    {
        public const int LargoMaximoEndpoint = 2048;

        /// <summary>p256dh tiene 87 caracteres y auth 22 (base64url de 65 y 16 bytes); se deja margen.</summary>
        public const int LargoMaximoClave = 200;

        private readonly ISuscripcionPushRepository _suscripciones;
        private readonly INotificacionRepository _notificaciones;
        private readonly IEnviadorPush _enviador;
        private readonly OpcionesPush _opciones;

        public SuscripcionPushService(
            ISuscripcionPushRepository suscripciones, INotificacionRepository notificaciones, IEnviadorPush enviador, OpcionesPush opciones)
        {
            _suscripciones = suscripciones;
            _notificaciones = notificaciones;
            _enviador = enviador;
            _opciones = opciones;
        }

        public async Task<PreferenciasNotificacionDto> PreferenciasAsync(string usuarioId)
        {
            var silenciadas = await _notificaciones.SilenciadasAsync([usuarioId]);
            return new PreferenciasNotificacionDto
            {
                PushHabilitado = _opciones.Habilitado,
                ClavePublica = _opciones.Habilitado ? _opciones.ClavePublica : null,
                Silenciadas = silenciadas.Select(s => s.Tipo).Distinct().OrderBy(t => t).ToList()
            };
        }

        public async Task<(bool Success, PreferenciasNotificacionDto? Preferencias, TipoError Error, string? ErrorMessage)> GuardarPreferenciasAsync(
            string usuarioId, GuardarPreferenciasDto dto)
        {
            var tipos = (dto?.Silenciadas ?? []).Distinct().ToList();
            if (tipos.Any(t => !Enum.IsDefined(t)))
                return (false, null, TipoError.Validacion, MensajesNotificaciones.TipoNoValido);
            if (tipos.Contains(TipoNotificacion.ClaveCambiada))
                return (false, null, TipoError.Validacion, MensajesNotificaciones.ClaveCambiadaNoSeSilencia);

            await _notificaciones.ReemplazarSilenciadasAsync(usuarioId, tipos);
            return (true, await PreferenciasAsync(usuarioId), TipoError.Ninguno, null);
        }

        public async Task<(bool Success, TipoError Error, string? ErrorMessage)> GuardarSuscripcionAsync(string usuarioId, SuscripcionPushDto dto)
        {
            if (!_opciones.Habilitado)
                return (false, TipoError.Validacion, MensajesNotificaciones.PushApagado);

            var endpoint = dto?.Endpoint?.Trim() ?? "";
            if (!EndpointValido(endpoint))
                return (false, TipoError.Validacion, MensajesNotificaciones.EndpointNoValido);

            var p256dh = dto!.P256dh?.Trim() ?? "";
            var auth = dto.Auth?.Trim() ?? "";
            if (!ClaveValida(p256dh) || !ClaveValida(auth))
                return (false, TipoError.Validacion, MensajesNotificaciones.ClavesNoValidas);

            var idioma = dto.Idioma?.Trim().ToLowerInvariant() ?? "";
            if (!TextosPush.Idiomas.Contains(idioma))
                return (false, TipoError.Validacion, MensajesNotificaciones.IdiomaNoValido);

            var hash = HashEndpoint(endpoint);
            // Dos pedidos con el mismo endpoint pueden cruzarse: el segundo choca con el índice único y se reintenta
            // como actualización.
            for (var intento = 0; intento < 2; intento++)
            {
                var ahora = DateTime.UtcNow;
                var suscripcion = await _suscripciones.ObtenerPorHashAsync(hash);
                if (suscripcion == null)
                {
                    _suscripciones.Agregar(new SuscripcionPush
                    {
                        UsuarioId = usuarioId,
                        Endpoint = endpoint,
                        EndpointHash = hash,
                        P256dh = p256dh,
                        Auth = auth,
                        Idioma = idioma,
                        CreadaUtc = ahora,
                        UltimoUsoUtc = ahora
                    });
                }
                else
                {
                    // Si era de otro usuario (equipo compartido), pasa al de la sesión.
                    suscripcion.UsuarioId = usuarioId;
                    suscripcion.Endpoint = endpoint;
                    suscripcion.P256dh = p256dh;
                    suscripcion.Auth = auth;
                    suscripcion.Idioma = idioma;
                    suscripcion.UltimoUsoUtc = ahora;
                }

                if (await _suscripciones.GuardarAsync())
                    return (true, TipoError.Ninguno, null);
            }

            return (false, TipoError.Conflicto, MensajesNotificaciones.SuscripcionNoGuardada);
        }

        public async Task DarDeBajaAsync(string usuarioId, EndpointPushDto dto)
        {
            var endpoint = dto?.Endpoint?.Trim();
            if (string.IsNullOrEmpty(endpoint))
                return;

            await _suscripciones.BorrarDelUsuarioAsync(usuarioId, HashEndpoint(endpoint));
        }

        public async Task<(bool Success, TipoError Error, string? ErrorMessage)> ProbarAsync(string usuarioId, EndpointPushDto dto)
        {
            if (!_opciones.Habilitado)
                return (false, TipoError.Validacion, MensajesNotificaciones.PushApagado);

            var endpoint = dto?.Endpoint?.Trim();
            if (string.IsNullOrEmpty(endpoint))
                return (false, TipoError.Validacion, MensajesNotificaciones.EndpointNoValido);

            var suscripcion = await _suscripciones.ObtenerPorHashAsync(HashEndpoint(endpoint));
            if (suscripcion == null || !string.Equals(suscripcion.UsuarioId, usuarioId, StringComparison.OrdinalIgnoreCase))
                return (false, TipoError.NoEncontrado, MensajesNotificaciones.SuscripcionNoEncontrada);

            var resultado = await _enviador.EnviarAsync(suscripcion, PayloadPush.Prueba(suscripcion.Idioma));
            if (resultado == ResultadoEnvioPush.Enviada)
                return (true, TipoError.Ninguno, null);

            // Un 404 o 410 también borra la suscripción, como en el envío en segundo plano.
            if (resultado == ResultadoEnvioPush.Vencida)
                await _suscripciones.BorrarAsync([suscripcion.Id]);
            return (false, TipoError.Validacion, MensajesNotificaciones.PruebaNoEnviada);
        }

        /// <summary>SHA-256 del endpoint (UTF-8) en hexadecimal y minúsculas: 64 caracteres.</summary>
        public static string HashEndpoint(string endpoint) =>
            Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(endpoint))).ToLowerInvariant();

        private static bool EndpointValido(string endpoint) =>
            endpoint.Length is > 0 and <= LargoMaximoEndpoint
            && endpoint.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
            && Uri.TryCreate(endpoint, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttps
            && !string.IsNullOrEmpty(uri.Host);

        private static bool ClaveValida(string clave) =>
            clave.Length is > 0 and <= LargoMaximoClave && Base64Url.Decodificar(clave) is { Length: > 0 };
    }
}
