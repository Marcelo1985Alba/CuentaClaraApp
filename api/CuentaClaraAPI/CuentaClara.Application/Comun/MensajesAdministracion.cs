namespace CuentaClara.Application.Comun
{
    /// <summary>Mensajes de la API de usuarios y roles (SPEC 07, B6, B7 y B9). El front muestra los suyos traducidos y estos como respaldo.</summary>
    public static class MensajesAdministracion
    {
        public const string UsuarioNoEncontrado = "Usuario no encontrado.";
        public const string UsuarioRepetido = "Ya existe un usuario con ese nombre de usuario o email.";
        public const string UsuarioNoCreado = "No se pudo crear el usuario.";
        public const string UsuarioNoActualizado = "No se pudo actualizar el usuario.";
        public const string UsuarioNoBorrado = "No se pudo borrar el usuario.";
        public const string NombreObligatorio = "Escribí el nombre.";
        public const string ApellidoObligatorio = "Escribí el apellido.";

        // Apariencia de la cuenta (SPEC 12, E2).
        public const string AparienciaNoValida = "La apariencia no es válida.";
        public const string AparienciaNoGuardada = "No se pudo guardar la apariencia.";

        public const string NoPodesBorrarteATiMismo = "No podés borrar tu propio usuario.";
        public const string NoPodesQuitarteAdmin = "No podés quitarte el rol de administrador.";
        public const string TieneQueQuedarUnAdmin = "Tiene que quedar al menos un administrador.";

        public const string RolNoEncontrado = "Rol no encontrado.";
        public const string RolRepetido = "Ya existe un rol con ese nombre.";
        public const string RolDelSistema = "Admin y Cliente son roles del sistema: no se pueden borrar ni renombrar.";
        public const string RolSinNombre = "Escribí el nombre del rol.";
        public const string RolNoGuardado = "No se pudo guardar el rol.";
        public const string RolNoBorrado = "No se pudo borrar el rol.";

        public static string RolConUsuarios(int cantidad) =>
            cantidad == 1
                ? "El rol tiene 1 usuario. Quitáselo antes de borrarlo."
                : $"El rol tiene {cantidad} usuarios. Quitáselo antes de borrarlo.";

        public static string RolInexistente(string nombre) => $"El rol '{nombre}' no existe.";
    }
}
