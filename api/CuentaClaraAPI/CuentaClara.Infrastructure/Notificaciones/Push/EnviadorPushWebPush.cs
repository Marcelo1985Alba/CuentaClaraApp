using System.Net;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Domain.Entities.Notificaciones;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;
using Microsoft.Extensions.Logging;

namespace CuentaClara.Infrastructure.Notificaciones.Push
{
    /// <summary>
    /// Envío Web Push con VAPID usando Lib.Net.Http.WebPush (MIT) (SPEC 11, E2). Singleton: un solo cliente HTTP y una
    /// sola autenticación VAPID (que guarda los JWT firmados). TTL de 24 h; sin reintentos (tampoco ante un 429 con
    /// Retry-After). En el log va el id de la suscripción, nunca el endpoint ni las claves.
    /// </summary>
    public sealed class EnviadorPushWebPush : IEnviadorPush, IDisposable
    {
        /// <summary>24 h: si el dispositivo no se conecta antes, el servicio push la descarta.</summary>
        public const int TtlSegundos = 24 * 60 * 60;

        private readonly OpcionesPush _opciones;
        private readonly ILogger<EnviadorPushWebPush> _logger;
        private readonly HttpClient _http;
        private readonly Lazy<PushServiceClient?> _cliente;
        private VapidAuthentication? _vapid;

        public EnviadorPushWebPush(OpcionesPush opciones, ILogger<EnviadorPushWebPush> logger)
            : this(opciones, logger, new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(5) })
        {
        }

        /// <summary>Con otro manejador HTTP (los tests simulan las respuestas del servicio push).</summary>
        public EnviadorPushWebPush(OpcionesPush opciones, ILogger<EnviadorPushWebPush> logger, HttpMessageHandler manejador)
        {
            _opciones = opciones;
            _logger = logger;
            _http = new HttpClient(manejador) { Timeout = TimeSpan.FromSeconds(30) };
            _cliente = new Lazy<PushServiceClient?>(CrearCliente, LazyThreadSafetyMode.ExecutionAndPublication);
        }

        public async Task<ResultadoEnvioPush> EnviarAsync(
            SuscripcionPush suscripcion, string payload, CancellationToken cancellationToken = default)
        {
            ArgumentNullException.ThrowIfNull(suscripcion);
            var cliente = _cliente.Value;
            if (cliente == null)
                return ResultadoEnvioPush.Error;

            var destino = new PushSubscription { Endpoint = suscripcion.Endpoint };
            destino.SetKey(PushEncryptionKeyName.P256DH, suscripcion.P256dh);
            destino.SetKey(PushEncryptionKeyName.Auth, suscripcion.Auth);
            var mensaje = new PushMessage(payload)
            {
                TimeToLive = TtlSegundos,
                Urgency = PushMessageUrgency.Normal
            };

            try
            {
                await cliente.RequestPushMessageDeliveryAsync(destino, mensaje, cancellationToken);
                return ResultadoEnvioPush.Enviada;
            }
            catch (PushServiceClientException ex) when (ex.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone)
            {
                // Se registra porque se borra: una suscripción recién creada puede dar 404 unos segundos en FCM, y la
                // app la vuelve a registrar en la próxima carga (PushService.renovar).
                _logger.LogInformation("El servicio push respondió {Estado}: la suscripción {SuscripcionId} venció y se borra.",
                    (int)ex.StatusCode, suscripcion.Id);
                return ResultadoEnvioPush.Vencida;
            }
            catch (PushServiceClientException ex)
            {
                _logger.LogWarning("El servicio push rechazó el envío a la suscripción {SuscripcionId}: {Estado} {Motivo}",
                    suscripcion.Id, (int)ex.StatusCode, ex.Message);
                return ResultadoEnvioPush.Error;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "No se pudo enviar el push a la suscripción {SuscripcionId}.", suscripcion.Id);
                return ResultadoEnvioPush.Error;
            }
        }

        private PushServiceClient? CrearCliente()
        {
            if (!_opciones.Habilitado)
                return null;

            try
            {
                _vapid = new VapidAuthentication(_opciones.ClavePublica!, _opciones.ClavePrivada!) { Subject = _opciones.Asunto };
                return new PushServiceClient(_http)
                {
                    DefaultAuthentication = _vapid,
                    DefaultTimeToLive = TtlSegundos,
                    AutoRetryAfter = false
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Las claves Push:* no sirven para firmar con VAPID: no se envían notificaciones push.");
                return null;
            }
        }

        public void Dispose()
        {
            _vapid?.Dispose();
            _http.Dispose();
        }
    }
}
