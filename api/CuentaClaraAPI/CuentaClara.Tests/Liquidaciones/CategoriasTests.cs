using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Tests.Liquidaciones
{
    public class CategoriasTests
    {
        [Fact]
        public void Todas_TieneUnaEntradaPorCategoriaEnElOrdenDelEnum()
        {
            Assert.Equal(Enum.GetValues<CategoriaConcepto>(), Categorias.Todas.Select(c => c.Categoria));
            Assert.Equal(14, Categorias.Todas.Count);
        }

        [Fact]
        public void ConCuenta_SonLas13CategoriasSinSinClasificar()
        {
            Assert.Equal(13, Categorias.ConCuenta.Count);
            Assert.DoesNotContain(Categorias.ConCuenta, c => c.Categoria == CategoriaConcepto.SinClasificar);
        }

        [Theory]
        [InlineData(CategoriaConcepto.SinClasificar, "Sin clasificar", TipoCategoria.SinClasificar)]
        [InlineData(CategoriaConcepto.VentasBrutas, "Ventas brutas", TipoCategoria.Venta)]
        [InlineData(CategoriaConcepto.DevolucionesContracargos, "Devoluciones y contracargos", TipoCategoria.Ajuste)]
        [InlineData(CategoriaConcepto.Arancel, "Arancel / comisión", TipoCategoria.Gasto)]
        [InlineData(CategoriaConcepto.CostoFinanciero, "Costo financiero", TipoCategoria.Gasto)]
        [InlineData(CategoriaConcepto.OtrosCargos, "Otros cargos", TipoCategoria.Gasto)]
        [InlineData(CategoriaConcepto.IvaCreditoFiscal, "IVA crédito fiscal", TipoCategoria.Impuesto)]
        [InlineData(CategoriaConcepto.PercepcionIva, "Percepción de IVA", TipoCategoria.Impuesto)]
        [InlineData(CategoriaConcepto.RetencionIva, "Retención de IVA", TipoCategoria.Impuesto)]
        [InlineData(CategoriaConcepto.RetencionGanancias, "Retención de Ganancias", TipoCategoria.Impuesto)]
        [InlineData(CategoriaConcepto.RetencionIibb, "Retención de Ingresos Brutos", TipoCategoria.Impuesto)]
        [InlineData(CategoriaConcepto.PercepcionIibb, "Percepción de Ingresos Brutos", TipoCategoria.Impuesto)]
        [InlineData(CategoriaConcepto.ImpuestoDebitosCreditos, "Impuesto a los débitos y créditos", TipoCategoria.Impuesto)]
        [InlineData(CategoriaConcepto.ImpuestoSellos, "Impuesto de sellos", TipoCategoria.Impuesto)]
        public void NombreYTipo_SegunLaTablaDelSpec(CategoriaConcepto categoria, string nombre, TipoCategoria tipo)
        {
            Assert.Equal(nombre, Categorias.Nombre(categoria));
            Assert.Equal(tipo, Categorias.Tipo(categoria));
        }

        [Theory]
        [InlineData(TipoCategoria.SinClasificar, "Sin clasificar")]
        [InlineData(TipoCategoria.Venta, "Venta")]
        [InlineData(TipoCategoria.Ajuste, "Ajuste")]
        [InlineData(TipoCategoria.Gasto, "Gasto")]
        [InlineData(TipoCategoria.Impuesto, "Impuesto")]
        public void NombreTipo_EnEspanol(TipoCategoria tipo, string nombre)
        {
            Assert.Equal(nombre, Categorias.NombreTipo(tipo));
        }
    }
}
