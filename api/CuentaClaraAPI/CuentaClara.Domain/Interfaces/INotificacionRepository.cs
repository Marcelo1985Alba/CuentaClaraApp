using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Domain.Interfaces
{
    /// <summary>
    /// Notificaciones (SPEC 11, N1 a N3), sus destinatarios y los tipos silenciados. Las notificaciones no tienen
    /// filtro de cliente: cada consulta de lectura filtra por el usuario de la sesión.
    /// </summary>
    public interface INotificacionRepository
    {
        // ---------- Destinatarios (N2) ----------

        /// <summary>Ids de los usuarios del cliente, menos <paramref name="excepto"/> (si no es null).</summary>
        Task<IReadOnlyList<string>> UsuariosDelClienteAsync(Guid clienteId, string? excepto);

        /// <summary>Ids de los usuarios con el rol Admin, menos <paramref name="excepto"/> (si no es null).</summary>
        Task<IReadOnlyList<string>> AdministradoresAsync(string? excepto);

        /// <summary>Ids de los usuarios de todos los clientes activos (anuncio a todos).</summary>
        Task<IReadOnlyList<string>> UsuariosDeClientesActivosAsync();

        // ---------- Alta ----------

        /// <summary>Agrega sin guardar: van en el SaveChanges de la acción que las genera.</summary>
        void Agregar(IEnumerable<Notificacion> notificaciones);

        /// <summary>Guarda lo pendiente (para las acciones que no tienen un SaveChanges propio, como las de Identity).</summary>
        Task GuardarAsync();

        /// <summary>Deja de seguir notificaciones agregadas que no se pudieron guardar, para que no se reintenten en otro SaveChanges.</summary>
        void Descartar(IEnumerable<Notificacion> notificaciones);

        // ---------- Lectura (N3) ----------

        /// <summary>Las del usuario, de la más nueva a la más vieja (FechaUtc y después Id, descendentes), y el total.</summary>
        Task<(IReadOnlyList<Notificacion> Items, int Total)> ListarAsync(string usuarioId, int skip, int take);

        Task<int> ContarNoLeidasAsync(string usuarioId);

        /// <summary>Marca como leída la notificación si es del usuario (si ya lo estaba, no cambia). False si no existe o es de otro.</summary>
        Task<bool> MarcarLeidaAsync(string usuarioId, long id, DateTime leidaUtc);

        /// <summary>Marca como leídas todas las no leídas del usuario. Devuelve cuántas marcó.</summary>
        Task<int> MarcarTodasLeidasAsync(string usuarioId, DateTime leidaUtc);

        // ---------- Push (E2) ----------

        /// <summary>Las notificaciones con esos ids, sin seguimiento.</summary>
        Task<IReadOnlyList<Notificacion>> ObtenerAsync(IReadOnlyCollection<long> ids);

        /// <summary>De esos usuarios, los que pertenecen a un cliente suspendido.</summary>
        Task<IReadOnlyList<string>> UsuariosDeClientesSuspendidosAsync(IReadOnlyCollection<string> usuarioIds);

        // ---------- Tipos silenciados (E4) ----------

        Task<IReadOnlyList<NotificacionSilenciada>> SilenciadasAsync(IReadOnlyCollection<string> usuarioIds);

        /// <summary>Deja exactamente esos tipos silenciados para el usuario, y guarda.</summary>
        Task ReemplazarSilenciadasAsync(string usuarioId, IReadOnlyCollection<TipoNotificacion> tipos);
    }
}
