using CuentaClara.Volumen;

// CuentaClara.Volumen (SPEC 07, B11):
//   sembrar --conexion "<cadena>"                                   (la base tiene que terminar en _Volumen)
//   medir --api <url> --usuario volumen.admin --clave <clave> [--repeticiones 20]
// Ver docs/rendimiento/volumen.md.

if (args.Length == 0 || args[0] is "-h" or "--help" or "ayuda")
{
    MostrarAyuda();
    return 1;
}

var opciones = Opciones.Leer(args.Skip(1).ToArray());
try
{
    switch (args[0].ToLowerInvariant())
    {
        case "sembrar":
            return await Sembrador.SembrarAsync(opciones.Requerida("conexion"));

        case "medir":
            return await Medidor.MedirAsync(
                opciones.Requerida("api"),
                opciones.Requerida("usuario"),
                opciones.Requerida("clave"),
                int.TryParse(opciones.Opcional("repeticiones"), out var repeticiones) && repeticiones > 0 ? repeticiones : 20);

        default:
            Console.Error.WriteLine($"Comando desconocido: {args[0]}.");
            MostrarAyuda();
            return 1;
    }
}
catch (OpcionFaltanteException ex)
{
    Console.Error.WriteLine(ex.Message);
    MostrarAyuda();
    return 1;
}

static void MostrarAyuda()
{
    Console.WriteLine("""
        CuentaClara.Volumen: siembra una base de volumen y mide la API (SPEC 07, B11).

        Comandos:
          sembrar --conexion "<cadena>"
              Aplica las migraciones y carga 50.000 liquidaciones y 10.000 usuarios sintéticos.
              Se niega si el nombre de la base no termina en _Volumen. Borra la base y la vuelve a crear.
              Crea volumen.admin (Admin) e imprime su contraseña.

          medir --api <url> --usuario volumen.admin --clave <clave> [--repeticiones 20]
              Inicia sesión y llama 20 veces a cada consulta de la tabla de volumen. Imprime p50 y p95.
        """);
}

namespace CuentaClara.Volumen
{
    /// <summary>Opciones "--nombre valor" de la línea de comandos.</summary>
    internal sealed class Opciones
    {
        private readonly Dictionary<string, string> _valores = new(StringComparer.OrdinalIgnoreCase);

        public static Opciones Leer(string[] args)
        {
            var opciones = new Opciones();
            for (var i = 0; i < args.Length; i++)
            {
                if (!args[i].StartsWith("--"))
                    continue;
                var nombre = args[i][2..];
                var valor = i + 1 < args.Length && !args[i + 1].StartsWith("--") ? args[++i] : "";
                opciones._valores[nombre] = valor;
            }
            return opciones;
        }

        public string Requerida(string nombre) =>
            _valores.TryGetValue(nombre, out var valor) && !string.IsNullOrWhiteSpace(valor)
                ? valor
                : throw new OpcionFaltanteException($"Falta la opción --{nombre}.");

        public string? Opcional(string nombre) => _valores.TryGetValue(nombre, out var valor) ? valor : null;
    }

    internal sealed class OpcionFaltanteException(string mensaje) : Exception(mensaje);
}
