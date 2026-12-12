namespace CuentaClara.Domain.Entities.Notificaciones
{
    /// <summary>
    /// Lo que necesita el texto de la notificación (SPEC 11, N2), guardado como JSON. Todo es opcional y cada tipo
    /// usa solo lo suyo. Nunca lleva importes, CUIT ni nombres de archivo.
    /// </summary>
    public sealed class DatosNotificacion
    {
        public Guid? LiquidacionId { get; set; }

        /// <summary>Nombre del enum Procesadora ("MercadoPago", "Payway" o "Getnet").</summary>
        public string? Procesadora { get; set; }

        /// <summary>Número de la liquidación.</summary>
        public string? Numero { get; set; }

        /// <summary>Conceptos sin clasificar al guardar.</summary>
        public int? Pendientes { get; set; }

        /// <summary>"Nombre Apellido" de quien guardó la liquidación.</summary>
        public string? Autor { get; set; }

        public Guid? ClienteId { get; set; }

        /// <summary>Nombre del cliente.</summary>
        public string? Cliente { get; set; }

        /// <summary>ClaveCambiada: true si la restableció un Admin.</summary>
        public bool? PorAdmin { get; set; }

        /// <summary>Anuncio: hasta 80 caracteres.</summary>
        public string? Titulo { get; set; }

        /// <summary>Anuncio: hasta 500 caracteres, texto plano.</summary>
        public string? Mensaje { get; set; }
    }
}
