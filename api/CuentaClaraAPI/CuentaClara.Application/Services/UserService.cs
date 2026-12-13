using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs;
using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Application.Registro;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>
    /// Usuarios, login y contraseñas. Cada usuario que no es Admin pertenece a un cliente y los administradores a
    /// ninguno (SPEC 09, A6); el login corta a los usuarios de un cliente suspendido o sin cliente (A4). Las
    /// modificaciones quedan en el registro de acciones (R1) después de que Identity las guarda. Cambiar o restablecer
    /// una contraseña le avisa al dueño de la cuenta (SPEC 11, N2) y el usuario edita su perfil en Mi cuenta (M3).
    /// </summary>
    public class UserService : IUserService
    {
        private static readonly IReadOnlyList<string> SinErrores = [];

        private readonly IUserRepository _userRepository;
        private readonly IRoleRepository _roleRepository;
        private readonly IJwtGenerator _jwtGenerator;
        private readonly IClienteRepository _clientes;
        private readonly IRegistroAcciones _registro;
        private readonly INotificador _notificador;

        public UserService(
            IUserRepository userRepository, IRoleRepository roleRepository, IJwtGenerator jwtGenerator,
            IClienteRepository clientes, IRegistroAcciones registro, INotificador notificador)
        {
            _userRepository = userRepository;
            _roleRepository = roleRepository;
            _jwtGenerator = jwtGenerator;
            _clientes = clientes;
            _registro = registro;
            _notificador = notificador;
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

            var (cliente, errorCliente) = await ValidarClienteAsync(roles, userDto.ClienteId);
            if (errorCliente != null)
                return (false, null, TipoError.Validacion, errorCliente, [errorCliente]);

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
                Roles = roles,
                ClienteId = userDto.ClienteId,
                ClienteNombre = cliente?.Nombre,
                ClienteAcento = cliente?.Acento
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

            await _registro.RegistrarAsync(TipoAccion.UsuarioCreado, user.Id,
                $"Usuario {user.UserName} ({NombreCompleto(user)}) creado{ConRoles(user.Roles)}.", ClienteDe(user));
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

            // El cliente siempre se aplica (SPEC 09, A6): Admin sin cliente y el resto con uno.
            var (cliente, errorCliente) = await ValidarClienteAsync(rolesNuevos, userDto.ClienteId);
            if (errorCliente != null)
                return (false, null, TipoError.Validacion, errorCliente, [errorCliente]);

            var cambios = new List<string>();
            if (user.ClienteId != userDto.ClienteId)
                cambios.Add($"cliente: {user.ClienteNombre ?? "(sin cliente)"} → {cliente?.Nombre ?? "(sin cliente)"}");
            if (!rolesActuales.OrderBy(r => r).SequenceEqual(rolesNuevos.OrderBy(r => r), StringComparer.OrdinalIgnoreCase))
                cambios.Add($"roles: {Lista(rolesActuales)} → {Lista(rolesNuevos)}");
            var clienteAnterior = ClienteDe(user);

            user.FirstName = userDto.FirstName?.Trim() ?? "";
            user.LastName = userDto.LastName?.Trim() ?? "";
            user.PhoneNumber = userDto.PhoneNumber?.Trim() ?? "";
            user.ImageUrl = userDto.ImageUrl?.Trim() ?? "";
            if (!string.IsNullOrWhiteSpace(userDto.Email))
                user.Email = userDto.Email.Trim();
            user.Roles = rolesNuevos;
            user.ClienteId = userDto.ClienteId;
            user.ClienteNombre = cliente?.Nombre;
            user.ClienteAcento = cliente?.Acento;

            var (actualizado, errores) = await _userRepository.UpdateAsync(user);
            if (!actualizado)
            {
                if (errores.Any(e => e.EsRepetido))
                    return Conflicto(MensajesAdministracion.UsuarioRepetido);

                return (false, null, TipoError.Validacion, MensajesAdministracion.UsuarioNoActualizado,
                    errores.Select(e => e.Descripcion).ToList());
            }

            // Si se lo cambió de cliente, la acción queda en el cliente nuevo (o en el anterior si quedó sin cliente).
            await _registro.RegistrarAsync(TipoAccion.UsuarioEditado, user.Id,
                $"Usuario {user.UserName} editado" + (cambios.Count > 0 ? $" ({string.Join("; ", cambios)})." : "."),
                user.ClienteId != null ? ClienteDe(user) : clienteAnterior);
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

            await _registro.RegistrarAsync(TipoAccion.UsuarioBorrado, user.Id,
                $"Usuario {user.UserName} ({NombreCompleto(user)}) borrado.", ClienteDe(user));
            return (true, TipoError.Ninguno, null);
        }

        public async Task<((bool Success, UserDto? User, string? ErrorMessage, string? Codigo) result, string? Token)> LoginAsync(LoginDto loginDto)
        {
            var user = await _userRepository.GetByUsernameAsync(loginDto.UserName);
            if (user == null)
                return ((false, null, "Usuario no encontrado", null), null);

            var isPasswordValid = await _userRepository.CheckPasswordAsync(user, loginDto.Password);
            if (!isPasswordValid)
                return ((false, null, "Contraseña incorrecta", null), null);

            // SPEC 09, A4: con la contraseña correcta, el cliente decide si entra (Admin no tiene cliente).
            if (!EsAdmin(user.Roles))
            {
                if (user.ClienteId == null)
                    return ((false, null, MensajesClientes.SinCliente, MensajesClientes.CodigoSinCliente), null);
                if (!user.ClienteActivo)
                    return ((false, null, MensajesClientes.Suspendido(user.ClienteNombre), MensajesClientes.CodigoClienteSuspendido), null);
            }

            var token = _jwtGenerator.CreateToken(user);

            var userDto= MapToDto(user);
            return ((true, userDto, null, null), token);
        }

        public async Task<(bool Success, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> CambiarClaveAsync(
            string idUsuario, CambiarClaveDto dto)
        {
            var user = string.IsNullOrEmpty(idUsuario) ? null : await _userRepository.GetByIdAsync(idUsuario);
            if (user == null)
                return (false, TipoError.NoEncontrado, MensajesAdministracion.UsuarioNoEncontrado, SinErrores);
            if (string.IsNullOrEmpty(dto?.ClaveNueva))
                return (false, TipoError.Validacion, MensajesClientes.ClaveNuevaObligatoria, [MensajesClientes.ClaveNuevaObligatoria]);
            if (!await _userRepository.CheckPasswordAsync(user, dto.ClaveActual ?? ""))
                return (false, TipoError.Validacion, MensajesClientes.ClaveActualIncorrecta, [MensajesClientes.ClaveActualIncorrecta]);

            var (cambiada, errores) = await _userRepository.CambiarClaveAsync(user.Id, dto.ClaveActual ?? "", dto.ClaveNueva);
            if (!cambiada)
                return (false, TipoError.Validacion, MensajesClientes.ClaveNoCambiada, errores.Select(e => e.Descripcion).ToList());

            await _registro.RegistrarAsync(TipoAccion.ClaveCambiada, user.Id, $"{user.UserName} cambió su contraseña.", ClienteDe(user));
            // Aviso de seguridad (SPEC 11, N2): Identity ya guardó la contraseña; si la notificación falla, solo queda en el log.
            await _notificador.ClaveCambiadaAsync(user.Id, porAdmin: false);
            return (true, TipoError.Ninguno, null, SinErrores);
        }

        public async Task<(bool Success, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> RestablecerClaveAsync(
            string id, RestablecerClaveDto dto)
        {
            var user = string.IsNullOrEmpty(id) ? null : await _userRepository.GetByIdAsync(id);
            if (user == null)
                return (false, TipoError.NoEncontrado, MensajesAdministracion.UsuarioNoEncontrado, SinErrores);
            if (string.IsNullOrEmpty(dto?.ClaveNueva))
                return (false, TipoError.Validacion, MensajesClientes.ClaveNuevaObligatoria, [MensajesClientes.ClaveNuevaObligatoria]);

            var (restablecida, errores) = await _userRepository.RestablecerClaveAsync(user.Id, dto.ClaveNueva);
            if (!restablecida)
                return (false, TipoError.Validacion, MensajesClientes.ClaveNoCambiada, errores.Select(e => e.Descripcion).ToList());

            await _registro.RegistrarAsync(TipoAccion.ClaveRestablecida, user.Id, $"Contraseña de {user.UserName} restablecida.", ClienteDe(user));
            await _notificador.ClaveCambiadaAsync(user.Id, porAdmin: true);
            return (true, TipoError.Ninguno, null, SinErrores);
        }

        public async Task<(bool Success, UserDto? User, TipoError Error, string? ErrorMessage, IReadOnlyList<string> Errores)> ActualizarPerfilAsync(
            string idUsuario, ActualizarPerfilDto dto)
        {
            var user = string.IsNullOrEmpty(idUsuario) ? null : await _userRepository.GetByIdAsync(idUsuario);
            if (user == null)
                return (false, null, TipoError.NoEncontrado, MensajesAdministracion.UsuarioNoEncontrado, SinErrores);

            // Las mismas reglas que UpdateUserDto (el controlador ya las aplica con el modelo): nombre y apellido obligatorios.
            var firstName = dto?.FirstName?.Trim() ?? "";
            var lastName = dto?.LastName?.Trim() ?? "";
            if (firstName.Length == 0)
                return (false, null, TipoError.Validacion, MensajesAdministracion.NombreObligatorio, [MensajesAdministracion.NombreObligatorio]);
            if (lastName.Length == 0)
                return (false, null, TipoError.Validacion, MensajesAdministracion.ApellidoObligatorio, [MensajesAdministracion.ApellidoObligatorio]);
            var phoneNumber = dto!.PhoneNumber?.Trim() ?? "";
            var imageUrl = dto.ImageUrl?.Trim() ?? "";

            var cambios = new List<string>();
            if (user.FirstName != firstName) cambios.Add("nombre");
            if (user.LastName != lastName) cambios.Add("apellido");
            if ((user.PhoneNumber ?? "") != phoneNumber) cambios.Add("teléfono");
            if ((user.ImageUrl ?? "") != imageUrl) cambios.Add("foto");
            if (cambios.Count == 0)
                return (true, MapToDto(user), TipoError.Ninguno, null, SinErrores);

            var (actualizado, errores) = await _userRepository.ActualizarPerfilAsync(user.Id, firstName, lastName, phoneNumber, imageUrl);
            if (!actualizado)
                return (false, null, TipoError.Validacion, MensajesAdministracion.UsuarioNoActualizado,
                    errores.Select(e => e.Descripcion).ToList());

            user.FirstName = firstName;
            user.LastName = lastName;
            user.PhoneNumber = phoneNumber;
            user.ImageUrl = imageUrl;
            await _registro.RegistrarAsync(TipoAccion.PerfilEditado, user.Id,
                $"{user.UserName} editó su perfil ({string.Join(", ", cambios)}).", ClienteDe(user));
            return (true, MapToDto(user), TipoError.Ninguno, null, SinErrores);
        }

        public async Task<(bool Success, AparienciaDto? Apariencia, TipoError Error, string? ErrorMessage)> GuardarAparienciaAsync(
            string idUsuario, AparienciaDto dto)
        {
            // JsonStringEnumConverter rechaza un texto desconocido ("Rosa") al leer el body, pero acepta números: un
            // número que no es un valor del enum se rechaza acá.
            if (dto == null || !Enum.IsDefined(dto.Modo) || (dto.Acento is { } acento && !Enum.IsDefined(acento)))
                return (false, null, TipoError.Validacion, MensajesAdministracion.AparienciaNoValida);

            var user = string.IsNullOrEmpty(idUsuario) ? null : await _userRepository.GetByIdAsync(idUsuario);
            if (user == null)
                return (false, null, TipoError.NoEncontrado, MensajesAdministracion.UsuarioNoEncontrado);

            var guardada = new AparienciaDto { Modo = dto.Modo, Acento = dto.Acento, AltoContraste = dto.AltoContraste };
            if (user.AparienciaModo == guardada.Modo
                && user.AparienciaAcento == guardada.Acento
                && user.AparienciaAltoContraste == guardada.AltoContraste)
            {
                return (true, guardada, TipoError.Ninguno, null);
            }

            // Es una preferencia personal, no un dato del cliente: no va al registro de acciones (SPEC 12, E2).
            var (actualizado, _) = await _userRepository.GuardarAparienciaAsync(
                user.Id, guardada.Modo, guardada.Acento, guardada.AltoContraste);
            if (!actualizado)
                return (false, null, TipoError.Validacion, MensajesAdministracion.AparienciaNoGuardada);

            return (true, guardada, TipoError.Ninguno, null);
        }

        // Login, /me, listado y detalle devuelven el mismo UserDto, con la imagen y los roles (SPEC 06), y la
        // apariencia y el color del cliente (SPEC 12, E3).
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
                ClienteId = user.ClienteId,
                ClienteNombre = user.ClienteNombre,
                ClienteAcento = user.ClienteAcento,
                Apariencia = user.AparienciaModo is { } modo
                    ? new AparienciaDto { Modo = modo, Acento = user.AparienciaAcento, AltoContraste = user.AparienciaAltoContraste }
                    : null,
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

        /// <summary>
        /// Regla de SPEC 09, A6: con Admin no hay cliente; sin Admin el cliente es obligatorio y tiene que existir.
        /// Devuelve el cliente (su nombre y su color, SPEC 12, E3) o el mensaje del error (400).
        /// </summary>
        private async Task<(Cliente? Cliente, string? Error)> ValidarClienteAsync(IEnumerable<string> roles, Guid? clienteId)
        {
            if (EsAdmin(roles))
                return clienteId == null ? (null, null) : (null, MensajesClientes.AdminSinCliente);
            if (clienteId is not { } id)
                return (null, MensajesClientes.ElegiClienteDelUsuario);

            var cliente = await _clientes.ObtenerAsync(id);
            return cliente == null ? (null, MensajesClientes.ClienteElegidoInexistente) : (cliente, null);
        }

        private static ClienteAfectado ClienteDe(ApplicationUser user) =>
            user.ClienteId == null ? ClienteAfectado.Ninguno : new ClienteAfectado(user.ClienteId, user.ClienteNombre);

        private static string NombreCompleto(ApplicationUser user) => $"{user.FirstName} {user.LastName}".Trim();

        private static string ConRoles(IEnumerable<string>? roles) =>
            roles?.Count() switch
            {
                null or 0 => " sin roles",
                1 => $" con el rol {Lista(roles)}",
                _ => $" con los roles {Lista(roles)}"
            };

        private static string Lista(IEnumerable<string> roles) =>
            roles.Any() ? string.Join(", ", roles.OrderBy(r => r)) : "(sin roles)";

        private static bool EsAdmin(IEnumerable<string>? roles) =>
            roles?.Any(r => string.Equals(r, NombresRoles.Admin, StringComparison.OrdinalIgnoreCase)) == true;

        /// <summary>Los Id son GUID en texto: SQL Server los compara sin distinguir mayúsculas, así que acá también.</summary>
        private static bool EsElMismo(string id, string? idUsuarioActual) =>
            !string.IsNullOrEmpty(idUsuarioActual) && string.Equals(id, idUsuarioActual, StringComparison.OrdinalIgnoreCase);
    }
}
