using CuentaClara.Application.Clientes;
using CuentaClara.Application.Registro;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Domain.Interfaces;
using Microsoft.Extensions.Logging;

namespace CuentaClara.Infrastructure.Registro
{
    /// <summary>Escribe el registro de acciones (SPEC 09, R1) con el usuario y el cliente del contexto.</summary>
    public class RegistroAcciones : IRegistroAcciones
    {
        private const int LargoUsuario = 256;
        private const int LargoCliente = 200;
        private const int LargoEntidad = 450;
        private const int LargoDetalle = 500;

        private readonly IRegistroAccionRepository _registro;
        private readonly IContextoCliente _contexto;
        private readonly IClienteRepository _clientes;
        private readonly ILogger<RegistroAcciones> _logger;

        public RegistroAcciones(
            IRegistroAccionRepository registro, IContextoCliente contexto, IClienteRepository clientes, ILogger<RegistroAcciones> logger)
        {
            _registro = registro;
            _contexto = contexto;
            _clientes = clientes;
            _logger = logger;
        }

        public async Task AgregarAsync(TipoAccion accion, string? entidadId, string detalle, ClienteAfectado? cliente = null)
        {
            _registro.Agregar(await CrearAsync(accion, entidadId, detalle, cliente));
        }

        public async Task RegistrarAsync(TipoAccion accion, string? entidadId, string detalle, ClienteAfectado? cliente = null)
        {
            RegistroAccion? fila = null;
            try
            {
                fila = await CrearAsync(accion, entidadId, detalle, cliente);
                _registro.Agregar(fila);
                await _registro.GuardarAsync();
            }
            catch (Exception ex)
            {
                // La acción ya se hizo: la respuesta no cambia. Se descarta la fila para que no se reintente.
                if (fila != null)
                    _registro.Descartar(fila);
                _logger.LogError(ex, "No se pudo registrar la acción {Accion} sobre {EntidadId}.", accion, entidadId);
            }
        }

        private async Task<RegistroAccion> CrearAsync(TipoAccion accion, string? entidadId, string detalle, ClienteAfectado? cliente)
        {
            Guid? clienteId;
            string? clienteNombre;
            if (cliente == null)
            {
                clienteId = _contexto.ClienteElegido();
                clienteNombre = clienteId == null ? null : _contexto.ClienteNombre;
            }
            else
            {
                clienteId = cliente.Id;
                clienteNombre = cliente.Nombre;
                if (clienteId is { } id && clienteNombre == null)
                {
                    clienteNombre = id == _contexto.ClienteElegido()
                        ? _contexto.ClienteNombre
                        : await _clientes.ObtenerNombreAsync(id);
                }
            }

            return new RegistroAccion
            {
                FechaUtc = DateTime.UtcNow,
                UsuarioId = _contexto.UsuarioId,
                UsuarioNombre = Truncar(string.IsNullOrWhiteSpace(_contexto.UsuarioNombre) ? "Usuario desconocido" : _contexto.UsuarioNombre, LargoUsuario)!,
                PorAdmin = _contexto.EsAdmin,
                ClienteId = clienteId,
                ClienteNombre = Truncar(clienteNombre, LargoCliente),
                Accion = accion,
                EntidadId = Truncar(entidadId, LargoEntidad),
                Detalle = Truncar(detalle, LargoDetalle)!
            };
        }

        private static string? Truncar(string? texto, int largo) =>
            texto == null || texto.Length <= largo ? texto : texto[..largo];
    }
}
