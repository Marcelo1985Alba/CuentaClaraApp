using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs;
using CuentaClara.Application.Interfaces;
using CuentaClara.Infrastructure.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.IdentityModel.Tokens.Jwt;

namespace CuentaClara.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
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

        [HttpGet]
        [Authorize] //(Roles = "Admin")
        public async Task<IActionResult> GetAll()
        {
            var result = await _userService.GetAllAsync();
            return this.OkResult(result.Users, "Usuarios obtenidos correctamente");
        }

        [HttpGet("{id}")]
        [Authorize]
        public async Task<IActionResult> GetById(string id)
        {
            var result = await _userService.GetByIdAsync(id);
            if (!result.Success) return this.NotFoundResult(result.ErrorMessage);

            return this.OkResult(result.userDtoDetails);
        }

        [HttpPost("register")]
        [AllowAnonymous]
        public async Task<IActionResult> Register(CreateUserDto createUserDto)
        {
            var result = await _userService.CreateAsync(createUserDto);

            if (!result.Success) return this.BadRequestResult("Error al registrar el usuario");

            return this.CreatedResult("GetById", result.UserId, createUserDto);
            //return CreatedAtAction(nameof(GetById), new { id = result.UserId }, null);
        }

        [HttpPost("login")]
        [AllowAnonymous]
        public async Task<IActionResult> Login(LoginDto loginDto)
        {
                var result = await _userService.LoginAsync(loginDto);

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


        [HttpGet("UserLoggedIn")]
        [Authorize]
        public IActionResult GetUserLoggedIn()
        {
            var token = Request.Cookies["AuthToken"];

            if (string.IsNullOrEmpty(token))
                return this.UnauthorizedResult("Credenciales inválidas");


            return this.OkResult(new UserDto());

            //return Ok(new { Message = "Bienvenido!", Token = token });
        }

        [HttpGet("debug-auth")]
        public IActionResult DebugAuth()
        {
            var token = Request.Cookies["AuthToken"];
            var cookieExists = !string.IsNullOrEmpty(token);
            var isAuthenticated = User.Identity?.IsAuthenticated ?? false;
            var username = User.Identity?.Name;

            // Intentar decodificar el token manualmente
            object tokenDetails = "No se pudo decodificar";
            if (cookieExists)
            {
                try
                {
                    var handler = new JwtSecurityTokenHandler();
                    var jwtToken = handler.ReadJwtToken(token);
                    tokenDetails = new
                    {
                        jwtToken.ValidFrom,
                        jwtToken.ValidTo,
                        jwtToken.Issuer,
                        Audience = jwtToken.Audiences.FirstOrDefault()
                    };
                }
                catch (Exception ex)
                {
                    tokenDetails = $"Error: {ex.Message}";
                }
            }

            return Ok(new
            {
                CookieExists = cookieExists,
                IsAuthenticated = isAuthenticated,
                Username = username,
                TokenDetails = tokenDetails,
                CurrentTime = DateTime.UtcNow // Para comparar con las fechas del token
            });
        }



        [HttpPut("{id}")]
        [Authorize]
        public async Task<IActionResult> Update(string id, UpdateUserDto updateUserDto)
        {
            var result = await _userService.UpdateAsync(id, updateUserDto);

            if (!result.Success) return  this.NotFoundResult($"Usuario con ID {id} no encontrado");

            return this.OkResult();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> Delete(string id)
        {
            var result = await _userService.DeleteAsync(id);

            if (!result.Success) return this.NotFoundResult($"Usuario con ID {id} no encontrado");

            return this.NoContent();
        }
    }
}
