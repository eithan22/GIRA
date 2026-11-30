using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Personal;
using GIRA.Infrastructure.Identity;
using GIRA.Infrastructure.Persistence.Context;
using GIRA.Infrastructure.Persistence.Interceptors;
using GIRA.Domain.Enums.Personal;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace GIRA.Tests.Api;

/// <summary>
/// Levanta la API completa en memoria para pruebas de integración (WebApplicationFactory):
/// mismo Program.cs y pipeline HTTP, pero con una base en memoria propia de cada instancia
/// y sin migraciones ni seeder.
/// </summary>
public class GiraApiFactory : WebApplicationFactory<Program>
{
    private readonly string _nombreBase = Guid.NewGuid().ToString();

    /// <inheritdoc />
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Fuera de Development, Program.cs no aplica migraciones ni ejecuta el seeder.
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:GiraDb", "Server=no-se-usa");
        builder.UseSetting("Jwt:Key", "clave-de-pruebas-de-gira-con-mas-de-32-caracteres");
        // El proceso automático de reservas (BackgroundService) no debe correr en ninguna prueba HTTP.
        builder.UseSetting("Reservas:ProcesoAutomatico:Habilitado", "false");
        builder.UseSetting("Inventario:ProcesoVencimientos:Habilitado", "false");
        builder.UseSetting("Analitica:Generacion:Habilitada", "false");
        builder.UseSetting("Analitica:Capacidad:Habilitada", "false");
        builder.UseSetting("Analitica:Recomendaciones:Habilitada", "false");
        builder.UseSetting("Analitica:Entrenamiento:Habilitada", "false");

        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<DbContextOptions<GiraDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<GiraDbContext>>();
            // El proveedor InMemory no soporta transacciones; CambiarPasswordAsync abre una a
            // propósito (ver el comentario en AuthService), así que se ignora la advertencia.
            services.AddDbContext<GiraDbContext>((sp, options) => options
                .UseInMemoryDatabase(_nombreBase)
                .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
                .AddInterceptors(sp.GetRequiredService<AuditoriaSaveChangesInterceptor>()));
        });
    }

    /// <summary>Crea los roles fijos y un usuario con la contraseña y los roles indicados; devuelve su Id.</summary>
    public async Task<Guid> CrearUsuarioAsync(string correo, string password, bool activo, params string[] roles)
    {
        using var scope = Services.CreateScope();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<Rol>>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<Usuario>>();

        foreach (var rol in Roles.Todos)
        {
            if (!await roleManager.RoleExistsAsync(rol))
            {
                await roleManager.CreateAsync(new Rol { Name = rol });
            }
        }

        var usuario = new Usuario { UserName = correo, Email = correo, NombreCompleto = "Ana Pérez", Activo = activo };
        var creado = await userManager.CreateAsync(usuario, password);
        if (!creado.Succeeded)
        {
            throw new InvalidOperationException(string.Join(", ", creado.Errors.Select(e => e.Description)));
        }

        await userManager.AddToRolesAsync(usuario, roles);
        return usuario.Id;
    }

    /// <summary>
    /// Inserta un empleado activo directo en la base, sin horario ni cuenta, y devuelve su Id. Para pruebas de
    /// turnos, ausencias y disponibilidad que no deben depender de contratar (que crea horario y cuenta).
    /// </summary>
    public async Task<Guid> CrearEmpleadoAsync(Guid cargoId, string cedula = "00100000011")
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<GiraDbContext>();
        var empleado = new Empleado
        {
            Nombre = "Ana", Apellido = "Pérez", Cedula = cedula, CargoId = cargoId,
            FechaIngreso = new DateOnly(2026, 1, 15), HorasMaximasSemana = 40, Activo = true,
        };
        db.Add(empleado);
        await db.SaveChangesAsync();
        return empleado.Id;
    }

    /// <summary>Siembra los cargos fijos (como al arrancar la API) y devuelve el Id del cargo con ese nombre.</summary>
    public async Task<Guid> CargoFijoAsync(string nombre = "Mesero")
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<GiraDbContext>();
        // La migración Personal_CargosFijos no corre en memoria: se crea aquí el cargo con los mismos valores.
        var cargo = nombre switch
        {
            "Gerente" => new Cargo { Nombre = nombre, RolCuenta = Roles.Gerente, CantidadPorTurno = 1 },
            "Supervisor" => new Cargo { Nombre = nombre, RolCuenta = Roles.Supervisor, CantidadPorTurno = 1 },
            "Mesero" => new Cargo { Nombre = nombre, RolCuenta = Roles.Mesero, Modo = ModoPersonal.PorMesas },
            "Cocinero" => new Cargo { Nombre = nombre, RolCuenta = Roles.Cocina, CantidadPorTurno = 2 },
            _ => throw new ArgumentException($"{nombre} no es un cargo fijo.", nameof(nombre))
        };
        db.Cargos.Add(cargo);
        await db.SaveChangesAsync();
        return cargo.Id;
    }
}
