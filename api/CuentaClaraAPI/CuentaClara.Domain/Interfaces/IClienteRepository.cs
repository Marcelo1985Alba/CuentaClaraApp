using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Clientes;

namespace CuentaClara.Domain.Interfaces
{
    /// <summary>Clientes (SPEC 09, A5) y la pertenencia de cada usuario a su cliente (A2).</summary>
    public interface IClienteRepository
    {
        /// <summary>Una página de clientes con sus conteos (usuarios, liquidaciones y última carga), sin N+1.</summary>
        Task<(IReadOnlyList<ClienteResumen> Items, int Total)> ListarAsync(
            FiltroClientes filtro, CriterioPagina<CampoOrdenClientes> pagina);

        /// <summary>El cliente con sus conteos, sin seguimiento. Null si no existe.</summary>
        Task<ClienteResumen?> ObtenerResumenAsync(Guid id);

        /// <summary>El cliente con seguimiento, para modificarlo. Null si no existe.</summary>
        Task<Cliente?> ObtenerAsync(Guid id);

        /// <summary>Nombre del cliente. Null si no existe.</summary>
        Task<string?> ObtenerNombreAsync(Guid id);

        /// <summary>Si otro cliente (distinto de excepto) ya tiene ese nombre, según la intercalación de la base.</summary>
        Task<bool> ExisteNombreAsync(string nombre, Guid? excepto);

        /// <summary>Si otro cliente (distinto de excepto) ya tiene ese CUIT.</summary>
        Task<bool> ExisteCuitAsync(string cuit, Guid? excepto);

        /// <summary>
        /// Agrega el cliente con una copia del plan de cuentas modelo y guarda todo (más lo que haya pendiente,
        /// como el registro de la acción) en un solo SaveChanges. False si choca con un índice único.
        /// </summary>
        Task<bool> AgregarConPlanAsync(Cliente cliente);

        /// <summary>Guarda los cambios pendientes. False si chocan con un índice único (nombre o CUIT repetidos).</summary>
        Task<bool> GuardarCambiosAsync();

        /// <summary>Cantidad de usuarios y de liquidaciones del cliente (sin filtros por cliente).</summary>
        Task<(int Usuarios, int Liquidaciones)> ContarDatosAsync(Guid id);

        /// <summary>Borra el cliente (su plan de cuentas cae en cascada) y guarda.</summary>
        Task BorrarAsync(Cliente cliente);

        /// <summary>Cliente del usuario, con su nombre y si está activo, en una sola consulta (A2).</summary>
        Task<PertenenciaUsuario> ObtenerPertenenciaAsync(string userId);
    }
}
