namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Filtros del historial y del resumen de liquidaciones (SPEC 07, B2 y B3).</summary>
    public sealed class FiltroLiquidaciones
    {
        /// <summary>Desde esta FechaLiquidacion, inclusive.</summary>
        public DateOnly? Desde { get; init; }

        /// <summary>Hasta esta FechaLiquidacion, inclusive.</summary>
        public DateOnly? Hasta { get; init; }

        public Procesadora? Procesadora { get; init; }

        /// <summary>Solo las que tienen conceptos sin clasificar (ConceptosSinClasificar &gt; 0).</summary>
        public bool ConPendientes { get; init; }

        /// <summary>Texto (con LIKE) en el número de liquidación, el número de comercio o quién la subió. Null: sin búsqueda.</summary>
        public string? Busqueda { get; init; }

        /// <summary>La búsqueda también mira el nombre del cliente (SPEC 09, A3: solo con "Todos los clientes").</summary>
        public bool BusquedaIncluyeCliente { get; init; }
    }
}
