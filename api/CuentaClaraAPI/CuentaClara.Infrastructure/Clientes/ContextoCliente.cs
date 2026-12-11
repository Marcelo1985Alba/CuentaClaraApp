using CuentaClara.Application.Clientes;

namespace CuentaClara.Infrastructure.Clientes
{
    /// <summary>
    /// Contexto del cliente de un pedido (SPEC 09, A2), registrado AddScoped. Lo completa ContextoClienteMiddleware.
    /// Por defecto no ve nada (ClienteId = Guid.Empty): un pedido en el que no corrió el middleware no devuelve
    /// datos de ningún cliente.
    /// </summary>
    public sealed class ContextoCliente : IContextoCliente
    {
        public bool EsAdmin { get; private set; }
        public Guid? ClienteId { get; private set; } = Guid.Empty;
        public string? ClienteNombre { get; private set; }
        public bool VerTodos { get; private set; }
        public string? UsuarioId { get; private set; }
        public string? UsuarioNombre { get; private set; }

        /// <summary>
        /// Ve todo, sin usuario. Solo para procesos sin pedido: la fábrica de diseño de EF, CuentaClara.Volumen y los
        /// tests que no prueban el aislamiento.
        /// </summary>
        public static ContextoCliente Sistema() => new() { VerTodos = true, ClienteId = null, UsuarioNombre = "Sistema" };

        /// <summary>Un usuario de ese cliente (para tests y procesos).</summary>
        public static ContextoCliente DeCliente(Guid clienteId, string clienteNombre, string? usuarioId = null, string? usuarioNombre = null)
        {
            var contexto = new ContextoCliente();
            contexto.EstablecerUsuario(usuarioId, usuarioNombre ?? "Usuario de prueba", esAdmin: false);
            contexto.ElegirCliente(clienteId, clienteNombre);
            return contexto;
        }

        /// <summary>Un Admin con ese cliente elegido o, sin cliente, con "Todos los clientes" (para tests y procesos).</summary>
        public static ContextoCliente DeAdmin(Guid? clienteId = null, string? clienteNombre = null, string? usuarioId = null, string? usuarioNombre = null)
        {
            var contexto = new ContextoCliente();
            contexto.EstablecerUsuario(usuarioId, usuarioNombre ?? "Admin de prueba", esAdmin: true);
            if (clienteId is { } id)
                contexto.ElegirCliente(id, clienteNombre ?? "");
            else
                contexto.VerTodosLosClientes();
            return contexto;
        }

        public void EstablecerUsuario(string? usuarioId, string? usuarioNombre, bool esAdmin)
        {
            UsuarioId = usuarioId;
            UsuarioNombre = usuarioNombre;
            EsAdmin = esAdmin;
        }

        /// <summary>Admin sin X-Cliente-Id.</summary>
        public void VerTodosLosClientes()
        {
            VerTodos = true;
            ClienteId = null;
            ClienteNombre = null;
        }

        public void ElegirCliente(Guid clienteId, string clienteNombre)
        {
            VerTodos = false;
            ClienteId = clienteId;
            ClienteNombre = clienteNombre;
        }
    }
}
