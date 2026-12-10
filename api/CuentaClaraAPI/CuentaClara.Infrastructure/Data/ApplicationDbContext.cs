using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Infrastructure.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace CuentaClara.Infrastructure.Data
{
    public class ApplicationDbContext : IdentityDbContext<AppUser, AppUserRole, string>
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
            : base(options)
        {
        }

        public DbSet<Liquidacion> Liquidaciones => Set<Liquidacion>();
        public DbSet<ConceptoLiquidacion> LiquidacionConceptos => Set<ConceptoLiquidacion>();
        public DbSet<LiquidacionArchivo> LiquidacionArchivos => Set<LiquidacionArchivo>();
        public DbSet<CuentaContable> CuentasContables => Set<CuentaContable>();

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

            ConfigurarLiquidaciones(builder);
        }

        // Liquidaciones de procesadoras (SPEC 03). Las entidades de Domain se mapean directo:
        // enums como string, importes decimal(18,2) y el archivo original en una tabla aparte.
        private static void ConfigurarLiquidaciones(ModelBuilder builder)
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

                e.HasIndex(l => l.HashSha256).IsUnique();
                e.HasIndex(l => new { l.Procesadora, l.NumeroLiquidacion }).IsUnique();
                // Filtros y órdenes del historial y del resumen (SPEC 07, B2 y B3).
                e.HasIndex(l => l.FechaLiquidacion);
                e.HasIndex(l => l.FechaCargaUtc);
                e.HasIndex(l => l.ConceptosSinClasificar);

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
                e.HasKey(c => c.Categoria);

                e.Property(c => c.Categoria).HasConversion<string>().HasMaxLength(40);
                e.Property(c => c.Codigo).HasMaxLength(50).IsRequired();
                e.Property(c => c.Nombre).HasMaxLength(200).IsRequired();

                // Seed: una cuenta por categoría (salvo SinClasificar), con el código vacío para no inventar
                // el plan de cuentas de la empresa y el nombre de la categoría. Admin los edita después.
                e.HasData(Categorias.ConCuenta.Select(c => new CuentaContable
                {
                    Categoria = c.Categoria,
                    Codigo = "",
                    Nombre = c.Nombre
                }));
            });
        }
    }
}
