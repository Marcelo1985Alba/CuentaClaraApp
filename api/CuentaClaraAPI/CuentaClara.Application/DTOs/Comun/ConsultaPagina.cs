using CuentaClara.Domain.Consultas;

namespace CuentaClara.Application.DTOs.Comun
{
    /// <summary>
    /// Query común de las listas paginadas (SPEC 07, B1): skip, take, orden y busqueda.
    /// Un take fuera de rango, un skip negativo o un campo de orden desconocido lanzan ArgumentException,
    /// que ErrorHandlerMiddleware responde con 400.
    /// </summary>
    public class ConsultaPagina
    {
        public const int TakeMaximo = 200;
        public const int TakePorDefecto = 50;

        /// <summary>Largo máximo de la búsqueda: lo que pase de ahí se descarta.</summary>
        public const int LargoMaximoBusqueda = 100;

        public int Skip { get; set; }          // >= 0
        public int Take { get; set; } = TakePorDefecto;    // 1..200
        public string? Orden { get; set; }     // "campo" o "-campo", lista blanca por endpoint
        public string? Busqueda { get; set; }

        /// <summary>Busqueda sin espacios en los extremos y recortada; null si está vacía.</summary>
        public string? BusquedaNormalizada()
        {
            var texto = Busqueda?.Trim();
            if (string.IsNullOrEmpty(texto))
                return null;
            return texto.Length <= LargoMaximoBusqueda ? texto : texto[..LargoMaximoBusqueda];
        }

        /// <summary>
        /// Valida skip, take y orden contra la lista blanca (sin distinguir mayúsculas) y arma el criterio del repositorio.
        /// Sin orden se usa ordenPorDefecto ("campo" o "-campo").
        /// </summary>
        protected CriterioPagina<TCampo> Criterio<TCampo>(IReadOnlyDictionary<string, TCampo> listaBlanca, string ordenPorDefecto)
            where TCampo : struct, Enum
        {
            if (Skip < 0)
                throw new ArgumentException("skip no puede ser negativo.");
            if (Take < 1 || Take > TakeMaximo)
                throw new ArgumentException($"take tiene que estar entre 1 y {TakeMaximo}.");

            var orden = string.IsNullOrWhiteSpace(Orden) ? ordenPorDefecto : Orden.Trim();
            var descendente = orden.StartsWith('-');
            var nombre = descendente ? orden[1..] : orden;

            if (!listaBlanca.TryGetValue(nombre, out var campo))
                throw new ArgumentException(
                    $"No se puede ordenar por '{nombre}'. Los campos permitidos son: {string.Join(", ", listaBlanca.Keys)}.");

            return new CriterioPagina<TCampo>(Skip, Take, campo, descendente);
        }
    }
}
