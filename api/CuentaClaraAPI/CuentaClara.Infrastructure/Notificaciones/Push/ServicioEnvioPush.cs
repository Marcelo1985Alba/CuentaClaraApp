using CuentaClara.Application.Notificaciones;
using CuentaClara.Infrastructure.Clientes;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace CuentaClara.Infrastructure.Notificaciones.Push
{
    /// <summary>
    /// Envía en segundo plano las notificaciones de <see cref="ColaPush"/> (SPEC 11, E2). Por cada lote crea un scope
    /// nuevo (su propio DbContext, sin pedido HTTP) y se lo pasa a <see cref="IDespachadorPush"/>, que aplica las
    /// reglas y hace hasta 4 envíos a la vez. Un error se registra en el log y el servicio sigue con el lote siguiente.
    /// Con el push apagado vacía la cola sin enviar nada.
    /// </summary>
    public sealed class ServicioEnvioPush : BackgroundService
    {
        /// <summary>Ids por lote: los que ya están en la cola, hasta este tope.</summary>
        public const int LoteMaximo = 200;

        private readonly ColaPush _cola;
        private readonly IServiceScopeFactory _scopes;
        private readonly OpcionesPush _opciones;
        private readonly ILogger<ServicioEnvioPush> _logger;

        public ServicioEnvioPush(ColaPush cola, IServiceScopeFactory scopes, OpcionesPush opciones, ILogger<ServicioEnvioPush> logger)
        {
            _cola = cola;
            _scopes = scopes;
            _opciones = opciones;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            var lector = _cola.Lector;
            try
            {
                while (await lector.WaitToReadAsync(stoppingToken))
                {
                    var lote = new List<long>();
                    while (lote.Count < LoteMaximo && lector.TryRead(out var id))
                        lote.Add(id);
                    if (lote.Count == 0 || !_opciones.Habilitado)
                        continue;

                    await EnviarLoteAsync(lote, stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                // La API se está cerrando: lo que quedó en la cola se pierde (las notificaciones siguen en la campana).
            }
        }

        private async Task EnviarLoteAsync(IReadOnlyCollection<long> lote, CancellationToken stoppingToken)
        {
            try
            {
                await using var scope = _scopes.CreateAsyncScope();
                // Un proceso sin pedido, como los sembradores: no hay usuario ni cliente elegido.
                scope.ServiceProvider.GetService<ContextoCliente>()?.VerTodosLosClientes();
                var despachador = scope.ServiceProvider.GetRequiredService<IDespachadorPush>();

                var resumen = await despachador.EnviarAsync(lote, stoppingToken);
                if (resumen.Vencidas > 0)
                    _logger.LogInformation("Se borraron {Cantidad} suscripciones push vencidas (404 o 410).", resumen.Vencidas);
                if (resumen.Errores > 0)
                    _logger.LogWarning("Fallaron {Cantidad} envíos push de {Lote} notificaciones; no se reintentan.", resumen.Errores, lote.Count);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "No se pudieron enviar como push {Cantidad} notificaciones.", lote.Count);
            }
        }
    }
}
