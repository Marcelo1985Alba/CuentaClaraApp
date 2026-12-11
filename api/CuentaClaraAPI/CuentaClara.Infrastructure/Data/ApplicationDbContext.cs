using CuentaClara.Application.Clientes;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Infrastructure.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Data
{
    public class ApplicationDbContext : IdentityDbContext<AppUser, AppUserRole, string>
    {
        private readonly IContextoCliente _contexto;

        /// <summary>
        /// El contexto del cliente (SPEC 09, A2) alimenta los filtros globales de Liquidaciones y CuentasContables.
        /// Es obligatorio: sin él no hay forma de saber qué cliente ve el pedido.
        /// </summary>
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options, IContextoCliente contexto)
            : base(options)
        {
            _contexto = contexto;
        }

        public DbSet<Cliente> Clientes => Set<Cliente>();
        public DbSet<Liquidacion> Liquidaciones => Set<Liquidacion>();
        public DbSet<ConceptoLiquidacion> LiquidacionConceptos => Set<ConceptoLiquidacion>();
        public DbSet<LiquidacionArchivo> LiquidacionArchivos => Set<LiquidacionArchivo>();
        public DbSet<CuentaContable> CuentasContables => Set<CuentaContable>();
        public DbSet<CuentaContableModelo> CuentasContablesModelo => Set<CuentaContableModelo>();
        public DbSet<RegistroAccion> RegistroAcciones => Set<RegistroAccion>();

        // Valores de los filtros globales: EF los lee de esta instancia en cada consulta (son parámetros, no constantes).
        private bool FiltroVerTodos => _contexto.VerTodos;
        private Guid FiltroClienteId => _contexto.ClienteId ?? Guid.Empty;

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            // Personalizar tablas de Identity
            builder.Entity<AppUser>().ToTable("Users");
            builder.Entity<IdentityRole>().ToTable("Roles");
            builder.Entity<IdentityUserRole<string>>().ToTable("UserRoles");
            builder.Entity<IdentityUserClaim<string>>().ToTable("UserClaims");
            builder.Entity<IdentityUserLogin<string>>().ToTable("UserLogins");
            builder.Entity<IdentityRoleClaim<string>>().ToTable("RoleClaims");
            builder.Entity<IdentityUserToken<string>>().ToTable("UserTokens");

            ConfigurarClientes(builder);
            ConfigurarLiquidaciones(builder);
            ConfigurarRegistro(builder);
        }

        // Clientes (SPEC 09, A1): los usuarios que no son Admin y las liquidaciones pertenecen a uno.
        private static void ConfigurarClientes(ModelBuilder builder)
        {
            builder.Entity<Cliente>(e =>
            {
                e.ToTable("Clientes");
                e.HasKey(c => c.Id);

                e.Property(c => c.Nombre).HasMaxLength(200).IsRequired();
                e.Property(c => c.Cuit).HasMaxLength(11).IsUnicode(false);
                e.Property(c => c.EmailContacto).HasMaxLength(256);
                e.Property(c => c.Notas).HasMaxLength(1000);

                // Único según la intercalación de la base (Modern_Spanish_CI_AS: sin distinguir mayúsculas).
                e.HasIndex(c => c.Nombre).IsUnique();
                e.HasIndex(c => c.Cuit).IsUnique().HasFilter("[Cuit] IS NOT NULL");
            });

            // Un cliente con usuarios no se borra (409 en ClienteService); la FK lo impide también en la base.
            builder.Entity<AppUser>()
                .HasOne<Cliente>()
                .WithMany()
                .HasForeignKey(u => u.ClienteId)
                .OnDelete(DeleteBehavior.NoAction);
        }

        // Registro de acciones (SPEC 09, R1). ClienteId sin FK: el registro sobrevive al borrado del cliente.
        private static void ConfigurarRegistro(ModelBuilder builder)
        {
            builder.Entity<RegistroAccion>(e =>
            {
                e.ToTable("RegistroAcciones");
                e.HasKey(r => r.Id);
                e.Property(r => r.Id).ValueGeneratedOnAdd();

                e.Property(r => r.UsuarioId).HasMaxLength(450);
                e.Property(r => r.UsuarioNombre).HasMaxLength(256).IsRequired();
                e.Property(r => r.ClienteNombre).HasMaxLength(200);
                e.Property(r => r.Accion).HasConversion<string>().HasMaxLength(40);
                e.Property(r => r.EntidadId).HasMaxLength(450);
                e.Property(r => r.Detalle).HasMaxLength(500).IsRequired();

                e.HasIndex(r => r.FechaUtc);
                e.HasIndex(r => new { r.ClienteId, r.FechaUtc });

                e.HasOne<AppUser>()
                    .WithMany()
                    .HasForeignKey(r => r.UsuarioId)
                    .OnDelete(DeleteBehavior.SetNull);
            });
        }

        // Liquidaciones de procesadoras (SPEC 03). Las entidades de Domain se mapean directo:
        // enums como string, importes decimal(18,2) y el archivo original en una tabla aparte.
        // SPEC 09: cada liquidación y cada cuenta del plan es de un cliente, con un filtro global por el contexto.
        // Los conceptos y los archivos se leen siempre a través de Liquidaciones (filtrada).
        private void ConfigurarLiquidaciones(ModelBuilder builder)
        {
            builder.Entity<Liquidacion>(e =>
            {
                e.ToTable("Liquidaciones");
                e.HasKey(l => l.Id);

                e.Property(l => l.Procesadora).HasConversion<string>().HasMaxLength(20);
                e.Property(l => l.Formato).HasConversion<string>().HasMaxLength(10);
                e.Property(l => l.NumeroLiquidacion).HasMaxLength(100).IsRequired();
                e.Property(l => l.NumeroComercio).HasMaxLength(50);
                e.Property(l => l.ImporteBruto).HasColumnType("decimal(18,2)");
                e.Property(l => l.ImporteNeto).HasColumnType("decimal(18,2)");
                e.Property(l => l.NombreArchivo).HasMaxLength(260).IsRequired();
                e.Property(l => l.HashSha256).HasMaxLength(64).IsUnicode(false).IsRequired();
                e.Property(l => l.SubidoPorUserId).HasMaxLength(450);
                e.Property(l => l.SubidoPorNombre).HasMaxLength(200).IsRequired();
                // Columnas guardadas (SPEC 07, B4): las mantiene LiquidacionService.
                e.Property(l => l.TotalDeducciones).HasColumnType("decimal(18,2)");

                // Duplicados por cliente (SPEC 09, A3): el mismo archivo se puede guardar en dos clientes.
                e.HasIndex(l => new { l.ClienteId, l.HashSha256 }).IsUnique();
                e.HasIndex(l => new { l.ClienteId, l.Procesadora, l.NumeroLiquidacion }).IsUnique();
                // Filtros y órdenes del historial y del resumen (SPEC 07, B2 y B3): por cliente y, para "Todos", sin cliente.
                e.HasIndex(l => new { l.ClienteId, l.FechaLiquidacion });
                e.HasIndex(l => new { l.ClienteId, l.FechaCargaUtc });
                e.HasIndex(l => l.FechaLiquidacion);
                e.HasIndex(l => l.FechaCargaUtc);
                e.HasIndex(l => l.ConceptosSinClasificar);

                e.HasOne<Cliente>()
                    .WithMany()
                    .HasForeignKey(l => l.ClienteId)
                    .OnDelete(DeleteBehavior.NoAction);

                e.HasQueryFilter(l => FiltroVerTodos || l.ClienteId == FiltroClienteId);

                // FK a Users sin navegación en Domain: si se borra el usuario, la liquidación queda con SubidoPorNombre.
                e.HasOne<AppUser>()
                    .WithMany()
                    .HasForeignKey(l => l.SubidoPorUserId)
                    .OnDelete(DeleteBehavior.SetNull);

                e.HasMany(l => l.Conceptos)
                    .WithOne()
                    .HasForeignKey(c => c.LiquidacionId)
                    .OnDelete(DeleteBehavior.Cascade);

                e.HasOne(l => l.Archivo)
                    .WithOne()
                    .HasForeignKey<LiquidacionArchivo>(a => a.LiquidacionId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            builder.Entity<ConceptoLiquidacion>(e =>
            {
                e.ToTable("LiquidacionConceptos");
                e.HasKey(c => c.Id);

                e.Property(c => c.ConceptoOriginal).HasMaxLength(500).IsRequired();
                e.Property(c => c.Referencia).HasMaxLength(100);
                e.Property(c => c.Importe).HasColumnType("decimal(18,2)");
                e.Property(c => c.Categoria).HasConversion<string>().HasMaxLength(40);

                e.HasIndex(c => new { c.LiquidacionId, c.Orden }).IsUnique();
            });

            builder.Entity<LiquidacionArchivo>(e =>
            {
                e.ToTable("LiquidacionArchivos");
                e.HasKey(a => a.LiquidacionId);

                e.Property(a => a.Contenido).HasColumnType("varbinary(max)").IsRequired();
                e.Property(a => a.ContentType).HasMaxLength(100).IsRequired();
            });

            builder.Entity<CuentaContable>(e =>
            {
                e.ToTable("CuentasContables");
                e.HasKey(c => new { c.ClienteId, c.Categoria });

                e.Property(c => c.Categoria).HasConversion<string>().HasMaxLength(40);
                e.Property(c => c.Codigo).HasMaxLength(50).IsRequired();
                e.Property(c => c.Nombre).HasMaxLength(200).IsRequired();

                e.HasOne<Cliente>()
                    .WithMany()
                    .HasForeignKey(c => c.ClienteId)
                    .OnDelete(DeleteBehavior.Cascade);

                e.HasQueryFilter(c => FiltroVerTodos || c.ClienteId == FiltroClienteId);
            });

            // Plan modelo (SPEC 09, A7): lo copia cada cliente nuevo.
            builder.Entity<CuentaContableModelo>(e =>
            {
                e.ToTable("CuentasContablesModelo");
                e.HasKey(c => c.Categoria);

                e.Property(c => c.Categoria).HasConversion<string>().HasMaxLength(40);
                e.Property(c => c.Codigo).HasMaxLength(50).IsRequired();
                e.Property(c => c.Nombre).HasMaxLength(200).IsRequired();

                // Seed: una cuenta por categoría (salvo SinClasificar), con el código vacío para no inventar
                // el plan de cuentas de la empresa y el nombre de la categoría. El Admin lo edita después.
                e.HasData(Categorias.ConCuenta.Select(c => new CuentaContableModelo
                {
                    Categoria = c.Categoria,
                    Codigo = "",
                    Nombre = c.Nombre
                }));
            });
        }
    }
}
