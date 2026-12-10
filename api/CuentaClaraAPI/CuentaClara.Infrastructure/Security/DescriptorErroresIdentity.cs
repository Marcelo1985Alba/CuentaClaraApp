using Microsoft.AspNetCore.Identity;

namespace CuentaClara.Infrastructure.Security
{
    /// <summary>
    /// Mensajes de error de Identity en español, con voseo (SPEC 07, B6). Se registra en Program.cs con
    /// AddErrorDescriber, así que los usan UserManager y RoleManager en el alta, la edición y los roles.
    /// Los códigos (Code) quedan los de Identity: el servicio responde 409 ante DuplicateUserName y DuplicateEmail.
    /// </summary>
    public class DescriptorErroresIdentity : IdentityErrorDescriber
    {
        public override IdentityError DefaultError() =>
            Error(nameof(DefaultError), "Ocurrió un error inesperado.");

        public override IdentityError ConcurrencyFailure() =>
            Error(nameof(ConcurrencyFailure), "Alguien más modificó estos datos al mismo tiempo. Volvé a cargarlos e intentá de nuevo.");

        public override IdentityError PasswordMismatch() =>
            Error(nameof(PasswordMismatch), "La contraseña es incorrecta.");

        public override IdentityError InvalidToken() =>
            Error(nameof(InvalidToken), "El token no es válido.");

        public override IdentityError RecoveryCodeRedemptionFailed() =>
            Error(nameof(RecoveryCodeRedemptionFailed), "El código de recuperación no es válido.");

        public override IdentityError LoginAlreadyAssociated() =>
            Error(nameof(LoginAlreadyAssociated), "Ya hay un usuario asociado a ese inicio de sesión.");

        public override IdentityError InvalidUserName(string? userName) =>
            Error(nameof(InvalidUserName),
                $"El nombre de usuario '{userName}' no es válido: usá solo letras sin tildes, números y los caracteres - . _ @ +.");

        public override IdentityError InvalidEmail(string? email) =>
            Error(nameof(InvalidEmail), $"El email '{email}' no es válido.");

        public override IdentityError DuplicateUserName(string userName) =>
            Error(nameof(DuplicateUserName), $"Ya existe un usuario con el nombre de usuario '{userName}'.");

        public override IdentityError DuplicateEmail(string email) =>
            Error(nameof(DuplicateEmail), $"Ya existe un usuario con el email '{email}'.");

        public override IdentityError InvalidRoleName(string? role) =>
            Error(nameof(InvalidRoleName), $"El nombre de rol '{role}' no es válido.");

        public override IdentityError DuplicateRoleName(string role) =>
            Error(nameof(DuplicateRoleName), "Ya existe un rol con ese nombre.");

        public override IdentityError UserAlreadyHasPassword() =>
            Error(nameof(UserAlreadyHasPassword), "El usuario ya tiene una contraseña.");

        public override IdentityError UserLockoutNotEnabled() =>
            Error(nameof(UserLockoutNotEnabled), "El bloqueo no está habilitado para este usuario.");

        public override IdentityError UserAlreadyInRole(string role) =>
            Error(nameof(UserAlreadyInRole), $"El usuario ya tiene el rol '{role}'.");

        public override IdentityError UserNotInRole(string role) =>
            Error(nameof(UserNotInRole), $"El usuario no tiene el rol '{role}'.");

        public override IdentityError PasswordTooShort(int length) =>
            Error(nameof(PasswordTooShort), $"La contraseña tiene que tener al menos {length} caracteres.");

        public override IdentityError PasswordRequiresUniqueChars(int uniqueChars) =>
            Error(nameof(PasswordRequiresUniqueChars), $"La contraseña tiene que tener al menos {uniqueChars} caracteres distintos.");

        public override IdentityError PasswordRequiresNonAlphanumeric() =>
            Error(nameof(PasswordRequiresNonAlphanumeric), "La contraseña tiene que tener al menos un símbolo (por ejemplo ! @ # $).");

        public override IdentityError PasswordRequiresDigit() =>
            Error(nameof(PasswordRequiresDigit), "La contraseña tiene que tener al menos un número.");

        public override IdentityError PasswordRequiresLower() =>
            Error(nameof(PasswordRequiresLower), "La contraseña tiene que tener al menos una minúscula.");

        public override IdentityError PasswordRequiresUpper() =>
            Error(nameof(PasswordRequiresUpper), "La contraseña tiene que tener al menos una mayúscula.");

        private static IdentityError Error(string codigo, string descripcion) =>
            new() { Code = codigo, Description = descripcion };
    }
}
