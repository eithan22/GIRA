using GIRA.Application.Common;
using GIRA.Application.DTOs.Reservas;
using GIRA.Application.Events.Reservas;
using GIRA.Application.Interfaces.Repository.Reservas;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Application.Services.Reservas;
using GIRA.Domain.Constants;
using GIRA.Domain.Entities.Reservas;
using GIRA.Tests.Common;
using MediatR;

namespace GIRA.Tests.Reservas;

/// <summary>Mi atenciÃ³n: registrar platos por separado o todos a la vez, confirmar la entrega y el historial.</summary>
public class AtencionServicioTests
{
    private static readonly DateTimeOffset Ahora = new(2026, 12, 6, 16, 0, 0, TimeSpan.Zero); // 12:00 en Santo Domingo
    private static readonly DateOnly Hoy = new(2026, 12, 6);
    private static readonly Guid Mesero = Guid.NewGuid();
    private static readonly Guid OtroMesero = Guid.NewGuid();
    private static readonly Guid MesaId = Guid.NewGuid();
    private static readonly Guid ZonaTerraza = Guid.NewGuid();
    private static readonly Guid ZonaSalon = Guid.NewGuid();
    private static readonly Guid MesaSalon = Guid.NewGuid();
    private static readonly Guid Cocinero = Guid.NewGuid();
    private static readonly Guid Arroz = Guid.NewGuid();
    private static readonly Guid Pollo = Guid.NewGuid();
    private static readonly Guid Agua = Guid.NewGuid();

    private sealed class PedidosFalsos : IPedidoPlatoRepository
    {
        public List<PedidoPlato> Lista { get; } = [];

        public void Agregar(IEnumerable<PedidoPlato> pedidos) => Lista.AddRange(pedidos);
        public Task<PedidoPlato?> BuscarPorIdAsync(Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(Lista.FirstOrDefault(p => p.Id == id));
        public Task<IReadOnlyList<PedidoPlato>> ListarPendientesAsync(Guid usuarioId, DateOnly fecha, Guid? mesaId, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<PedidoPlato>>(Lista.Where(p => p.UsuarioId == usuarioId && p.Fecha == fecha
                && p.Estado == GIRA.Domain.Enums.Reservas.EstadoPedidoPlato.Pendiente && (mesaId == null || p.MesaId == mesaId)).ToList());
        public Task<IReadOnlyList<PedidoPlato>> ListarParaCocinaAsync(DateOnly fecha, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<PedidoPlato>>(Lista.Where(p => p.Fecha == fecha
                && p.Estado == GIRA.Domain.Enums.Reservas.EstadoPedidoPlato.Pendiente && p.FechaListo == null).ToList());
        public Task<IReadOnlyList<PedidoPlato>> ListarHistorialAsync(DateOnly desde, DateOnly hasta, Guid? usuarioId, Guid? mesaId, int limite, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<PedidoPlato>>(Lista.Where(p => p.Fecha >= desde && p.Fecha <= hasta
                && (usuarioId == null || p.UsuarioId == usuarioId) && (mesaId == null || p.MesaId == mesaId)).ToList());
        public Task<IReadOnlyDictionary<Guid, string>> ObtenerNombresUsuariosAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyDictionary<Guid, string>>(new Dictionary<Guid, string>());
        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class MesasFalsas : IMesaGestionRepository
    {
        public List<Mesa> Lista { get; } =
        [
            new Mesa { Id = MesaId, Numero = 7, Capacidad = 4, ZonaId = ZonaTerraza, Activa = true },
            new Mesa { Id = MesaSalon, Numero = 8, Capacidad = 4, ZonaId = ZonaSalon, Activa = true },
        ];

        public Task<Mesa?> BuscarPorIdAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult(Lista.FirstOrDefault(m => m.Id == id));
        public Task<bool> ExisteNumeroAsync(int numero, Guid? excluirId, CancellationToken cancellationToken) => Task.FromResult(false);
        public Task<PagedResult<Mesa>> ListarAsync(Guid? zonaId, bool? activa, int page, int pageSize, CancellationToken cancellationToken)
        {
            var filtradas = Lista.Where(m => zonaId is null || m.ZonaId == zonaId).ToList();
            return Task.FromResult(new PagedResult<Mesa>(filtradas, filtradas.Count, page, pageSize));
        }
        public void Agregar(Mesa mesa) => Lista.Add(mesa);
        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    private sealed class CatalogoFalso : IConsultaCatalogoPlatos
    {
        public Task<IReadOnlyList<PlatoCatalogoDto>> ListarActivosAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<PlatoCatalogoDto>>(
            [
                new PlatoCatalogoDto(Arroz, "Arroz"),
                new PlatoCatalogoDto(Pollo, "Pollo"),
                new PlatoCatalogoDto(Agua, "Agua", RequierePreparacion: false),
            ]);
    }

    private sealed class PublicadorFalso : IPublicadorEventosSeguro
    {
        public List<PlatosServidosEvent> Publicados { get; } = [];
        public List<INotification> Todos { get; } = [];

        public Task PublicarAsync<TEvento>(TEvento evento, string referencia, CancellationToken cancellationToken) where TEvento : INotification
        {
            Todos.Add(evento);
            if (evento is PlatosServidosEvent servidos) Publicados.Add(servidos);
            return Task.CompletedTask;
        }
    }

    private static (AtencionService Servicio, PedidosFalsos Pedidos, PublicadorFalso Publicador) Crear()
    {
        var pedidos = new PedidosFalsos();
        var publicador = new PublicadorFalso();
        var servicio = new AtencionService(pedidos, new MesasFalsas(), new ZonasFalsas(), new ZonaDelMeseroFalso(), new CatalogoFalso(), publicador, new TimeProviderFalso(Ahora));
        return (servicio, pedidos, publicador);
    }

    /// <summary>Zonas de prueba: la terraza y el salón principal.</summary>
    private sealed class ZonasFalsas : IZonaRepository
    {
        private static readonly Dictionary<Guid, string> Nombres = new() { [ZonaTerraza] = "Terraza", [ZonaSalon] = "Salón principal" };

        public Task<IReadOnlyDictionary<Guid, string>> ObtenerNombresAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyDictionary<Guid, string>>(ids.Where(Nombres.ContainsKey).ToDictionary(id => id, id => Nombres[id]));

        public Task<Zona?> BuscarPorIdAsync(Guid id, CancellationToken cancellationToken) => throw new NotSupportedException();
        public Task<bool> ExisteNombreAsync(string nombre, Guid? excluirId, CancellationToken cancellationToken) => throw new NotSupportedException();
        public Task<PagedResult<Zona>> ListarAsync(bool? activa, int page, int pageSize, CancellationToken cancellationToken) => throw new NotSupportedException();
        public void Agregar(Zona zona) => throw new NotSupportedException();
        public Task GuardarCambiosAsync(CancellationToken cancellationToken) => throw new NotSupportedException();
    }

    /// <summary>El mesero «Ana» (Mesero) está asignada a la terraza; «OtroMesero» no tiene zona y ve todas.</summary>
    private sealed class ZonaDelMeseroFalso : IZonaDelMesero
    {
        public Task<Guid?> ObtenerAsync(Guid usuarioId, CancellationToken cancellationToken) =>
            Task.FromResult<Guid?>(usuarioId == Mesero ? ZonaTerraza : null);
    }

    [Fact]
    public async Task Mesero_Solo_Ve_Y_Atiende_Las_Mesas_De_Su_Zona()
    {
        var (servicio, pedidos, _) = Crear();

        var suyas = await servicio.ListarMesasAsync(Mesero, default);
        var todas = await servicio.ListarMesasAsync(OtroMesero, default);
        var enSalon = await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaSalon, [new PlatoPedidoItem(Arroz, 1, "Ana")]), Mesero, default);
        var enSalonSinZona = await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaSalon, [new PlatoPedidoItem(Arroz, 1, "Ana")]), OtroMesero, default);

        Assert.Equal([7], suyas.Value!.Select(m => m.Numero));
        Assert.Equal([7, 8], todas.Value!.Select(m => m.Numero));
        Assert.Equal(ErrorType.Validation, enSalon.Type);
        Assert.True(enSalonSinZona.IsSuccess);
        Assert.Equal(OtroMesero, Assert.Single(pedidos.Lista).UsuarioId);
    }

    [Fact]
    public async Task Cocina_Ve_Los_Platos_Y_Al_Marcarlos_Listo_Avisa_Al_Mesero()
    {
        var (servicio, _, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Pollo, 2, "Juan")]), Mesero, default);

        var enCocina = await servicio.ListarCocinaAsync(default);
        var listo = await servicio.MarcarListoAsync(Assert.Single(enCocina.Value!).Id, Cocinero, default);
        var despues = await servicio.ListarCocinaAsync(default);

        Assert.True(listo.IsSuccess);
        Assert.NotNull(listo.Value!.FechaListo);
        Assert.Empty(despues.Value!);
        var aviso = Assert.Single(publicador.Todos.OfType<PlatoListoEvent>());
        Assert.Equal((Mesero, 7, "Juan"), (aviso.UsuarioId, aviso.MesaNumero, aviso.SolicitadoPor));
        var registrados = Assert.Single(publicador.Todos.OfType<PlatosRegistradosEvent>());
        Assert.Equal((7, 1), (registrados.MesaNumero, registrados.Lineas));
    }

    [Fact]
    public async Task Marcar_Listo_Guarda_Quien_Lo_Hizo_Y_Lo_Que_No_Pasa_Por_Cocina_Queda_Sin_Responsable()
    {
        var (servicio, pedidos, _) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Pollo, 1, "Juan"), new PlatoPedidoItem(Agua, 1, "Juan")]), Mesero, default);
        var pollo = pedidos.Lista.Single(p => p.PlatoId == Pollo);
        var agua = pedidos.Lista.Single(p => p.PlatoId == Agua);

        await servicio.MarcarListoAsync(pollo.Id, Cocinero, default);

        Assert.Equal(Cocinero, pollo.ListoPorId);
        Assert.Null(agua.ListoPorId);
        Assert.NotNull(agua.FechaListo);
    }

    [Fact]
    public async Task Un_Plato_Ya_Listo_No_Se_Vuelve_A_Marcar_Ni_Se_Quita()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana")]), Mesero, default);
        var id = pedidos.Lista[0].Id;

        await servicio.MarcarListoAsync(id, Cocinero, default);
        var otraVez = await servicio.MarcarListoAsync(id, Cocinero, default);
        var anular = await servicio.AnularAsync(id, Mesero, default);
        var noExiste = await servicio.MarcarListoAsync(Guid.NewGuid(), Cocinero, default);

        Assert.Equal(ErrorType.Conflict, otraVez.Type);
        Assert.Equal(ErrorType.Conflict, anular.Type);
        Assert.Equal(ErrorType.NotFound, noExiste.Type);
        Assert.Single(publicador.Todos.OfType<PlatoListoEvent>());
    }

    [Fact]
    public async Task Cada_Linea_Lleva_El_Numero_Y_La_Zona_De_La_Mesa()
    {
        var (servicio, _, _) = Crear();

        var registrado = await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana")]), Mesero, default);
        var mesas = await servicio.ListarMesasAsync(Mesero, default);

        Assert.Equal((7, "Terraza"), (Assert.Single(registrado.Value!).MesaNumero, Assert.Single(registrado.Value!).Zona));
        Assert.Equal(("Terraza", 7), (Assert.Single(mesas.Value!).Zona, Assert.Single(mesas.Value!).Numero));
    }

    [Fact]
    public async Task Registrar_Por_Separado_Deja_Un_Plato_Pendiente()
    {
        var (servicio, pedidos, _) = Crear();

        var resultado = await servicio.RegistrarAsync(
            new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 2, "Ana")]), Mesero, default);

        Assert.True(resultado.IsSuccess);
        var linea = Assert.Single(pedidos.Lista);
        Assert.Equal("Arroz", linea.PlatoNombre);
        Assert.Equal(2, linea.Cantidad);
        Assert.Equal(Hoy, linea.Fecha);
        Assert.Equal(GIRA.Domain.Enums.Reservas.EstadoPedidoPlato.Pendiente, linea.Estado);
    }

    [Fact]
    public async Task Registrar_Todos_A_La_Vez_Deja_Varios_Platos_Pendientes()
    {
        var (servicio, pedidos, _) = Crear();

        var resultado = await servicio.RegistrarAsync(
            new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana"), new PlatoPedidoItem(Pollo, 3, "Ana")]), Mesero, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal(2, pedidos.Lista.Count);
        Assert.Equal(2, resultado.Value!.Count);
    }

    [Fact]
    public async Task Registrar_Rechaza_Mesa_Plato_Desconocido_Y_Cantidad_Fuera_de_Rango()
    {
        var (servicio, pedidos, _) = Crear();

        var mesaNoExiste = await servicio.RegistrarAsync(new RegistrarPedidosRequest(Guid.NewGuid(), [new PlatoPedidoItem(Arroz, 1, "Ana")]), Mesero, default);
        var platoNoExiste = await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Guid.NewGuid(), 1, "Ana")]), Mesero, default);
        var cantidadCero = await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 0, "Ana")]), Mesero, default);

        Assert.Equal(ErrorType.NotFound, mesaNoExiste.Type);
        Assert.Equal(ErrorType.Validation, platoNoExiste.Type);
        Assert.Equal(ErrorType.Validation, cantidadCero.Type);
        Assert.Empty(pedidos.Lista);
    }

    [Fact]
    public async Task Registrar_Exige_Quien_Lo_Pidio_Y_Lo_Guarda_Sin_Espacios()
    {
        var (servicio, pedidos, _) = Crear();

        var sinNombre = await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "  ")]), Mesero, default);
        var conNombre = await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, " María ")]), Mesero, default);

        Assert.Equal(ErrorType.Validation, sinNombre.Type);
        Assert.True(conNombre.IsSuccess);
        Assert.Equal("María", Assert.Single(pedidos.Lista).SolicitadoPor);
    }

    [Fact]
    public async Task Servir_Uno_Lo_Marca_Servido_y_Publica_el_Descuento()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Pollo, 2, "Ana")]), Mesero, default);
        var id = pedidos.Lista[0].Id;
        await servicio.MarcarListoAsync(id, Cocinero, default);

        var resultado = await servicio.ServirAsync(id, Mesero, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal("Servido", resultado.Value!.Estado);
        var evento = Assert.Single(publicador.Publicados);
        Assert.Equal(MesaId, evento.MesaId);
        Assert.Equal(Pollo, Assert.Single(evento.Platos).PlatoId);
        Assert.Equal(2, Assert.Single(evento.Platos).Cantidad);
    }

    [Fact]
    public async Task Servir_Sin_Listo_De_Cocina_Falla_y_No_Descuenta()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Pollo, 1, "Ana")]), Mesero, default);

        var resultado = await servicio.ServirAsync(pedidos.Lista[0].Id, Mesero, default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Equal("Pendiente", pedidos.Lista[0].Estado.ToString());
        Assert.Empty(publicador.Publicados);
    }

    [Fact]
    public async Task Bebida_Queda_Lista_Al_Registrarse_y_Se_Sirve_Sin_Esperar_A_Cocina()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Agua, 2, "Ana")]), Mesero, default);
        var id = pedidos.Lista[0].Id;

        var cocina = await servicio.ListarCocinaAsync(default);
        Assert.Empty(cocina.Value!);

        var resultado = await servicio.ServirAsync(id, Mesero, default);

        Assert.True(resultado.IsSuccess);
        Assert.Equal("Servido", resultado.Value!.Estado);
        var evento = Assert.Single(publicador.Publicados);
        Assert.Equal(Agua, Assert.Single(evento.Platos).PlatoId);
    }

    [Fact]
    public async Task Servir_Dos_Veces_No_Vuelve_a_Descontar()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Pollo, 1, "Ana")]), Mesero, default);
        var id = pedidos.Lista[0].Id;
        await servicio.MarcarListoAsync(id, Cocinero, default);
        await servicio.ServirAsync(id, Mesero, default);

        var segunda = await servicio.ServirAsync(id, Mesero, default);

        Assert.Equal(ErrorType.Conflict, segunda.Type);
        Assert.Single(publicador.Publicados);
    }

    [Fact]
    public async Task Servir_De_Otro_Mesero_Responde_NotFound_Y_No_Publica()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Pollo, 1, "Ana")]), Mesero, default);

        var resultado = await servicio.ServirAsync(pedidos.Lista[0].Id, OtroMesero, default);

        Assert.Equal(ErrorType.NotFound, resultado.Type);
        Assert.Empty(publicador.Publicados);
    }

    [Fact]
    public async Task Servir_Todos_De_La_Mesa_Confirma_de_Una_Vez_Con_Un_Solo_Evento()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana"), new PlatoPedidoItem(Pollo, 2, "Ana")]), Mesero, default);
        foreach (var pedido in pedidos.Lista)
        {
            await servicio.MarcarListoAsync(pedido.Id, Cocinero, default);
        }

        var resultado = await servicio.ServirMesaAsync(MesaId, Mesero, default);

        Assert.True(resultado.IsSuccess);
        Assert.All(pedidos.Lista, p => Assert.Equal(GIRA.Domain.Enums.Reservas.EstadoPedidoPlato.Servido, p.Estado));
        var evento = Assert.Single(publicador.Publicados);
        Assert.Equal(2, evento.Platos.Count);
    }

    [Fact]
    public async Task Servir_Todos_Solo_Sirve_los_Platos_Listos_y_Deja_el_resto_Pendiente()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana"), new PlatoPedidoItem(Pollo, 2, "Ana")]), Mesero, default);
        var listo = pedidos.Lista[0].Id;
        await servicio.MarcarListoAsync(listo, Cocinero, default);

        var resultado = await servicio.ServirMesaAsync(MesaId, Mesero, default);

        Assert.True(resultado.IsSuccess);
        Assert.Single(resultado.Value!);
        Assert.Equal("Servido", pedidos.Lista[0].Estado.ToString());
        Assert.Equal("Pendiente", pedidos.Lista[1].Estado.ToString());
        Assert.Equal(Arroz, Assert.Single(Assert.Single(publicador.Publicados).Platos).PlatoId);
    }

    [Fact]
    public async Task Servir_Todos_Sin_Ningun_Listo_Falla_y_No_Descuenta()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana")]), Mesero, default);

        var resultado = await servicio.ServirMesaAsync(MesaId, Mesero, default);

        Assert.Equal(ErrorType.Conflict, resultado.Type);
        Assert.Equal("Pendiente", pedidos.Lista[0].Estado.ToString());
        Assert.Empty(publicador.Publicados);
    }

    [Fact]
    public async Task Anular_Pendiente_No_Descuenta_y_Anular_Servido_Falla()
    {
        var (servicio, pedidos, publicador) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana"), new PlatoPedidoItem(Pollo, 1, "Ana")]), Mesero, default);
        var pendiente = pedidos.Lista[0].Id;
        var servido = pedidos.Lista[1].Id;
        await servicio.MarcarListoAsync(servido, Cocinero, default);
        await servicio.ServirAsync(servido, Mesero, default);

        var anulado = await servicio.AnularAsync(pendiente, Mesero, default);
        var yaServido = await servicio.AnularAsync(servido, Mesero, default);

        Assert.True(anulado.IsSuccess);
        Assert.Equal(ErrorType.Conflict, yaServido.Type);
        Assert.Single(publicador.Publicados);
    }

    [Fact]
    public async Task Historial_Del_Mesero_Solo_Muestra_Lo_Suyo()
    {
        var (servicio, _, _) = Crear();
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Arroz, 1, "Ana")]), Mesero, default);
        await servicio.RegistrarAsync(new RegistrarPedidosRequest(MesaId, [new PlatoPedidoItem(Pollo, 1, "Ana")]), OtroMesero, default);

        var propio = await servicio.HistorialAsync(new ListarAtencionRequest(null, null, null, null), Mesero, verTodos: false, default);
        var todos = await servicio.HistorialAsync(new ListarAtencionRequest(null, null, null, null), Mesero, verTodos: true, default);

        Assert.Single(propio.Value!);
        Assert.Equal(2, todos.Value!.Count);
    }
}

