using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Notificaciones;

namespace CuentaClara.Application.Notificaciones
{
    /// <summary>
    /// Título y texto de cada notificación push en el idioma de la suscripción (SPEC 11, E3 y F3): es, en y pt
    /// (Brasil). Usan las mismas palabras que el front (core/notificaciones/textos-notificacion.ts); la duplicación
    /// se acepta y un test cubre los 6 tipos en los 3 idiomas. El anuncio no se traduce: es lo que escribió el Admin.
    /// </summary>
    public static class TextosPush
    {
        public const string Espanol = "es";
        public const string Ingles = "en";
        public const string Portugues = "pt";

        public static readonly IReadOnlyList<string> Idiomas = [Espanol, Ingles, Portugues];

        /// <summary>Título de la notificación de prueba: el nombre de la app, igual en los 3 idiomas.</summary>
        public const string TituloPrueba = "CuentaClara";

        private sealed record Textos(
            string TituloLiquidacionNueva,
            string TituloConceptosSinClasificar,
            string TituloLiquidacionBorrada,
            string TituloClienteReactivado,
            string TituloClaveCambiada,
            Func<string, string, string, string> LiquidacionNueva,           // autor, número, procesadora
            Func<int, string> Pendientes,                                     // frase que sigue a LiquidacionNueva
            Func<string, string, string, int, string> ConceptosSinClasificar, // cliente, número, procesadora, n
            Func<string, string, string> LiquidacionBorrada,                  // número, procesadora
            Func<string, string> ClienteReactivado,                           // cliente
            string ClaveCambiada,
            string Prueba,
            string AlguienSinNombre);

        private static readonly Textos Es = new(
            "Liquidación nueva",
            "Conceptos sin clasificar",
            "Liquidación borrada",
            "Cuenta reactivada",
            "Contraseña cambiada",
            (autor, numero, procesadora) => $"{autor} importó la liquidación N.º {numero} de {procesadora}.",
            n => n == 1 ? "Tiene 1 concepto sin clasificar." : $"Tiene {n} conceptos sin clasificar.",
            (cliente, numero, procesadora, n) =>
                $"{cliente}: la liquidación N.º {numero} de {procesadora} tiene {(n == 1 ? "1 concepto sin clasificar" : $"{n} conceptos sin clasificar")}.",
            (numero, procesadora) => $"CuentaClara borró la liquidación N.º {numero} de {procesadora}.",
            cliente => $"La cuenta de {cliente} volvió a estar activa.",
            "Se cambió la contraseña de tu cuenta. Si no fuiste vos, avisá a CuentaClara.",
            "Las notificaciones de CuentaClara funcionan en este dispositivo.",
            "Alguien de tu empresa");

        private static readonly Textos En = new(
            "New settlement",
            "Unclassified line items",
            "Settlement deleted",
            "Account reactivated",
            "Password changed",
            (autor, numero, procesadora) => $"{autor} imported settlement No. {numero} from {procesadora}.",
            n => n == 1 ? "It has 1 unclassified line item." : $"It has {n} unclassified line items.",
            (cliente, numero, procesadora, n) =>
                $"{cliente}: settlement No. {numero} from {procesadora} has {(n == 1 ? "1 unclassified line item" : $"{n} unclassified line items")}.",
            (numero, procesadora) => $"CuentaClara deleted settlement No. {numero} from {procesadora}.",
            cliente => $"{cliente}'s account is active again.",
            "Your account password was changed. If it wasn't you, let CuentaClara know.",
            "CuentaClara notifications work on this device.",
            "Someone from your company");

        private static readonly Textos Pt = new(
            "Nova liquidação",
            "Lançamentos sem classificação",
            "Liquidação excluída",
            "Conta reativada",
            "Senha alterada",
            (autor, numero, procesadora) => $"{autor} importou a liquidação nº {numero} de {procesadora}.",
            n => n == 1 ? "Tem 1 lançamento sem classificação." : $"Tem {n} lançamentos sem classificação.",
            (cliente, numero, procesadora, n) =>
                $"{cliente}: a liquidação nº {numero} de {procesadora} tem {(n == 1 ? "1 lançamento sem classificação" : $"{n} lançamentos sem classificação")}.",
            (numero, procesadora) => $"A CuentaClara excluiu a liquidação nº {numero} de {procesadora}.",
            cliente => $"A conta de {cliente} voltou a ficar ativa.",
            "A senha da sua conta foi alterada. Se não foi você, avise a CuentaClara.",
            "As notificações da CuentaClara funcionam neste dispositivo.",
            "Alguém da sua empresa");

        /// <summary>es, en o pt; cualquier otro valor (o null) es es.</summary>
        public static string Normalizar(string? idioma)
        {
            var codigo = idioma?.Trim().ToLowerInvariant();
            return codigo is Ingles or Portugues ? codigo : Espanol;
        }

        /// <summary>Título y texto de la notificación en el idioma pedido.</summary>
        public static (string Titulo, string Texto) Armar(TipoNotificacion tipo, DatosNotificacion? datos, string? idioma)
        {
            datos ??= new DatosNotificacion();
            var t = De(idioma);
            var numero = datos.Numero ?? "";
            var procesadora = NombreProcesadora(datos.Procesadora);
            var cliente = datos.Cliente ?? "";
            var pendientes = datos.Pendientes ?? 0;

            return tipo switch
            {
                TipoNotificacion.LiquidacionNueva => (
                    t.TituloLiquidacionNueva,
                    t.LiquidacionNueva(string.IsNullOrWhiteSpace(datos.Autor) ? t.AlguienSinNombre : datos.Autor, numero, procesadora)
                        + (pendientes > 0 ? " " + t.Pendientes(pendientes) : "")),
                TipoNotificacion.ConceptosSinClasificar => (
                    t.TituloConceptosSinClasificar,
                    t.ConceptosSinClasificar(cliente, numero, procesadora, pendientes)),
                TipoNotificacion.LiquidacionBorrada => (
                    t.TituloLiquidacionBorrada,
                    t.LiquidacionBorrada(numero, procesadora)),
                TipoNotificacion.ClienteReactivado => (
                    t.TituloClienteReactivado,
                    t.ClienteReactivado(cliente)),
                TipoNotificacion.ClaveCambiada => (
                    t.TituloClaveCambiada,
                    t.ClaveCambiada),
                TipoNotificacion.Anuncio => (datos.Titulo ?? "", datos.Mensaje ?? ""),
                _ => throw new ArgumentOutOfRangeException(nameof(tipo), tipo, "Tipo de notificación no previsto.")
            };
        }

        /// <summary>La notificación de prueba de Mi cuenta (E4).</summary>
        public static (string Titulo, string Texto) Prueba(string? idioma) => (TituloPrueba, De(idioma).Prueba);

        private static Textos De(string? idioma) => Normalizar(idioma) switch
        {
            Ingles => En,
            Portugues => Pt,
            _ => Es
        };

        /// <summary>"MercadoPago" → "Mercado Pago". Si no es un nombre del enum, el texto tal cual.</summary>
        private static string NombreProcesadora(string? procesadora) =>
            Enum.TryParse<Procesadora>(procesadora, ignoreCase: true, out var valor) && Enum.IsDefined(valor)
                ? Procesadoras.Nombre(valor)
                : procesadora ?? "";
    }
}
