using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;
using SemillaDemo;

var modo = args.Length > 0 ? args[0].Trim().ToLowerInvariant() : "sembrar";

var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__GiraDb")
    ?? throw new InvalidOperationException(
        "Falta la variable de entorno ConnectionStrings__GiraDb con la cadena de conexión de destino.");

var opciones = new DbContextOptionsBuilder<GiraDbContext>().UseSqlServer(connectionString).Options;
await using var contexto = new GiraDbContext(opciones);

switch (modo)
{
    case "sembrar":
        await Siembra.EjecutarAsync(contexto);
        break;
    case "limpiar":
        await Limpieza.EjecutarAsync(contexto);
        break;
    default:
        Console.WriteLine($"Modo desconocido: {modo}. Usa 'sembrar' o 'limpiar'.");
        return 1;
}

return 0;
