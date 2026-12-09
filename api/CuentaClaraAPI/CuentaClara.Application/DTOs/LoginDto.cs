namespace CuentaClara.Application.DTOs
{
    public class LoginDto
    {
        public string UserName { get; set; } = null!;
        public string Password { get; set; } = null!;

        /// <summary>
        /// "Recordarme" (SPEC 05): false (default) → cookie de sesión, que el navegador borra al cerrarse;
        /// true → la cookie dura JwtSettings:DurationInMinutes. La duración del JWT no cambia.
        /// </summary>
        public bool RememberMe { get; set; }
    }
}
