namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>
    /// Búsqueda con LIKE de las listas paginadas (SPEC 07, B1). Los comodines del texto (%, _ y [) se escapan
    /// para que se busquen tal cual. En SQL Server la comparación sigue la intercalación de la base
    /// (sin distinguir mayúsculas); en EF InMemory, EF.Functions.Like tampoco las distingue.
    /// </summary>
    internal static class PatronLike
    {
        /// <summary>Carácter de escape para EF.Functions.Like(columna, patrón, Escape).</summary>
        public const string Escape = "\\";

        /// <summary>"%texto%" con los comodines y el escape del texto escapados.</summary>
        public static string Contiene(string texto) =>
            "%" + texto
                .Replace("\\", "\\\\")
                .Replace("%", "\\%")
                .Replace("_", "\\_")
                .Replace("[", "\\[") + "%";
    }
}
