using System.Text;
using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Notificaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Application.Registro;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>
    /// Campana de notificaciones y anuncios del Admin (SPEC 11, N3). Las notificaciones son de un usuario: todo se
    /// filtra por el usuario de la sesión. El anuncio, sus notificaciones y AnuncioEnviado van en un solo SaveChanges.
    /// </summary>
    public class NotificacionService : INotificacionService
    {
        public const int LargoMaximoTitulo = 80;
        public const int LargoMaximoMensaje = 500;

        private readonly INotificacionRepository _notificaciones;
        private readonly INotificador _notificador;
        private readonly IClienteRepository _clientes;
        private readonly IRegistroAcciones _registro;

        public NotificacionService(
            INotificacionRepository notificaciones, INotificador notificador, IClienteRepository clientes, IRegistroAcciones registro)
        {
            _notificaciones = notificaciones;
            _notificador = notificador;
            _clientes = clientes;
            _registro = registro;
        }

        public async Task<(bool Success, PaginaNotificacionesDto? Pagina, TipoError Error, string? ErrorMessage)> ListarAsync(
            string usuarioId, ConsultaNotificaciones consulta)
        {
            ArgumentNullException.ThrowIfNull(consulta);
            if (consulta.Skip < 0)
                return (false, null, TipoError.Validacion, MensajesNotificaciones.SkipNegativo);
            if (consulta.Take < 1 || consulta.Take > ConsultaNotificaciones.TakeMaximo)
                return (false, null, TipoError.Validacion, MensajesNotificaciones.TakeFueraDeRango);

            var (items, total) = await _notificaciones.ListarAsync(usuarioId, consulta.Skip, consulta.Take);
            var noLeidas = await _notificaciones.ContarNoLeidasAsync(usuarioId);
            return (true, new PaginaNotificacionesDto
            {
                Items = items.Select(NotificacionDto.Desde).ToList(),
                Total = total,
                NoLeidas = noLeidas
            }, TipoError.Ninguno, null);
        }

        public Task<int> ContarNoLeidasAsync(string usuarioId) => _notificaciones.ContarNoLeidasAsync(usuarioId);

        public async Task<(bool Success, TipoError Error, string? ErrorMessage)> MarcarLeidaAsync(string usuarioId, long id)
        {
            return await _notificaciones.MarcarLeidaAsync(usuarioId, id, DateTime.UtcNow)
                ? (true, TipoError.Ninguno, null)
                : (false, TipoError.NoEncontrado, MensajesNotificaciones.NotificacionNoEncontrada);
        }

        public Task<int> MarcarTodasLeidasAsync(string usuarioId) => _notificaciones.MarcarTodasLeidasAsync(usuarioId, DateTime.UtcNow);

        public async Task<(bool Success, int Destinatarios, TipoError Error, string? ErrorMessage)> EnviarAnuncioAsync(NuevoAnuncioDto dto)
        {
            var titulo = Limpiar(dto?.Titulo, conSaltosDeLinea: false);
            var mensaje = Limpiar(dto?.Mensaje, conSaltosDeLinea: true);
            if (titulo.Length == 0)
                return (false, 0, TipoError.Validacion, MensajesNotificaciones.TituloObligatorio);
            if (titulo.Length > LargoMaximoTitulo)
                return (false, 0, TipoError.Validacion, MensajesNotificaciones.TituloLargo);
            if (mensaje.Length == 0)
                return (false, 0, TipoError.Validacion, MensajesNotificaciones.MensajeObligatorio);
            if (mensaje.Length > LargoMaximoMensaje)
                return (false, 0, TipoError.Validacion, MensajesNotificaciones.MensajeLargo);
            // Sin escapar las tildes entra siempre; solo un texto lleno de emojis o comillas podría pasarse de la columna.
            if (DatosNotificacionJson.Serializar(new DatosNotificacion { Titulo = titulo, Mensaje = mensaje }).Length > DatosNotificacionJson.LargoMaximo)
                return (false, 0, TipoError.Validacion, MensajesNotificaciones.AnuncioLargo);

            var afectado = ClienteAfectado.Ninguno;
            if (dto!.ClienteId is { } clienteId)
            {
                var cliente = await _clientes.ObtenerAsync(clienteId);
                if (cliente == null)
                    return (false, 0, TipoError.NoEncontrado, MensajesClientes.ClienteNoEncontrado);
                if (!cliente.Activo)
                    return (false, 0, TipoError.Conflicto, MensajesNotificaciones.ClienteSuspendido);
                afectado = new ClienteAfectado(cliente.Id, cliente.Nombre);
            }

            var destinatarios = await _notificador.AnuncioAsync(titulo, mensaje, dto.ClienteId);
            // Título y cantidad, sin el mensaje (N3).
            await _registro.AgregarAsync(TipoAccion.AnuncioEnviado, null,
                $"Anuncio \"{titulo}\" enviado a {Usuarios(destinatarios)} de " +
                (afectado.Id == null ? "todos los clientes activos." : $"{afectado.Nombre}."),
                afectado);
            await _notificaciones.GuardarAsync();

            return (true, destinatarios, TipoError.Ninguno, null);
        }

        private static string Usuarios(int cantidad) => cantidad == 1 ? "1 usuario" : $"{cantidad} usuarios";

        /// <summary>
        /// Sin espacios en los extremos ni caracteres de control. El mensaje conserva los saltos de línea (como \n);
        /// en el título se vuelven espacios.
        /// </summary>
        private static string Limpiar(string? texto, bool conSaltosDeLinea)
        {
            if (string.IsNullOrEmpty(texto))
                return "";

            var normalizado = texto.Replace("\r\n", "\n").Replace('\r', '\n');
            var limpio = new StringBuilder(normalizado.Length);
            foreach (var c in normalizado)
            {
                if (c == '\n')
                    limpio.Append(conSaltosDeLinea ? '\n' : ' ');
                else if (c == '\t')
                    limpio.Append(' ');
                else if (!char.IsControl(c))
                    limpio.Append(c);
            }
            return limpio.ToString().Trim();
        }
    }
}
