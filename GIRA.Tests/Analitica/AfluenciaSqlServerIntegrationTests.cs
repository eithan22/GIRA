using GIRA.Application.EventHandlers.Analitica;
using GIRA.Application.Events.Reservas;
using GIRA.Application.Interfaces.Repository.Analitica;
using GIRA.Domain.Entities.Reservas;
using GIRA.Infrastructure.Persistence.Context;
using GIRA.Infrastructure.Persistence.Repositories.Analitica;
using GIRA.Infrastructure.Services.Analitica;
using GIRA.Infrastructure.Services.Reservas;
using MediatR;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Logging;

namespace GIRA.Tests.Analitica;

[Trait("Category", "Integration")]
public sealed class AfluenciaSqlServerIntegrationTests
{
    [Fact]
    public async Task Recuperacion_ConsultaYRepiteSinDuplicadosEnSqlServer()
    {
        var origen = new ConfigurationBuilder().AddUserSecrets<Program>().Build().GetConnectionString("GiraDb")
            ?? throw new InvalidOperationException("Falta ConnectionStrings:GiraDb en los secretos de la API.");
        const string prefijo = "GIRA_ANALITICA_RECUPERACION_";
        var nombre = prefijo + Guid.NewGuid().ToString("N");
        var conexion = new SqlConnectionStringBuilder(origen) { InitialCatalog = nombre }.ConnectionString;
        var opciones = new DbContextOptionsBuilder<GiraDbContext>().UseSqlServer(conexion).Options;
        await using var db = new GiraDbContext(opciones);
        var creada = false;
        try
        {
            var master = new SqlConnectionStringBuilder(origen) { InitialCatalog = "master" };
            await using (var comprobacion = new SqlConnection(master.ConnectionString))
            {
                await comprobacion.OpenAsync();
                await using var comando = comprobacion.CreateCommand();
                comando.CommandText = $"CREATE DATABASE [{nombre}]";
                await comando.ExecuteNonQueryAsync();
                creada = true;
            }

            Assert.True(await db.Database.EnsureCreatedAsync());
            var dia = new DateOnly(2026, 10, 10);
            var franja = new FranjaHoraria { Id = Guid.NewGuid(), Nombre = "Prueba", Activa = true };
            var zona = new Zona { Id = Guid.NewGuid(), Nombre = "Prueba", Activa = true };
            var mesa = new Mesa { Id = Guid.NewGuid(), ZonaId = zona.Id, Numero = 1, Capacidad = 6, Activa = true };
            var cliente = new Cliente { Id = Guid.NewGuid(), Nombre = "Prueba", Telefono = "0000000000" };
            var reserva = new Reserva
            {
                Id = Guid.NewGuid(), Codigo = "10000001", ClienteId = cliente.Id, MesaId = mesa.Id,
                FranjaHorariaId = franja.Id, Fecha = dia, Personas = 5
            };
            reserva.HacerCheckIn(4, DateTime.UtcNow);
            reserva.Completar();
            db.FranjasHorarias.Add(franja);
            db.Zonas.Add(zona);
            db.Mesas.Add(mesa);
            db.Clientes.Add(cliente);
            db.Reservas.Add(reserva);
            db.VisitasSinReserva.Add(new VisitaSinReserva
            {
                Id = Guid.NewGuid(), Fecha = dia, FranjaHorariaId = franja.Id, MesaId = mesa.Id, PersonasReales = 2
            });
            await db.SaveChangesAsync();

            var repositorio = new RegistroAfluenciaRepository(db);
            var servicio = new RecuperacionAfluenciaService(db, repositorio);
            await servicio.RecuperarAsync(dia, dia, default);
            await servicio.RecuperarAsync(dia, dia, default);
            var resultado = Assert.Single(await repositorio.ConsultarAsync(dia, dia, default));
            Assert.Equal(6, resultado.TotalComensales);
            Assert.Equal(2, resultado.ComensalesSinReserva);
        }
        finally
        {
            if (creada && nombre.StartsWith(prefijo, StringComparison.Ordinal)
                && Guid.TryParseExact(nombre[prefijo.Length..], "N", out _))
                await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task ErrorDeSqlServer_SeRegistraSinPropagarseAlProductor()
    {
        var origen = new ConfigurationBuilder().AddUserSecrets<Program>().Build().GetConnectionString("GiraDb")
            ?? throw new InvalidOperationException("Falta ConnectionStrings:GiraDb en los secretos de la API.");
        var prefijo = "GIRA_ANALITICA_AFLUENCIA_ERROR_";
        var nombre = prefijo + Guid.NewGuid().ToString("N");
        var conexion = new SqlConnectionStringBuilder(origen) { InitialCatalog = nombre }.ConnectionString;
        var opciones = new DbContextOptionsBuilder<GiraDbContext>().UseSqlServer(conexion).Options;
        await using var db = new GiraDbContext(opciones);
        var creada = false;
        try
        {
            var master = new SqlConnectionStringBuilder(origen) { InitialCatalog = "master" };
            await using (var comprobacion = new SqlConnection(master.ConnectionString))
            {
                await comprobacion.OpenAsync();
                await using var comando = comprobacion.CreateCommand();
                comando.CommandText = $"CREATE DATABASE [{nombre}]";
                await comando.ExecuteNonQueryAsync();
                creada = true;
            }

            Assert.True(await db.Database.EnsureCreatedAsync());
            var franjaId = Guid.NewGuid();
            db.FranjasHorarias.Add(new FranjaHoraria { Id = franjaId, Nombre = "Franja de prueba" });
            await db.SaveChangesAsync();
            await db.Database.ExecuteSqlRawAsync("DROP TABLE [analitica].[RegistroAfluencia]");

            var servicios = new ServiceCollection();
            servicios.AddDbContext<GiraDbContext>(opcionesDb => opcionesDb.UseSqlServer(conexion));
            servicios.AddScoped<IRegistroAfluenciaRepository, RegistroAfluenciaRepository>();
            using var proveedor = servicios.BuildServiceProvider();
            var logger = new LoggerPrueba();
            var handler = new AfluenciaPorReservasHandler(
                proveedor.GetRequiredService<IServiceScopeFactory>(),
                logger);
            var publicador = new PublicadorEventosSeguro(
                new PublicadorPrueba(handler),
                NullLogger<PublicadorEventosSeguro>.Instance);
            var evento = new VisitaCompletadaEvent(
                new DateOnly(2026, 11, 21), franjaId, 3, ConReserva: true, VisitaId: Guid.NewGuid());

            await publicador.PublicarAsync(evento, evento.VisitaId.ToString(), CancellationToken.None);
            Assert.IsType<SqlException>(Assert.Single(logger.Errores));
        }
        finally
        {
            if (creada && nombre.StartsWith(prefijo, StringComparison.Ordinal)
                && Guid.TryParseExact(nombre[prefijo.Length..], "N", out _))
                await db.Database.EnsureDeletedAsync();
        }
    }

    private sealed class LoggerPrueba : ILogger<AfluenciaPorReservasHandler>
    {
        public List<Exception?> Errores { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel == LogLevel.Error;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (logLevel == LogLevel.Error) Errores.Add(exception);
        }
    }

    private sealed class PublicadorPrueba(AfluenciaPorReservasHandler handler) : IPublisher
    {
        public Task Publish(object notification, CancellationToken cancellationToken = default) =>
            notification is VisitaCompletadaEvent visita
                ? handler.Handle(visita, cancellationToken)
                : Task.CompletedTask;

        public Task Publish<TNotification>(TNotification notification, CancellationToken cancellationToken = default)
            where TNotification : INotification =>
            notification is VisitaCompletadaEvent visita
                ? handler.Handle(visita, cancellationToken)
                : Task.CompletedTask;
    }
}
