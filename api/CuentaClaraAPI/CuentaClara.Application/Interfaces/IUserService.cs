using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs;
using CuentaClara.Application.DTOs.Comun;

namespace CuentaClara.Application.Interfaces
{
    public interface IUserService
    {
        Task<(bool Success, UserDto? User, string? ErrorMessage)> GetByIdAsync(string id);
        Task<(bool Success, UserDto?, string? ErrorMessage)> GetByEmailAsync(string email);

        /// <summary>
        /// Una página de usuarios con sus roles (SPEC 07, B5). Lanza ArgumentException (400) si skip, take u orden
        /// no son válidos.
        /// </summary>
        Task<(bool Success, Pagina<UserDto> Pagina, string? ErrorMessage)> ListarAsync(ConsultaUsuarios consulta);

        /// <summary>
        /// Alta con roles (SPEC 07, B6). Error Validacion (400): rol inexistente o errores de Identity en Errores.
        /// Conflicto (409): el nombre de usuario o el email ya existen. Si sale bien, el usuario con sus roles.
        /// </summary>
        Task<(bool Success, UserDto? User, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> CreateAsync(
            CreateUserDto userDto);

        /// <summary>
        /// Edición con las protecciones de B7: idUsuarioActual (claim NameId) no puede quitarse Admin, y no puede
        /// quedar ningún Admin. NoEncontrado (404), Validacion (400), Conflicto (409).
        /// </summary>
        Task<(bool Success, UserDto? User, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> UpdateAsync(
            string id, UpdateUserDto userDto, string? idUsuarioActual);

        /// <summary>
        /// Borrado con las protecciones de B7: idUsuarioActual no puede borrarse a sí mismo, y no puede quedar
        /// ningún Admin. NoEncontrado (404), Validacion (400), Conflicto (409).
        /// </summary>
        Task<(bool Success, TipoError Error, string? ErrorMessage)> DeleteAsync(string id, string? idUsuarioActual);

        /// <summary>
        /// Codigo (SPEC 09, A4) es "sin-cliente" o "cliente-suspendido" cuando la contraseña es correcta pero el
        /// usuario no puede entrar por su cliente: el controlador responde 403.
        /// </summary>
        Task<((bool Success, UserDto? User, string? ErrorMessage, string? Codigo) result, string? Token)> LoginAsync(LoginDto loginDto);

        /// <summary>Cambia la contraseña del usuario de la sesión (SPEC 09, K1).</summary>
        Task<(bool Success, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> CambiarClaveAsync(
            string idUsuario, CambiarClaveDto dto);

        /// <summary>El Admin pone una contraseña nueva a un usuario (SPEC 09, K2).</summary>
        Task<(bool Success, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> RestablecerClaveAsync(
            string id, RestablecerClaveDto dto);

        /// <summary>
        /// Mi cuenta (SPEC 11, M3): el usuario de la sesión cambia su nombre, apellido, teléfono y foto (nada más).
        /// NoEncontrado (404), Validacion (400). Si algo cambió, deja PerfilEditado en el registro.
        /// </summary>
        Task<(bool Success, UserDto? User, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> ActualizarPerfilAsync(
            string idUsuario, ActualizarPerfilDto dto);

        /// <summary>
        /// Apariencia de la cuenta (SPEC 12, E2): el usuario de la sesión guarda modo, acento y alto contraste.
        /// NoEncontrado (404); Validacion (400) si un enum trae un valor que no existe. No deja nada en el registro.
        /// </summary>
        Task<(bool Success, AparienciaDto? Apariencia, TipoError Error, string? ErrorMessage)> GuardarAparienciaAsync(
            string idUsuario, AparienciaDto dto);
        Task<(bool Success, string? ErrorMessage)> LogOutAsync(string token);
    }
}
