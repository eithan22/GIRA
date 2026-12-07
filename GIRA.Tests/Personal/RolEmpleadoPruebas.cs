using System.Net;
using GIRA.Domain.Constants;
using GIRA.Tests.Api;
using Microsoft.Extensions.DependencyInjection;

namespace GIRA.Tests.Personal;

/// <summary>
/// Rol Empleado: solo puede ponchar su turno, ver su horario y entrar al Inicio. El resto de las
/// pantallas y endpoints del personal le responden 403, aunque tenga turno abierto.
/// </summary>
public sealed class RolEmpleadoPruebas : IAsyncLifetime
{
    private readonly GiraApiFactory _factory = new GiraApiFactoryConPonche();

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync() => await _factory.DisposeAsync();

    [Fact]
    public async Task Empleado_Puede_Ponchar_Y_Consultar_Su_Turno()
    {
        using var cliente = await ClienteComoAsync(Roles.Empleado);

        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync("/api/personal/marcaciones/actual")).StatusCode);
    }

    [Fact]
    public async Task Empleado_Puede_Ver_Su_Horario_Con_Turno_Abierto()
    {
        using var cliente = await ClienteComoAsync(Roles.Empleado);
        await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null);

        // Sin empleado vinculado la API responde 404 (no 403): la política lo deja pasar.
        Assert.NotEqual(HttpStatusCode.Forbidden, (await cliente.GetAsync("/api/mi/horario")).StatusCode);
    }

    [Fact]
    public async Task Empleado_No_Ve_Ausencias_Aunque_Tenga_Turno()
    {
        using var cliente = await ClienteComoAsync(Roles.Empleado);
        await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null);

        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync("/api/mi/ausencias")).StatusCode);
    }

    [Fact]
    public async Task Empleado_No_Entra_A_Mi_Atencion_Aunque_Tenga_Turno()
    {
        using var cliente = await ClienteComoAsync(Roles.Empleado);
        await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null);

        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync("/api/atencion/mesas")).StatusCode);
    }

    [Fact]
    public async Task Mesero_Sigue_Viendo_Sus_Ausencias()
    {
        using var cliente = await ClienteComoAsync(Roles.Mesero);
        await cliente.PostAsync("/api/personal/marcaciones/entrada", content: null);

        Assert.NotEqual(HttpStatusCode.Forbidden, (await cliente.GetAsync("/api/mi/ausencias")).StatusCode);
    }

    /// <summary>Crea un usuario con el rol dado, con turno sin abrir, y devuelve un cliente con su token.</summary>
    private async Task<HttpClient> ClienteComoAsync(string rol)
    {
        var usuario = await _factory.CrearUsuarioAsync(
            $"{Guid.NewGuid():N}@gira.local", "Clave#Segura1", true, rol);
        var cliente = _factory.CreateClient();
        using var scope = _factory.Services.CreateScope();
        var token = scope.ServiceProvider.GetRequiredService<GIRA.Application.Interfaces.Services.Seguridad.Auth.ITokenService>()
            .GenerarAccessToken(usuario, "personal@gira.local", "Personal de Prueba", [rol]).Token;
        cliente.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
        return cliente;
    }
}
