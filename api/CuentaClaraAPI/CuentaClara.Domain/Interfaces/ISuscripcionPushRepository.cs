using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Domain.Interfaces
{
    /// <summary>Suscripciones Web Push de los dispositivos (SPEC 11, E2 y E4).</summary>
    public interface ISuscripcionPushRepository
    {
        /// <summary>La suscripción con ese hash de endpoint, con seguimiento (para actualizarla). Null si no existe.</summary>
        Task<SuscripcionPush?> ObtenerPorHashAsync(string endpointHash);

        /// <summary>Agrega sin guardar.</summary>
        void Agregar(SuscripcionPush suscripcion);

        /// <summary>
        /// Guarda lo pendiente. False si choca con el índice único del hash (otro pedido registró el mismo endpoint
        /// entre la búsqueda y el guardado); en ese caso deja de seguir los cambios.
        /// </summary>
        Task<bool> GuardarAsync();

        /// <summary>Borra la suscripción con ese hash si es del usuario. False si no existe o es de otro.</summary>
        Task<bool> BorrarDelUsuarioAsync(string usuarioId, string endpointHash);

        /// <summary>Las suscripciones de esos usuarios usadas desde <paramref name="usadasDesdeUtc"/> (inclusive), sin seguimiento.</summary>
        Task<IReadOnlyList<SuscripcionPush>> DeUsuariosAsync(IReadOnlyCollection<string> usuarioIds, DateTime usadasDesdeUtc);

        /// <summary>Borra esas suscripciones (las que el servicio push dio por vencidas: 404 o 410).</summary>
        Task BorrarAsync(IReadOnlyCollection<long> ids);
    }
}
