using CuentaClara.API.Extensions;
using Xunit;

namespace CuentaClara.Tests.Despliegue
{
    /// <summary>Carpeta de las imágenes subidas (SPEC 08, D3).</summary>
    public class RutaUploadsTests
    {
        private static readonly string WebRoot = Path.Combine(Path.GetTempPath(), "cc-webroot");

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   ")]
        public void Sin_configuracion_es_wwwroot_uploads(string? configurada)
        {
            Assert.Equal(Path.Combine(WebRoot, "uploads"), RutaUploads.Resolver(configurada, WebRoot));
        }

        [Fact]
        public void Expande_las_variables_de_entorno()
        {
            var base_ = Path.Combine(Path.GetTempPath(), "cc-home");
            Environment.SetEnvironmentVariable("CC_TEST_HOME", base_);
            try
            {
                var ruta = RutaUploads.Resolver(
                    Path.Combine("%CC_TEST_HOME%", "data", "uploads"), WebRoot);

                Assert.Equal(Path.GetFullPath(Path.Combine(base_, "data", "uploads")), ruta);
            }
            finally
            {
                Environment.SetEnvironmentVariable("CC_TEST_HOME", null);
            }
        }

        [Fact]
        public void Una_ruta_absoluta_queda_igual()
        {
            var absoluta = Path.Combine(Path.GetTempPath(), "cc-uploads");
            Assert.Equal(Path.GetFullPath(absoluta), RutaUploads.Resolver($"  {absoluta}  ", WebRoot));
        }
    }
}
