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
    /// Devuelve 0 si todas quedan en 300 ms o menos de p95. SPEC 09, V1: suma Volumen Grande (con X-Cliente-Id),
    /// Clientes y Registro.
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

            // Volumen Grande: el Admin lo elige con X-Cliente-Id, como el selector de la app.
            var grande = await IdDeClienteAsync(http, Sembrador.ClienteGrande);
            if (grande == null)
            {
                Console.Error.WriteLine($"No encontré el cliente {Sembrador.ClienteGrande}: ¿la base se sembró con esta versión?");
                return 2;
            }

            var hoy = DateOnly.FromDateTime(DateTime.Today);
            var desde3Meses = new DateOnly(hoy.Year, hoy.Month, 1).AddMonths(-2);
            string F(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

            // Las 12 consultas de los criterios de "Volumen" del SPEC 07, más 2 que usa la app al abrir las pantallas,
            // y las del SPEC 09: un cliente elegido, Clientes y Registro.
            var consultas = new (string Nombre, string Ruta, Guid? Cliente)[]
            {
                ("Liquidaciones: primera página por defecto", "api/Liquidaciones", null),
                ("Liquidaciones: orden=-sinClasificar", "api/Liquidaciones?orden=-sinClasificar", null),
                ("Liquidaciones: busqueda=MP-1", "api/Liquidaciones?busqueda=MP-1", null),
                ("Liquidaciones: conPendientes=true", "api/Liquidaciones?conPendientes=true", null),
                ("Liquidaciones: skip=49900", "api/Liquidaciones?skip=49900", null),
                ("Liquidaciones: últimos 3 meses (Historial al abrir)", $"api/Liquidaciones?desde={F(desde3Meses)}&hasta={F(hoy)}", null),
                ("Resumen: últimos 3 meses", $"api/Liquidaciones/resumen?desde={F(desde3Meses)}&hasta={F(hoy)}", null),
                ("Resumen: todo", "api/Liquidaciones/resumen", null),
                ("Users: primera página", "api/Users", null),
                ("Users: busqueda=perez", "api/Users?busqueda=perez", null),
                ("Users: rol=Admin", "api/Users?rol=Admin", null),
                ("Users: rol=sin-rol", "api/Users?rol=sin-rol", null),
                ("Users: skip=9900", "api/Users?skip=9900", null),
                ("Roles", "api/Roles", null),
                ("Volumen Grande: primera página", "api/Liquidaciones", grande),
                ("Volumen Grande: busqueda=MP-1", "api/Liquidaciones?busqueda=MP-1", grande),
                ("Volumen Grande: conPendientes=true", "api/Liquidaciones?conPendientes=true", grande),
                ("Volumen Grande: skip=19900", "api/Liquidaciones?skip=19900", grande),
                ("Volumen Grande: resumen últimos 3 meses", $"api/Liquidaciones/resumen?desde={F(desde3Meses)}&hasta={F(hoy)}", grande),
                ("Volumen Grande: plan de cuentas", "api/PlanCuentas", grande),
                ("Clientes: primera página", "api/Clientes", null),
                ("Clientes: busqueda=grande", "api/Clientes?busqueda=grande", null),
                ("Clientes: estado=suspendido", "api/Clientes?estado=suspendido", null),
                ("Registro: primera página", "api/Registro", null),
                ("Registro: busqueda=perez", "api/Registro?busqueda=perez", null),
                ("Registro: de Volumen Grande", $"api/Registro?cliente={grande}", null),
                ("Registro: skip=19900", "api/Registro?skip=19900", null),
            };

            Console.WriteLine($"API: {baseApi}  Repeticiones: {repeticiones} (+{Calentamiento} de calentamiento)  Fecha: {DateTime.Now:yyyy-MM-dd HH:mm}");
            Console.WriteLine();
            Console.WriteLine("| Consulta | p50 (ms) | p95 (ms) | Resultado |");
            Console.WriteLine("| --- | ---: | ---: | --- |");

            var todasCumplen = true;
            foreach (var (nombre, ruta, cliente) in consultas)
            {
                string resultado = "";
                for (var i = 0; i < Calentamiento; i++)
                    resultado = await LlamarAsync(http, ruta, cliente);

                var tiempos = new List<double>(repeticiones);
                for (var i = 0; i < repeticiones; i++)
                {
                    var reloj = Stopwatch.StartNew();
                    await LlamarAsync(http, ruta, cliente);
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

        /// <summary>Id del cliente con ese nombre, buscándolo en api/Clientes.</summary>
        private static async Task<Guid?> IdDeClienteAsync(HttpClient http, string nombre)
        {
            using var respuesta = await http.GetAsync($"api/Clientes?busqueda={Uri.EscapeDataString(nombre)}");
            if (respuesta.StatusCode != HttpStatusCode.OK)
                return null;
            using var json = JsonDocument.Parse(await respuesta.Content.ReadAsStringAsync());
            foreach (var item in json.RootElement.GetProperty("data").GetProperty("items").EnumerateArray())
            {
                if (item.GetProperty("nombre").GetString() == nombre)
                    return item.GetProperty("id").GetGuid();
            }
            return null;
        }

        /// <summary>GET que exige 200 y success; devuelve un resumen del resultado (total, cantidad o ítems).</summary>
        private static async Task<string> LlamarAsync(HttpClient http, string ruta, Guid? cliente)
        {
            using var pedido = new HttpRequestMessage(HttpMethod.Get, ruta);
            if (cliente is { } id)
                pedido.Headers.Add("X-Cliente-Id", id.ToString());
            using var respuesta = await http.SendAsync(pedido);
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
            if (data.TryGetProperty("cuentas", out var cuentas))
                return $"{cuentas.GetArrayLength()} cuentas";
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
