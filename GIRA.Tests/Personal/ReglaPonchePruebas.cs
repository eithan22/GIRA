using System.Net;
using System.Net.Http.Json;
using GIRA.Application.DTOs.Personal;
using GIRA.Api.Authorization;
using GIRA.Domain.Constants;
using GIRA.Tests.Api;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace GIRA.Tests.Personal;

/// <summary>
/// Regla de ponche: el personal sin turno abierto no usa las pantallas del sistema, pero sí puede ponchar.
/// El Administrador queda exento.
/// </summary>
public sealed class ReglaPonchePruebas : IAsyncLifetime
{
    private readonly GiraApiFactory _factory = new GiraApiFactoryConPonche();

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync() => await _factory.DisposeAsync();

    [Fact]
    public async Task Personal_Sin_Turno_Abierto_Recibe_403_Con_El_Aviso_De_Marcar_Entrada()
    {
        using var cliente = await ClienteComoAsync(Roles.Mesero);

        var respuesta = await cliente.GetAsync("/api/atencion/mesas");

        Assert.Equal(HttpStatusCode.Forbidden, respuesta.StatusCode);
        var problema = await respuesta.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(TurnoAbiertoRequeridoFilter.TipoProblema, problema!.Type);
    }

    [Fact]
    public async Task Personal_Sin_Turno_Si_Puede_Ponchar_Y_Consultar_Su_Turno()
    {
        using var cliente = await ClienteComoAsync(Roles.Mesero);

        Assert.Equal(HttpStatusCode.NotFound, (await cliente.GetAsync("/api/personal/marcaciones/actual")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null)).StatusCode);
    }

    [Fact]
    public async Task Con_Turno_Abierto_El_Personal_Entra_A_Sus_Pantallas()
    {
        using var cliente = await ClienteComoAsync(Roles.Mesero);
        await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null);

        Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync("/api/atencion/mesas")).StatusCode);
    }

    [Fact]
    public async Task Despues_De_La_Salida_Vuelve_a_Quedar_Bloqueado()
    {
        using var cliente = await ClienteComoAsync(Roles.Mesero);
        await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null);
        await cliente.PostAsJsonAsync("/api/personal/marcaciones/salida", new FinalizarTurnoRequest { MinutosPausa = 0 });

        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync("/api/atencion/mesas")).StatusCode);
    }

    [Fact]
    public async Task Administrador_Sin_Turno_No_Queda_Bloqueado()
    {
        using var cliente = await ClienteComoAsync(Roles.Administrador);

        Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync("/api/atencion/mesas")).StatusCode);
    }

    /// <summary>Crea un usuario con el rol dado, sin turno abierto, y devuelve un cliente con su token.</summary>
    private async Task<HttpClient> ClienteComoAsync(string rol)
    {
        var usuario = await _factory.CrearUsuarioAsync(
            $"{Guid.NewGuid():N}@gira.local", "Clave#Segura1", true, rol);
        var cliente = _factory.CreateClient();
        using var scope = _factory.Services.CreateScope();
        var token = scope.ServiceProvider.GetRequiredService<GIRA.Application.Interfaces.Services.Seguridad.Auth.ITokenService>()
            .GenerarAccessToken(usuario, "personal@gira.local", "Personal de Prueba", [rol]).Token;
        cliente.UsarToken(token);
        return cliente;
    }
}
