using System.Net;
using System.Net.Http.Json;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.DTOs.Seguridad.Usuarios;
using GIRA.Application.Interfaces.Services.Seguridad.Auth;
using GIRA.Domain.Constants;
using GIRA.Domain.Enums.Personal;
using GIRA.Tests.Api;
using Microsoft.Extensions.DependencyInjection;

namespace GIRA.Tests.Personal;

/// <summary>
/// Pruebas HTTP de /api/empleados (GI-317; SRS 5.4 v1.7): permisos por rol, contratar con cuenta de GIRA,
/// cédula repetida, sueldo oculto al Supervisor, y activar o desactivar sin eliminar. La base es en memoria por prueba.
/// </summary>
public class EmpleadosEndpointsTests : IAsyncLifetime
{
    private const string Ruta = "/api/empleados";
    private const string RutaCargos = "/api/cargos";

    private readonly GiraApiFactory _factory = new();
    private HttpClient _cliente = null!;

    public async Task InitializeAsync()
    {
        _cliente = _factory.CreateClient();
        // Crea los roles fijos: la cuenta del empleado necesita el rol de su cargo.
        await _factory.CrearUsuarioAsync("admin@gira.test", "Admin#2026abc", true, Roles.Administrador);
    }

    public Task DisposeAsync()
    {
        _cliente.Dispose();
        _factory.Dispose();
        return Task.CompletedTask;
    }

    [Fact]
    public async Task Gerente_ContrataYSeCreaLaCuentaConElRolDelCargo()
    {
        Como(Roles.Gerente);
        var cargo = await CrearCargoAsync("Mesero");

        var respuesta = await _cliente.PostAsJsonAsync(Ruta, Datos(cargo.Id));

        Assert.Equal(HttpStatusCode.Created, respuesta.StatusCode);
        var contratado = await respuesta.Content.ReadFromJsonAsync<EmpleadoContratadoDto>();
        Assert.True(contratado!.Empleado.Activo);
        Assert.False(string.IsNullOrEmpty(contratado.PasswordTemporal));

        Como(Roles.Administrador);
        var cuentas = await _cliente.GetFromJsonAsync<PaginaUsuarios>("/api/usuarios");
        var cuenta = Assert.Single(cuentas!.Items, u => u.EmpleadoId == contratado.Empleado.Id);
        Assert.Equal([Roles.Mesero], cuenta.Roles);
    }

    [Fact]
    public async Task CedulaRepetida_RecibeConflict()
    {
        Como(Roles.Gerente);
        var cargo = await CrearCargoAsync("Cocinero");
        await _cliente.PostAsJsonAsync(Ruta, Datos(cargo.Id));

        var repetida = await _cliente.PostAsJsonAsync(Ruta, Datos(cargo.Id) with { Email = "otra@gira.test" });

        Assert.Equal(HttpStatusCode.Conflict, repetida.StatusCode);
    }

    [Fact]
    public async Task CargoInexistente_RecibeBadRequest()
    {
        Como(Roles.Gerente);

        var respuesta = await _cliente.PostAsJsonAsync(Ruta, Datos(Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.BadRequest, respuesta.StatusCode);
    }

    [Fact]
    public async Task Administrador_DesactivaEmpleado_NoLoElimina_YBloqueaSuCuenta()
    {
        Como(Roles.Administrador);
        var cargo = await CrearCargoAsync("Bartender");
        var creado = await (await _cliente.PostAsJsonAsync(Ruta, Datos(cargo.Id))).Content.ReadFromJsonAsync<EmpleadoContratadoDto>();
        var id = creado!.Empleado.Id;

        var desactivado = await _cliente.PatchAsJsonAsync($"{Ruta}/{id}/estado", new CambiarEstadoEmpleadoRequest(false));
        var activos = await _cliente.GetFromJsonAsync<List<EmpleadoDto>>($"{Ruta}?soloActivos=true");
        var todos = await _cliente.GetFromJsonAsync<List<EmpleadoDto>>(Ruta);
        var cuentas = await _cliente.GetFromJsonAsync<PaginaUsuarios>("/api/usuarios");

        Assert.Equal(HttpStatusCode.OK, desactivado.StatusCode);
        Assert.DoesNotContain(activos!, e => e.Id == id);
        Assert.Contains(todos!, e => e.Id == id && !e.Activo);
        Assert.False(cuentas!.Items.Single(u => u.EmpleadoId == id).Activo);
    }

    [Fact]
    public async Task Gerente_ContrataPeroNoEditaNiDesactiva()
    {
        Como(Roles.Gerente);
        var cargo = await CrearCargoAsync("Mesero");
        var creado = await (await _cliente.PostAsJsonAsync(Ruta, Datos(cargo.Id))).Content.ReadFromJsonAsync<EmpleadoContratadoDto>();
        var id = creado!.Empleado.Id;

        Assert.Equal(HttpStatusCode.Forbidden, (await _cliente.PutAsJsonAsync($"{Ruta}/{id}", Datos(cargo.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await _cliente.PatchAsJsonAsync($"{Ruta}/{id}/estado", new CambiarEstadoEmpleadoRequest(false))).StatusCode);
    }

    [Fact]
    public async Task Supervisor_VeLaListaYLosFaltantesPeroNoElSueldo()
    {
        Como(Roles.Gerente);
        var cargo = await CrearCargoAsync("Mesero");
        await _cliente.PostAsJsonAsync(Ruta, Datos(cargo.Id));

        Como(Roles.Supervisor);
        var lista = await _cliente.GetFromJsonAsync<List<EmpleadoDto>>(Ruta);
        var faltantes = await _cliente.GetFromJsonAsync<List<PuestoFaltanteDto>>($"{Ruta}/faltantes");

        Assert.Null(Assert.Single(lista!).Sueldo);
        // 1 por turno → 2 por turno; ya hay 1 en uno de los dos turnos.
        Assert.Equal(3, faltantes!.Sum(f => f.Faltan));
    }

    [Theory]
    [InlineData(Roles.Mesero)]
    [InlineData(Roles.Cocina)]
    public async Task RolSinPermiso_RecibeForbidden(string rol)
    {
        Como(rol);

        Assert.Equal(HttpStatusCode.Forbidden, (await _cliente.GetAsync(Ruta)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await _cliente.PostAsJsonAsync(Ruta, Datos(Guid.NewGuid()))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await _cliente.PatchAsJsonAsync($"{Ruta}/{Guid.NewGuid()}/estado", new CambiarEstadoEmpleadoRequest(false))).StatusCode);
    }

    [Fact]
    public async Task Supervisor_PuedeLeerEmpleadosPeroNoModificarlos()
    {
        // El Supervisor necesita la lista de empleados para planificar (LeerPersonal), pero no contratar ni desactivar.
        Como(Roles.Supervisor);

        Assert.Equal(HttpStatusCode.OK, (await _cliente.GetAsync(Ruta)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await _cliente.PostAsJsonAsync(Ruta, Datos(Guid.NewGuid()))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await _cliente.PatchAsJsonAsync($"{Ruta}/{Guid.NewGuid()}/estado", new CambiarEstadoEmpleadoRequest(false))).StatusCode);
    }

    [Fact]
    public async Task CuentaDeEmpleado_NoSeEditaEnUsuarios_NiSeCreaConEmpleado()
    {
        Como(Roles.Administrador);
        var cargo = await CrearCargoAsync("Mesero");
        var creado = await (await _cliente.PostAsJsonAsync(Ruta, Datos(cargo.Id))).Content.ReadFromJsonAsync<EmpleadoContratadoDto>();
        var cuentas = await _cliente.GetFromJsonAsync<PaginaUsuarios>("/api/usuarios");
        var cuenta = cuentas!.Items.Single(u => u.EmpleadoId == creado!.Empleado.Id);

        var editar = await _cliente.PutAsJsonAsync($"/api/usuarios/{cuenta.Id}", new ActualizarUsuarioRequest("x@gira.test", "Otro Nombre", cuenta.EmpleadoId));
        var roles = await _cliente.PutAsJsonAsync($"/api/usuarios/{cuenta.Id}/roles", new AsignarRolesRequest([Roles.Gerente]));
        var conEmpleado = await _cliente.PostAsJsonAsync("/api/usuarios", new CrearUsuarioRequest("y@gira.test", "Otra Persona", cuenta.EmpleadoId));

        Assert.Equal(HttpStatusCode.Conflict, editar.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, roles.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, conEmpleado.StatusCode);
    }

    [Fact]
    public async Task SinToken_RecibeUnauthorized()
    {
        _cliente.DefaultRequestHeaders.Authorization = null;

        Assert.Equal(HttpStatusCode.Unauthorized, (await _cliente.GetAsync(Ruta)).StatusCode);
    }

    private async Task<CargoDto> CrearCargoAsync(string nombre)
    {
        var respuesta = await _cliente.PostAsJsonAsync(RutaCargos, new CargoRequest(nombre, null, Roles.Mesero, ModoPersonal.PorTurno, 1));
        return (await respuesta.Content.ReadFromJsonAsync<CargoDto>())!;
    }

    private static EmpleadoRequest Datos(Guid cargoId) =>
        new("Ana", "Pérez", "00100000011", "8095550101", "ana@gira.test", cargoId, new DateOnly(2026, 1, 15), 25000,
            [new ContactoEmergenciaDto("Rosa Pérez", "Madre", "8295550000")]);

    private void Como(string rol)
    {
        using var scope = _factory.Services.CreateScope();
        var tokens = scope.ServiceProvider.GetRequiredService<ITokenService>();
        var token = tokens.GenerarAccessToken(Guid.NewGuid(), "personal@gira.local", "Personal de Prueba", [rol]).Token;
        _cliente.UsarToken(token);
    }

    private sealed record PaginaUsuarios(List<UsuarioDto> Items);
}
