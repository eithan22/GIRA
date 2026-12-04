using GIRA.Application.Common;
using GIRA.Application.Common.Personal;
using GIRA.Application.DTOs.Personal;
using GIRA.Application.Interfaces.Repository.Personal;
using GIRA.Application.Interfaces.Services.Personal;
using GIRA.Application.Interfaces.Services.Reservas;

namespace GIRA.Application.Services.Personal;

/// <summary>
/// Calendario de un empleado (v1.7): combina su horario fijo con los días en que el restaurante está abierto,
/// leídos de Reservas con <see cref="IParametrosReservaService"/>.
/// </summary>
public class CalendarioHorarioService : ICalendarioHorarioService
{
    /// <summary>Máximo de días por consulta; cubre un mes completo.</summary>
    public const int MaximoDias = 62;

    private readonly IEmpleadoRepository _empleados;
    private readonly IParametrosReservaService _parametros;

    /// <summary>Crea el servicio con el repositorio de empleados y los parámetros del restaurante.</summary>
    public CalendarioHorarioService(IEmpleadoRepository empleados, IParametrosReservaService parametros)
    {
        _empleados = empleados;
        _parametros = parametros;
    }

    /// <inheritdoc />
    public async Task<OperationResult<IReadOnlyList<DiaCalendarioDto>>> ObtenerAsync(Guid empleadoId, DateOnly desde, DateOnly hasta, CancellationToken cancellationToken)
    {
        if (hasta < desde || hasta.DayNumber - desde.DayNumber + 1 > MaximoDias)
        {
            return OperationResult.Failure<IReadOnlyList<DiaCalendarioDto>>(ErrorType.Validation, $"El rango debe ir de una fecha a otra posterior, con máximo {MaximoDias} días.");
        }

        var empleado = await _empleados.BuscarAsync(empleadoId, cancellationToken);
        if (empleado is null)
        {
            return OperationResult.Failure<IReadOnlyList<DiaCalendarioDto>>(ErrorType.NotFound, "El empleado no existe.");
        }

        if (empleado.Turno is null || empleado.DiaLibre is null)
        {
            return OperationResult.Failure<IReadOnlyList<DiaCalendarioDto>>(ErrorType.Conflict, "Todavía no tienes horario asignado.");
        }

        var parametros = await _parametros.ObtenerAsync(cancellationToken);
        var dias = new List<DiaCalendarioDto>();
        for (var fecha = desde; fecha <= hasta; fecha = fecha.AddDays(1))
        {
            dias.Add(new DiaCalendarioDto(fecha, CalendarioHorario.Estado(empleado, fecha, parametros.EstaAbierto(fecha))));
        }

        return OperationResult.Success<IReadOnlyList<DiaCalendarioDto>>(dias);
    }
}
