using System.Text.Json.Serialization;
using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Application.DTOs.Notificaciones
{
    /// <summary>Una notificación de la campana (SPEC 11, N3). El front arma el texto desde tipo y datos.</summary>
    public class NotificacionDto
    {
        public long Id { get; init; }
        public TipoNotificacion Tipo { get; init; }
        public DatosNotificacionDto Datos { get; init; } = new();

        /// <summary>Ruta del front sin '#'. Null en los anuncios.</summary>
        public string? Enlace { get; init; }

        /// <summary>Fecha en UTC (con "Z").</summary>
        public DateTime Fecha { get; init; }

        public bool Leida { get; init; }

        public static NotificacionDto Desde(Notificacion notificacion) => new()
        {
            Id = notificacion.Id,
            Tipo = notificacion.Tipo,
            Datos = DatosNotificacionDto.Desde(notificacion.Datos),
            Enlace = notificacion.Enlace,
            Fecha = DateTime.SpecifyKind(notificacion.FechaUtc, DateTimeKind.Utc),
            Leida = notificacion.LeidaUtc != null
        };
    }

    /// <summary>
    /// Los datos de la notificación, sin los campos que el tipo no usa: los nulos no viajan en el JSON, así cada tipo
    /// trae solo lo suyo.
    /// </summary>
    public class DatosNotificacionDto
    {
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public Guid? LiquidacionId { get; init; }

        /// <summary>Nombre del enum Procesadora ("MercadoPago", "Payway" o "Getnet").</summary>
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? Procesadora { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? Numero { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public int? Pendientes { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? Autor { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public Guid? ClienteId { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? Cliente { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public bool? PorAdmin { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? Titulo { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? Mensaje { get; init; }

        public static DatosNotificacionDto Desde(DatosNotificacion? datos) => datos == null ? new() : new()
        {
            LiquidacionId = datos.LiquidacionId,
            Procesadora = datos.Procesadora,
            Numero = datos.Numero,
            Pendientes = datos.Pendientes,
            Autor = datos.Autor,
            ClienteId = datos.ClienteId,
            Cliente = datos.Cliente,
            PorAdmin = datos.PorAdmin,
            Titulo = datos.Titulo,
            Mensaje = datos.Mensaje
        };
    }
}
