namespace CuentaClara.Domain.Entities.Clientes
{
    /// <summary>
    /// A qué cliente pertenece el usuario de un pedido (SPEC 09, A2): la lee el middleware en cada pedido
    /// autenticado, con una sola consulta.
    /// </summary>
    public sealed record PertenenciaUsuario(bool UsuarioExiste, Guid? ClienteId, string? ClienteNombre, bool ClienteActivo)
    {
        public static PertenenciaUsuario Inexistente { get; } = new(false, null, null, false);
    }
}
