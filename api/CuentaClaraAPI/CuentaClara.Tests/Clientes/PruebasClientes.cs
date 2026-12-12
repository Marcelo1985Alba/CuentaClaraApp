using CuentaClara.Application.Clientes;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Application.Registro;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Notificaciones;
using CuentaClara.Infrastructure.Registro;
using CuentaClara.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace CuentaClara.Tests.Clientes
{
    /// <summary>Ayudas para armar clientes, contextos y el registro de acciones sobre EF Core InMemory (SPEC 09).</summary>
    internal static class PruebasClientes
    {
        public static readonly Guid ClienteA = Guid.Parse("aaaaaaaa-0000-0000-0000-00000000000a");
        public static readonly Guid ClienteB = Guid.Parse("bbbbbbbb-0000-0000-0000-00000000000b");
        public const string NombreA = "Cliente A";
        public const string NombreB = "Cliente B";

        public static DbContextOptions<ApplicationDbContext> Opciones(string prefijo) =>
            new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseInMemoryDatabase($"{prefijo}-{Guid.NewGuid()}")
                .Options;

        /// <summary>Un contexto de EF con el cliente del pedido (por defecto, "Sistema": ve todo). Aplica el seed del plan modelo.</summary>
        public static ApplicationDbContext Contexto(DbContextOptions<ApplicationDbContext> opciones, IContextoCliente? contexto = null)
        {
            var db = new ApplicationDbContext(opciones, contexto ?? ContextoCliente.Sistema());
            db.Database.EnsureCreated();
            return db;
        }

        /// <summary>Crea el cliente con una copia del plan modelo, como el alta de ClienteService.</summary>
        public static void CrearCliente(DbContextOptions<ApplicationDbContext> opciones, Guid id, string nombre, bool activo = true)
        {
            using var db = Contexto(opciones);
            db.Clientes.Add(new Cliente
            {
                Id = id,
                Nombre = nombre,
                Activo = activo,
                FechaAltaUtc = DateTime.UtcNow,
                FechaSuspensionUtc = activo ? null : DateTime.UtcNow
            });
            db.CuentasContables.AddRange(db.CuentasContablesModelo.AsNoTracking().ToList().Select(m => new CuentaContable
            {
                ClienteId = id,
                Categoria = m.Categoria,
                Codigo = m.Codigo,
                Nombre = m.Nombre
            }));
            db.SaveChanges();
        }

        /// <summary>Crea "Cliente A" y "Cliente B".</summary>
        public static void CrearClientesAyB(DbContextOptions<ApplicationDbContext> opciones)
        {
            CrearCliente(opciones, ClienteA, NombreA);
            CrearCliente(opciones, ClienteB, NombreB);
        }

        public static ContextoCliente DeA(string usuarioId = "user-a", string usuarioNombre = "Ana Pérez (ana)") =>
            ContextoCliente.DeCliente(ClienteA, NombreA, usuarioId, usuarioNombre);

        public static ContextoCliente DeB(string usuarioId = "user-b", string usuarioNombre = "Beto Gómez (beto)") =>
            ContextoCliente.DeCliente(ClienteB, NombreB, usuarioId, usuarioNombre);

        /// <summary>El escritor real del registro de acciones sobre el mismo contexto de EF.</summary>
        public static IRegistroAcciones Registro(ApplicationDbContext db, IContextoCliente contexto) =>
            new RegistroAcciones(new RegistroAccionRepository(db), contexto, new ClienteRepository(db), NullLogger<RegistroAcciones>.Instance);

        /// <summary>El notificador real (SPEC 11, N2) sobre el mismo contexto de EF.</summary>
        public static INotificador Notificador(ApplicationDbContext db) =>
            new Notificador(new NotificacionRepository(db), new ClienteRepository(db), NullLogger<Notificador>.Instance);
    }
}
