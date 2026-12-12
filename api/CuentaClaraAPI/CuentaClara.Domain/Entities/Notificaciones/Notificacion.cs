namespace CuentaClara.Domain.Entities.Notificaciones
{
    /// <summary>
    /// Una notificación de un usuario (SPEC 11, N1): una fila por destinatario, así "leída" es de cada uno. No lleva
    /// el filtro global de cliente: todas las consultas filtran por el usuario de la sesión.
    /// </summary>
    public class Notificacion
    {
        public long Id { get; set; }

        /// <summary>Destinatario. FK a Users (ON DELETE CASCADE).</summary>
        public string UsuarioId { get; set; } = null!;

        public TipoNotificacion Tipo { get; set; }

        /// <summary>JSON en la base (nvarchar(2000)).</summary>
        public DatosNotificacion Datos { get; set; } = new();

        /// <summary>Ruta del front sin '#', por ejemplo "/liquidaciones/historial?id=…". Null: sin enlace (anuncios).</summary>
        public string? Enlace { get; set; }

        public DateTime FechaUtc { get; set; }

        /// <summary>Null mientras no se leyó.</summary>
        public DateTime? LeidaUtc { get; set; }
    }
}
