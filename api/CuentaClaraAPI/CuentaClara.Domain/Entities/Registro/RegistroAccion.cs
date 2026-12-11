namespace CuentaClara.Domain.Entities.Registro
{
    /// <summary>
    /// Una acción del registro (SPEC 09, R1): quién hizo qué, cuándo y sobre qué cliente. Solo se agrega:
    /// la app no lo edita ni lo borra. Detalle nunca lleva contraseñas, tokens ni el contenido de archivos.
    /// </summary>
    public class RegistroAccion
    {
        public long Id { get; set; }
        public DateTime FechaUtc { get; set; }

        /// <summary>FK a Users (ON DELETE SET NULL): el nombre queda en UsuarioNombre.</summary>
        public string? UsuarioId { get; set; }

        /// <summary>"Nombre Apellido (usuario)" al momento de la acción.</summary>
        public string UsuarioNombre { get; set; } = null!;

        public bool PorAdmin { get; set; }

        /// <summary>Cliente afectado. Null: administradores o plan modelo. Sin FK: sobrevive al borrado del cliente.</summary>
        public Guid? ClienteId { get; set; }

        /// <summary>Nombre del cliente al momento de la acción.</summary>
        public string? ClienteNombre { get; set; }

        public TipoAccion Accion { get; set; }
        public string? EntidadId { get; set; }

        /// <summary>Texto corto en español (máx. 500).</summary>
        public string Detalle { get; set; } = null!;
    }
}
