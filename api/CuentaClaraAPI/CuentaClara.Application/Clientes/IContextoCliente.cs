namespace CuentaClara.Application.Clientes
{
    /// <summary>
    /// Qué cliente ve el pedido actual (SPEC 09, A2). Lo completa ContextoClienteMiddleware en cada pedido
    /// autenticado; los filtros globales de EF y los servicios lo leen. Por defecto no ve nada: VerTodos = false
    /// y ClienteId = Guid.Empty.
    /// </summary>
    public interface IContextoCliente
    {
        /// <summary>El usuario del pedido tiene el rol Admin.</summary>
        bool EsAdmin { get; }

        /// <summary>
        /// Cliente cuyos datos se ven: el del usuario o, para Admin, el de X-Cliente-Id. Null con VerTodos;
        /// Guid.Empty si no se estableció (no ve nada).
        /// </summary>
        Guid? ClienteId { get; }

        string? ClienteNombre { get; }

        /// <summary>Admin sin cliente elegido ("Todos los clientes"), o el contexto del sistema.</summary>
        bool VerTodos { get; }

        /// <summary>Id del usuario del pedido (claim NameId). Null fuera de un pedido autenticado.</summary>
        string? UsuarioId { get; }

        /// <summary>"Nombre Apellido (usuario)" del usuario del pedido, para el registro de acciones.</summary>
        string? UsuarioNombre { get; }
    }

    public static class ContextoClienteExtensions
    {
        /// <summary>El cliente elegido (el del usuario o el de X-Cliente-Id), o null si no hay uno concreto.</summary>
        public static Guid? ClienteElegido(this IContextoCliente contexto) =>
            contexto.ClienteId is { } id && id != Guid.Empty ? id : null;
    }
}
