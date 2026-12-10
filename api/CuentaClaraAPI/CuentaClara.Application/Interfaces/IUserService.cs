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

        Task<((bool Success, UserDto? User, string? ErrorMessage) result, string? Token)> LoginAsync(LoginDto loginDto);
        Task<(bool Success, string? ErrorMessage)> LogOutAsync(string token);
    }
}
