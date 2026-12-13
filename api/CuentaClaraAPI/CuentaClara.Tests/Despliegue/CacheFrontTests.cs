using CuentaClara.API.Extensions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace CuentaClara.Tests.Despliegue
{
    /// <summary>
    /// Caché HTTP del front publicado (SPEC 11, P7): qué Cache-Control lleva cada archivo y el Content-Type del manifest,
    /// con el UseStaticFiles real sobre una carpeta wwwroot temporal (sin servidor).
    /// </summary>
    public class CacheFrontTests : IDisposable
    {
        private readonly string _raiz = Path.Combine(Path.GetTempPath(), $"cc-cache-front-{Guid.NewGuid():N}");

        public CacheFrontTests()
        {
            var wwwroot = Path.Combine(_raiz, "wwwroot");
            foreach (var archivo in new[]
                     {
                         "index.html", "es/index.html", "es/ngsw.json", "es/ngsw-worker.js", "es/safety-worker.js",
                         "es/worker-basic.min.js", "es/manifest.webmanifest", "es/main.0123456789abcdef.js",
                         "es/styles.fedcba9876543210.css", "es/chunk-ABCD1234.js", "es/main.js", "es/theme-light.css",
                         "es/theme-light-contrast.css", "es/theme-dark-contrast.css",
                         "es/assets/icons/icon-192.png", "uploads/users/foto.png"
                     })
            {
                var ruta = Path.Combine(wwwroot, archivo);
                Directory.CreateDirectory(Path.GetDirectoryName(ruta)!);
                File.WriteAllText(ruta, "x");
            }
        }

        public void Dispose()
        {
            try { Directory.Delete(_raiz, recursive: true); } catch (IOException) { }
        }

        private async Task<HttpResponse> PedirAsync(string ruta)
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { ContentRootPath = _raiz, WebRootPath = "wwwroot" });
            await using var app = builder.Build();
            app.UseStaticFiles(CacheFront.OpcionesArchivosEstaticos());
            var pipeline = ((IApplicationBuilder)app).Build();

            using var scope = app.Services.CreateScope();
            var contexto = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
            contexto.Request.Method = HttpMethods.Get;
            contexto.Request.Path = ruta;
            contexto.Response.Body = new MemoryStream();
            await pipeline(contexto);
            return contexto.Response;
        }

        [Theory]
        [InlineData("/index.html")]
        [InlineData("/es/index.html")]
        [InlineData("/es/ngsw.json")]
        [InlineData("/es/ngsw-worker.js")]
        [InlineData("/es/safety-worker.js")]
        [InlineData("/es/worker-basic.min.js")]
        [InlineData("/es/manifest.webmanifest")]
        [InlineData("/es/theme-light-contrast.css")] // SPEC 12: inject: false, sin hash
        [InlineData("/es/theme-dark-contrast.css")]
        public async Task LoQueDecideLaVersionSeRevalidaSiempre(string ruta)
        {
            var respuesta = await PedirAsync(ruta);

            Assert.Equal(StatusCodes.Status200OK, respuesta.StatusCode);
            Assert.Equal("no-cache", respuesta.Headers.CacheControl.ToString());
        }

        [Theory]
        [InlineData("/es/main.0123456789abcdef.js")]
        [InlineData("/es/styles.fedcba9876543210.css")]
        [InlineData("/es/chunk-ABCD1234.js")]
        public async Task LosJsYCssConHashSeGuardanUnAnio(string ruta)
        {
            var respuesta = await PedirAsync(ruta);

            Assert.Equal(StatusCodes.Status200OK, respuesta.StatusCode);
            Assert.Equal("public, max-age=31536000, immutable", respuesta.Headers.CacheControl.ToString());
        }

        [Theory]
        [InlineData("/es/main.js")]
        [InlineData("/es/theme-light.css")]
        [InlineData("/es/assets/icons/icon-192.png")]
        [InlineData("/uploads/users/foto.png")]
        public async Task ElRestoQuedaComoSiempre(string ruta)
        {
            var respuesta = await PedirAsync(ruta);

            Assert.Equal(StatusCodes.Status200OK, respuesta.StatusCode);
            Assert.True(string.IsNullOrEmpty(respuesta.Headers.CacheControl.ToString()));
        }

        [Fact]
        public async Task ElManifestSaleComoApplicationManifestJson()
        {
            var respuesta = await PedirAsync("/es/manifest.webmanifest");

            Assert.Equal("application/manifest+json", respuesta.ContentType);
        }

        [Theory]
        [InlineData("INDEX.HTML", "no-cache")]
        [InlineData("main.0123456789ABCDEF.js", null)] // el builder browser usa hexadecimales en minúscula
        [InlineData("main-abcd1234.js", null)]          // esbuild usa mayúsculas
        [InlineData("main.0123456789abcdef.map", null)]
        [InlineData("", null)]
        public void CacheControl_PorNombre(string nombre, string? esperado)
        {
            Assert.Equal(esperado, CacheFront.CacheControl(nombre));
        }
    }
}
