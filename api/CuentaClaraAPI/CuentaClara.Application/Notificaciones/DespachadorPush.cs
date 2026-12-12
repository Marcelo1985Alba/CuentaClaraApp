using System.Collections.Concurrent;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Notificaciones
{
    /// <summary>Cuántos envíos salieron, cuántas suscripciones se borraron por vencidas y cuántos fallaron.</summary>
    public sealed record ResumenEnvioPush(int Enviadas, int Vencidas, int Errores)
    {
        public static ResumenEnvioPush Vacio { get; } = new(0, 0, 0);
    }

    /// <summary>Envía como push las notificaciones ya guardadas. Lo usa ServicioEnvioPush, fuera de cualquier pedido.</summary>
    public interface IDespachadorPush
    {
        Task<ResumenEnvioPush> EnviarAsync(IReadOnlyCollection<long> notificacionIds, CancellationToken cancellationToken = default);
    }

    /// <summary>
    /// Reglas de envío (SPEC 11, E2): cada notificación sale una vez por suscripción de su destinatario, en el idioma de
    /// la suscripción, salvo que el usuario haya silenciado el tipo (ClaveCambiada no se silencia), que sea de un
    /// cliente suspendido o que la suscripción no se use hace más de 30 días. Hasta 4 envíos a la vez; un 404 o 410
    /// del servicio push borra la suscripción y otro error no se reintenta.
    /// </summary>
    public class DespachadorPush : IDespachadorPush
    {
        public const int EnviosSimultaneos = 4;

        /// <summary>Una suscripción sin uso desde hace más que esto no recibe (y la purga la borra al arrancar).</summary>
        public static readonly TimeSpan SinUsoMaximo = TimeSpan.FromDays(30);

        private readonly INotificacionRepository _notificaciones;
        private readonly ISuscripcionPushRepository _suscripciones;
        private readonly IEnviadorPush _enviador;
        private readonly OpcionesPush _opciones;

        public DespachadorPush(
            INotificacionRepository notificaciones, ISuscripcionPushRepository suscripciones, IEnviadorPush enviador, OpcionesPush opciones)
        {
            _notificaciones = notificaciones;
            _suscripciones = suscripciones;
            _enviador = enviador;
            _opciones = opciones;
        }

        public async Task<ResumenEnvioPush> EnviarAsync(IReadOnlyCollection<long> notificacionIds, CancellationToken cancellationToken = default)
        {
            ArgumentNullException.ThrowIfNull(notificacionIds);
            if (!_opciones.Habilitado || notificacionIds.Count == 0)
                return ResumenEnvioPush.Vacio;

            var envios = await PrepararAsync(notificacionIds, DateTime.UtcNow);
            if (envios.Count == 0)
                return ResumenEnvioPush.Vacio;

            var vencidas = new ConcurrentBag<long>();
            var enviadas = 0;
            var errores = 0;
            await Parallel.ForEachAsync(
                envios,
                new ParallelOptions { MaxDegreeOfParallelism = EnviosSimultaneos, CancellationToken = cancellationToken },
                async (envio, token) =>
                {
                    ResultadoEnvioPush resultado;
                    try
                    {
                        resultado = await _enviador.EnviarAsync(envio.Suscripcion, envio.Payload, token);
                    }
                    catch (Exception) when (!token.IsCancellationRequested)
                    {
                        // El enviador no debería lanzar; si lo hace, cuenta como error y siguen los demás.
                        resultado = ResultadoEnvioPush.Error;
                    }

                    switch (resultado)
                    {
                        case ResultadoEnvioPush.Enviada:
                            Interlocked.Increment(ref enviadas);
                            break;
                        case ResultadoEnvioPush.Vencida:
                            vencidas.Add(envio.Suscripcion.Id);
                            break;
                        default:
                            Interlocked.Increment(ref errores);
                            break;
                    }
                });

            var aBorrar = vencidas.Distinct().ToList();
            if (aBorrar.Count > 0)
                await _suscripciones.BorrarAsync(aBorrar);

            return new ResumenEnvioPush(enviadas, aBorrar.Count, errores);
        }

        private sealed record Envio(SuscripcionPush Suscripcion, string Payload);

        /// <summary>Un envío por notificación y suscripción que pasa las reglas, con el payload en su idioma.</summary>
        private async Task<List<Envio>> PrepararAsync(IReadOnlyCollection<long> notificacionIds, DateTime ahoraUtc)
        {
            var notificaciones = await _notificaciones.ObtenerAsync(notificacionIds.Distinct().ToList());
            if (notificaciones.Count == 0)
                return [];

            var usuarios = notificaciones.Select(n => n.UsuarioId).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            var limite = ahoraUtc - SinUsoMaximo;
            var vigentes = (await _suscripciones.DeUsuariosAsync(usuarios, limite))
                .Where(s => s.UltimoUsoUtc >= limite)
                .ToList();
            // Primero las suscripciones: si ningún destinatario tiene push (el caso más común), no hace falta
            // consultar clientes suspendidos ni tipos silenciados.
            if (vigentes.Count == 0)
                return [];

            var conPush = vigentes.Select(s => s.UsuarioId).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            var suspendidos = (await _notificaciones.UsuariosDeClientesSuspendidosAsync(conPush))
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
            var silenciadas = (await _notificaciones.SilenciadasAsync(conPush))
                .Select(s => Clave(s.UsuarioId, s.Tipo))
                .ToHashSet();
            var suscripciones = vigentes.ToLookup(s => s.UsuarioId, StringComparer.OrdinalIgnoreCase);

            var envios = new List<Envio>();
            foreach (var notificacion in notificaciones)
            {
                if (suspendidos.Contains(notificacion.UsuarioId))
                    continue;
                if (notificacion.Tipo != TipoNotificacion.ClaveCambiada && silenciadas.Contains(Clave(notificacion.UsuarioId, notificacion.Tipo)))
                    continue;

                foreach (var suscripcion in suscripciones[notificacion.UsuarioId])
                    envios.Add(new Envio(suscripcion, PayloadPush.Armar(notificacion, suscripcion.Idioma)));
            }
            return envios;
        }

        private static (string, TipoNotificacion) Clave(string usuarioId, TipoNotificacion tipo) => (usuarioId.ToUpperInvariant(), tipo);
    }
}
