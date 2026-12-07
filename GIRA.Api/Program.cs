using GIRA.Api.Authorization;
using GIRA.Api.Common;
using GIRA.Api.Common.Configuracion;
using GIRA.Api.Common.Reservas;
using GIRA.Api.Common.Seguridad;
using GIRA.Application;
using GIRA.Application.Services.Personal;
using GIRA.Infrastructure;
using GIRA.Infrastructure.Identity;
using GIRA.Infrastructure.Persistence.Context;
using GIRA.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

// Regla de ponche: el personal que no es Administrador necesita turno abierto (ver TurnoAbiertoRequeridoFilter).
builder.Services.AddControllers(opciones => opciones.Filters.Add<TurnoAbiertoRequeridoFilter>());

// OpenAPI con esquema Bearer para probar con el token en /swagger (GI-125)
builder.Services.AddOpenApiConBearer();

builder.Services.AddExceptionHandler<ManejadorExcepcionesGlobal>();
builder.Services.AddProblemDetails();

builder.Services.AddGiraCors(builder.Configuration);

// Servicios de Application e Infrastructure.
builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

// Módulo de Personal y Turnos (GI-308).
builder.Services.AddPersonal();

// Autenticación JWT y límite de intentos del login (GI-95).
builder.Services.AddAutenticacionJwt(builder.Configuration);
builder.Services.AddLimiteLogin();

// Notificaciones in-app en tiempo real con SignalR (RF-CFG-06). Va después de AddAutenticacionJwt.
builder.Services.AddNotificacionesTiempoReal();

// Límite de solicitudes de recuperación de contraseña (GI-215).
builder.Services.AddLimiteOlvidePassword();

// Límite del endpoint público de disponibilidad (GI-157).
builder.Services.AddLimiteReservas();

//servicios de autorización con políticas y roles.
builder.Services.AddAutorizacionGira();


var app = builder.Build();

// Al inicio de la cadena: cualquier excepción no controlada de lo que sigue queda cubierta.
app.UseExceptionHandler();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerGira();

    using var scope = app.Services.CreateScope();

    var dbContext = scope.ServiceProvider.GetRequiredService<GiraDbContext>();
    await dbContext.Database.MigrateAsync();

    var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<Rol>>();
    var userManager = scope.ServiceProvider.GetRequiredService<UserManager<Usuario>>();
    await IdentitySeeder.SeedAsync(roleManager, userManager, app.Configuration);

    await ReservasSeeder.SeedAsync(dbContext);
    await ConfiguracionReservasSeeder.SembrarAsync(dbContext);
    await FranjasPorDefectoSeeder.SembrarAsync(dbContext);
    await InventarioSeeder.SembrarAsync(dbContext);
}

// En Development no se redirige a https para que Swagger UI funcione con cualquier perfil de launchSettings; en el resto de entornos se mantiene.
if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

app.UseCors(CorsExtensions.Politica);
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();
app.MapHub<NotificacionesHub>(NotificacionesHub.Ruta);

app.Run();
