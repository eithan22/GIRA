using GIRA.Domain.Entities.Reservas;
using GIRA.Infrastructure.Persistence.Context;
using GIRA.Infrastructure.Persistence.Repositories.Reservas;
using Microsoft.EntityFrameworkCore;

namespace GIRA.Tests.Reservas;

/// <summary>
/// Pruebas del repositorio real (EF Core InMemory) para el orden del listado de mesas: sin filtro de
/// estado las activas van primero (número e Id de desempate), con filtro solo por número e Id, y el orden
/// se mantiene estable al paginar (ninguna mesa se repite ni se salta entre páginas). Mismo patrón que
/// ZonaRepositorioOrdenTests y FranjaRepositorioOrdenTests.
/// </summary>
public class MesaRepositorioOrdenTests : IDisposable
{
    private readonly GiraDbContext _contexto;
    private readonly MesaGestionRepository _repositorio;

    public MesaRepositorioOrdenTests()
    {
        var opciones = new DbContextOptionsBuilder<GiraDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        _contexto = new GiraDbContext(opciones);
        _repositorio = new MesaGestionRepository(_contexto);
    }

    public void Dispose() => _contexto.Dispose();

    private async Task<Mesa> SembrarAsync(int numero, bool activa = true, Guid? id = null, Guid? zonaId = null)
    {
        var mesa = new Mesa
        {
            Id = id ?? Guid.NewGuid(),
            Numero = numero,
            Capacidad = 4,
            ZonaId = zonaId ?? Guid.NewGuid(),
            Activa = activa,
        };
        _contexto.Mesas.Add(mesa);
        await _contexto.SaveChangesAsync();
        return mesa;
    }

    private static Guid Id(int ultimoByte) => new($"00000000-0000-0000-0000-0000000000{ultimoByte:x2}");

    [Fact]
    public async Task Sin_Filtro_Las_Activas_Van_Primero_Y_Dentro_De_Cada_Grupo_Por_Numero()
    {
        await SembrarAsync(5);
        await SembrarAsync(1, activa: false);
        await SembrarAsync(2);
        await SembrarAsync(4, activa: false);

        var pagina = await _repositorio.ListarAsync(null, null, 1, 20, default);

        Assert.Equal([2, 5, 1, 4], pagina.Items.Select(m => m.Numero));
        Assert.Equal(4, pagina.Total);
    }

    [Fact]
    public async Task Solo_Activas_Y_Solo_Inactivas_Se_Ordenan_Por_Numero()
    {
        await SembrarAsync(5);
        await SembrarAsync(2);
        await SembrarAsync(4, activa: false);
        await SembrarAsync(1, activa: false);

        var activas = await _repositorio.ListarAsync(null, true, 1, 20, default);
        var inactivas = await _repositorio.ListarAsync(null, false, 1, 20, default);

        Assert.Equal([2, 5], activas.Items.Select(m => m.Numero));
        Assert.Equal(2, activas.Total);
        Assert.Equal([1, 4], inactivas.Items.Select(m => m.Numero));
        Assert.Equal(2, inactivas.Total);
    }

    [Fact]
    public async Task Con_Numero_Repetido_El_Id_Desempata_Y_El_Orden_No_Cambia_Entre_Consultas()
    {
        // Se siembran en orden de Id descendente para que el orden de inserción no coincida con el esperado.
        await SembrarAsync(3, id: Id(3));
        await SembrarAsync(3, id: Id(1));
        await SembrarAsync(3, id: Id(2));

        var primera = await _repositorio.ListarAsync(null, null, 1, 20, default);
        var segunda = await _repositorio.ListarAsync(null, null, 1, 20, default);

        Assert.Equal([Id(1), Id(2), Id(3)], primera.Items.Select(m => m.Id));
        Assert.Equal(primera.Items.Select(m => m.Id), segunda.Items.Select(m => m.Id));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Al_Paginar_No_Se_Repite_Ni_Se_Salta_Ninguna_Mesa(bool? activa)
    {
        // Mismo número para todas: sin el desempate por Id, el orden entre páginas no estaría definido.
        for (var i = 1; i <= 6; i++)
        {
            await SembrarAsync(3, activa: i % 2 == 0, id: Id(i));
        }

        var completa = await _repositorio.ListarAsync(null, activa, 1, 20, default);
        var paginas = new List<Guid>();
        for (var pagina = 1; pagina <= 3; pagina++)
        {
            var parcial = await _repositorio.ListarAsync(null, activa, pagina, 2, default);
            paginas.AddRange(parcial.Items.Select(m => m.Id));
        }

        Assert.Equal(completa.Items.Select(m => m.Id), paginas.Take(completa.Items.Count));
        Assert.Equal(completa.Items.Count, paginas.Distinct().Count());
    }

    [Fact]
    public async Task Una_Mesa_Borrada_Logicamente_No_Aparece_Ni_Cuenta()
    {
        await SembrarAsync(1);
        var borrada = await SembrarAsync(2);
        borrada.IsDeleted = true;
        await _contexto.SaveChangesAsync();

        var pagina = await _repositorio.ListarAsync(null, null, 1, 20, default);

        Assert.Equal(1, Assert.Single(pagina.Items).Numero);
        Assert.Equal(1, pagina.Total);
    }

    [Fact]
    public async Task El_Filtro_Por_Zona_Se_Combina_Con_El_Orden_De_Activas_Primero()
    {
        var zonaA = Guid.NewGuid();
        var zonaB = Guid.NewGuid();
        await SembrarAsync(5, zonaId: zonaA);
        await SembrarAsync(1, activa: false, zonaId: zonaA);
        await SembrarAsync(9, zonaId: zonaB);

        var pagina = await _repositorio.ListarAsync(zonaA, null, 1, 20, default);

        Assert.Equal([5, 1], pagina.Items.Select(m => m.Numero));
        Assert.Equal(2, pagina.Total);
    }
}
