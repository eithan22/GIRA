namespace SemillaDemo;

/// <summary>
/// GUIDs deterministas para todo lo que este script crea: todo ceros salvo un nibble de "tipo" y un
/// contador, para que sean reconocibles a simple vista (ningún GUID real cae en este rango) y
/// reproducibles entre una corrida y otra (idempotencia).
/// </summary>
public static class Ids
{
    public const int TipoCliente = 1;
    public const int TipoReserva = 2;
    public const int TipoVisita = 3;
    public const int TipoRegistroAfluencia = 4;
    public const int TipoCapacidad = 5;
    public const int TipoGeneracionPrediccion = 6;
    public const int TipoPrediccion = 7;
    public const int TipoMovimientoInventario = 8;
    public const int TipoEmpleado = 9;
    public const int TipoUsuario = 10;
    public const int TipoMarcacionTurno = 11;

    public static Guid De(int tipo, int seq) => new($"00000000-0000-0000-{tipo:D4}-{seq:D12}");
}
