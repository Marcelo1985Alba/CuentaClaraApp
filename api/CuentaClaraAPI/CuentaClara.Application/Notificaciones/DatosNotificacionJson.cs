using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Application.Notificaciones
{
    /// <summary>
    /// JSON de <see cref="DatosNotificacion"/> en la columna Notificaciones.Datos (SPEC 11, N1): camelCase, sin los
    /// campos nulos y sin escapar las tildes (así 500 caracteres de un anuncio entran en nvarchar(2000)).
    /// </summary>
    public static class DatosNotificacionJson
    {
        /// <summary>Largo de la columna Notificaciones.Datos.</summary>
        public const int LargoMaximo = 2000;

        private static readonly JsonSerializerOptions Opciones = new(JsonSerializerDefaults.Web)
        {
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        };

        public static string Serializar(DatosNotificacion? datos) =>
            JsonSerializer.Serialize(datos ?? new DatosNotificacion(), Opciones);

        public static DatosNotificacion Deserializar(string? json) =>
            string.IsNullOrWhiteSpace(json)
                ? new DatosNotificacion()
                : JsonSerializer.Deserialize<DatosNotificacion>(json, Opciones) ?? new DatosNotificacion();
    }
}
