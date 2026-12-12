using CuentaClara.API.Extensions;
using CuentaClara.API.Middleware;
using CuentaClara.Application.Clientes;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Notificaciones;
using CuentaClara.Application.Registro;
using CuentaClara.Application.Services;
using CuentaClara.Domain.Interfaces;
using CuentaClara.Infrastructure.Clientes;
using CuentaClara.Infrastructure.Data;
using CuentaClara.Infrastructure.Liquidaciones;
using CuentaClara.Infrastructure.Liquidaciones.Lectores;
using CuentaClara.Infrastructure.Models;
using CuentaClara.Infrastructure.Notificaciones;
using CuentaClara.Infrastructure.Notificaciones.Push;
using CuentaClara.Infrastructure.Registro;
using CuentaClara.Infrastructure.Repositories;
using CuentaClara.Infrastructure.Security;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

// Secretos obligatorios: en desarrollo se leen de dotnet user-secrets y en producción de variables de entorno
var connectionString = RequireSetting(builder.Configuration, "ConnectionStrings:DefaultConnection");
var jwtKey = RequireSetting(builder.Configuration, "JwtSettings:Key");

// Push (SPEC 11, E1): opcional, sin RequireSetting. Si falta Push:ClavePublica, Push:ClavePrivada o Push:Asunto
// (o no son válidas), el push queda apagado, la API arranca igual y se avisa en el log.
var (opcionesPush, problemaPush) = OpcionesPush.Crear(
    builder.Configuration["Push:ClavePublica"], builder.Configuration["Push:ClavePrivada"], builder.Configuration["Push:Asunto"]);

// Add services to the container.
// Configurar conexión a SQL Server. Reintenta los errores transitorios (SPEC 08, D2): la base gratis de
// Azure SQL se pausa sin uso y la primera conexión al despertar falla. No hay transacciones explícitas.
// SPEC 11, E2: el interceptor (singleton) encola en ColaPush las notificaciones que cada SaveChanges guarda.
builder.Services.AddSingleton<ColaPush>();
builder.Services.AddSingleton<NotificacionesGuardadasInterceptor>();
builder.Services.AddDbContext<ApplicationDbContext>((servicios, options) =>
    options.UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure())
        .AddInterceptors(servicios.GetRequiredService<NotificacionesGuardadasInterceptor>()));

// Agregar HttpContextAccessor para acceder al contexto desde servicios
builder.Services.AddHttpContextAccessor();

builder.Services.AddScoped<IJwtGenerator, JwtGenerator>();

// Configurar Identity
builder.Services.AddIdentity<AppUser, AppUserRole>(options =>
{
    options.Password.RequireDigit = true;
    options.Password.RequireLowercase = true;
    options.Password.RequireUppercase = true;
    options.Password.RequireNonAlphanumeric = true;
    options.Password.RequiredLength = 8;

    // Configurar la política de bloqueo de cuentas
    //options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(5);
    //options.Lockout.MaxFailedAccessAttempts = 5;
    //options.Lockout.AllowedForNewUsers = true;

    //options.SignIn.RequireConfirmedAccount = false;
    //options.SignIn.RequireConfirmedEmail = false;
    //options.SignIn.RequireConfirmedPhoneNumber = false;
    //options.User.AllowedUserNameCharacters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._@+";
    

    options.User.RequireUniqueEmail = true;

})
.AddEntityFrameworkStores<ApplicationDbContext>()
.AddDefaultTokenProviders()
// Errores de Identity en español (SPEC 07, B6): alta, edición y roles.
.AddErrorDescriber<DescriptorErroresIdentity>();

// Configurar JWT
var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.Events = new JwtBearerEvents
    {
        OnChallenge = context =>
        {
            context.HandleResponse();
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            context.Response.WriteAsync("Unauthorized");
            return Task.CompletedTask;
        },

        OnMessageReceived = context =>
        {
            // Buscar el token en las cookies en lugar de los headers
            var token = context.Request.Cookies["AuthToken"];

            if (!string.IsNullOrEmpty(token))
            {
                Console.WriteLine($"Cookie encontrada: {!string.IsNullOrEmpty(token)}");
                context.Token = token;
            }
            else
            {
                Console.WriteLine("No se encontró la cookie AuthToken");
            }

            return Task.CompletedTask;
        }
    };

    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = key,
        ValidateIssuer = true,
        ValidIssuer = builder.Configuration["JwtSettings:Issuer"],
        ValidateAudience = true,
        ValidAudience = builder.Configuration["JwtSettings:Audience"],
        ValidateLifetime = true,
        ClockSkew = TimeSpan.Zero
    };
});
//.AddCookie(options => {
//    options.Cookie.Name = "AuthToken";
//    options.Cookie.HttpOnly = true;
//    options.Cookie.SameSite = SameSiteMode.None;
//    options.Cookie.SecurePolicy = CookieSecurePolicy.Always; // Cámbialo a Always si usas HTTPS
//    options.ExpireTimeSpan = TimeSpan.FromHours(4);
//    options.SlidingExpiration = true;
//    options.LoginPath = "/api/users/login";
//    options.LogoutPath = "/api/users/logout";
//    options.AccessDeniedPath = "/api/users/access-denied";

//    options.Events = new CookieAuthenticationEvents
//    {
//        // Este evento se dispara cuando se valida la cookie
//        OnValidatePrincipal = async context =>
//        {
//            // Este evento se dispara cuando se valida la cookie
//            var jwtService = context.HttpContext.RequestServices.GetRequiredService<IJwtGenerator>();
//            try
//            {
//                // Extraer el token JWT del valor de la cookie
//                var cookieValue = context.Request.Cookies["Auth.Token"];
//                if (string.IsNullOrEmpty(cookieValue))
//                {
//                    context.RejectPrincipal();
//                    return;
//                }

//                // Validar el token y obtener los claims
//                var principal = jwtService.ValidateToken(cookieValue);

//                if (principal == null)
//                {
//                    context.RejectPrincipal();
//                    return;
//                }

//                // Reemplazar el principal de la cookie con el principal del JWT
//                context.Principal = principal;
//            }
//            catch
//            {
//                // En caso de error, rechazar la autenticación
//                context.RejectPrincipal();
//            }
//        }
//    };
//});


// Inyección de dependencias
// Cliente de cada pedido (SPEC 09, A2): lo completa ContextoClienteMiddleware y lo leen los filtros de EF.
builder.Services.AddScoped<ContextoCliente>();
builder.Services.AddScoped<IContextoCliente>(sp => sp.GetRequiredService<ContextoCliente>());
builder.Services.AddScoped<IClienteRepository, ClienteRepository>();
builder.Services.AddScoped<IClienteService, ClienteService>();
builder.Services.AddScoped<IRegistroAccionRepository, RegistroAccionRepository>();
builder.Services.AddScoped<IRegistroAcciones, RegistroAcciones>();
builder.Services.AddScoped<IRegistroService, RegistroService>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IRoleRepository, RoleRepository>();
builder.Services.AddScoped<IRoleService, RoleService>();
builder.Services.AddScoped<ILiquidacionRepository, LiquidacionRepository>();
builder.Services.AddScoped<ICuentaContableRepository, CuentaContableRepository>();
builder.Services.AddScoped<ILiquidacionService, LiquidacionService>();
builder.Services.AddScoped<IPlanCuentasService, PlanCuentasService>();
// Lectores de liquidaciones: el servicio elige por (procesadora, formato).
builder.Services.AddScoped<ILectorLiquidacion, MercadoPagoPdfLector>();
builder.Services.AddScoped<ILectorLiquidacion, MercadoPagoPlanillaLector>();
builder.Services.AddScoped<ILectorLiquidacion, PaywayPdfLector>();
builder.Services.AddScoped<ILectorLiquidacion, PaywayPlanillaLector>();
builder.Services.AddScoped<ILectorLiquidacion, GetnetPdfLector>();
builder.Services.AddScoped<ILectorLiquidacion, GetnetPlanillaLector>();
builder.Services.AddScoped<IExportadorLiquidacionExcel, ExportadorLiquidacionExcel>();
builder.Services.AddScoped<IGeneradorEjemplos, GeneradorEjemplos>();
// Notificaciones y push (SPEC 11): la campana, los anuncios, las suscripciones y el envío en segundo plano.
builder.Services.AddScoped<INotificacionRepository, NotificacionRepository>();
builder.Services.AddScoped<ISuscripcionPushRepository, SuscripcionPushRepository>();
builder.Services.AddScoped<INotificador, Notificador>();
builder.Services.AddScoped<INotificacionService, NotificacionService>();
builder.Services.AddScoped<ISuscripcionPushService, SuscripcionPushService>();
builder.Services.AddScoped<IDespachadorPush, DespachadorPush>();
builder.Services.AddSingleton(opcionesPush);
builder.Services.AddSingleton<IEnviadorPush, EnviadorPushWebPush>();
builder.Services.AddHostedService<ServicioEnvioPush>();
// Purga (SPEC 11, N4): en segundo plano, un minuto después de arrancar y cada 24 h, sin demorar el arranque en frío.
builder.Services.AddHostedService<ServicioPurgaNotificaciones>();


builder.Services.AddAuthorization();

builder.Services.AddControllers()
    // Enums como texto en JSON (Procesadora, CategoriaConcepto, etc.).
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
// Learn more about configuring Swagger/OpenAPI at https://aka.ms/aspnetcore/swashbuckle
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    // Personaliza la información de tu API aquí
    c.SwaggerDoc("v1", new Microsoft.OpenApi.Models.OpenApiInfo
    {
        Title = "Cuenta Clara API",
        Version = "v1",
        Description = "Cuenta Clara API"
    });

    // Añadir soporte para cookies en Swagger
    c.AddSecurityDefinition("CookieAuth", new Microsoft.OpenApi.Models.OpenApiSecurityScheme
    {
        Type = Microsoft.OpenApi.Models.SecuritySchemeType.ApiKey,
        In = Microsoft.OpenApi.Models.ParameterLocation.Cookie,
        Name = "AuthToken",
        Description = "Cookie de autenticación via api/Users/Login",
        Scheme = "Cookie"
    });

    c.AddSecurityRequirement(new Microsoft.OpenApi.Models.OpenApiSecurityRequirement
    {
        {
            new Microsoft.OpenApi.Models.OpenApiSecurityScheme
            {
                Reference = new Microsoft.OpenApi.Models.OpenApiReference
                {
                    Type = Microsoft.OpenApi.Models.ReferenceType.SecurityScheme,
                    Id = "CookieAuth"
                }
            },
            Array.Empty<string>()
        }
    });
});

// Configuración de CORS
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngularApp", policy =>
    {
        policy.WithOrigins("http://localhost:4200", "https://localhost:4200")  // Dirección de tu aplicación Angular
              .AllowCredentials() // Permitir el uso de credenciales (cookies)
              .AllowAnyHeader()  // Permite cualquier encabezado
              .AllowAnyMethod() // Permite cualquier método HTTP (GET, POST, PUT, DELETE, etc.)
              .WithExposedHeaders("Content-Disposition"); // El front lee el nombre de los archivos descargados
    });
});

//builder.Services.ConfigureApplicationCookie(options =>
//{
//    options.Cookie.Name = "AuthToken";
//    options.Cookie.HttpOnly = true;
//    options.Cookie.SameSite = SameSiteMode.None;
//    options.Cookie.SecurePolicy = CookieSecurePolicy.Always; // Cámbialo a Always si usas HTTPS
//});


var app = builder.Build();

// Roles de la app (SPEC 06): crea Admin y Cliente si faltan. Si la base no responde,
// se registra el error y la API arranca igual; los roles se crean en el próximo arranque.
using (var scope = app.Services.CreateScope())
{
    // Un proceso sin pedido: los sembradores ven todos los clientes (SPEC 09, A2).
    scope.ServiceProvider.GetRequiredService<ContextoCliente>().VerTodosLosClientes();
    try
    {
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<AppUserRole>>();
        await SembradorRoles.SembrarAsync(roleManager);
    }
    catch (Exception ex)
    {
        app.Logger.LogError(ex, "No se pudieron sembrar los roles (Admin y Cliente). La API arranca igual.");
    }

    // Primer administrador (SPEC 08, D4): solo con AdminInicial:Usuario, :Email y :Clave configurados
    // y si todavía no hay ningún Admin. Nunca toca un usuario existente ni registra la clave.
    try
    {
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var adminInicial = app.Configuration.GetSection(SembradorAdmin.Seccion);
        var resultado = await SembradorAdmin.SembrarAsync(
            userManager, adminInicial["Usuario"], adminInicial["Email"], adminInicial["Clave"]);
        switch (resultado.Estado)
        {
            case EstadoSembradoAdmin.Creado:
                app.Logger.LogInformation("Se creó el administrador inicial '{Usuario}'.", adminInicial["Usuario"]);
                break;
            case EstadoSembradoAdmin.UsuarioExistente:
                app.Logger.LogWarning("No se creó el administrador inicial: ya existe un usuario con ese nombre o email.");
                break;
            case EstadoSembradoAdmin.Rechazado:
                app.Logger.LogError("No se pudo crear el administrador inicial: {Errores}", string.Join(" ", resultado.Errores));
                break;
        }
    }
    catch (Exception ex)
    {
        app.Logger.LogError(ex, "No se pudo sembrar el administrador inicial. La API arranca igual.");
    }
}

if (problemaPush != null)
{
    app.Logger.LogWarning("Notificaciones push apagadas: {Motivo} Configurá Push:ClavePublica, Push:ClavePrivada y Push:Asunto " +
        "(node tools/push/generar-claves.mjs).", problemaPush);
}

// Front publicado (SPEC 08, D1): la API lo sirve desde wwwroot en el mismo origen.
// UseDefaultFiles hace que / y /es/, /en/, /pt/ sirvan su index.html.
app.UseDefaultFiles();
// Front publicado e imágenes de wwwroot. Caché HTTP (SPEC 11, P7): no-cache para index.html, los archivos del
// service worker y el manifest (application/manifest+json); un año (immutable) para los .js y .css con hash.
app.UseStaticFiles(CacheFront.OpcionesArchivosEstaticos());
// Imágenes subidas (SPEC 08, D3): con Uploads:Ruta viven fuera del sitio, con las mismas URL /uploads/...
var rutaUploads = RutaUploads.Resolver(app.Configuration, app.Environment);
Directory.CreateDirectory(rutaUploads);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(rutaUploads),
    RequestPath = RutaUploads.RutaPedido,
});
app.UseErrorHandler();

// Habilitar CORS para la API
app.UseCors("AllowAngularApp");  // Usa la política definida previamente
app.UseHttpsRedirection();

app.UseAuthentication();
// Qué cliente ve cada pedido (SPEC 09, A2): después de autenticar y antes de autorizar.
app.UseContextoCliente();
app.UseAuthorization();
app.MapControllers();
// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        // Configura la interfaz de usuario de Swagger
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Cuenta Clara API V1");
        c.EnableDeepLinking();
        c.DisplayRequestDuration();
        c.RoutePrefix = "swagger";
        c.ConfigObject.AdditionalItems.Add("withCredentials", true);
        // Agregar script personalizado para incluir cookies en las peticiones
        c.HeadContent = @"
    <script>
      window.onload = function() {
        if (!window.SwaggerUIStandalonePreset) {
          setTimeout(() => window.onload(), 100);
          return;
        }
        
        const oldFetch = window.fetch;
        window.fetch = function(url, options) {
          options = options || {};
          options.credentials = 'include';
          return oldFetch(url, options);
        };
      }
    </script>";
    });
}



app.Run();

static string RequireSetting(IConfiguration configuration, string key)
{
    var value = configuration[key];
    if (string.IsNullOrWhiteSpace(value))
    {
        throw new InvalidOperationException(
            $"Falta la configuración '{key}'. En desarrollo configúrela con: " +
            $"dotnet user-secrets set \"{key}\" \"<valor>\" --project CuentaClaraAPI. " +
            $"En producción use la variable de entorno '{key.Replace(":", "__")}'.");
    }
    return value;
}
