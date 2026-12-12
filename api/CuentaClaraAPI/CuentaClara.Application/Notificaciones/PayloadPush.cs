using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Application.Notificaciones
{
    /// <summary>
    /// Payload de Web Push con el formato del service worker de Angular (SPEC 11, E3 y "Modelo de datos"):
    /// { notification: { title, body, icon, badge, tag, lang, data: { notificacionId, onActionClick } } }.
    /// Las URL son relativas al scope del service worker del idioma (/es/, /en/ o /pt/). Solo lleva el texto armado
    /// desde DatosNotificacion: nunca importes, CUIT ni nombres de archivo.
    /// </summary>
    public static class PayloadPush
    {
        public const string Icono = "assets/icons/icon-192.png";
        public const string Insignia = "assets/icons/badge-96.png";
        public const string TagPrueba = "cc-prueba";

        public const string AbrirEnlace = "navigateLastFocusedOrOpen";
        public const string EnfocarApp = "focusLastFocusedOrOpen";

        private static readonly JsonSerializerOptions Opciones = new()
        {
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        };

        /// <summary>El payload de una notificación guardada, en el idioma de la suscripción.</summary>
        public static string Armar(Notificacion notificacion, string? idioma)
        {
            ArgumentNullException.ThrowIfNull(notificacion);

            var lang = TextosPush.Normalizar(idioma);
            var (titulo, texto) = TextosPush.Armar(notificacion.Tipo, notificacion.Datos, lang);
            return Serializar(titulo, texto, $"cc-{notificacion.Id}", lang, notificacion.Id, Accion(notificacion.Enlace, notificacion.Id));
        }

        /// <summary>La notificación de prueba de Mi cuenta: sin guardar, sin id y sin enlace.</summary>
        public static string Prueba(string? idioma)
        {
            var lang = TextosPush.Normalizar(idioma);
            var (titulo, texto) = TextosPush.Prueba(lang);
            return Serializar(titulo, texto, TagPrueba, lang, null, Accion(null, null));
        }

        /// <summary>
        /// Al tocarla: con enlace, abre "./#" + enlace + notificacion={id} (el front la marca como leída y quita el
        /// parámetro); sin enlace, enfoca la app o la abre en "./".
        /// </summary>
        public static (string Operacion, string Url) Accion(string? enlace, long? notificacionId)
        {
            if (string.IsNullOrWhiteSpace(enlace))
                return (EnfocarApp, "./");

            var url = "./#" + enlace;
            if (notificacionId is { } id)
                url += (enlace.Contains('?') ? "&" : "?") + $"notificacion={id}";
            return (AbrirEnlace, url);
        }

        private static string Serializar(
            string titulo, string texto, string tag, string lang, long? notificacionId, (string Operacion, string Url) accion)
        {
            var payload = new
            {
                notification = new
                {
                    title = titulo,
                    body = texto,
                    icon = Icono,
                    badge = Insignia,
                    tag,
                    lang,
                    data = new
                    {
                        notificacionId,
                        onActionClick = new Dictionary<string, object>
                        {
                            ["default"] = new { operation = accion.Operacion, url = accion.Url }
                        }
                    }
                }
            };
            return JsonSerializer.Serialize(payload, Opciones);
        }
    }
}
