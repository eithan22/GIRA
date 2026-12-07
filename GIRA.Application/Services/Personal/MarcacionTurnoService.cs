using GIRA.Application.Common;
using GIRA.Application.Common.Personal;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Application.Interfaces.Services.Reservas;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Enums.Personal;

namespace GIRA.Application.Services.Personal;

public sealed class MarcacionTurnoService(
    IMarcacionTurnoRepository repositorio,
    TimeProvider reloj,
    IParametrosReservaService parametros) : IMarcacionTurnoService
{
    /// <summary>
    /// Tiempo abierto a partir del cual un turno se marca para revisión en la lista del equipo
    /// (un turno normal no pasa de unas horas; si pasa, suele ser un ponche de salida olvidado).
    /// </summary>
    public static readonly TimeSpan UmbralTurnoProlongado = TimeSpan.FromHours(12);

    /// <summary>
    /// Duración de una jornada: al pasarla, el turno abierto se cierra solo con salida a esa hora y sin pausa,
    /// aunque nadie haya ponchado la salida.
    /// </summary>
    public static readonly TimeSpan DuracionMaximaTurno = TimeSpan.FromHours(8);

    public async Task<int> CerrarTurnosVencidosAsync(CancellationToken cancellationToken)
    {
        // Un turno cierra cuando lleva más de 8 horas: a las 8 justas todavía puede ponchar la salida normal.
        var corte = reloj.GetUtcNow() - DuracionMaximaTurno;
        var vencidos = await repositorio.ListarAbiertasAntesDeAsync(corte, cancellationToken);
        if (vencidos.Count == 0)
            return 0;

        foreach (var turno in vencidos)
        {
            turno.FinEn = turno.InicioEn + DuracionMaximaTurno;
            turno.MinutosPausa = 0;
        }

        await repositorio.GuardarAsync(cancellationToken);
        return vencidos.Count;
    }

    public async Task<MarcacionTurnoDto?> ObtenerAbiertaAsync(
        Guid usuarioId, CancellationToken cancellationToken)
    {
        await CerrarTurnosVencidosAsync(cancellationToken);
        var turno = await repositorio.ObtenerAbiertaAsync(usuarioId, cancellationToken);
        return turno is null ? null : ToDto(turno, null);
    }

    /// <summary>
    /// Todo el personal activo, con dos marcas: <c>LeTocaHoy</c> (según el calendario, con el restaurante abierto) y
    /// <c>TurnoTerminado</c> (su jornada de hoy ya pasó, según <see cref="PlantillaPersonal.Horario"/>). La lista por defecto
    /// se filtra en el frontend con esas marcas; la opción «Todos los empleados» muestra a todos.
    /// </summary>
    public async Task<IReadOnlyList<EquipoEnVivoDto>> ListarEquipoEnVivoAsync(CancellationToken cancellationToken)
    {
        await CerrarTurnosVencidosAsync(cancellationToken);
        var ahoraUtc = reloj.GetUtcNow();
        var ahoraLocal = reloj.AhoraLocal();
        var hoy = DateOnly.FromDateTime(ahoraLocal);
        var horaActual = TimeOnly.FromDateTime(ahoraLocal);
        var restauranteAbierto = (await parametros.ObtenerAsync(cancellationToken)).EstaAbierto(hoy);

        var equipo = await repositorio.ListarEquipoEnVivoAsync(cancellationToken);
        return equipo
            .Select(e =>
            {
                var leTocaHoy = e.Turno is not null
                    && CalendarioHorario.Estado(e.DiaLibre, e.Grupo, hoy, restauranteAbierto) == EstadoDiaHorario.Trabaja;
                var terminado = leTocaHoy && horaActual >= PlantillaPersonal.Horario(e.Turno!.Value).Fin;
                return e with
                {
                    LeTocaHoy = leTocaHoy,
                    TurnoTerminado = terminado,
                    TurnoProlongado = e.InicioEn is { } inicio && ahoraUtc - inicio >= UmbralTurnoProlongado
                };
            })
            .ToList();
    }

    public async Task<OperationResult<MarcacionTurnoDto>> MarcarEntradaAsync(
        Guid usuarioId, CancellationToken cancellationToken)
    {
        await CerrarTurnosVencidosAsync(cancellationToken);
        if (await repositorio.ObtenerAbiertaAsync(usuarioId, cancellationToken) is not null)
            return OperationResult.Failure<MarcacionTurnoDto>(ErrorType.Conflict, "Ya tienes un turno abierto.");

        var turno = new MarcacionTurno
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuarioId,
            InicioEn = reloj.GetUtcNow()
        };
        await repositorio.AgregarAsync(turno, cancellationToken);
        await repositorio.GuardarAsync(cancellationToken);
        return OperationResult.Success(ToDto(turno, null));
    }

    public async Task<OperationResult<MarcacionTurnoDto>> MarcarSalidaAsync(
        Guid usuarioId, int minutosPausa, CancellationToken cancellationToken)
    {
        await CerrarTurnosVencidosAsync(cancellationToken);
        var turno = await repositorio.ObtenerAbiertaAsync(usuarioId, cancellationToken);
        if (turno is null)
            return OperationResult.Failure<MarcacionTurnoDto>(ErrorType.NotFound, "No tienes un turno abierto.");

        var fin = reloj.GetUtcNow();
        var minutosTranscurridos = (fin - turno.InicioEn).TotalMinutes;
        if (minutosPausa < 0 || minutosPausa > minutosTranscurridos)
            return OperationResult.Failure<MarcacionTurnoDto>(
                ErrorType.Validation, "La pausa no puede superar el tiempo transcurrido del turno.");

        turno.FinEn = fin;
        turno.MinutosPausa = minutosPausa;
        await repositorio.GuardarAsync(cancellationToken);
        return OperationResult.Success(ToDto(turno, minutosTranscurridos));
    }

    private static MarcacionTurnoDto ToDto(MarcacionTurno turno, double? minutosTranscurridos) =>
        new(turno.Id, turno.InicioEn, turno.FinEn, turno.MinutosPausa,
            minutosTranscurridos is null
                ? null
                : (decimal)(minutosTranscurridos.Value - turno.MinutosPausa) / 60m);
}
