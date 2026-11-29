using GIRA.Domain.Entities.Reservas;
using GIRA.Infrastructure.Persistence.Context;
using GIRA.Infrastructure.Persistence.Repositories.Reservas;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Tests.Reservas;

/// <summary>
/// Pruebas del repositorio real (EF Core InMemory) para el orden del listado de zonas: sin filtro las activas
/// van primero (nombre e Id de desempate), con filtro solo por nombre e Id, y el orden se mantiene estable al
/// paginar (ninguna zona se repite ni se salta entre páginas).
/// </summary>
public class ZonaRepositorioOrdenTests : IDisposable
{
    private readonly GiraDbContext _contexto;
    private readonly ZonaRepository _repositorio;

    public ZonaRepositorioOrdenTests()
    {
        var opciones = new DbContextOptionsBuilder<GiraDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        _contexto = new GiraDbContext(opciones);
        _repositorio = new ZonaRepository(_contexto);
    }

    public void Dispose() => _contexto.Dispose();

    private async Task<Zona> SembrarAsync(string nombre, bool activa = true, Guid? id = null)
    {
        var zona = new Zona { Id = id ?? Guid.NewGuid(), Nombre = nombre, Activa = activa };
        _contexto.Zonas.Add(zona);
        await _contexto.SaveChangesAsync();
        return zona;
    }

    private static Guid Id(int ultimoByte) => new($"00000000-0000-0000-0000-0000000000{ultimoByte:x2}");

    [Fact]
    public async Task Sin_Filtro_Las_Activas_Van_Primero_Y_Dentro_De_Cada_Grupo_Por_Nombre()
    {
        await SembrarAsync("Terraza");
        await SembrarAsync("Altillo", activa: false);
        await SembrarAsync("Bar");
        await SembrarAsync("Patio", activa: false);

        var pagina = await _repositorio.ListarAsync(null, 1, 20, default);

        Assert.Equal(["Bar", "Terraza", "Altillo", "Patio"], pagina.Items.Select(z => z.Nombre));
        Assert.Equal(4, pagina.Total);
    }

    [Fact]
    public async Task Solo_Activas_Y_Solo_Inactivas_Se_Ordenan_Por_Nombre()
    {
        await SembrarAsync("Terraza");
        await SembrarAsync("Bar");
        await SembrarAsync("Patio", activa: false);
        await SembrarAsync("Altillo", activa: false);

        var activas = await _repositorio.ListarAsync(true, 1, 20, default);
        var inactivas = await _repositorio.ListarAsync(false, 1, 20, default);

        Assert.Equal(["Bar", "Terraza"], activas.Items.Select(z => z.Nombre));
        Assert.Equal(2, activas.Total);
        Assert.Equal(["Altillo", "Patio"], inactivas.Items.Select(z => z.Nombre));
        Assert.Equal(2, inactivas.Total);
    }

    [Fact]
    public async Task Con_Nombres_Repetidos_El_Id_Desempata_Y_El_Orden_No_Cambia_Entre_Consultas()
    {
        // Se siembran en orden de Id descendente para que el orden de inserción no coincida con el esperado.
        await SembrarAsync("Salón", id: Id(3));
        await SembrarAsync("Salón", id: Id(1));
        await SembrarAsync("Salón", id: Id(2));

        var primera = await _repositorio.ListarAsync(null, 1, 20, default);
        var segunda = await _repositorio.ListarAsync(null, 1, 20, default);

        Assert.Equal([Id(1), Id(2), Id(3)], primera.Items.Select(z => z.Id));
        Assert.Equal(primera.Items.Select(z => z.Id), segunda.Items.Select(z => z.Id));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Al_Paginar_No_Se_Repite_Ni_Se_Salta_Ninguna_Zona(bool? activa)
    {
        // Mismo nombre para todas: sin el desempate por Id, el orden entre páginas no estaría definido.
        for (var i = 1; i <= 6; i++)
        {
            await SembrarAsync("Salón", activa: i % 2 == 0, id: Id(i));
        }

        var completa = await _repositorio.ListarAsync(activa, 1, 20, default);
        var paginas = new List<Guid>();
        for (var pagina = 1; pagina <= 3; pagina++)
        {
            var parcial = await _repositorio.ListarAsync(activa, pagina, 2, default);
            paginas.AddRange(parcial.Items.Select(z => z.Id));
        }

        Assert.Equal(completa.Items.Select(z => z.Id), paginas.Take(completa.Items.Count));
        Assert.Equal(completa.Items.Count, paginas.Distinct().Count());
    }

    [Fact]
    public async Task Una_Zona_Borrada_Logicamente_No_Aparece_Ni_Cuenta()
    {
        await SembrarAsync("Bar");
        var borrada = await SembrarAsync("Altillo");
        borrada.IsDeleted = true;
        await _contexto.SaveChangesAsync();

        var pagina = await _repositorio.ListarAsync(null, 1, 20, default);

        Assert.Equal("Bar", Assert.Single(pagina.Items).Nombre);
        Assert.Equal(1, pagina.Total);
    }
}
