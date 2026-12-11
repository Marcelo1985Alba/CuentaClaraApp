namespace CuentaClara.API.Extensions
{
    /// <summary>
    /// Carpeta de las imágenes subidas (SPEC 08, D3). Con Uploads:Ruta vacía es wwwroot/uploads, como siempre.
    /// Con valor se expanden las variables de entorno: en Azure vale %HOME%\data\uploads, fuera de la carpeta
    /// del sitio, porque el despliegue por zip la limpia. Las URL no cambian: /uploads/users/{archivo}.
    /// </summary>
    public static class RutaUploads
    {
        public const string Clave = "Uploads:Ruta";

        /// <summary>Ruta de pedido con la que se sirven las imágenes.</summary>
        public const string RutaPedido = "/uploads";

        public static string Resolver(IConfiguration configuracion, IWebHostEnvironment entorno)
        {
            ArgumentNullException.ThrowIfNull(configuracion);
            ArgumentNullException.ThrowIfNull(entorno);

            // WebRootPath es null si wwwroot no existía al arrancar.
            var webRoot = string.IsNullOrEmpty(entorno.WebRootPath)
                ? Path.Combine(entorno.ContentRootPath, "wwwroot")
                : entorno.WebRootPath;
            return Resolver(configuracion[Clave], webRoot);
        }

        public static string Resolver(string? configurada, string webRoot)
        {
            if (string.IsNullOrWhiteSpace(configurada))
                return Path.Combine(webRoot, "uploads");

            return Path.GetFullPath(Environment.ExpandEnvironmentVariables(configurada.Trim()));
        }
    }
}
