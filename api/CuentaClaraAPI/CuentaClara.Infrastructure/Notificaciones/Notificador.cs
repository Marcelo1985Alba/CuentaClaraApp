using CuentaClara.Application.Notificaciones;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Interfaces;
using Microsoft.Extensions.Logging;

namespace CuentaClara.Infrastructure.Notificaciones
{
    /// <summary>
    /// Arma las notificaciones de la tabla N2 (SPEC 11): una fila por destinatario, con los datos que usa el texto y
    /// el enlace del tipo. Como RegistroAcciones, agrega en el SaveChanges de la acción (EF) o guarda enseguida y, si
    /// falla, solo lo registra en el log (Identity).
    /// </summary>
    public class Notificador : INotificador
    {
        private readonly INotificacionRepository _notificaciones;
        private readonly IClienteRepository _clientes;
        private readonly ILogger<Notificador> _logger;

        public Notificador(INotificacionRepository notificaciones, IClienteRepository clientes, ILogger<Notificador> logger)
        {
            _notificaciones = notificaciones;
            _clientes = clientes;
            _logger = logger;
        }

        public async Task LiquidacionGuardadaAsync(Liquidacion liquidacion, string? clienteNombre)
        {
            ArgumentNullException.ThrowIfNull(liquidacion);
            var ahora = DateTime.UtcNow;
            var autor = liquidacion.SubidoPorUserId;

            var companeros = await _notificaciones.UsuariosDelClienteAsync(liquidacion.ClienteId, autor);
            var nuevas = companeros.Select(usuario => new Notificacion
            {
                UsuarioId = usuario,
                Tipo = TipoNotificacion.LiquidacionNueva,
                Datos = new DatosNotificacion
                {
                    LiquidacionId = liquidacion.Id,
                    Procesadora = liquidacion.Procesadora.ToString(),
                    Numero = liquidacion.NumeroLiquidacion,
                    Pendientes = liquidacion.ConceptosSinClasificar,
                    Autor = liquidacion.SubidoPorNombre
                },
                Enlace = EnlacesNotificacion.Liquidacion(liquidacion.Id),
                FechaUtc = ahora
            }).ToList();

            // Conceptos sin clasificar: señal de un formato o una regla que falta, para los Admin.
            if (liquidacion.ConceptosSinClasificar > 0)
            {
                var administradores = await _notificaciones.AdministradoresAsync(autor);
                if (administradores.Count > 0)
                {
                    var cliente = clienteNombre ?? await _clientes.ObtenerNombreAsync(liquidacion.ClienteId);
                    nuevas.AddRange(administradores.Select(usuario => new Notificacion
                    {
                        UsuarioId = usuario,
                        Tipo = TipoNotificacion.ConceptosSinClasificar,
                        Datos = new DatosNotificacion
                        {
                            LiquidacionId = liquidacion.Id,
                            Procesadora = liquidacion.Procesadora.ToString(),
                            Numero = liquidacion.NumeroLiquidacion,
                            Pendientes = liquidacion.ConceptosSinClasificar,
                            ClienteId = liquidacion.ClienteId,
                            Cliente = cliente
                        },
                        Enlace = EnlacesNotificacion.LiquidacionDeCliente(liquidacion.Id, liquidacion.ClienteId),
                        FechaUtc = ahora
                    }));
                }
            }

            _notificaciones.Agregar(nuevas);
        }

        public async Task LiquidacionBorradaAsync(Liquidacion liquidacion)
        {
            ArgumentNullException.ThrowIfNull(liquidacion);
            var ahora = DateTime.UtcNow;
            var usuarios = await _notificaciones.UsuariosDelClienteAsync(liquidacion.ClienteId, null);
            _notificaciones.Agregar(usuarios.Select(usuario => new Notificacion
            {
                UsuarioId = usuario,
                Tipo = TipoNotificacion.LiquidacionBorrada,
                Datos = new DatosNotificacion
                {
                    Procesadora = liquidacion.Procesadora.ToString(),
                    Numero = liquidacion.NumeroLiquidacion
                },
                Enlace = EnlacesNotificacion.Historial,
                FechaUtc = ahora
            }).ToList());
        }

        public async Task ClienteReactivadoAsync(Cliente cliente)
        {
            ArgumentNullException.ThrowIfNull(cliente);
            var ahora = DateTime.UtcNow;
            var usuarios = await _notificaciones.UsuariosDelClienteAsync(cliente.Id, null);
            _notificaciones.Agregar(usuarios.Select(usuario => new Notificacion
            {
                UsuarioId = usuario,
                Tipo = TipoNotificacion.ClienteReactivado,
                Datos = new DatosNotificacion { ClienteId = cliente.Id, Cliente = cliente.Nombre },
                Enlace = EnlacesNotificacion.Importar,
                FechaUtc = ahora
            }).ToList());
        }

        public async Task<int> AnuncioAsync(string titulo, string mensaje, Guid? clienteId)
        {
            var ahora = DateTime.UtcNow;
            var usuarios = clienteId is { } id
                ? await _notificaciones.UsuariosDelClienteAsync(id, null)
                : await _notificaciones.UsuariosDeClientesActivosAsync();
            _notificaciones.Agregar(usuarios.Select(usuario => new Notificacion
            {
                UsuarioId = usuario,
                Tipo = TipoNotificacion.Anuncio,
                Datos = new DatosNotificacion { Titulo = titulo, Mensaje = mensaje },
                Enlace = null,
                FechaUtc = ahora
            }).ToList());
            return usuarios.Count;
        }

        public async Task ClaveCambiadaAsync(string usuarioId, bool porAdmin)
        {
            var notificacion = new Notificacion
            {
                UsuarioId = usuarioId,
                Tipo = TipoNotificacion.ClaveCambiada,
                Datos = new DatosNotificacion { PorAdmin = porAdmin },
                Enlace = EnlacesNotificacion.MiCuenta,
                FechaUtc = DateTime.UtcNow
            };
            try
            {
                _notificaciones.Agregar([notificacion]);
                await _notificaciones.GuardarAsync();
            }
            catch (Exception ex)
            {
                // La contraseña ya cambió: la respuesta no cambia. Se descarta para que no se reintente en otro SaveChanges.
                _notificaciones.Descartar([notificacion]);
                _logger.LogError(ex, "No se pudo guardar la notificación ClaveCambiada del usuario {UsuarioId}.", usuarioId);
            }
        }
    }
}
