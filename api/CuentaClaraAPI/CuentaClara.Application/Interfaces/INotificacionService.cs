using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Notificaciones;

namespace CuentaClara.Application.Interfaces
{
    /// <summary>
    /// Campana de notificaciones y anuncios (SPEC 11, N3). Todo se filtra por el usuario de la sesión (claim NameId):
    /// un Admin ve las suyas con cualquier cliente elegido.
    /// </summary>
    public interface INotificacionService
    {
        /// <summary>Una página de la más nueva a la más vieja, con el total y las no leídas. Validacion (400) si skip o take no valen.</summary>
        Task<(bool Success, PaginaNotificacionesDto? Pagina, TipoError Error, string? ErrorMessage)> ListarAsync(
            string usuarioId, ConsultaNotificaciones consulta);

        Task<int> ContarNoLeidasAsync(string usuarioId);

        /// <summary>Marca como leída (también si ya lo estaba). NoEncontrado (404) si no existe o es de otro usuario.</summary>
        Task<(bool Success, TipoError Error, string? ErrorMessage)> MarcarLeidaAsync(string usuarioId, long id);

        /// <summary>Marca todas como leídas y devuelve cuántas marcó.</summary>
        Task<int> MarcarTodasLeidasAsync(string usuarioId);

        /// <summary>
        /// Anuncio de un Admin (solo Admin, lo controla el controlador). Validacion (400): título de 1 a 80 o mensaje de
        /// 1 a 500. NoEncontrado (404): el cliente no existe. Conflicto (409): el cliente está suspendido. Deja
        /// AnuncioEnviado en el registro, en el mismo SaveChanges. Devuelve la cantidad de destinatarios.
        /// </summary>
        Task<(bool Success, int Destinatarios, TipoError Error, string? ErrorMessage)> EnviarAnuncioAsync(NuevoAnuncioDto dto);
    }
}
