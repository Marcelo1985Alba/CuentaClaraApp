using System.Text.RegularExpressions;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Net.Http.Headers;

namespace CuentaClara.API.Extensions
{
    /// <summary>
    /// Caché HTTP del front publicado en wwwroot (SPEC 11, P7). Lo que decide qué versión corre (index.html, los
    /// archivos del service worker y el manifest) se revalida siempre, igual que los bundles de alto contraste (SPEC 12),
    /// que se cargan aparte y no llevan hash; los .js y .css con hash en el nombre no
    /// cambian nunca y se guardan un año. El resto queda como lo sirve UseStaticFiles (ETag y Last-Modified).
    /// </summary>
    public static partial class CacheFront
    {
        public const string SinCache = "no-cache";
        public const string Inmutable = "public, max-age=31536000, immutable";
        public const string TipoManifest = "application/manifest+json";

        /// <summary>Se revalidan en cada pedido, en cualquier carpeta (la raíz y /es/, /en/, /pt/).</summary>
        private static readonly HashSet<string> Revalidar = new(StringComparer.OrdinalIgnoreCase)
        {
            "index.html",
            "ngsw.json",
            "ngsw-worker.js",
            "safety-worker.js",
            "worker-basic.min.js",
            "manifest.webmanifest",
            "theme-light-contrast.css",
            "theme-dark-contrast.css",
        };

        /// <summary>
        /// Con outputHashing: all, el builder browser de Angular 17 agrega 16 hexadecimales ("main.0123456789abcdef.js");
        /// el builder application (esbuild) agrega 8 mayúsculas o dígitos ("main-ABCD1234.js").
        /// </summary>
        [GeneratedRegex(@"(\.[0-9a-f]{16}|-[A-Z0-9]{8})\.(js|css)$", RegexOptions.CultureInvariant)]
        private static partial Regex ConHash();

        /// <summary>El Cache-Control para ese archivo, o null si se deja el de siempre.</summary>
        public static string? CacheControl(string nombreArchivo)
        {
            if (string.IsNullOrEmpty(nombreArchivo))
                return null;
            if (Revalidar.Contains(nombreArchivo))
                return SinCache;
            return ConHash().IsMatch(nombreArchivo) ? Inmutable : null;
        }

        /// <summary>Los tipos de siempre, con .webmanifest como application/manifest+json si el proveedor no lo trae.</summary>
        public static FileExtensionContentTypeProvider TiposDeContenido()
        {
            var proveedor = new FileExtensionContentTypeProvider();
            proveedor.Mappings.TryAdd(".webmanifest", TipoManifest);
            return proveedor;
        }

        /// <summary>Opciones del UseStaticFiles del front.</summary>
        public static StaticFileOptions OpcionesArchivosEstaticos() => new()
        {
            ContentTypeProvider = TiposDeContenido(),
            OnPrepareResponse = contexto =>
            {
                if (CacheControl(contexto.File.Name) is { } cacheControl)
                    contexto.Context.Response.Headers[HeaderNames.CacheControl] = cacheControl;
            }
        };
    }
}
