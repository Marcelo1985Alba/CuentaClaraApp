namespace CuentaClara.Domain.Entities.Notificaciones
{
    /// <summary>
    /// Un tipo que el usuario no quiere recibir como push (SPEC 11, E4). Solo afecta al push: en la campana se ven
    /// todas. ClaveCambiada no se puede silenciar. Clave (UsuarioId, Tipo); FK a Users (ON DELETE CASCADE).
    /// </summary>
    public class NotificacionSilenciada
    {
        public string UsuarioId { get; set; } = null!;
        public TipoNotificacion Tipo { get; set; }
    }
}
