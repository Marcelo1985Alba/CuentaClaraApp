using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace CuentaClara.Infrastructure.Notificaciones
{
    /// <summary>
    /// Corre <see cref="PurgadorNotificaciones"/> en segundo plano (SPEC 11, N4): un minuto después de arrancar y
    /// después cada 24 horas mientras la API siga viva. No demora el arranque en frío del F1 (que arranca varias veces
    /// por día) ni el primer pedido. Si la base no responde, registra el error y lo intenta en la vuelta siguiente.
    /// </summary>
    public sealed class ServicioPurgaNotificaciones : BackgroundService
    {
        public static readonly TimeSpan EsperaInicial = TimeSpan.FromMinutes(1);
        public static readonly TimeSpan Intervalo = TimeSpan.FromHours(24);

        private readonly IServiceScopeFactory _scopes;
        private readonly ILogger<ServicioPurgaNotificaciones> _logger;

        public ServicioPurgaNotificaciones(IServiceScopeFactory scopes, ILogger<ServicioPurgaNotificaciones> logger)
        {
            _scopes = scopes;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            try
            {
                await Task.Delay(EsperaInicial, stoppingToken);
                while (!stoppingToken.IsCancellationRequested)
                {
                    await PurgarAsync();
                    await Task.Delay(Intervalo, stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                // La API se está cerrando.
            }
        }

        private async Task PurgarAsync()
        {
            try
            {
                await using var scope = _scopes.CreateAsyncScope();
                // Un proceso sin pedido, como los sembradores (las notificaciones no tienen filtro de cliente igual).
                scope.ServiceProvider.GetService<ContextoCliente>()?.VerTodosLosClientes();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var (notificaciones, suscripciones) = await PurgadorNotificaciones.PurgarAsync(db, DateTime.UtcNow);
                if (notificaciones + suscripciones > 0)
                    _logger.LogInformation(
                        "Purga: se borraron {Notificaciones} notificaciones viejas y {Suscripciones} suscripciones push sin uso.",
                        notificaciones, suscripciones);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "No se pudieron purgar las notificaciones viejas. Se reintenta en la próxima vuelta.");
            }
        }
    }
}
