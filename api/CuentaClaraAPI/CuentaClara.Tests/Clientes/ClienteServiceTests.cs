using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Clientes;
using CuentaClara.Application.DTOs.Registro;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Tests.Administracion;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Clientes
{
    /// <summary>
    /// SPEC 09, A4 y A5: alta, edición, suspensión, reactivación, borrado y lista de clientes con ClienteService y
    /// ClienteRepository sobre InMemory; y el registro de acciones (R1 y R2). La base trae "Cliente de pruebas"
    /// (activo) y "Cliente suspendido".
    /// </summary>
    public class ClienteServiceTests : IdentityEnMemoria
    {
        private const string CuitValido = "20-12345678-6";
        private const string CuitValidoNormalizado = "20123456786";
        private const string OtroCuitValido = "30712345671";

        private static GuardarClienteDto Datos(string nombre = "Empresa Uno", string? cuit = null, string? email = null, string? notas = null) =>
            new() { Nombre = nombre, Cuit = cuit, EmailContacto = email, Notas = notas };

        private async Task<ClienteDto> CrearAsync(GuardarClienteDto dto)
        {
            using var s = Nuevos();
            var resultado = await s.ClienteService.CrearAsync(dto);
            Assert.True(resultado.Success, resultado.ErrorMessage);
            return resultado.Cliente!;
        }

        private async Task AgregarLiquidacionAsync(Guid clienteId, DateTime carga)
        {
            using var s = Nuevos();
            s.Contexto.Liquidaciones.Add(new Liquidacion
            {
                Id = Guid.NewGuid(),
                ClienteId = clienteId,
                Procesadora = Procesadora.Payway,
                Formato = FormatoArchivo.Pdf,
                NumeroLiquidacion = Guid.NewGuid().ToString("N")[..10],
                FechaLiquidacion = new DateOnly(2026, 11, 30),
                NombreArchivo = "liq.pdf",
                HashSha256 = Guid.NewGuid().ToString("N"),
                SubidoPorNombre = "Alguien",
                FechaCargaUtc = carga
            });
            await s.Contexto.SaveChangesAsync();
        }

        // ---------- CUIT ----------

        [Theory]
        [InlineData("20-12345678-6", true, "20123456786")]
        [InlineData("20 12345678 6", true, "20123456786")]
        [InlineData("30712345671", true, "30712345671")]
        [InlineData("", true, null)]
        [InlineData(null, true, null)]
        [InlineData("20-12345678-0", false, null)]
        [InlineData("2012345678", false, null)]
        [InlineData("20-1234567A-6", false, null)]
        public void ValidadorCuit_NormalizaYControlaElDigitoVerificador(string? texto, bool valido, string? esperado)
        {
            var (ok, cuit) = Application.Clientes.ValidadorCuit.Normalizar(texto);
            Assert.Equal(valido, ok);
            Assert.Equal(esperado, cuit);
        }

        // ---------- Alta ----------

        [Theory]
        [InlineData("", null, null, MensajesClientes.NombreObligatorio)]
        [InlineData(" X ", null, null, MensajesClientes.NombreLargo)]
        [InlineData("Empresa", "20-12345678-0", null, MensajesClientes.CuitInvalido)]
        [InlineData("Empresa", null, "no-es-un-email", MensajesClientes.EmailInvalido)]
        public async Task Crear_ConDatosNoValidosEsValidacion(string nombre, string? cuit, string? email, string mensaje)
        {
            using var s = Nuevos();
            var resultado = await s.ClienteService.CrearAsync(Datos(nombre, cuit, email));

            Assert.False(resultado.Success);
            Assert.Equal(TipoError.Validacion, resultado.Error);
            Assert.Equal(mensaje, resultado.ErrorMessage);
        }

        [Fact]
        public async Task Crear_ConNotasDeMasDe1000EsValidacion()
        {
            using var s = Nuevos();
            var resultado = await s.ClienteService.CrearAsync(Datos(notas: new string('n', 1001)));

            Assert.Equal(MensajesClientes.NotasLargas, resultado.ErrorMessage);
        }

        [Fact]
        public async Task Crear_NormalizaElCuitCopiaElPlanModeloYQuedaRegistrado()
        {
            var cliente = await CrearAsync(Datos("  Empresa Uno  ", CuitValido, " contacto@empresa.com ", "  "));

            Assert.Equal("Empresa Uno", cliente.Nombre);
            Assert.Equal(CuitValidoNormalizado, cliente.Cuit);
            Assert.Equal("contacto@empresa.com", cliente.EmailContacto);
            Assert.Null(cliente.Notas);
            Assert.True(cliente.Activo);

            using (var s = Nuevos())
                Assert.Equal(13, await s.Contexto.CuentasContables.CountAsync(c => c.ClienteId == cliente.Id));

            var fila = Assert.Single(Registro());
            Assert.Equal(TipoAccion.ClienteCreado, fila.Accion);
            Assert.Equal(cliente.Id, fila.ClienteId);
            Assert.Equal("Empresa Uno", fila.ClienteNombre);
            Assert.True(fila.PorAdmin);
            Assert.Contains("20-12345678-6", fila.Detalle);
        }

        [Fact]
        public async Task Crear_ConNombreOCuitRepetidoEsConflicto()
        {
            await CrearAsync(Datos("Empresa Uno", CuitValido));
            using var s = Nuevos();

            var mismoNombre = await s.ClienteService.CrearAsync(Datos("Empresa Uno", OtroCuitValido));
            var mismoCuit = await s.ClienteService.CrearAsync(Datos("Empresa Dos", "20123456786"));

            Assert.Equal(TipoError.Conflicto, mismoNombre.Error);
            Assert.Equal(MensajesClientes.NombreRepetido, mismoNombre.ErrorMessage);
            Assert.Equal(TipoError.Conflicto, mismoCuit.Error);
            Assert.Equal(MensajesClientes.CuitRepetido, mismoCuit.ErrorMessage);
        }

        // ---------- Edición ----------

        [Fact]
        public async Task Actualizar_CambiaLosDatosYRegistraLosCambios()
        {
            var cliente = await CrearAsync(Datos("Empresa Uno", CuitValido));
            using (var s = Nuevos())
            {
                var resultado = await s.ClienteService.ActualizarAsync(cliente.Id, Datos("Empresa Uno SA", CuitValido, "a@b.com"));
                Assert.True(resultado.Success, resultado.ErrorMessage);
                Assert.Equal("Empresa Uno SA", resultado.Cliente!.Nombre);
            }

            var fila = Registro().Last();
            Assert.Equal(TipoAccion.ClienteEditado, fila.Accion);
            Assert.Contains("nombre: Empresa Uno → Empresa Uno SA", fila.Detalle);
            Assert.Contains("email:", fila.Detalle);
            Assert.DoesNotContain("CUIT", fila.Detalle);
        }

        [Fact]
        public async Task Actualizar_SinCambiosNoRegistraYConElNombreDeOtroEsConflicto()
        {
            var cliente = await CrearAsync(Datos("Empresa Uno"));
            using var s = Nuevos();

            Assert.True((await s.ClienteService.ActualizarAsync(cliente.Id, Datos("Empresa Uno"))).Success);
            var conflicto = await s.ClienteService.ActualizarAsync(cliente.Id, Datos(NombreClientePruebas));
            var inexistente = await s.ClienteService.ActualizarAsync(Guid.NewGuid(), Datos("Otro"));

            Assert.Equal(TipoError.Conflicto, conflicto.Error);
            Assert.Equal(TipoError.NoEncontrado, inexistente.Error);
            Assert.Single(Registro());
        }

        // ---------- Suspender y reactivar ----------

        [Fact]
        public async Task SuspenderYReactivar_CambianElEstadoUnaVezCadaUno()
        {
            using (var s = Nuevos())
            {
                var suspendido = await s.ClienteService.SuspenderAsync(ClientePruebas);
                Assert.False(suspendido.Cliente!.Activo);
                Assert.NotNull(suspendido.Cliente.FechaSuspensionUtc);
            }
            using (var s = Nuevos())
                Assert.False((await s.ClienteService.SuspenderAsync(ClientePruebas)).Cliente!.Activo);
            using (var s = Nuevos())
            {
                var reactivado = await s.ClienteService.ReactivarAsync(ClientePruebas);
                Assert.True(reactivado.Cliente!.Activo);
                Assert.Null(reactivado.Cliente.FechaSuspensionUtc);
                Assert.Equal(TipoError.NoEncontrado, (await s.ClienteService.SuspenderAsync(Guid.NewGuid())).Error);
            }

            Assert.Equal(new[] { TipoAccion.ClienteSuspendido, TipoAccion.ClienteReactivado }, Registro().Select(r => r.Accion));
        }

        // ---------- Borrar ----------

        [Fact]
        public async Task Borrar_ConUsuariosOLiquidacionesEsConflictoYVacioBorraConSuPlan()
        {
            await CrearUsuarioAsync("ana", roles: [NombresRoles.Cliente]); // queda en "Cliente de pruebas"
            await AgregarLiquidacionAsync(ClienteSuspendido, DateTime.UtcNow);
            var vacio = await CrearAsync(Datos("Empresa Vacía"));

            using (var s = Nuevos())
            {
                var conUsuarios = await s.ClienteService.BorrarAsync(ClientePruebas);
                var conLiquidaciones = await s.ClienteService.BorrarAsync(ClienteSuspendido);
                Assert.Equal(TipoError.Conflicto, conUsuarios.Error);
                Assert.Equal(MensajesClientes.ClienteConDatos, conUsuarios.ErrorMessage);
                Assert.Equal(TipoError.Conflicto, conLiquidaciones.Error);
                Assert.Equal(TipoError.NoEncontrado, (await s.ClienteService.BorrarAsync(Guid.NewGuid())).Error);
            }
            using (var s = Nuevos())
                Assert.True((await s.ClienteService.BorrarAsync(vacio.Id)).Success);

            using var lectura = Nuevos();
            Assert.False(await lectura.Contexto.Clientes.AnyAsync(c => c.Id == vacio.Id));
            Assert.False(await lectura.Contexto.CuentasContables.IgnoreQueryFilters().AnyAsync(c => c.ClienteId == vacio.Id));
            var fila = Registro().Last();
            Assert.Equal(TipoAccion.ClienteBorrado, fila.Accion);
            Assert.Equal("Empresa Vacía", fila.ClienteNombre);
        }

        // ---------- Lista ----------

        [Fact]
        public async Task Listar_ConConteosFiltrosYBusquedaPorCuit()
        {
            await CrearUsuarioAsync("ana", roles: [NombresRoles.Cliente]);
            await CrearUsuarioAsync("bruno", roles: [NombresRoles.Cliente]);
            var ultima = new DateTime(2026, 12, 10, 15, 0, 0, DateTimeKind.Utc);
            await AgregarLiquidacionAsync(ClientePruebas, ultima.AddDays(-3));
            await AgregarLiquidacionAsync(ClientePruebas, ultima);
            await CrearAsync(Datos("Empresa Uno", CuitValido));

            // Con un cliente elegido en el selector, la pantalla de Clientes cuenta igual todo.
            using var s = Nuevos(c => c.ElegirCliente(ClienteSuspendido, NombreClienteSuspendido));
            var todos = await s.ClienteService.ListarAsync(new ConsultaClientes());
            Assert.Equal(new[] { NombreClientePruebas, NombreClienteSuspendido, "Empresa Uno" }, todos.Items.Select(c => c.Nombre));
            var pruebas = todos.Items[0];
            Assert.Equal(2, pruebas.CantidadUsuarios);
            Assert.Equal(2, pruebas.CantidadLiquidaciones);
            Assert.Equal(ultima, pruebas.UltimaCargaUtc);

            var suspendidos = await s.ClienteService.ListarAsync(new ConsultaClientes { Estado = "suspendido" });
            Assert.Equal(NombreClienteSuspendido, Assert.Single(suspendidos.Items).Nombre);
            var porCuit = await s.ClienteService.ListarAsync(new ConsultaClientes { Busqueda = "20-12345678" });
            Assert.Equal("Empresa Uno", Assert.Single(porCuit.Items).Nombre);
            await Assert.ThrowsAsync<ArgumentException>(() => s.ClienteService.ListarAsync(new ConsultaClientes { Estado = "borrado" }));
            await Assert.ThrowsAsync<ArgumentException>(() => s.ClienteService.ListarAsync(new ConsultaClientes { Orden = "cuit" }));
        }

        // ---------- Registro (R2) ----------

        [Fact]
        public async Task Registro_FiltraPorClienteAccionYTextoDelMasNuevoAlMasViejo()
        {
            var uno = await CrearAsync(Datos("Empresa Uno"));
            await CrearAsync(Datos("Empresa Dos"));
            using (var s = Nuevos())
                await s.ClienteService.SuspenderAsync(uno.Id);

            using var lectura = Nuevos();
            var todo = await lectura.RegistroService.ListarAsync(new ConsultaRegistro());
            Assert.Equal(3, todo.Total);
            Assert.Equal(TipoAccion.ClienteSuspendido, todo.Items[0].Accion);

            var deUno = await lectura.RegistroService.ListarAsync(new ConsultaRegistro { Cliente = uno.Id });
            Assert.Equal(2, deUno.Total);
            var altas = await lectura.RegistroService.ListarAsync(new ConsultaRegistro { Accion = TipoAccion.ClienteCreado, Orden = "fecha" });
            Assert.Equal(new[] { "Empresa Uno", "Empresa Dos" }, altas.Items.Select(i => i.ClienteNombre));
            var porTexto = await lectura.RegistroService.ListarAsync(new ConsultaRegistro { Busqueda = "dos" });
            Assert.Equal("Empresa Dos", Assert.Single(porTexto.Items).ClienteNombre);
            var hoy = DateOnly.FromDateTime(DateTime.Now);
            Assert.Equal(3, (await lectura.RegistroService.ListarAsync(new ConsultaRegistro { Desde = hoy, Hasta = hoy })).Total);
            Assert.Equal(0, (await lectura.RegistroService.ListarAsync(new ConsultaRegistro { Hasta = hoy.AddDays(-1) })).Total);
            await Assert.ThrowsAsync<ArgumentException>(() => lectura.RegistroService.ListarAsync(new ConsultaRegistro { Orden = "usuario" }));
        }
    }
}
