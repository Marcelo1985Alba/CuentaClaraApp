using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Registro;

namespace CuentaClara.Domain.Interfaces
{
    /// <summary>Registro de acciones (SPEC 09, R1 y R2).</summary>
    public interface IRegistroAccionRepository
    {
        /// <summary>Agrega la acción sin guardar: la guarda el SaveChanges de la operación que se registra.</summary>
        void Agregar(RegistroAccion accion);

        /// <summary>Guarda lo pendiente (para las acciones que no tienen un SaveChanges propio, como las de Identity).</summary>
        Task GuardarAsync();

        /// <summary>Deja de seguir una acción agregada que no se pudo guardar, para que no se reintente en otro SaveChanges.</summary>
        void Descartar(RegistroAccion accion);

        Task<(IReadOnlyList<RegistroAccion> Items, int Total)> ListarAsync(
            FiltroRegistro filtro, CriterioPagina<CampoOrdenRegistro> pagina);
    }
}
