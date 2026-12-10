namespace CuentaClara.Domain.Consultas
{
    /// <summary>
    /// Página pedida a un repositorio (SPEC 07, B1), ya validada por Application: Skip &gt;= 0, Take entre 1 y 200
    /// y un campo de orden de la lista blanca del endpoint. El repositorio agrega Id como último criterio,
    /// en la misma dirección, para que el orden sea estable y Skip no repita ni saltee filas.
    /// </summary>
    public sealed record CriterioPagina<TCampo>(int Skip, int Take, TCampo Campo, bool Descendente)
        where TCampo : struct, Enum;
}
