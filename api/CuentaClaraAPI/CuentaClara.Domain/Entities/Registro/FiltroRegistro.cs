namespace CuentaClara.Domain.Entities.Registro
{
    /// <summary>Filtros de la pantalla Registro de acciones (SPEC 09, R2).</summary>
    public sealed class FiltroRegistro
    {
        /// <summary>Desde este instante UTC, inclusive.</summary>
        public DateTime? DesdeUtc { get; init; }

        /// <summary>Antes de este instante UTC (exclusivo).</summary>
        public DateTime? HastaUtc { get; init; }

        public Guid? ClienteId { get; init; }
        public TipoAccion? Accion { get; init; }

        /// <summary>Texto (con LIKE) en el usuario o el detalle. Null: sin búsqueda.</summary>
        public string? Busqueda { get; init; }
    }
}
