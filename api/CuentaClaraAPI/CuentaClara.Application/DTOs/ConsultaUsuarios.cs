using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities;

namespace CuentaClara.Application.DTOs
{
    /// <summary>Query de GET /api/Users (SPEC 07, B5).</summary>
    public class ConsultaUsuarios : ConsultaPagina
    {
        public const string OrdenPorDefecto = "nombre";

        /// <summary>Valor de Rol para pedir los usuarios sin ningún rol.</summary>
        public const string SinRol = "sin-rol";

        /// <summary>Lista blanca de orden: el nombre de la query y el campo del repositorio.</summary>
        public static readonly IReadOnlyDictionary<string, CampoOrdenUsuarios> CamposOrden =
            new Dictionary<string, CampoOrdenUsuarios>(StringComparer.OrdinalIgnoreCase)
            {
                ["nombre"] = CampoOrdenUsuarios.Nombre,
                ["usuario"] = CampoOrdenUsuarios.Usuario,
                ["email"] = CampoOrdenUsuarios.Email,
            };

        /// <summary>"Admin" | "Cliente" | "sin-rol" | null. Cualquier otro nombre de rol filtra por ese rol.</summary>
        public string? Rol { get; set; }

        /// <summary>Valida el paginado y el orden. Lanza ArgumentException si algo no es válido.</summary>
        public CriterioPagina<CampoOrdenUsuarios> Criterio() => Criterio(CamposOrden, OrdenPorDefecto);

        public FiltroUsuarios Filtro()
        {
            var rol = Rol?.Trim();
            var sinRol = string.Equals(rol, SinRol, StringComparison.OrdinalIgnoreCase);
            return new FiltroUsuarios
            {
                Busqueda = BusquedaNormalizada(),
                SinRol = sinRol,
                Rol = sinRol || string.IsNullOrEmpty(rol) ? null : rol
            };
        }
    }
}
