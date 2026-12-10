using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace CuentaClara.Volumen
{
    /// <summary>
    /// Mide la API contra una base de volumen (SPEC 07, B11): inicia sesión, calienta cada consulta con 2 llamadas
    /// que no cuentan y hace N llamadas (20 por defecto). Imprime p50 y p95 (rango más cercano) en una tabla Markdown.
    /// Devuelve 0 si todas quedan en 300 ms o menos de p95.
    /// </summary>
    internal static class Medidor
    {
        private const int Calentamiento = 2;
        private const double PresupuestoMs = 300;

        public static async Task<int> MedirAsync(string api, string usuario, string clave, int repeticiones)
        {
            var baseApi = new Uri(api.TrimEnd('/') + "/");
            using var handler = new HttpClientHandler { CookieContainer = new CookieContainer(), UseCookies = true };
            if (baseApi.IsLoopback)
            {
                // Certificado de desarrollo de ASP.NET Core: solo contra localhost.
                handler.ServerCertificateCustomValidationCallback = HttpClientHandler.DangerousAcceptAnyServerCertificateValidator;
            }
            using var http = new HttpClient(handler) { BaseAddress = baseApi, Timeout = TimeSpan.FromSeconds(60) };

            var login = await http.PostAsJsonAsync("api/Users/login", new { userName = usuario, password = clave, rememberMe = false });
            if (!login.IsSuccessStatusCode)
            {
                Console.Error.WriteLine($"No se pudo iniciar sesión como {usuario}: {(int)login.StatusCode} {login.ReasonPhrase}.");
                return 2;
            }

            var hoy = DateOnly.FromDateTime(DateTime.Today);
            var desde3Meses = new DateOnly(hoy.Year, hoy.Month, 1).AddMonths(-2);
            string F(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

            // Las 12 consultas de los criterios de "Volumen" del SPEC 07, más 2 que usa la app al abrir las pantallas.
            var consultas = new (string Nombre, string Ruta)[]
            {
                ("Liquidaciones: primera página por defecto", "api/Liquidaciones"),
                ("Liquidaciones: orden=-sinClasificar", "api/Liquidaciones?orden=-sinClasificar"),
                ("Liquidaciones: busqueda=MP-1", "api/Liquidaciones?busqueda=MP-1"),
                ("Liquidaciones: conPendientes=true", "api/Liquidaciones?conPendientes=true"),
                ("Liquidaciones: skip=49900", "api/Liquidaciones?skip=49900"),
                ("Liquidaciones: últimos 3 meses (Historial al abrir)", $"api/Liquidaciones?desde={F(desde3Meses)}&hasta={F(hoy)}"),
                ("Resumen: últimos 3 meses", $"api/Liquidaciones/resumen?desde={F(desde3Meses)}&hasta={F(hoy)}"),
                ("Resumen: todo", "api/Liquidaciones/resumen"),
                ("Users: primera página", "api/Users"),
                ("Users: busqueda=perez", "api/Users?busqueda=perez"),
                ("Users: rol=Admin", "api/Users?rol=Admin"),
                ("Users: rol=sin-rol", "api/Users?rol=sin-rol"),
                ("Users: skip=9900", "api/Users?skip=9900"),
                ("Roles", "api/Roles"),
            };

            Console.WriteLine($"API: {baseApi}  Repeticiones: {repeticiones} (+{Calentamiento} de calentamiento)  Fecha: {DateTime.Now:yyyy-MM-dd HH:mm}");
            Console.WriteLine();
            Console.WriteLine("| Consulta | p50 (ms) | p95 (ms) | Resultado |");
            Console.WriteLine("| --- | ---: | ---: | --- |");

            var todasCumplen = true;
            foreach (var (nombre, ruta) in consultas)
            {
                string resultado = "";
                for (var i = 0; i < Calentamiento; i++)
                    resultado = await LlamarAsync(http, ruta);

                var tiempos = new List<double>(repeticiones);
                for (var i = 0; i < repeticiones; i++)
                {
                    var reloj = Stopwatch.StartNew();
                    await LlamarAsync(http, ruta);
                    tiempos.Add(reloj.Elapsed.TotalMilliseconds);
                }

                tiempos.Sort();
                var p50 = Percentil(tiempos, 0.50);
                var p95 = Percentil(tiempos, 0.95);
                todasCumplen &= p95 <= PresupuestoMs;
                Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
                    $"| {nombre} | {p50:F1} | {p95:F1}{(p95 <= PresupuestoMs ? "" : " (excede)")} | {resultado} |"));
            }

            Console.WriteLine();
            Console.WriteLine(todasCumplen
                ? $"Todas las consultas tienen un p95 de {PresupuestoMs} ms o menos."
                : $"Hay consultas con un p95 mayor que {PresupuestoMs} ms.");
            return todasCumplen ? 0 : 1;
        }

        /// <summary>GET que exige 200 y success; devuelve un resumen del resultado (total, cantidad o ítems).</summary>
        private static async Task<string> LlamarAsync(HttpClient http, string ruta)
        {
            using var respuesta = await http.GetAsync(ruta);
            var cuerpo = await respuesta.Content.ReadAsStringAsync();
            if (respuesta.StatusCode != HttpStatusCode.OK)
                throw new InvalidOperationException($"GET {ruta} respondió {(int)respuesta.StatusCode}: {cuerpo}");

            using var json = JsonDocument.Parse(cuerpo);
            var data = json.RootElement.GetProperty("data");
            if (data.ValueKind == JsonValueKind.Array)
                return $"{data.GetArrayLength()} roles";
            if (data.TryGetProperty("total", out var total))
                return $"total {total.GetInt32():N0}, {data.GetProperty("items").GetArrayLength()} ítems";
            if (data.TryGetProperty("cantidad", out var cantidad))
                return $"{cantidad.GetInt32():N0} liquidaciones, {data.GetProperty("porMes").GetArrayLength()} meses";
            return "ok";
        }

        /// <summary>Percentil por rango más cercano sobre una lista ordenada.</summary>
        private static double Percentil(IReadOnlyList<double> ordenados, double p)
        {
            var rango = (int)Math.Ceiling(p * ordenados.Count);
            return ordenados[Math.Clamp(rango - 1, 0, ordenados.Count - 1)];
        }
    }
}
