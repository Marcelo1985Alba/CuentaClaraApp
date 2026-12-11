namespace CuentaClara.Domain.Entities.Clientes
{
    /// <summary>Filtros de la lista de clientes (SPEC 09, A5).</summary>
    public sealed class FiltroClientes
    {
        /// <summary>Texto (con LIKE) en el nombre, el CUIT o el email de contacto. Null: sin búsqueda.</summary>
        public string? Busqueda { get; init; }

        /// <summary>true: solo activos; false: solo suspendidos; null: todos.</summary>
        public bool? Activo { get; init; }
    }
}
