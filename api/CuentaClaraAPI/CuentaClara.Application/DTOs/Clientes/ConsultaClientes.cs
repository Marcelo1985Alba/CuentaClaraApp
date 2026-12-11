using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Clientes;

namespace CuentaClara.Application.DTOs.Clientes
{
    /// <summary>Query de GET /api/Clientes (SPEC 09, A5).</summary>
    public class ConsultaClientes : ConsultaPagina
    {
        public const string OrdenPorDefecto = "nombre";

        /// <summary>Lista blanca de orden: el nombre de la query y el campo del repositorio.</summary>
        public static readonly IReadOnlyDictionary<string, CampoOrdenClientes> CamposOrden =
            new Dictionary<string, CampoOrdenClientes>(StringComparer.OrdinalIgnoreCase)
            {
                ["nombre"] = CampoOrdenClientes.Nombre,
                ["alta"] = CampoOrdenClientes.Alta,
            };

        /// <summary>"activo" | "suspendido" | null.</summary>
        public string? Estado { get; set; }

        /// <summary>Valida el paginado y el orden. Lanza ArgumentException si algo no es válido.</summary>
        public CriterioPagina<CampoOrdenClientes> Criterio() => Criterio(CamposOrden, OrdenPorDefecto);

        public FiltroClientes Filtro()
        {
            var estado = Estado?.Trim();
            bool? activo = estado?.ToLowerInvariant() switch
            {
                null or "" => null,
                "activo" => true,
                "suspendido" => false,
                _ => throw new ArgumentException("estado tiene que ser activo o suspendido.")
            };
            return new FiltroClientes { Busqueda = BusquedaNormalizada(), Activo = activo };
        }
    }
}
