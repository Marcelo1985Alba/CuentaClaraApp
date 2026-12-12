namespace CuentaClara.Application.Notificaciones
{
    /// <summary>
    /// Claves VAPID del push (SPEC 11, E1): Push:ClavePublica, Push:ClavePrivada y Push:Asunto. En desarrollo van en
    /// dotnet user-secrets y en Azure en Push__*. Si falta alguna o no es válida, el push queda apagado: la API
    /// arranca igual, preferencias responde pushHabilitado: false y no se envía nada.
    /// </summary>
    public sealed class OpcionesPush
    {
        public const string Seccion = "Push";

        /// <summary>Clave pública P-256 sin comprimir: 0x04 + x + y.</summary>
        private const int BytesClavePublica = 65;

        /// <summary>Escalar d de la clave privada P-256.</summary>
        private const int BytesClavePrivada = 32;

        private OpcionesPush(string? clavePublica, string? clavePrivada, string? asunto, bool habilitado)
        {
            ClavePublica = clavePublica;
            ClavePrivada = clavePrivada;
            Asunto = asunto;
            Habilitado = habilitado;
        }

        /// <summary>Las tres claves están y son válidas.</summary>
        public bool Habilitado { get; }

        /// <summary>Clave pública VAPID en base64url (la usa el front para suscribirse). Null si el push está apagado.</summary>
        public string? ClavePublica { get; }

        /// <summary>Clave privada VAPID en base64url. Nunca se registra ni sale de la API.</summary>
        public string? ClavePrivada { get; }

        /// <summary>Contacto del emisor para los servicios push: una URL https:// o un mailto:.</summary>
        public string? Asunto { get; }

        /// <summary>Push apagado.</summary>
        public static OpcionesPush Apagado { get; } = new(null, null, null, false);

        /// <summary>
        /// Valida la configuración. Devuelve las opciones (apagadas si algo falta o no es válido) y, en ese caso, el
        /// motivo para el aviso del log (sin las claves).
        /// </summary>
        public static (OpcionesPush Opciones, string? Problema) Crear(string? clavePublica, string? clavePrivada, string? asunto)
        {
            var publica = clavePublica?.Trim() ?? "";
            var privada = clavePrivada?.Trim() ?? "";
            var contacto = asunto?.Trim() ?? "";

            var faltan = new List<string>();
            if (publica.Length == 0) faltan.Add($"{Seccion}:ClavePublica");
            if (privada.Length == 0) faltan.Add($"{Seccion}:ClavePrivada");
            if (contacto.Length == 0) faltan.Add($"{Seccion}:Asunto");
            if (faltan.Count > 0)
                return (Apagado, $"Faltan {string.Join(", ", faltan)}.");

            var bytesPublica = Base64Url.Decodificar(publica);
            if (bytesPublica is not { Length: BytesClavePublica } || bytesPublica[0] != 0x04)
                return (Apagado, $"{Seccion}:ClavePublica no es una clave P-256 sin comprimir en base64url ({BytesClavePublica} bytes).");
            if (Base64Url.Decodificar(privada) is not { Length: BytesClavePrivada })
                return (Apagado, $"{Seccion}:ClavePrivada no es una clave P-256 en base64url ({BytesClavePrivada} bytes).");
            if (!AsuntoValido(contacto))
                return (Apagado, $"{Seccion}:Asunto tiene que ser una URL https:// o un mailto:.");

            return (new OpcionesPush(publica, privada, contacto, habilitado: true), null);
        }

        private static bool AsuntoValido(string asunto) =>
            (asunto.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase) && asunto.Length > "mailto:".Length)
            || (Uri.TryCreate(asunto, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps);
    }

    /// <summary>Base64 para URL sin relleno (RFC 4648, sección 5), el formato de las claves VAPID y de Web Push.</summary>
    public static class Base64Url
    {
        public static string Codificar(ReadOnlySpan<byte> bytes) =>
            Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

        /// <summary>Los bytes, o null si el texto no es base64url válido.</summary>
        public static byte[]? Decodificar(string? texto)
        {
            if (string.IsNullOrEmpty(texto))
                return null;

            var base64 = texto.Replace('-', '+').Replace('_', '/');
            base64 = (base64.Length % 4) switch
            {
                2 => base64 + "==",
                3 => base64 + "=",
                0 => base64,
                _ => null!
            };
            if (base64 == null)
                return null;

            try
            {
                return Convert.FromBase64String(base64);
            }
            catch (FormatException)
            {
                return null;
            }
        }
    }
}
