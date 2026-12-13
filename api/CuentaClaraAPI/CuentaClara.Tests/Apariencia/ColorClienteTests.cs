using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Clientes;
using CuentaClara.Domain.Entities.Apariencia;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Tests.Administracion;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Apariencia
{
    /// <summary>
    /// SPEC 12, E4 e I3: el color de cada cliente con ClienteService y ClienteRepository sobre InMemory. El alta y la
    /// edición lo guardan, la lista y el detalle lo devuelven, y ClienteEditado lo registra como cualquier otro campo.
    /// </summary>
    public class ColorClienteTests : IdentityEnMemoria
    {
        private static GuardarClienteDto Datos(string nombre = "Empresa Uno", Acento? acento = null, string? cuit = null) =>
            new() { Nombre = nombre, Cuit = cuit, Acento = acento };

        private async Task<ClienteDto> CrearAsync(GuardarClienteDto dto)
        {
            using var s = Nuevos();
            var resultado = await s.ClienteService.CrearAsync(dto);
            Assert.True(resultado.Success, resultado.ErrorMessage);
            return resultado.Cliente!;
        }

        private async Task<Acento?> AcentoGuardadoAsync(Guid id)
        {
            using var s = Nuevos();
            return (await s.Contexto.Clientes.AsNoTracking().SingleAsync(c => c.Id == id)).Acento;
        }

        [Fact]
        public async Task Crear_GuardaElColorYLoDevuelve()
        {
            var cliente = await CrearAsync(Datos(acento: Acento.Violeta));

            Assert.Equal(Acento.Violeta, cliente.Acento);
            Assert.Equal(Acento.Violeta, await AcentoGuardadoAsync(cliente.Id));
            Assert.Equal(TipoAccion.ClienteCreado, Assert.Single(Registro()).Accion);
        }

        [Fact]
        public async Task Crear_SinColorQuedaEnNull()
        {
            var cliente = await CrearAsync(Datos());

            Assert.Null(cliente.Acento);
            Assert.Null(await AcentoGuardadoAsync(cliente.Id));
        }

        [Fact]
        public async Task Crear_ConUnNumeroQueNoEsUnAcentoEsValidacionYNoCreaNada()
        {
            using var s = Nuevos();
            var resultado = await s.ClienteService.CrearAsync(Datos(acento: (Acento)99));

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Validacion, resultado.Error);
            Assert.Equal(MensajesClientes.ColorInvalido, resultado.ErrorMessage);
            Assert.False(await s.Contexto.Clientes.AnyAsync(c => c.Nombre == "Empresa Uno"));
            Assert.Empty(Registro());
        }

        [Fact]
        public async Task Actualizar_CambiaElColorYClienteEditadoLoIncluye()
        {
            var cliente = await CrearAsync(Datos(acento: Acento.Azul));

            using (var s = Nuevos())
            {
                var resultado = await s.ClienteService.ActualizarAsync(cliente.Id, Datos(acento: Acento.Violeta));
                Assert.True(resultado.Success, resultado.ErrorMessage);
                Assert.Equal(Acento.Violeta, resultado.Cliente!.Acento);
            }

            Assert.Equal(Acento.Violeta, await AcentoGuardadoAsync(cliente.Id));
            var editado = Registro().Last();
            Assert.Equal(TipoAccion.ClienteEditado, editado.Accion);
            Assert.Equal(cliente.Id, editado.ClienteId);
            Assert.Contains("color: Azul → Violeta", editado.Detalle);
        }

        [Fact]
        public async Task Actualizar_SinColorLoQuitaYLoRegistra()
        {
            var cliente = await CrearAsync(Datos(acento: Acento.Indigo));

            using (var s = Nuevos())
            {
                var resultado = await s.ClienteService.ActualizarAsync(cliente.Id, Datos());
                Assert.True(resultado.Success, resultado.ErrorMessage);
                Assert.Null(resultado.Cliente!.Acento);
            }

            Assert.Null(await AcentoGuardadoAsync(cliente.Id));
            Assert.Contains("color: Índigo → (sin color)", Registro().Last().Detalle);
        }

        [Fact]
        public async Task Actualizar_ConElMismoColorNoRegistraNada()
        {
            var cliente = await CrearAsync(Datos(acento: Acento.Grafito));

            using (var s = Nuevos())
                Assert.True((await s.ClienteService.ActualizarAsync(cliente.Id, Datos(acento: Acento.Grafito))).Success);

            Assert.Equal(new[] { TipoAccion.ClienteCreado }, Registro().Select(r => r.Accion));
        }

        [Fact]
        public async Task Actualizar_ConUnNumeroQueNoEsUnAcentoEsValidacionYNoCambiaNada()
        {
            var cliente = await CrearAsync(Datos(acento: Acento.Cian));

            using (var s = Nuevos())
            {
                var resultado = await s.ClienteService.ActualizarAsync(cliente.Id, Datos(acento: (Acento)(-1)));
                Assert.Equal(TipoError.Validacion, resultado.Error);
                Assert.Equal(MensajesClientes.ColorInvalido, resultado.ErrorMessage);
            }

            Assert.Equal(Acento.Cian, await AcentoGuardadoAsync(cliente.Id));
        }

        [Fact]
        public async Task ListarYObtener_DevuelvenElColor()
        {
            var violeta = await CrearAsync(Datos("Empresa Violeta", Acento.Violeta));
            await CrearAsync(Datos("Empresa Sin Color"));

            using var s = Nuevos();
            var pagina = await s.ClienteService.ListarAsync(new ConsultaClientes());
            var detalle = await s.ClienteService.ObtenerAsync(violeta.Id);

            Assert.Equal(Acento.Violeta, Assert.Single(pagina.Items, c => c.Nombre == "Empresa Violeta").Acento);
            Assert.Null(Assert.Single(pagina.Items, c => c.Nombre == "Empresa Sin Color").Acento);
            Assert.Null(Assert.Single(pagina.Items, c => c.Nombre == NombreClientePruebas).Acento);
            Assert.Equal(Acento.Violeta, detalle.Cliente!.Acento);
        }

        [Fact]
        public async Task SuspenderYReactivar_ConservanElColor()
        {
            var cliente = await CrearAsync(Datos(acento: Acento.Azul));

            using (var s = Nuevos())
            {
                Assert.Equal(Acento.Azul, (await s.ClienteService.SuspenderAsync(cliente.Id)).Cliente!.Acento);
                Assert.Equal(Acento.Azul, (await s.ClienteService.ReactivarAsync(cliente.Id)).Cliente!.Acento);
            }
        }

        [Theory]
        [InlineData(null, "(sin color)")]
        [InlineData(Acento.Esmeralda, "Esmeralda")]
        [InlineData(Acento.Cian, "Cian")]
        [InlineData(Acento.Azul, "Azul")]
        [InlineData(Acento.Indigo, "Índigo")]
        [InlineData(Acento.Violeta, "Violeta")]
        [InlineData(Acento.Grafito, "Grafito")]
        public void NombreColor_EsElNombreEnEspanol(Acento? acento, string nombre)
        {
            Assert.Equal(nombre, MensajesClientes.NombreColor(acento));
        }
    }
}
