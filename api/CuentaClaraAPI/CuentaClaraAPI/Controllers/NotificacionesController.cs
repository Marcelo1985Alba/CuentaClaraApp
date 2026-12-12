using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs.Notificaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Controllers
{
    /// <summary>
    /// Campana de notificaciones, anuncios del Admin y push (SPEC 11, N3 y E4). Los permisos van en cada acción, como en
    /// UsersController: todo pide sesión (cualquier rol) y los anuncios exigen Admin. Las notificaciones son del
    /// usuario de la sesión (claim NameId), con cualquier cliente elegido.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [ModeloInvalidoComoApiResult]
    public class NotificacionesController : ControllerBase
    {
        private readonly INotificacionService _notificaciones;
        private readonly ISuscripcionPushService _push;

        public NotificacionesController(INotificacionService notificaciones, ISuscripcionPushService push)
        {
            _notificaciones = notificaciones;
            _push = push;
        }

        /// <summary>
        /// Las del usuario, de la más nueva a la más vieja: skip (≥ 0) y take (1 a 50, 20 por defecto). Responde
        /// { items, total, noLeidas }; 400 si skip o take no valen.
        /// </summary>
        [HttpGet]
        [Authorize]
        public async Task<IActionResult> Listar([FromQuery] ConsultaNotificaciones consulta)
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            var resultado = await _notificaciones.ListarAsync(usuario, consulta);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(resultado.Pagina, "Notificaciones obtenidas correctamente.");
        }

        /// <summary>Contador de la campana (sondeo de 60 s): { cantidad }.</summary>
        [HttpGet("no-leidas")]
        [Authorize]
        public async Task<IActionResult> NoLeidas()
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            var cantidad = await _notificaciones.ContarNoLeidasAsync(usuario);
            return this.OkResult(new NoLeidasDto(cantidad), "No leídas obtenidas correctamente.");
        }

        /// <summary>200 también si ya estaba leída. 404 si no existe o es de otro usuario.</summary>
        [HttpPost("{id:long}/leida")]
        [Authorize]
        public async Task<IActionResult> MarcarLeida(long id)
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            var resultado = await _notificaciones.MarcarLeidaAsync(usuario, id);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult("Notificación marcada como leída.");
        }

        /// <summary>Marca todas como leídas: { marcadas }.</summary>
        [HttpPost("leidas")]
        [Authorize]
        public async Task<IActionResult> MarcarTodasLeidas()
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            var marcadas = await _notificaciones.MarcarTodasLeidasAsync(usuario);
            return this.OkResult(new MarcadasDto(marcadas), "Notificaciones marcadas como leídas.");
        }

        /// <summary>
        /// Anuncio del Admin: body { titulo, mensaje, clienteId } (clienteId null: todos los clientes activos).
        /// Responde { destinatarios }. 400 con el título o el mensaje vacíos o largos; 404 si el cliente no existe;
        /// 409 si está suspendido.
        /// </summary>
        [HttpPost("anuncios")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> EnviarAnuncio([FromBody] NuevoAnuncioDto dto)
        {
            var resultado = await _notificaciones.EnviarAnuncioAsync(dto);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(new AnuncioEnviadoDto(resultado.Destinatarios), "Anuncio enviado correctamente.");
        }

        /// <summary>{ pushHabilitado, clavePublica, silenciadas }.</summary>
        [HttpGet("preferencias")]
        [Authorize]
        public async Task<IActionResult> Preferencias()
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            return this.OkResult(await _push.PreferenciasAsync(usuario), "Preferencias obtenidas correctamente.");
        }

        /// <summary>Body { silenciadas }. Responde las preferencias guardadas; 400 si incluye ClaveCambiada.</summary>
        [HttpPut("preferencias")]
        [Authorize]
        public async Task<IActionResult> GuardarPreferencias([FromBody] GuardarPreferenciasDto dto)
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            var resultado = await _push.GuardarPreferenciasAsync(usuario, dto);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(resultado.Preferencias, "Preferencias guardadas correctamente.");
        }

        /// <summary>
        /// Body { endpoint, p256dh, auth, idioma }: crea o actualiza la suscripción del dispositivo y renueva su uso.
        /// 400 con el push apagado, un endpoint que no es https:// o de más de 2048 caracteres, o un idioma que no es
        /// es, en ni pt.
        /// </summary>
        [HttpPut("suscripciones")]
        [Authorize]
        public async Task<IActionResult> GuardarSuscripcion([FromBody] SuscripcionPushDto dto)
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            var resultado = await _push.GuardarSuscripcionAsync(usuario, dto);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult("Suscripción guardada correctamente.");
        }

        /// <summary>Body { endpoint }: borra la suscripción si es del usuario. 200 aunque no exista.</summary>
        [HttpPost("suscripciones/baja")]
        [Authorize]
        public async Task<IActionResult> DarDeBajaSuscripcion([FromBody] EndpointPushDto dto)
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            await _push.DarDeBajaAsync(usuario, dto);
            return this.OkResult("Suscripción dada de baja.");
        }

        /// <summary>
        /// Body { endpoint }: envía en el momento una notificación de prueba a esa suscripción, sin guardarla. 400 si
        /// el servicio push la rechaza o el push está apagado; 404 si no es una suscripción del usuario.
        /// </summary>
        [HttpPost("suscripciones/prueba")]
        [Authorize]
        public async Task<IActionResult> ProbarSuscripcion([FromBody] EndpointPushDto dto)
        {
            if (IdUsuarioActual() is not { } usuario) return this.UnauthorizedResult("Sesión inválida");

            var resultado = await _push.ProbarAsync(usuario, dto);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult("Notificación de prueba enviada.");
        }

        /// <summary>Id del usuario de la sesión (claim NameId del JWT), como en UsersController.</summary>
        private string? IdUsuarioActual()
        {
            var id = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.NameId);
            return string.IsNullOrEmpty(id) ? null : id;
        }
    }
}
