namespace CuentaClara.Application.DTOs.Comun
{
    /// <summary>Página de una lista paginada (SPEC 07, B1): los ítems pedidos y el total que cumple los filtros.</summary>
    public class Pagina<T>
    {
        public IReadOnlyList<T> Items { get; init; } = [];
        public int Total { get; init; }
    }
}
