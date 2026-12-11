using CuentaClara.Domain.Entities.Registro;

namespace CuentaClara.Application.Registro
{
    /// <summary>Cliente afectado por una acción del registro.</summary>
    public sealed record ClienteAfectado(Guid? Id, string? Nombre)
    {
        /// <summary>La acción no es de un cliente (administradores o plan modelo).</summary>
        public static ClienteAfectado Ninguno { get; } = new(null, null);
    }

    /// <summary>
    /// Escribe el registro de acciones (SPEC 09, R1) con el usuario y el cliente del contexto. Si no se indica
    /// el cliente afectado, es el cliente elegido del contexto; si se indica el Id sin nombre, lo busca.
    /// </summary>
    public interface IRegistroAcciones
    {
        /// <summary>Agrega la acción sin guardar: va en el mismo SaveChanges que la operación (EF).</summary>
        Task AgregarAsync(TipoAccion accion, string? entidadId, string detalle, ClienteAfectado? cliente = null);

        /// <summary>
        /// Agrega la acción y la guarda enseguida (operaciones de Identity y descargas). Si falla, lo escribe en el
        /// log y no lanza: la respuesta no cambia.
        /// </summary>
        Task RegistrarAsync(TipoAccion accion, string? entidadId, string detalle, ClienteAfectado? cliente = null);
    }
}
