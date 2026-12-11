using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using CuentaClara.Application.Clientes;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Clientes;
using CuentaClara.Domain.Entities.Liquidaciones;
using CuentaClara.Domain.Entities.Registro;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Infrastructure.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ValueGeneration;
using Microsoft.Extensions.DependencyInjection;

namespace CuentaClara.Volumen
{
    /// <summary>
    /// Siembra una base de volumen (SPEC 07, B11): 50.000 liquidaciones (3 procesadoras, 24 meses, 8 conceptos,
    /// el 5 % con un concepto sin clasificar y un archivo de pocos bytes) y 10.000 usuarios (10 Admin, 6.000 Cliente
    /// y el resto sin rol). Nunca toca una base cuyo nombre no termine en _Volumen.
    /// SPEC 09, V1: 100 clientes (Volumen Grande con 20.000 liquidaciones y las otras 30.000 repartidas entre los
    /// demás), los usuarios que no son Admin repartidos entre los clientes y 20.000 acciones de registro.
    /// </summary>
    internal static class Sembrador
    {
        public const string SufijoBase = "_Volumen";
        public const string UsuarioAdmin = "volumen.admin";
        public const string ClienteGrande = "Volumen Grande";

        private const int CantidadClientes = 100;        // incluye Volumen Grande
        private const int LiquidacionesGrande = 20_000;
        private const int CantidadAcciones = 20_000;

        private const int CantidadLiquidaciones = 50_000;
        private const int CantidadUsuarios = 10_000;     // incluye volumen.admin
        private const int CantidadAdmin = 10;            // incluye volumen.admin
        private const int CantidadCliente = 6_000;
        private const int Meses = 24;
        private const int PorcentajeSinClasificar = 5;
        private const int Lote = 1_000;

        /// <summary>
        /// GUID en el orden de SQL Server (el mismo generador que usa EF Core para las claves Guid). La app usa
        /// Guid.NewGuid(); acá se usan secuenciales porque con claves aleatorias cada inserción lee una página
        /// distinta del índice clusterizado y, en un disco lento, la siembra tarda horas.
        /// </summary>
        private static readonly SequentialGuidValueGenerator ClavesSecuenciales = new();

        private static readonly string[] Nombres =
        {
            "Ana", "Bruno", "Carla", "Diego", "Elena", "Facundo", "Gabriela", "Hernán", "Inés", "Julián",
            "Karina", "Lucas", "María", "Nicolás", "Olivia", "Pablo", "Quimey", "Rocío", "Santiago", "Tamara",
            "Ulises", "Valentina", "Walter", "Ximena", "Yanina", "Zoe", "Agustina", "Martín", "Sofía", "Tomás"
        };

        private static readonly string[] Apellidos =
        {
            "Perez", "Pérez", "González", "Rodríguez", "Gómez", "Fernández", "López", "Díaz", "Martínez", "Sánchez",
            "Romero", "Sosa", "Álvarez", "Torres", "Ruiz", "Ramírez", "Flores", "Acosta", "Benítez", "Medina",
            "Herrera", "Suárez", "Aguirre", "Giménez", "Gutiérrez", "Pereyra", "Rojas", "Molina", "Castro", "Ortiz"
        };

        public static async Task<int> SembrarAsync(string conexion)
        {
            string baseDatos;
            try
            {
                baseDatos = new SqlConnectionStringBuilder(conexion).InitialCatalog;
            }
            catch (Exception ex) when (ex is ArgumentException or FormatException or KeyNotFoundException)
            {
                Console.Error.WriteLine($"La cadena de conexión no es válida: {ex.Message}");
                return 2;
            }

            if (string.IsNullOrWhiteSpace(baseDatos) || !baseDatos.EndsWith(SufijoBase, StringComparison.OrdinalIgnoreCase))
            {
                Console.Error.WriteLine(
                    $"Me niego a sembrar la base '{baseDatos}': su nombre tiene que terminar en {SufijoBase}. " +
                    "Esta herramienta borra la base entera y nunca debe correr sobre la base de desarrollo ni la de producción.");
                return 2;
            }

            var reloj = Stopwatch.StartNew();
            using var proveedor = Servicios(conexion);

            // Borrar fila por fila 400.000 conceptos tarda mucho en un disco lento: se recrea la base entera
            // (solo una *_Volumen, por el control de arriba) y se aplican las migraciones.
            Console.WriteLine($"Base: {baseDatos}. Recreando la base y aplicando las migraciones...");
            using (var scope = proveedor.CreateScope())
            {
                var baseDeDatos = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database;
                await baseDeDatos.EnsureDeletedAsync();
                await baseDeDatos.MigrateAsync();
            }

            using (var scope = proveedor.CreateScope())
                await SembradorRoles.SembrarAsync(scope.ServiceProvider.GetRequiredService<RoleManager<AppUserRole>>());

            var clientes = await SembrarClientesAsync(proveedor);
            var clave = await CrearAdminAsync(proveedor);
            await SembrarUsuariosAsync(proveedor, clientes);
            await SembrarLiquidacionesAsync(proveedor, clientes);
            await SembrarRegistroAsync(proveedor, clientes);

            using (var scope = proveedor.CreateScope())
            {
                var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                Console.WriteLine();
                Console.WriteLine($"Listo en {reloj.Elapsed:mm\\:ss}.");
                Console.WriteLine($"  Clientes:      {await contexto.Clientes.CountAsync():N0}");
                Console.WriteLine($"  Liquidaciones: {await contexto.Liquidaciones.CountAsync():N0}");
                Console.WriteLine($"    de {ClienteGrande}: {await contexto.Liquidaciones.CountAsync(l => l.ClienteId == clientes[0].Id):N0}");
                Console.WriteLine($"  Conceptos:     {await contexto.LiquidacionConceptos.CountAsync():N0}");
                Console.WriteLine($"  Con pendientes: {await contexto.Liquidaciones.CountAsync(l => l.ConceptosSinClasificar > 0):N0}");
                Console.WriteLine($"  Usuarios:      {await contexto.Users.CountAsync():N0}");
                foreach (var rol in await contexto.Roles.OrderBy(r => r.Name).ToListAsync())
                    Console.WriteLine($"    {rol.Name}: {await contexto.UserRoles.CountAsync(ur => ur.RoleId == rol.Id):N0}");
                Console.WriteLine($"    sin rol: {await contexto.Users.CountAsync(u => !contexto.UserRoles.Any(ur => ur.UserId == u.Id)):N0}");
                Console.WriteLine($"    sin cliente: {await contexto.Users.CountAsync(u => u.ClienteId == null):N0}");
                Console.WriteLine($"  Registro:      {await contexto.RegistroAcciones.CountAsync():N0}");
            }

            Console.WriteLine();
            Console.WriteLine($"Usuario: {UsuarioAdmin}");
            Console.WriteLine($"Contraseña: {clave}");
            return 0;
        }

        /// <summary>DbContext e Identity como en la API (mismas reglas de contraseña y DescriptorErroresIdentity).</summary>
        private static ServiceProvider Servicios(string conexion)
        {
            var servicios = new ServiceCollection();
            servicios.AddLogging();
            // Un proceso sin pedido: ve todos los clientes (SPEC 09, A2).
            servicios.AddScoped<IContextoCliente>(_ => ContextoCliente.Sistema());
            servicios.AddDbContext<ApplicationDbContext>(o => o.UseSqlServer(conexion, sql =>
            {
                sql.CommandTimeout(600);
                sql.MaxBatchSize(1000);
            }));
            servicios.AddIdentityCore<AppUser>(options =>
                {
                    options.Password.RequireDigit = true;
                    options.Password.RequireLowercase = true;
                    options.Password.RequireUppercase = true;
                    options.Password.RequireNonAlphanumeric = true;
                    options.Password.RequiredLength = 8;
                    options.User.RequireUniqueEmail = true;
                })
                .AddRoles<AppUserRole>()
                .AddEntityFrameworkStores<ApplicationDbContext>()
                .AddErrorDescriber<DescriptorErroresIdentity>();
            return servicios.BuildServiceProvider();
        }

        /// <summary>Volumen Grande y 99 clientes más, cada uno con una copia del plan modelo. Devuelve la lista (Volumen Grande primero).</summary>
        private static async Task<List<Cliente>> SembrarClientesAsync(ServiceProvider proveedor)
        {
            using var scope = proveedor.CreateScope();
            var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var modelo = await contexto.CuentasContablesModelo.AsNoTracking().ToListAsync();
            var alta = DateTime.UtcNow.AddMonths(-Meses);

            var clientes = Enumerable.Range(0, CantidadClientes).Select(n => new Cliente
            {
                Id = ClavesSecuenciales.Next(null!),
                Nombre = n == 0 ? ClienteGrande : $"Volumen Cliente {n:D3}",
                Cuit = null,
                EmailContacto = $"contacto{n:D3}@example.com",
                Activo = n % 25 != 24, // 4 suspendidos
                FechaAltaUtc = alta.AddDays(n),
                FechaSuspensionUtc = n % 25 != 24 ? null : DateTime.UtcNow.AddDays(-n)
            }).ToList();
            contexto.Clientes.AddRange(clientes);
            contexto.CuentasContables.AddRange(clientes.SelectMany(c => modelo.Select(m => new CuentaContable
            {
                ClienteId = c.Id,
                Categoria = m.Categoria,
                Codigo = m.Codigo,
                Nombre = m.Nombre
            })));
            await contexto.SaveChangesAsync();

            Console.WriteLine($"Clientes: {clientes.Count:N0} (con su plan de cuentas).");
            return clientes;
        }

        /// <summary>volumen.admin con UserManager (contraseña hasheada de verdad) y el rol Admin. Devuelve la contraseña.</summary>
        private static async Task<string> CrearAdminAsync(ServiceProvider proveedor)
        {
            using var scope = proveedor.CreateScope();
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
            var clave = GenerarClave(16);
            var admin = new AppUser
            {
                UserName = UsuarioAdmin,
                Email = $"{UsuarioAdmin}@example.com",
                EmailConfirmed = true,
                FirstName = "Volumen",
                LastName = "Admin",
                PhoneNumber = "",
                ImageUrl = "",
            };

            var creado = await userManager.CreateAsync(admin, clave);
            if (!creado.Succeeded)
                throw new InvalidOperationException($"No se pudo crear {UsuarioAdmin}: {string.Join(", ", creado.Errors.Select(e => e.Description))}");
            var conRol = await userManager.AddToRoleAsync(admin, NombresRoles.Admin);
            if (!conRol.Succeeded)
                throw new InvalidOperationException($"No se pudo dar Admin a {UsuarioAdmin}: {string.Join(", ", conRol.Errors.Select(e => e.Description))}");

            return clave;
        }

        /// <summary>
        /// 9.999 usuarios insertados directo, con un mismo hash precalculado (hashear 10.000 contraseñas tarda minutos):
        /// 9 Admin (más volumen.admin, 10), 6.000 Cliente y el resto sin rol.
        /// </summary>
        private static async Task SembrarUsuariosAsync(ServiceProvider proveedor, IReadOnlyList<Cliente> clientes)
        {
            var reloj = Stopwatch.StartNew();
            string idAdmin, idCliente, hash;
            ILookupNormalizer normalizador;
            using (var scope = proveedor.CreateScope())
            {
                var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<AppUserRole>>();
                idAdmin = (await roleManager.FindByNameAsync(NombresRoles.Admin))!.Id;
                idCliente = (await roleManager.FindByNameAsync(NombresRoles.Cliente))!.Id;
                normalizador = scope.ServiceProvider.GetRequiredService<ILookupNormalizer>();
                hash = scope.ServiceProvider.GetRequiredService<IPasswordHasher<AppUser>>().HashPassword(new AppUser(), GenerarClave(16));
            }

            var aleatorio = new Random(20261210);
            var sinteticos = CantidadUsuarios - 1;
            for (var desde = 1; desde <= sinteticos; desde += Lote)
            {
                using var scope = proveedor.CreateScope();
                var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                contexto.ChangeTracker.AutoDetectChangesEnabled = false;

                var hasta = Math.Min(desde + Lote - 1, sinteticos);
                for (var i = desde; i <= hasta; i++)
                {
                    var userName = $"volumen.u{i:D5}";
                    var email = $"{userName}@example.com";
                    var usuario = new AppUser
                    {
                        Id = Guid.NewGuid().ToString(),
                        UserName = userName,
                        NormalizedUserName = normalizador.NormalizeName(userName),
                        Email = email,
                        NormalizedEmail = normalizador.NormalizeEmail(email),
                        EmailConfirmed = true,
                        PasswordHash = hash,
                        SecurityStamp = Guid.NewGuid().ToString("N").ToUpperInvariant(),
                        ConcurrencyStamp = Guid.NewGuid().ToString(),
                        PhoneNumber = $"11{aleatorio.Next(10_000_000, 99_999_999)}",
                        LockoutEnabled = true,
                        FirstName = Nombres[aleatorio.Next(Nombres.Length)],
                        LastName = Apellidos[aleatorio.Next(Apellidos.Length)],
                        ImageUrl = i % 10 == 0 ? $"https://example.com/avatares/{i}.png" : "",
                        // SPEC 09, A1: los Admin no tienen cliente; el resto se reparte entre los clientes.
                        ClienteId = i <= CantidadAdmin - 1 ? null : clientes[i % clientes.Count].Id,
                    };
                    contexto.Users.Add(usuario);

                    // Los primeros 9 son Admin (con volumen.admin, 10); los 6.000 siguientes, Cliente; el resto, sin rol.
                    if (i <= CantidadAdmin - 1)
                        contexto.UserRoles.Add(new IdentityUserRole<string> { UserId = usuario.Id, RoleId = idAdmin });
                    else if (i <= CantidadAdmin - 1 + CantidadCliente)
                        contexto.UserRoles.Add(new IdentityUserRole<string> { UserId = usuario.Id, RoleId = idCliente });
                }

                await contexto.SaveChangesAsync();
            }

            Console.WriteLine($"Usuarios: {CantidadUsuarios:N0} en {reloj.Elapsed.TotalSeconds:N1} s.");
        }

        /// <summary>
        /// 50.000 liquidaciones en lotes de 1.000 con AddRange y un SaveChanges por lote: las primeras 20.000 de
        /// Volumen Grande y el resto repartidas entre los otros 99 clientes.
        /// </summary>
        private static async Task SembrarLiquidacionesAsync(ServiceProvider proveedor, IReadOnlyList<Cliente> clientes)
        {
            var reloj = Stopwatch.StartNew();
            var aleatorio = new Random(1210);
            var hoy = DateOnly.FromDateTime(DateTime.Today);
            var inicio = hoy.AddMonths(-Meses).AddDays(1);
            var dias = hoy.DayNumber - inicio.DayNumber + 1;
            var archivo = Encoding.ASCII.GetBytes("volumen sintético");

            // Carga masiva: los índices no clusterizados (HashSha256, FechaCargaUtc, FechaLiquidacion... con valores
            // aleatorios) se desactivan durante la carga y se reconstruyen al final, ordenando una sola vez. Con ellos
            // activos cada fila lee páginas al azar del disco y, en un HDD, 50.000 liquidaciones tardan más de una hora.
            using (var scope = proveedor.CreateScope())
                await IndicesSecundariosAsync(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>(), activar: false);

            for (var desde = 0; desde < CantidadLiquidaciones; desde += Lote)
            {
                using var scope = proveedor.CreateScope();
                var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                contexto.ChangeTracker.AutoDetectChangesEnabled = false;

                var lote = new List<Liquidacion>(Lote);
                for (var i = desde; i < Math.Min(desde + Lote, CantidadLiquidaciones); i++)
                {
                    var liquidacion = Liquidacion(i, aleatorio, inicio.AddDays(aleatorio.Next(dias)), archivo);
                    liquidacion.ClienteId = i < LiquidacionesGrande ? clientes[0].Id : clientes[1 + i % (clientes.Count - 1)].Id;
                    lote.Add(liquidacion);
                }

                contexto.Liquidaciones.AddRange(lote);
                await contexto.SaveChangesAsync();

                if ((desde + Lote) % 10_000 == 0)
                    Console.WriteLine($"Liquidaciones: {desde + Lote:N0} ({reloj.Elapsed.TotalSeconds:N0} s)");
            }

            Console.WriteLine($"Liquidaciones: {CantidadLiquidaciones:N0} en {reloj.Elapsed.TotalSeconds:N1} s.");

            reloj.Restart();
            using (var scope = proveedor.CreateScope())
                await IndicesSecundariosAsync(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>(), activar: true);
            Console.WriteLine($"Índices reconstruidos en {reloj.Elapsed.TotalSeconds:N1} s.");
        }

        /// <summary>20.000 acciones de registro en los últimos 24 meses, con y sin cliente, en lotes de 1.000.</summary>
        private static async Task SembrarRegistroAsync(ServiceProvider proveedor, IReadOnlyList<Cliente> clientes)
        {
            var reloj = Stopwatch.StartNew();
            var aleatorio = new Random(909);
            var acciones = Enum.GetValues<TipoAccion>();
            var segundos = (int)TimeSpan.FromDays(Meses * 30).TotalSeconds;
            var ahora = DateTime.UtcNow;

            for (var desde = 0; desde < CantidadAcciones; desde += Lote)
            {
                using var scope = proveedor.CreateScope();
                var contexto = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                contexto.ChangeTracker.AutoDetectChangesEnabled = false;

                for (var i = desde; i < Math.Min(desde + Lote, CantidadAcciones); i++)
                {
                    var accion = acciones[aleatorio.Next(acciones.Length)];
                    var porAdmin = aleatorio.Next(4) == 0;
                    // Las acciones sobre el plan modelo no tienen cliente; Volumen Grande tiene 1 de cada 3.
                    var cliente = accion == TipoAccion.CuentaContableEditada && porAdmin ? null
                        : aleatorio.Next(3) == 0 ? clientes[0] : clientes[aleatorio.Next(clientes.Count)];
                    var usuario = porAdmin ? "Volumen Admin (volumen.admin)"
                        : $"{Nombres[aleatorio.Next(Nombres.Length)]} {Apellidos[aleatorio.Next(Apellidos.Length)]} (volumen.u{aleatorio.Next(10, 9_999):D5})";
                    contexto.RegistroAcciones.Add(new RegistroAccion
                    {
                        FechaUtc = ahora.AddSeconds(-aleatorio.Next(segundos)),
                        UsuarioId = null,
                        UsuarioNombre = usuario,
                        PorAdmin = porAdmin,
                        ClienteId = cliente?.Id,
                        ClienteNombre = cliente?.Nombre,
                        Accion = accion,
                        EntidadId = Guid.NewGuid().ToString(),
                        Detalle = $"{accion} sintética {i + 1} de volumen."
                    });
                }

                await contexto.SaveChangesAsync();
            }

            Console.WriteLine($"Registro: {CantidadAcciones:N0} acciones en {reloj.Elapsed.TotalSeconds:N1} s.");
        }

        /// <summary>
        /// Desactiva los índices no clusterizados de las tablas de liquidaciones o, con activar, reconstruye todos sus
        /// índices (REBUILD también vuelve a activar los desactivados y valida los únicos).
        /// </summary>
        private static async Task IndicesSecundariosAsync(ApplicationDbContext contexto, bool activar)
        {
            var tablas = new[] { typeof(Liquidacion), typeof(ConceptoLiquidacion), typeof(LiquidacionArchivo) }
                .Select(tipo => contexto.Model.FindEntityType(tipo)!)
                .Select(entidad => (Esquema: entidad.GetSchema() ?? "dbo", Tabla: entidad.GetTableName()!))
                .ToList();

            foreach (var (esquema, tabla) in tablas)
            {
                var nombre = $"[{esquema.Replace("]", "]]")}].[{tabla.Replace("]", "]]")}]";
                if (activar)
                {
                    // El nombre sale del modelo de EF, no de una entrada del usuario.
                    var reconstruir = "ALTER INDEX ALL ON " + nombre + " REBUILD;";
                    await contexto.Database.ExecuteSqlRawAsync(reconstruir);
                    continue;
                }

                // Solo los no clusterizados (type = 2): desactivar el clusterizado deja la tabla inaccesible.
                await contexto.Database.ExecuteSqlRawAsync(
                    "DECLARE @sql nvarchar(max) = N''; " +
                    "SELECT @sql += N'ALTER INDEX ' + QUOTENAME(i.name) + N' ON ' + @p0 + N' DISABLE; ' " +
                    "FROM sys.indexes i WHERE i.object_id = OBJECT_ID(@p0) AND i.type = 2; " +
                    "EXEC sp_executesql @sql;",
                    new SqlParameter("@p0", nombre));
            }
        }

        private static Liquidacion Liquidacion(int i, Random aleatorio, DateOnly fecha, byte[] archivo)
        {
            var procesadora = (Procesadora)(i % 3 + 1);
            var prefijo = procesadora switch
            {
                Procesadora.MercadoPago => "MP",
                Procesadora.Payway => "PW",
                _ => "GN"
            };
            var formato = (FormatoArchivo)(i / 3 % 3 + 1);
            var extension = FormatosLiquidacion.Extension(formato).TrimStart('.');
            var id = ClavesSecuenciales.Next(null!);

            var ventas = Redondear(aleatorio.Next(50_000, 2_000_000) + aleatorio.NextDouble());
            var arancel = Redondear(ventas * 0.018m);
            // Exactamente el 5 %: el último concepto queda sin clasificar en 1 de cada 20.
            var conPendiente = i % (100 / PorcentajeSinClasificar) == 0;
            var conceptos = new (string Texto, CategoriaConcepto Categoria, decimal Importe)[]
            {
                ("Ventas con tarjeta", CategoriaConcepto.VentasBrutas, ventas),
                ("Arancel", CategoriaConcepto.Arancel, -arancel),
                ("IVA sobre arancel", CategoriaConcepto.IvaCreditoFiscal, -Redondear(arancel * 0.21m)),
                ("Costo financiero cuotas", CategoriaConcepto.CostoFinanciero, -Redondear(ventas * 0.005m)),
                ("Percepción IVA", CategoriaConcepto.PercepcionIva, -Redondear(ventas * 0.01m)),
                ("Retención IIBB", CategoriaConcepto.RetencionIibb, -Redondear(ventas * 0.015m)),
                ("Impuesto débitos y créditos", CategoriaConcepto.ImpuestoDebitosCreditos, -Redondear(ventas * 0.006m)),
                conPendiente
                    ? ("Cargo no identificado", CategoriaConcepto.SinClasificar, -Redondear((decimal)aleatorio.Next(10, 500)))
                    : ("Cargo por servicio", CategoriaConcepto.OtrosCargos, -Redondear((decimal)aleatorio.Next(10, 500)))
            };

            var liquidacion = new Liquidacion
            {
                Id = id,
                Procesadora = procesadora,
                Formato = formato,
                // Sin ceros a la izquierda (MP-1, PW-2, GN-3, MP-4...): así la búsqueda "MP-1" del criterio de volumen
                // encuentra liquidaciones y mide también la página, no solo el COUNT.
                NumeroLiquidacion = $"{prefijo}-{i + 1}",
                FechaLiquidacion = fecha,
                PeriodoDesde = fecha.AddDays(-6),
                PeriodoHasta = fecha,
                NumeroComercio = $"{10_000_000 + aleatorio.Next(50)}",
                ImporteBruto = ventas,
                NombreArchivo = $"volumen-{prefijo}-{i:D6}.{extension}",
                HashSha256 = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"volumen-{i}"))).ToLowerInvariant(),
                SubidoPorNombre = $"{Nombres[aleatorio.Next(Nombres.Length)]} {Apellidos[aleatorio.Next(Apellidos.Length)]}",
                FechaCargaUtc = DateTime.SpecifyKind(
                    fecha.ToDateTime(new TimeOnly(aleatorio.Next(8, 21), aleatorio.Next(60), aleatorio.Next(60))), DateTimeKind.Utc)
                    .AddDays(aleatorio.Next(0, 3)),
                Conceptos = conceptos.Select((c, orden) => new ConceptoLiquidacion
                {
                    Id = ClavesSecuenciales.Next(null!),
                    LiquidacionId = id,
                    Orden = orden + 1,
                    Fecha = fecha,
                    ConceptoOriginal = c.Texto,
                    Referencia = orden == 0 ? $"OP-{i:D7}" : null,
                    Importe = c.Importe,
                    Categoria = c.Categoria,
                }).ToList(),
                Archivo = new LiquidacionArchivo
                {
                    LiquidacionId = id,
                    Contenido = archivo,
                    ContentType = FormatosLiquidacion.ContentType(formato)
                }
            };
            liquidacion.ImporteNeto = liquidacion.Conceptos.Sum(c => c.Importe);
            // Las columnas guardadas con la misma regla que LiquidacionService (SPEC 07, B4).
            TotalesLiquidacion.Recalcular(liquidacion);
            return liquidacion;
        }

        private static decimal Redondear(double valor) => Math.Round((decimal)valor, 2, MidpointRounding.AwayFromZero);

        private static decimal Redondear(decimal valor) => Math.Round(valor, 2, MidpointRounding.AwayFromZero);

        /// <summary>Contraseña aleatoria que cumple las 5 reglas de Identity (mayúscula, minúscula, número, símbolo, largo).</summary>
        private static string GenerarClave(int largo)
        {
            const string mayusculas = "ABCDEFGHJKLMNPQRSTUVWXYZ";
            const string minusculas = "abcdefghijkmnopqrstuvwxyz";
            const string numeros = "23456789";
            const string simbolos = "!@#$%*-_.";
            const string todos = mayusculas + minusculas + numeros + simbolos;

            var caracteres = new List<char>
            {
                mayusculas[RandomNumberGenerator.GetInt32(mayusculas.Length)],
                minusculas[RandomNumberGenerator.GetInt32(minusculas.Length)],
                numeros[RandomNumberGenerator.GetInt32(numeros.Length)],
                simbolos[RandomNumberGenerator.GetInt32(simbolos.Length)],
            };
            while (caracteres.Count < largo)
                caracteres.Add(todos[RandomNumberGenerator.GetInt32(todos.Length)]);

            // Mezcla (Fisher-Yates) para que las 4 obligatorias no queden siempre al principio.
            for (var i = caracteres.Count - 1; i > 0; i--)
            {
                var j = RandomNumberGenerator.GetInt32(i + 1);
                (caracteres[i], caracteres[j]) = (caracteres[j], caracteres[i]);
            }
            return new string(caracteres.ToArray());
        }
    }
}
