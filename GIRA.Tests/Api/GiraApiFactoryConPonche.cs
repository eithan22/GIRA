namespace GIRA.Tests.Api;

/// <summary>
/// Fábrica con la regla de ponche activa: el personal sin turno abierto recibe 403. Solo la usan las pruebas que
/// tratan de esa regla; el resto de pruebas de endpoints usa <see cref="GiraApiFactory"/>, sin la regla.
/// </summary>
public sealed class GiraApiFactoryConPonche : GiraApiFactory
{
    /// <inheritdoc />
    protected override bool ExigirPonche => true;
}
