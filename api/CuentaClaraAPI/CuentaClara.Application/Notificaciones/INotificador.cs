using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Notificaciones
{
    /// <summary>
    /// Arma las notificaciones de la tabla N2 (SPEC 11): destinatarios, datos y enlace de cada tipo. En las acciones de
    /// EF (liquidaciones, clientes y anuncios) solo las agrega: van en el mismo SaveChanges que la acción, como
    /// IRegistroAcciones.AgregarAsync, así que si la acción falla no queda ninguna. En las de Identity (contraseñas)
    /// las guarda enseguida, después del éxito; si fallan, solo se registra en el log.
    /// </summary>
    public interface INotificador
    {
        /// <summary>
        /// LiquidacionNueva para cada usuario del cliente de la liquidación, menos quien la guardó; y, si tiene
        /// conceptos sin clasificar, ConceptosSinClasificar para cada Admin, menos quien la guardó. Sin guardar.
        /// </summary>
        Task LiquidacionGuardadaAsync(Liquidacion liquidacion, string? clienteNombre);

        /// <summary>LiquidacionBorrada para cada usuario del cliente de la liquidación. Sin guardar.</summary>
        Task LiquidacionBorradaAsync(Liquidacion liquidacion);

        /// <summary>ClienteReactivado para cada usuario del cliente. Sin guardar.</summary>
        Task ClienteReactivadoAsync(Cliente cliente);

        /// <summary>
        /// Anuncio para cada usuario del cliente o, con <paramref name="clienteId"/> null, de todos los clientes activos.
        /// Sin guardar. Devuelve la cantidad de destinatarios.
        /// </summary>
        Task<int> AnuncioAsync(string titulo, string mensaje, Guid? clienteId);

        /// <summary>
        /// ClaveCambiada para el dueño de la cuenta (porAdmin: la restableció un Admin). La guarda enseguida; si falla,
        /// lo registra en el log y no lanza: la contraseña ya cambió.
        /// </summary>
        Task ClaveCambiadaAsync(string usuarioId, bool porAdmin);
    }
}
