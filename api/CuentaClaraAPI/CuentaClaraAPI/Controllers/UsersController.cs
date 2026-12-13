using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using CuentaClara.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace CuentaClara.API.Controllers
{
    /// <summary>
    /// Usuarios y sesión. Los permisos van en cada acción y no en la clase (SPEC 06, B3):
    /// ASP.NET Core exige a la vez el [Authorize] de la clase y el de la acción, así que con
    /// Admin en la clase /me también lo exigiría. Todo exige Admin salvo login y logout
    /// (anónimos) y me, PUT me, me/clave y PUT me/apariencia (cualquier usuario con sesión).
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [ModeloInvalidoComoApiResult]
    public class UsersController : ControllerBase
    {
        private const string AuthCookieName = "AuthToken";

        private readonly IUserService _userService;
        private readonly IConfiguration _configuration;

        public UsersController(IUserService userService, IConfiguration configuration)
        {
            _userService = userService;
            _configuration = configuration;
        }

        /// <summary>
        /// Opciones de la cookie de autenticación. Login y logout deben usar las mismas
        /// (Path, Secure, SameSite) para que el navegador reconozca y borre la misma cookie.
        /// </summary>
        private static CookieOptions AuthCookieOptions() => new CookieOptions
        {
            Path = "/",
            HttpOnly = true, // La cookie no será accesible desde JavaScript
            Secure = true,   // Solo se enviará en conexiones HTTPS
            SameSite = SameSiteMode.None, // Permite enviar cookies entre dominios distintos (CORS)
        };

        /// <summary>
        /// Usuarios paginados en el servidor (SPEC 07, B1 y B5): skip, take (1 a 200), orden (nombre, usuario o
        /// email, con "-" para descendente), busqueda y rol (Admin, Cliente, otro nombre de rol o sin-rol).
        /// Responde { items, total }, cada usuario con sus roles.
        /// </summary>
        [HttpGet]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> GetAll([FromQuery] ConsultaUsuarios consulta)
        {
            var result = await _userService.ListarAsync(consulta);
            return this.OkResult(result.Pagina, "Usuarios obtenidos correctamente");
        }

        /// <summary>
        /// Usuario de la sesión (SPEC 06, B2), con cualquier rol. Los datos salen de la base,
        /// buscando por el claim NameId del token; los roles salen de los claims de rol del
        /// token, que son los que la API aplica (un cambio de roles en la base recién se ve
        /// al volver a iniciar sesión). La ruta literal "me" tiene prioridad sobre "{id}".
        /// </summary>
        [HttpGet("me")]
        [Authorize]
        public async Task<IActionResult> Me()
        {
            var id = IdUsuarioActual();
            if (string.IsNullOrEmpty(id)) return this.UnauthorizedResult("Sesión inválida");

            var result = await _userService.GetByIdAsync(id);
            if (!result.Success || result.User == null) return this.UnauthorizedResult("Sesión inválida");

            var usuario = result.User;
            usuario.Roles = User.FindAll(ClaimTypes.Role)
                .Select(c => c.Value)
                .Distinct()
                .ToList();

            return this.OkResult(usuario, "Usuario de la sesión obtenido correctamente");
        }

        /// <summary>
        /// Mi cuenta (SPEC 11, M3): el usuario de la sesión, con cualquier rol, edita su nombre, apellido, teléfono y
        /// foto. Usuario, email, roles y cliente no vienen en el DTO: los cambia solo el Admin. Devuelve el UserDto
        /// con los roles del token, como /me, y deja PerfilEditado en el registro. La ruta literal "me" gana a "{id}".
        /// </summary>
        [HttpPut("me")]
        [Authorize]
        public async Task<IActionResult> ActualizarPerfil([FromBody] ActualizarPerfilDto dto)
        {
            var id = IdUsuarioActual();
            if (string.IsNullOrEmpty(id)) return this.UnauthorizedResult("Sesión inválida");

            var result = await _userService.ActualizarPerfilAsync(id, dto);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage, result.Errores);

            var usuario = result.User!;
            usuario.Roles = User.FindAll(ClaimTypes.Role)
                .Select(c => c.Value)
                .Distinct()
                .ToList();

            return this.OkResult(usuario, "Perfil actualizado correctamente.");
        }

        /// <summary>
        /// Apariencia de la cuenta (SPEC 12, E2): el usuario de la sesión, con cualquier rol, guarda modo, acento y alto
        /// contraste. Siempre es el del token (claim NameId): no hay forma de guardar la de otro usuario. 200 con la
        /// apariencia guardada; 400 sin "modo" o con un valor de enum que no existe (lo responde ModeloInvalidoComoApiResult
        /// al leer el body, o el servicio si llega un número). No deja nada en el registro de acciones.
        /// </summary>
        [HttpPut("me/apariencia")]
        [Authorize]
        public async Task<IActionResult> GuardarApariencia([FromBody] AparienciaDto dto)
        {
            var id = IdUsuarioActual();
            if (string.IsNullOrEmpty(id)) return this.UnauthorizedResult("Sesión inválida");

            var result = await _userService.GuardarAparienciaAsync(id, dto);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage);

            return this.OkResult(result.Apariencia, "Apariencia guardada.");
        }

        /// <summary>
        /// El usuario de la sesión cambia su contraseña (SPEC 09, K1), con cualquier rol. 400 si la actual no es
        /// correcta o si la nueva no cumple las reglas (errores de Identity en español). La sesión sigue abierta.
        /// </summary>
        [HttpPost("me/clave")]
        [Authorize]
        public async Task<IActionResult> CambiarClave([FromBody] CambiarClaveDto dto)
        {
            var id = IdUsuarioActual();
            if (string.IsNullOrEmpty(id)) return this.UnauthorizedResult("Sesión inválida");

            var result = await _userService.CambiarClaveAsync(id, dto);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage, result.Errores);

            return this.OkResult("Contraseña cambiada correctamente.");
        }

        /// <summary>El Admin pone una contraseña nueva a un usuario (SPEC 09, K2). 404 si no existe; 400 si no cumple las reglas.</summary>
        [HttpPost("{id}/clave")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> RestablecerClave(string id, [FromBody] RestablecerClaveDto dto)
        {
            var result = await _userService.RestablecerClaveAsync(id, dto);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage, result.Errores);

            return this.OkResult("Contraseña restablecida correctamente.");
        }

        [HttpGet("{id}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> GetById(string id)
        {
            var result = await _userService.GetByIdAsync(id);
            if (!result.Success) return this.NotFoundResult(result.ErrorMessage);

            return this.OkResult(result.User);
        }

        /// <summary>
        /// Alta por administrador (SPEC 06: ya no es anónimo; SPEC 07, B6): 200 con el UserDto y sus roles.
        /// 400 con errors (en español) ante un rol inexistente o los errores de Identity; 409 si el nombre de
        /// usuario o el email ya existen.
        /// </summary>
        [HttpPost("register")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Register(CreateUserDto createUserDto)
        {
            var result = await _userService.CreateAsync(createUserDto);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage, result.Errores);

            return this.OkResult(result.User, "Usuario creado correctamente");
        }

        [HttpPost("login")]
        [AllowAnonymous]
        public async Task<IActionResult> Login(LoginDto loginDto)
        {
                var result = await _userService.LoginAsync(loginDto);

            // SPEC 09, A4: contraseña correcta pero el cliente no lo deja entrar (suspendido o sin cliente).
            if (result.result.Codigo is { } codigo) return this.ForbiddenResult(result.result.ErrorMessage!, codigo);
            if (!result.result.Success) return this.UnauthorizedResult("Credenciales inválidas");

            var cookieOptions = AuthCookieOptions();
            // "Recordarme" (SPEC 05): con RememberMe la cookie dura lo mismo que el JWT
            // (JwtSettings:DurationInMinutes); sin él es una cookie de sesión (sin Expires),
            // que el navegador borra al cerrarse. El token vence igual a los DurationInMinutes.
            if (loginDto.RememberMe)
            {
                cookieOptions.Expires = DateTime.UtcNow.AddMinutes(JwtGenerator.GetDurationInMinutes(_configuration));
            }

            Response.Cookies.Append(AuthCookieName, result.Token, cookieOptions);

            //result.result.User.Token = result.Token;
            return this.OkResult(result.result.User, "Inicio de sesión exitoso");
        }

        [HttpPost("logout")]
        [AllowAnonymous]
        public async Task<IActionResult> Logout()
        {
            try
            {
                // 1. Obtener el token de la cookie
                var token = Request.Cookies[AuthCookieName];

                // 2. Invalidar el token en el sistema (hoy InvalidateToken no mantiene lista negra)
                if (!string.IsNullOrEmpty(token))
                {
                    await _userService.LogOutAsync(token);
                }

                // 3. Borrar la cookie con las mismas opciones con que se creó en el login
                Response.Cookies.Delete(AuthCookieName, AuthCookieOptions());

                return Ok(new { success = true, message = "Logout exitoso" });
            }
            catch (Exception)
            {
                return BadRequest(new { success = false, message = "Error en logout" });
            }
        }


        /// <summary>
        /// Edición (SPEC 07, B7): 200 con el UserDto. Sin "roles" en el body los roles no cambian; con una lista,
        /// quedan esos. 409 si el usuario de la sesión se quita Admin o si no queda ningún Admin; 404 si no existe.
        /// </summary>
        [HttpPut("{id}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Update(string id, UpdateUserDto updateUserDto)
        {
            var result = await _userService.UpdateAsync(id, updateUserDto, IdUsuarioActual());
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage, result.Errores);

            return this.OkResult(result.User, "Usuario actualizado correctamente");
        }

        /// <summary>Borrado (SPEC 07, B7): 204. 409 sobre el usuario de la sesión o si no queda ningún Admin; 404 si no existe.</summary>
        [HttpDelete("{id}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Delete(string id)
        {
            var result = await _userService.DeleteAsync(id, IdUsuarioActual());
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage);

            return this.NoContent();
        }

        /// <summary>
        /// Id del usuario de la sesión (claim NameId del JWT). JwtBearer mapea "nameid" a ClaimTypes.NameIdentifier;
        /// se acepta también "nameid" por si algún día se desactiva MapInboundClaims.
        /// </summary>
        private string? IdUsuarioActual() =>
            User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.NameId);
    }
}
