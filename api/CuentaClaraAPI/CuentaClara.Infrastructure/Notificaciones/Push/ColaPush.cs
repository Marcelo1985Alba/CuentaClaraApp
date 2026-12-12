using System.Threading.Channels;

namespace CuentaClara.Infrastructure.Notificaciones.Push
{
    /// <summary>
    /// Cola en memoria de las notificaciones que hay que enviar como push (SPEC 11, E2), registrada como singleton.
    /// La llena <see cref="NotificacionesGuardadasInterceptor"/> después de cada SaveChanges y la vacía
    /// <see cref="ServicioEnvioPush"/> en segundo plano: la acción no espera a los servicios push. Si la app se
    /// descarga con ids en la cola, esos push se pierden, pero las notificaciones quedan en la campana.
    /// </summary>
    public sealed class ColaPush
    {
        private readonly Channel<long> _canal = Channel.CreateUnbounded<long>(new UnboundedChannelOptions
        {
            SingleReader = true,
            SingleWriter = false,
        });

        public ChannelReader<long> Lector => _canal.Reader;

        public void Encolar(IEnumerable<long> notificacionIds)
        {
            foreach (var id in notificacionIds)
                _canal.Writer.TryWrite(id);
        }
    }
}
