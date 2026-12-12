using System.Collections.Concurrent;
using System.Security.Cryptography;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Notificaciones;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Tests.Clientes;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Tests.Notificaciones
{
    /// <summary>Ayudas de los tests de notificaciones y push (SPEC 11) sobre EF Core InMemory, sin Identity.</summary>
    internal static class PruebasNotificaciones
    {
        /// <summary>Agrega un usuario a la tabla Users (y, si es Admin, el rol), sin pasar por UserManager.</summary>
        public static void CrearUsuario(DbContextOptions<ApplicationDbContext> opciones, string id, Guid? clienteId, bool admin = false)
        {
            using var db = PruebasClientes.Contexto(opciones);
            db.Users.Add(new AppUser
            {
                Id = id,
                UserName = id,
                NormalizedUserName = id.ToUpperInvariant(),
                Email = $"{id}@example.com",
                FirstName = "Nombre",
                LastName = "Apellido",
                PhoneNumber = "",
                ImageUrl = "",
                ClienteId = clienteId
            });
            if (admin)
            {
                var rol = db.Roles.FirstOrDefault(r => r.NormalizedName == "ADMIN");
                if (rol == null)
                {
                    rol = new AppUserRole { Name = NombresRoles.Admin, NormalizedName = "ADMIN", Description = "Administrador" };
                    db.Roles.Add(rol);
                }
                db.UserRoles.Add(new IdentityUserRole<string> { UserId = id, RoleId = rol.Id });
            }
            db.SaveChanges();
        }

        /// <summary>Todas las notificaciones guardadas, en orden de alta.</summary>
        public static List<Notificacion> Notificaciones(DbContextOptions<ApplicationDbContext> opciones)
        {
            using var db = PruebasClientes.Contexto(opciones);
            return db.Notificaciones.AsNoTracking().OrderBy(n => n.Id).ToList();
        }

        /// <summary>Guarda notificaciones directamente y devuelve sus ids.</summary>
        public static List<long> Agregar(DbContextOptions<ApplicationDbContext> opciones, params Notificacion[] notificaciones)
        {
            using var db = PruebasClientes.Contexto(opciones);
            db.Notificaciones.AddRange(notificaciones);
            db.SaveChanges();
            return notificaciones.Select(n => n.Id).ToList();
        }

        public static Notificacion Nueva(string usuarioId, TipoNotificacion tipo, DateTime? fechaUtc = null, DatosNotificacion? datos = null) => new()
        {
            UsuarioId = usuarioId,
            Tipo = tipo,
            Datos = datos ?? DatosDe(tipo),
            Enlace = tipo == TipoNotificacion.Anuncio ? null : EnlacesNotificacion.Historial,
            FechaUtc = fechaUtc ?? DateTime.UtcNow
        };

        /// <summary>Datos de ejemplo de cada tipo, como los arma el Notificador.</summary>
        public static DatosNotificacion DatosDe(TipoNotificacion tipo) => tipo switch
        {
            TipoNotificacion.LiquidacionNueva => new DatosNotificacion
            {
                LiquidacionId = Guid.NewGuid(), Procesadora = "Payway", Numero = "000123", Pendientes = 2, Autor = "Ana Pérez"
            },
            TipoNotificacion.ConceptosSinClasificar => new DatosNotificacion
            {
                LiquidacionId = Guid.NewGuid(), Procesadora = "MercadoPago", Numero = "000124", Pendientes = 1,
                ClienteId = PruebasClientes.ClienteA, Cliente = PruebasClientes.NombreA
            },
            TipoNotificacion.LiquidacionBorrada => new DatosNotificacion { Procesadora = "Getnet", Numero = "9100245" },
            TipoNotificacion.ClienteReactivado => new DatosNotificacion { ClienteId = PruebasClientes.ClienteA, Cliente = PruebasClientes.NombreA },
            TipoNotificacion.ClaveCambiada => new DatosNotificacion { PorAdmin = true },
            TipoNotificacion.Anuncio => new DatosNotificacion { Titulo = "Mantenimiento", Mensaje = "El sábado no hay servicio." },
            _ => throw new ArgumentOutOfRangeException(nameof(tipo))
        };

        public static SuscripcionPush Suscripcion(string usuarioId, string idioma, DateTime? ultimoUsoUtc = null)
        {
            var endpoint = $"https://push.example.com/{Guid.NewGuid():N}";
            return new SuscripcionPush
            {
                UsuarioId = usuarioId,
                Endpoint = endpoint,
                EndpointHash = Application.Services.SuscripcionPushService.HashEndpoint(endpoint),
                P256dh = Base64Url.Codificar(new byte[65]),
                Auth = Base64Url.Codificar(new byte[16]),
                Idioma = idioma,
                CreadaUtc = DateTime.UtcNow,
                UltimoUsoUtc = ultimoUsoUtc ?? DateTime.UtcNow
            };
        }

        /// <summary>Opciones de push encendidas, con un par VAPID P-256 generado para el test.</summary>
        public static OpcionesPush PushEncendido()
        {
            var (publica, privada) = ParVapid();
            var (opciones, problema) = OpcionesPush.Crear(publica, privada, "https://localhost:7062");
            Assert.Null(problema);
            Assert.True(opciones.Habilitado);
            return opciones;
        }

        /// <summary>Un par P-256: la pública sin comprimir (0x04 || x || y) y la privada (d), en base64url.</summary>
        public static (string Publica, string Privada) ParVapid()
        {
            using var ec = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            var p = ec.ExportParameters(includePrivateParameters: true);
            return (Base64Url.Codificar(PuntoSinComprimir(p.Q)), Base64Url.Codificar(p.D!));
        }

        public static byte[] PuntoSinComprimir(ECPoint punto)
        {
            var bytes = new byte[65];
            bytes[0] = 0x04;
            punto.X!.CopyTo(bytes, 1);
            punto.Y!.CopyTo(bytes, 33);
            return bytes;
        }
    }

    /// <summary>
    /// Enviador push falso: anota cada envío (después de la demora, si la hay) y responde lo que diga
    /// <see cref="Resultado"/>.
    /// </summary>
    internal sealed class EnviadorFalso : IEnviadorPush
    {
        private readonly ConcurrentQueue<(SuscripcionPush Suscripcion, string Payload)> _envios = new();

        public Func<SuscripcionPush, ResultadoEnvioPush> Resultado { get; set; } = _ => ResultadoEnvioPush.Enviada;

        public TimeSpan Demora { get; set; } = TimeSpan.Zero;

        public IReadOnlyList<(SuscripcionPush Suscripcion, string Payload)> Envios => _envios.ToList();

        public async Task<ResultadoEnvioPush> EnviarAsync(SuscripcionPush suscripcion, string payload, CancellationToken cancellationToken = default)
        {
            if (Demora > TimeSpan.Zero)
                await Task.Delay(Demora, cancellationToken);
            _envios.Enqueue((suscripcion, payload));
            return Resultado(suscripcion);
        }
    }
}
