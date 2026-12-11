using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Repositories
{
    /// <summary>Errores de SQL Server que los repositorios traducen a un resultado de negocio.</summary>
    internal static class ErroresSql
    {
        // Clave duplicada en un índice único (2601) o en una restricción UNIQUE/PK (2627).
        private const int ErrorIndiceUnico = 2601;
        private const int ErrorRestriccionUnica = 2627;

        public static bool EsClaveDuplicada(DbUpdateException ex) =>
            ex.InnerException is SqlException { Number: ErrorIndiceUnico or ErrorRestriccionUnica };
    }
}
