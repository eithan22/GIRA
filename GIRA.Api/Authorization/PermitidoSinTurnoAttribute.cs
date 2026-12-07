namespace GIRA.Api.Authorization;

/// <summary>
/// Deja libre un controlador o un endpoint de la regla de ponche: aunque el usuario no tenga turno abierto, puede llegar.
/// Se usa solo en lo que hace falta para ponchar y entrar al sistema: marcaciones, sesión, perfil y notificaciones.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, Inherited = true, AllowMultiple = false)]
public sealed class PermitidoSinTurnoAttribute : Attribute
{
}
