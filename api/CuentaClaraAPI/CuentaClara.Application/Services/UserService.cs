using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs;
using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    public class UserService : IUserService
    {
        private static readonly IReadOnlyList<string> SinErrores = [];

        private readonly IUserRepository _userRepository;
        private readonly IRoleRepository _roleRepository;
        private readonly IJwtGenerator _jwtGenerator;

        public UserService(IUserRepository userRepository, IRoleRepository roleRepository, IJwtGenerator jwtGenerator)
        {
            _userRepository = userRepository;
            _roleRepository = roleRepository;
            _jwtGenerator = jwtGenerator;
        }

        public async Task<(bool Success, UserDto? User, string? ErrorMessage)> GetByIdAsync(string id)
        {
            if (string.IsNullOrEmpty(id))
                return (false, null, "El id de usuario es requerido");

            var user = await _userRepository.GetByIdAsync(id);

            if (user == null)
                return (false, null, "Usuario no encontrado");

            return (true, MapToDto(user), null);
        }

        public async Task<(bool Success, UserDto?, string? ErrorMessage)> GetByEmailAsync(string email)
        {
            if (string.IsNullOrEmpty(email))
                return (false, null, "El email de usuario es requerido");

            var user = await _userRepository.GetByEmailAsync(email);

            if (user == null)
                return (false, null, "Usuario no encontrado");

            return (true, MapToDto(user), null);
        }

        public async Task<(bool Success, Pagina<UserDto> Pagina, string? ErrorMessage)> ListarAsync(ConsultaUsuarios consulta)
        {
            ArgumentNullException.ThrowIfNull(consulta);

            // Lanza ArgumentException (400 en ErrorHandlerMiddleware) si el paginado o el orden no son válidos.
            var criterio = consulta.Criterio();
            var (usuarios, total) = await _userRepository.ListarAsync(consulta.Filtro(), criterio);

            return (true, new Pagina<UserDto> { Items = usuarios.Select(MapToDto).ToList(), Total = total }, null);
        }

        public async Task<(bool Success, UserDto? User, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> CreateAsync(
            CreateUserDto userDto)
        {
            ArgumentNullException.ThrowIfNull(userDto);

            var (roles, errorRoles) = await ResolverRolesAsync(userDto.Roles);
            if (errorRoles != null)
                return (false, null, TipoError.Validacion, errorRoles, [errorRoles]);

            var userName = userDto.UserName?.Trim() ?? "";
            var email = userDto.Email?.Trim() ?? "";
            if ((userName.Length > 0 && await _userRepository.GetByUsernameAsync(userName) != null)
                || (email.Length > 0 && await _userRepository.GetByEmailAsync(email) != null))
            {
                return (false, null, TipoError.Conflicto, MensajesAdministracion.UsuarioRepetido, [MensajesAdministracion.UsuarioRepetido]);
            }

            var user = new ApplicationUser
            {
                UserName = userName,
                Email = email,
                FirstName = userDto.FirstName?.Trim() ?? "",
                LastName = userDto.LastName?.Trim() ?? "",
                PhoneNumber = userDto.PhoneNumber?.Trim() ?? "",
                ImageUrl = userDto.ImageUrl?.Trim() ?? "",
                Roles = roles
            };

            var (creado, errores) = await _userRepository.CreateAsync(user, userDto.Password ?? "");
            if (!creado)
            {
                // Repetido entre el control y el alta (otra petición): 409 como el control.
                if (errores.Any(e => e.EsRepetido))
                    return (false, null, TipoError.Conflicto, MensajesAdministracion.UsuarioRepetido, [MensajesAdministracion.UsuarioRepetido]);

                return (false, null, TipoError.Validacion, MensajesAdministracion.UsuarioNoCreado,
                    errores.Select(e => e.Descripcion).ToList());
            }

            return (true, MapToDto(user), TipoError.Ninguno, null, SinErrores);
        }

        public async Task<(bool Success, UserDto? User, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> UpdateAsync(
            string id, UpdateUserDto userDto, string? idUsuarioActual)
        {
            ArgumentNullException.ThrowIfNull(userDto);

            var user = string.IsNullOrEmpty(id) ? null : await _userRepository.GetByIdAsync(id);
            if (user == null)
                return (false, null, TipoError.NoEncontrado, MensajesAdministracion.UsuarioNoEncontrado, SinErrores);

            // Sin "roles" en el body los roles no cambian; una lista (aunque esté vacía) es la que queda.
            var rolesActuales = user.Roles.ToList();
            var rolesNuevos = rolesActuales;
            if (userDto.Roles != null)
            {
                var (roles, errorRoles) = await ResolverRolesAsync(userDto.Roles);
                if (errorRoles != null)
                    return (false, null, TipoError.Validacion, errorRoles, [errorRoles]);
                rolesNuevos = roles;
            }

            // Protecciones de B7: nadie se quita Admin a sí mismo y siempre queda al menos un Admin.
            if (EsAdmin(rolesActuales) && !EsAdmin(rolesNuevos))
            {
                if (EsElMismo(user.Id, idUsuarioActual))
                    return Conflicto(MensajesAdministracion.NoPodesQuitarteAdmin);
                if (await _userRepository.ContarEnRolAsync(NombresRoles.Admin) <= 1)
                    return Conflicto(MensajesAdministracion.TieneQueQuedarUnAdmin);
            }

            user.FirstName = userDto.FirstName?.Trim() ?? "";
            user.LastName = userDto.LastName?.Trim() ?? "";
            user.PhoneNumber = userDto.PhoneNumber?.Trim() ?? "";
            user.ImageUrl = userDto.ImageUrl?.Trim() ?? "";
            if (!string.IsNullOrWhiteSpace(userDto.Email))
                user.Email = userDto.Email.Trim();
            user.Roles = rolesNuevos;

            var (actualizado, errores) = await _userRepository.UpdateAsync(user);
            if (!actualizado)
            {
                if (errores.Any(e => e.EsRepetido))
                    return Conflicto(MensajesAdministracion.UsuarioRepetido);

                return (false, null, TipoError.Validacion, MensajesAdministracion.UsuarioNoActualizado,
                    errores.Select(e => e.Descripcion).ToList());
            }

            return (true, MapToDto(user), TipoError.Ninguno, null, SinErrores);

            static (bool, UserDto?, TipoError, string?, IReadOnlyList<string>) Conflicto(string mensaje) =>
                (false, null, TipoError.Conflicto, mensaje, [mensaje]);
        }

        public async Task<(bool Success, TipoError Error, string? ErrorMessage)> DeleteAsync(string id, string? idUsuarioActual)
        {
            var user = string.IsNullOrEmpty(id) ? null : await _userRepository.GetByIdAsync(id);
            if (user == null)
                return (false, TipoError.NoEncontrado, MensajesAdministracion.UsuarioNoEncontrado);

            // Protecciones de B7.
            if (EsElMismo(user.Id, idUsuarioActual))
                return (false, TipoError.Conflicto, MensajesAdministracion.NoPodesBorrarteATiMismo);
            if (EsAdmin(user.Roles) && await _userRepository.ContarEnRolAsync(NombresRoles.Admin) <= 1)
                return (false, TipoError.Conflicto, MensajesAdministracion.TieneQueQuedarUnAdmin);

            if (!await _userRepository.DeleteAsync(user.Id))
                return (false, TipoError.Validacion, MensajesAdministracion.UsuarioNoBorrado);

            return (true, TipoError.Ninguno, null);
        }

        public async Task<((bool Success, UserDto? User, string? ErrorMessage) result, string? Token)> LoginAsync(LoginDto loginDto)
        {
            var user = await _userRepository.GetByUsernameAsync(loginDto.UserName);
            if (user == null)
                return ((false, null, "Usuario no encontrado"), null);

            var isPasswordValid = await _userRepository.CheckPasswordAsync(user, loginDto.Password);
            if (!isPasswordValid)
                return ((false, null, "Contraseña incorrecta"), null);

            var token = _jwtGenerator.CreateToken(user);

            var userDto= MapToDto(user);
            return ((true, userDto, null), token);
        }

        // Login, /me, listado y detalle devuelven el mismo UserDto, con la imagen y los roles (SPEC 06).
        private UserDto MapToDto(ApplicationUser user)
        {
            return new UserDto
            {
                Id = user.Id,
                UserName = user.UserName,
                Email = user.Email,
                FirstName = user.FirstName,
                LastName = user.LastName,
                PhoneNumber = user.PhoneNumber,
                ImageUrl = user.ImageUrl,
                Roles = user.Roles?.ToList() ?? new List<string>(),
            };
        }

        public async Task<(bool Success, string? ErrorMessage)> LogOutAsync(string token)
        {
            try
            {
                await Task.Run(() => _jwtGenerator.InvalidateToken(token));
                return (Success: true, ErrorMessage: null);
            }
            catch (Exception ex)
            {
                return (Success: false, ErrorMessage: ex.Message);
            }
        }

        // ---------- Ayudas ----------

        /// <summary>
        /// Los roles pedidos, sin repetir y con el nombre guardado (sin distinguir mayúsculas al buscarlos).
        /// Error si alguno no existe.
        /// </summary>
        private async Task<(List<string> Roles, string? Error)> ResolverRolesAsync(IEnumerable<string>? nombres)
        {
            var pedidos = (nombres ?? [])
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .Select(n => n.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
            if (pedidos.Count == 0)
                return ([], null);

            var existentes = (await _roleRepository.GetAllAsync())
                .Where(r => !string.IsNullOrEmpty(r?.Name))
                .Select(r => r.Name)
                .ToList();

            var roles = new List<string>(pedidos.Count);
            foreach (var pedido in pedidos)
            {
                var nombre = existentes.FirstOrDefault(e => string.Equals(e, pedido, StringComparison.OrdinalIgnoreCase));
                if (nombre == null)
                    return ([], MensajesAdministracion.RolInexistente(pedido));
                roles.Add(nombre);
            }
            return (roles, null);
        }

        private static bool EsAdmin(IEnumerable<string>? roles) =>
            roles?.Any(r => string.Equals(r, NombresRoles.Admin, StringComparison.OrdinalIgnoreCase)) == true;

        /// <summary>Los Id son GUID en texto: SQL Server los compara sin distinguir mayúsculas, así que acá también.</summary>
        private static bool EsElMismo(string id, string? idUsuarioActual) =>
            !string.IsNullOrEmpty(idUsuarioActual) && string.Equals(id, idUsuarioActual, StringComparison.OrdinalIgnoreCase);
    }
}
