namespace CuentaClara.Domain.Entities.Notificaciones
{
    /// <summary>
    /// Suscripción Web Push de un dispositivo (SPEC 11, E4). El endpoint identifica al dispositivo: si se registra
    /// desde otro usuario (equipo compartido), la suscripción pasa a ese usuario.
    /// </summary>
    public class SuscripcionPush
    {
        public long Id { get; set; }

        /// <summary>FK a Users (ON DELETE CASCADE).</summary>
        public string UsuarioId { get; set; } = null!;

        /// <summary>URL https:// del servicio push, hasta 2048 caracteres.</summary>
        public string Endpoint { get; set; } = null!;

        /// <summary>
        /// SHA-256 del endpoint en hexadecimal y minúsculas (char(64)), con índice único: un índice de SQL Server
        /// admite 900 bytes y los endpoints pueden pasar de 450 caracteres.
        /// </summary>
        public string EndpointHash { get; set; } = null!;

        /// <summary>Clave pública del navegador (base64url).</summary>
        public string P256dh { get; set; } = null!;

        /// <summary>Secreto de autenticación del navegador (base64url).</summary>
        public string Auth { get; set; } = null!;

        /// <summary>Idioma del service worker que se suscribió: es, en o pt.</summary>
        public string Idioma { get; set; } = "es";

        public DateTime CreadaUtc { get; set; }

        /// <summary>Última vez que el front la renovó. Sin uso en 30 días deja de recibir y se purga.</summary>
        public DateTime UltimoUsoUtc { get; set; }
    }
}
