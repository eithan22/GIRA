using System.Net;
using System.Net.Http.Json;
using GIRA.Application.DTOs.Personal;
using GIRA.Domain.Constants;
using GIRA.Domain.Enums.Personal;
using GIRA.Tests.Api;
using Microsoft.Extensions.DependencyInjection;

namespace GIRA.Tests.Personal;

/// <summary>Pruebas HTTP de /api/cargos: un cargo agregado debe aparecer en la lista y en los faltantes.</summary>
public class CargosEndpointsTests : IAsyncLifetime
{
    private const string Ruta = "/api/cargos";

    private readonly GiraApiFactory _factory = new();
    private HttpClient _cliente = null!;

    public Task InitializeAsync()
    {
        _cliente = _factory.CreateClient();
        Como(Roles.Administrador);
        return Task.CompletedTask;
    }

    public Task DisposeAsync()
    {
        _cliente.Dispose();
        _factory.Dispose();
        return Task.CompletedTask;
    }

    [Fact]
    public async Task CargoAgregado_ApareceEnLaListaYEnLosFaltantes()
    {
        var respuesta = await _cliente.PostAsJsonAsync(Ruta, new CargoRequest("Bartender", "Bebidas", Roles.Mesero, ModoPersonal.PorTurno, 2, 1));
        Assert.Equal(HttpStatusCode.Created, respuesta.StatusCode);
        var creado = await respuesta.Content.ReadFromJsonAsync<CargoDto>();

        var lista = await _cliente.GetFromJsonAsync<List<CargoDto>>(Ruta);
        Assert.Contains(lista!, c => c.Id == creado!.Id && c.Nombre == "Bartender");

        var faltantes = await _cliente.GetFromJsonAsync<List<PuestoFaltanteDto>>("/api/empleados/faltantes");
        Assert.Contains(faltantes!, f => f.CargoId == creado!.Id);
    }

    [Fact]
    public async Task CargoAgregado_SinZonas_AparecesEnLaLista()
    {
        // Por mesas, sin mesas activas no hay puestos; el cargo igual tiene que salir en la lista.
        var respuesta = await _cliente.PostAsJsonAsync(Ruta, new CargoRequest("Anfitrión", null, Roles.Mesero, ModoPersonal.PorMesas, 0, 1));
        var creado = await respuesta.Content.ReadFromJsonAsync<CargoDto>();

        var lista = await _cliente.GetFromJsonAsync<List<CargoDto>>(Ruta);

        Assert.Contains(lista!, c => c.Id == creado!.Id);
    }

    private void Como(string rol)
    {
        using var scope = _factory.Services.CreateScope();
        var tokens = scope.ServiceProvider.GetRequiredService<GIRA.Application.Interfaces.Services.Seguridad.Auth.ITokenService>();
        var token = tokens.GenerarAccessToken(Guid.NewGuid(), "personal@gira.local", "Personal de Prueba", [rol]).Token;
        _cliente.UsarToken(token);
    }
}
