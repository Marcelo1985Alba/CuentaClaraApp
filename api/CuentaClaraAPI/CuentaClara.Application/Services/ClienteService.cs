using System.Text.RegularExpressions;
using CuentaClara.Application.Clientes;
using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Clientes;
using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Application.Registro;
using CuentaClara.Domain.Entities.Apariencia;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>
    /// Alta, edición, suspensión, reactivación y borrado de clientes (SPEC 09, A4 y A5). Cada modificación se
    /// registra (R1) en el mismo SaveChanges. Reactivar les avisa a sus usuarios (SPEC 11, N2), también en ese SaveChanges.
    /// </summary>
    public class ClienteService : IClienteService
    {
        private const int LargoMinimoNombre = 2;
        private const int LargoMaximoNombre = 200;
        private const int LargoMaximoEmail = 256;
        private const int LargoMaximoNotas = 1000;

        private static readonly Regex FormatoEmail = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled);

        private readonly IClienteRepository _clientes;
        private readonly IRegistroAcciones _registro;
        private readonly INotificador _notificador;

        public ClienteService(IClienteRepository clientes, IRegistroAcciones registro, INotificador notificador)
        {
            _clientes = clientes;
            _registro = registro;
            _notificador = notificador;
        }

        public async Task<Pagina<ClienteResumenDto>> ListarAsync(ConsultaClientes consulta)
        {
            ArgumentNullException.ThrowIfNull(consulta);

            // Lanzan ArgumentException (400 en ErrorHandlerMiddleware) si el paginado, el orden o el estado no son válidos.
            var criterio = consulta.Criterio();
            var (items, total) = await _clientes.ListarAsync(consulta.Filtro(), criterio);
            return new Pagina<ClienteResumenDto> { Items = items.Select(Mapear<ClienteResumenDto>).ToList(), Total = total };
        }

        public async Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> ObtenerAsync(Guid id)
        {
            var resumen = await _clientes.ObtenerResumenAsync(id);
            return resumen == null
                ? (false, null, TipoError.NoEncontrado, MensajesClientes.ClienteNoEncontrado)
                : (true, Mapear<ClienteDto>(resumen), TipoError.Ninguno, null);
        }

        public async Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> CrearAsync(GuardarClienteDto dto)
        {
            var (datos, error) = Validar(dto);
            if (datos == null)
                return (false, null, TipoError.Validacion, error);

            var repetido = await RepetidoAsync(datos, null);
            if (repetido != null)
                return (false, null, TipoError.Conflicto, repetido);

            var cliente = new Cliente
            {
                Id = Guid.NewGuid(),
                Nombre = datos.Nombre,
                Cuit = datos.Cuit,
                EmailContacto = datos.EmailContacto,
                Notas = datos.Notas,
                Acento = datos.Acento,
                Activo = true,
                FechaAltaUtc = DateTime.UtcNow
            };

            await _registro.AgregarAsync(TipoAccion.ClienteCreado, cliente.Id.ToString(),
                $"Cliente {cliente.Nombre} creado{ConCuit(cliente.Cuit)}.", new ClienteAfectado(cliente.Id, cliente.Nombre));
            if (!await _clientes.AgregarConPlanAsync(cliente))
                return (false, null, TipoError.Conflicto, MensajesClientes.NombreOCuitRepetido);

            return (true, Mapear<ClienteDto>(new ClienteResumen { Cliente = cliente }), TipoError.Ninguno, null);
        }

        public async Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> ActualizarAsync(
            Guid id, GuardarClienteDto dto)
        {
            var cliente = await _clientes.ObtenerAsync(id);
            if (cliente == null)
                return (false, null, TipoError.NoEncontrado, MensajesClientes.ClienteNoEncontrado);

            var (datos, error) = Validar(dto);
            if (datos == null)
                return (false, null, TipoError.Validacion, error);

            var repetido = await RepetidoAsync(datos, id);
            if (repetido != null)
                return (false, null, TipoError.Conflicto, repetido);

            var cambios = new List<string>();
            if (cliente.Nombre != datos.Nombre)
                cambios.Add($"nombre: {cliente.Nombre} → {datos.Nombre}");
            if (cliente.Cuit != datos.Cuit)
                cambios.Add($"CUIT: {ValidadorCuit.Formatear(cliente.Cuit) ?? "(sin CUIT)"} → {ValidadorCuit.Formatear(datos.Cuit) ?? "(sin CUIT)"}");
            if (cliente.EmailContacto != datos.EmailContacto)
                cambios.Add($"email: {cliente.EmailContacto ?? "(sin email)"} → {datos.EmailContacto ?? "(sin email)"}");
            if (cliente.Notas != datos.Notas)
                cambios.Add("notas");
            if (cliente.Acento != datos.Acento)
                cambios.Add($"color: {MensajesClientes.NombreColor(cliente.Acento)} → {MensajesClientes.NombreColor(datos.Acento)}");

            cliente.Nombre = datos.Nombre;
            cliente.Cuit = datos.Cuit;
            cliente.EmailContacto = datos.EmailContacto;
            cliente.Notas = datos.Notas;
            cliente.Acento = datos.Acento;

            if (cambios.Count > 0)
            {
                await _registro.AgregarAsync(TipoAccion.ClienteEditado, cliente.Id.ToString(),
                    $"Cliente {cliente.Nombre} editado ({string.Join("; ", cambios)}).", new ClienteAfectado(cliente.Id, cliente.Nombre));
                if (!await _clientes.GuardarCambiosAsync())
                    return (false, null, TipoError.Conflicto, MensajesClientes.NombreOCuitRepetido);
            }

            return await ObtenerAsync(id);
        }

        public async Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> SuspenderAsync(Guid id) =>
            await CambiarEstadoAsync(id, activo: false);

        public async Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> ReactivarAsync(Guid id) =>
            await CambiarEstadoAsync(id, activo: true);

        public async Task<(bool Success, TipoError Error, string? ErrorMessage)> BorrarAsync(Guid id)
        {
            var cliente = await _clientes.ObtenerAsync(id);
            if (cliente == null)
                return (false, TipoError.NoEncontrado, MensajesClientes.ClienteNoEncontrado);

            var (usuarios, liquidaciones) = await _clientes.ContarDatosAsync(id);
            if (usuarios > 0 || liquidaciones > 0)
                return (false, TipoError.Conflicto, MensajesClientes.ClienteConDatos);

            await _registro.AgregarAsync(TipoAccion.ClienteBorrado, cliente.Id.ToString(),
                $"Cliente {cliente.Nombre} borrado.", new ClienteAfectado(cliente.Id, cliente.Nombre));
            await _clientes.BorrarAsync(cliente);
            return (true, TipoError.Ninguno, null);
        }

        // ---------- Ayudas ----------

        /// <summary>Suspender o reactivar. Si ya está en ese estado no cambia nada ni se registra.</summary>
        private async Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> CambiarEstadoAsync(Guid id, bool activo)
        {
            var cliente = await _clientes.ObtenerAsync(id);
            if (cliente == null)
                return (false, null, TipoError.NoEncontrado, MensajesClientes.ClienteNoEncontrado);

            if (cliente.Activo != activo)
            {
                cliente.Activo = activo;
                cliente.FechaSuspensionUtc = activo ? null : DateTime.UtcNow;
                await _registro.AgregarAsync(
                    activo ? TipoAccion.ClienteReactivado : TipoAccion.ClienteSuspendido,
                    cliente.Id.ToString(),
                    $"Cliente {cliente.Nombre} {(activo ? "reactivado" : "suspendido")}.",
                    new ClienteAfectado(cliente.Id, cliente.Nombre));
                if (activo)
                    await _notificador.ClienteReactivadoAsync(cliente);
                await _clientes.GuardarCambiosAsync();
            }

            return await ObtenerAsync(id);
        }

        private sealed record DatosCliente(string Nombre, string? Cuit, string? EmailContacto, string? Notas, Acento? Acento);

        /// <summary>Normaliza y valida el body. Devuelve los datos o el mensaje del primer error (400).</summary>
        private static (DatosCliente? Datos, string? Error) Validar(GuardarClienteDto? dto)
        {
            var nombre = dto?.Nombre?.Trim() ?? "";
            if (nombre.Length == 0)
                return (null, MensajesClientes.NombreObligatorio);
            if (nombre.Length < LargoMinimoNombre || nombre.Length > LargoMaximoNombre)
                return (null, MensajesClientes.NombreLargo);

            var (cuitValido, cuit) = ValidadorCuit.Normalizar(dto?.Cuit);
            if (!cuitValido)
                return (null, MensajesClientes.CuitInvalido);

            var email = Vacio(dto?.EmailContacto);
            if (email != null && (email.Length > LargoMaximoEmail || !FormatoEmail.IsMatch(email)))
                return (null, MensajesClientes.EmailInvalido);

            var notas = Vacio(dto?.Notas);
            if (notas is { Length: > LargoMaximoNotas })
                return (null, MensajesClientes.NotasLargas);

            // Un texto desconocido ("Rosa") ya da 400 al leer el body; un número que no es un acento se rechaza acá.
            var acento = dto?.Acento;
            if (acento is { } valor && !Enum.IsDefined(valor))
                return (null, MensajesClientes.ColorInvalido);

            return (new DatosCliente(nombre, cuit, email, notas, acento), null);
        }

        private async Task<string?> RepetidoAsync(DatosCliente datos, Guid? excepto)
        {
            if (await _clientes.ExisteNombreAsync(datos.Nombre, excepto))
                return MensajesClientes.NombreRepetido;
            if (datos.Cuit != null && await _clientes.ExisteCuitAsync(datos.Cuit, excepto))
                return MensajesClientes.CuitRepetido;
            return null;
        }

        private static string? Vacio(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

        private static string ConCuit(string? cuit) => cuit == null ? "" : $" (CUIT {ValidadorCuit.Formatear(cuit)})";

        private static T Mapear<T>(ClienteResumen resumen) where T : ClienteResumenDto, new()
        {
            var c = resumen.Cliente;
            var dto = new T
            {
                Id = c.Id,
                Nombre = c.Nombre,
                Cuit = c.Cuit,
                EmailContacto = c.EmailContacto,
                Acento = c.Acento,
                Activo = c.Activo,
                FechaAltaUtc = DateTime.SpecifyKind(c.FechaAltaUtc, DateTimeKind.Utc),
                CantidadUsuarios = resumen.CantidadUsuarios,
                CantidadLiquidaciones = resumen.CantidadLiquidaciones,
                UltimaCargaUtc = resumen.UltimaCargaUtc is { } ultima ? DateTime.SpecifyKind(ultima, DateTimeKind.Utc) : null
            };
            if (dto is ClienteDto detalle)
            {
                detalle.Notas = c.Notas;
                detalle.FechaSuspensionUtc = c.FechaSuspensionUtc is { } f ? DateTime.SpecifyKind(f, DateTimeKind.Utc) : null;
            }
            return dto;
        }
    }
}
